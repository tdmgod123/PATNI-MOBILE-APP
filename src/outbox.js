import {validIMEI,ACCOUNTS,sum} from './engine.js';
import {transactionPartyError} from './transaction-validation.js';
export const QUEUE_KINDS=new Set(['stock','sale','expense','pending','restock','balance','settle','transfer','item_purchase','money']);
export function isConnectionError(e){return !e?.code||/^(NETWORK|TIMEOUT)$/.test(e.code)||/fetch|network|timeout|abort|connection/i.test(e.message||'');}
export function validateQueued(p,s,rows){
 if(!QUEUE_KINDS.has(p.kind))throw Error('Editing, removal, opening balances and account corrections require a confirmed internet connection.');
 if(!s.launch||!Object.hasOwn(s.launch,'ledger_epoch'))throw Error('Open and sign in online once before offline entry.');
 if(s.closings.some(c=>c.business_date===p.business_date))throw Error('This business day is closed. Review it online.');
 const error=transactionPartyError(p);if(error)throw Error(error);
 if(p.imei){
  if(!validIMEI(p.imei))throw Error('Scan a valid 15-digit IMEI');
  if(rows.some(r=>r.payload.imei===p.imei))throw Error('This IMEI already has an entry awaiting sync on this device. Review the offline queue.');
  const h=s.handsets.find(h=>h.imei===p.imei);
  if(p.kind==='stock'&&h)throw Error('Duplicate IMEI — already recorded');
  if(p.kind==='sale'&&(!h||!['AVAILABLE','PENDING'].includes(h.status)))throw Error('Select a handset in the last confirmed available stock. Sync new stock before selling it.');
  if(p.kind==='pending'&&h?.status!=='AVAILABLE')throw Error('Select an available handset from the last confirmed stock.');
  if(p.kind==='restock'&&h?.status!=='PENDING')throw Error('Select a pending handset from the last confirmed stock.');
 }
 const n=Number(p.amount??p.cost??0);if(!Number.isFinite(n)||n<0||Math.abs(Math.round(n*100)-n*100)>0.00001)throw Error('Enter a valid amount with at most two decimals');
 if(['stock','sale','expense','balance','transfer','item_purchase','money'].includes(p.kind)&&n<=0)throw Error('Enter a positive amount');
 if(p.kind==='stock'&&(!p.brand?.trim()||!p.model?.trim()||!p.storage?.trim()))throw Error('Brand, model and storage are required');
 const accounts=new Set();for(const x of p.payments||[]){if(!ACCOUNTS.includes(x.account)||accounts.has(x.account)||!Number.isFinite(+x.amount)||+x.amount<=0||Math.abs(Math.round(+x.amount*100)-+x.amount*100)>0.00001)throw Error('Use one positive payment per account with at most two decimals');accounts.add(x.account);}
 const paid=sum(p.payments||[],x=>x.amount);
 if(p.kind==='money'&&(!['IN','OUT'].includes(p.direction)||!p.party?.trim()||paid!==n))throw Error('Check person, direction and actual payment amount');
 if(p.owner_funded&&(p.kind!=='stock'||paid||p.on_credit||p.advance_id))throw Error('Owner-funded stock cannot use shop cash or supplier credit');
 if(p.advance_id){
  if(p.kind!=='stock'||!s.launch?.supplier_advances_available)throw Error('Enable the supplier-advance database update before applying an advance');
  const a=s.obligations.find(o=>o.id===p.advance_id),v=Number(p.advance_amount),used=sum(rows.filter(r=>r.payload.advance_id===p.advance_id),r=>r.payload.advance_amount);
  if(!a||!Number.isFinite(v)||v<=0||Math.abs(Math.round(v*100)-v*100)>0.00001||v+used>Number(a.amount)-Number(a.settled))throw Error('Advance exceeds its last confirmed remaining amount including queued allocations');
  if(p.on_credit!==true||String(p.party).trim().toLowerCase()!==a.party.trim().toLowerCase()||paid+v>n)throw Error('Check supplier, advance and new payment: total coverage cannot exceed cost');
 }

 if(['stock','sale','expense','item_purchase'].includes(p.kind)&&paid>n)throw Error('Payment exceeds amount');
 if(['pending','restock','transfer'].includes(p.kind)&&paid)throw Error('This transaction must not have separate payments');
 if(p.kind==='sale'&&paid<n&&!p.party?.trim())throw Error('Customer name is required for credit');
 if(p.kind==='expense'&&paid<n&&!p.party?.trim())throw Error('Party name is required for an unpaid expense');
 if(p.kind==='settle'){
  const debt=s.obligations.find(o=>o.id===p.balance_id);const queued=sum(rows.filter(r=>r.payload.kind==='settle'&&r.payload.balance_id===p.balance_id),r=>sum(r.payload.payments||[],x=>x.amount));
  if(!debt||paid<=0||paid+queued>Number(debt.amount)-Number(debt.settled))throw Error('Payment exceeds the last confirmed remaining balance including queued payments');
 }
 if(p.kind==='transfer'&&(!ACCOUNTS.includes(p.from_account)||!ACCOUNTS.includes(p.to_account)||p.from_account===p.to_account))throw Error('Choose two different valid payment accounts');
}
export function appendQueued(rows,item,s){if(rows.some(r=>r.id===item.id))throw Error('Request already queued');validateQueued(item.payload,s,rows);return [...rows,item];}
// FIFO, one RPC at a time. Lost responses retain EXACT payload/UUID for idempotent retry.
export async function drainOutbox({read,change,snapshot,post,onChange=()=>{}}){
 const cloud=await snapshot(),epoch=cloud.launch?.ledger_epoch;let sent=0;
 for(;;){
  let row=(await read())[0];if(!row)return {sent};
  if(row.status==='blocked')return {sent,blocked:row.id};
  if((row.payload.ledger_epoch??null)!==(epoch??null)){await change(xs=>xs.map(x=>x.id===row.id?{...x,status:'blocked',error:'Shop ledger was reset. Export this queue and review; old entries cannot be posted into the new ledger.'}:x));await onChange();return {sent,blocked:row.id};}
  await change(xs=>xs.map(x=>x.id===row.id?{...x,status:'sending',attempts:(x.attempts||0)+1}:x));await onChange();
  try{await post(row.payload,row.id)}catch(e){
   const connection=isConnectionError(e);
   await change(xs=>xs.map(x=>x.id===row.id?{...x,status:connection?'uncertain':'blocked',error:e.message,errorCode:e.code||null}:x));await onChange();return {sent,blocked:connection?null:row.id,connection};
  }
  await change(xs=>xs.filter(x=>x.id!==row.id));sent++;await onChange();
 }
}
