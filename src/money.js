import {businessDate,clock,sum,effectiveMovements} from './engine.js';
export const MONEY_REPORT='Money In / Money Out Report';
export const MONEY_REASONS={IN:['Loan Recovery','Advance Recovery','Customer Payment','Advance Received','Loan Received','Other Receipt'],OUT:['Advance Given','Loan Given','Supplier Advance','Supplier Payment','Loan Repayment','Other Payment']};
export const linkedReason=r=>['Loan Recovery','Advance Recovery','Customer Payment','Supplier Payment','Loan Repayment'].includes(r);
// Operational records omit cancelled mistakes; immutable events/journal retain the audit trail.
export function moneyReport(state,from='',to='9999-12-31',opts={}){
 // Reconstruct the requested cutoff before looking at correction/reversal links.
 const visible=state.events.filter(e=>e.business_date<=to),events=new Map(visible.map(e=>[e.id,e]));
 const rootOf=e=>{const seen=new Set();while(e&&!seen.has(e.id)){seen.add(e.id);const parent=events.get(e.payload.correction_group),target=e.payload.correction_of||(['amend','remove'].includes(e.kind)?e.payload.event_id:parent?.payload.event_id);if(!target||!events.has(target))break;e=events.get(target);}return e;};
 const latest=new Map(),cancelled=new Set();
 for(const e of [...visible].sort((a,b)=>a.seq-b.seq)){
  const root=rootOf(e);if(e.kind==='remove')cancelled.add(root.id);
  if(!['amend','remove','reverse','restock','stock_edit'].includes(e.kind))latest.set(root.id,e);
 }
 const view={...state,events:visible,movements:state.movements.filter(m=>events.has(m.event_id))},groups=new Map();
 for(const m of effectiveMovements(view)){
  const e=events.get(m.event_id);if(!e||m.opening||e.business_date<from)continue;
  const root=rootOf(e),source=latest.get(root.id)||e,original=e.kind==='reverse'?events.get(e.payload.event_id):source;
  if(cancelled.has(root.id)||['transfer','wallet_adjustment'].includes(source.kind)||['transfer','wallet_adjustment'].includes(original?.kind))continue;
  const linked=events.get(source.payload.balance_id),party=source.payload.party||linked?.payload.party||m.party||'';
  if(opts.party&&!party.toLowerCase().includes(opts.party.toLowerCase()))continue;
  // A same-day correction changes the original amount. Across days only its net
  // wallet adjustment belongs to the correction day, never a second full payment.
  const key=root.id+'|'+e.business_date+'|'+m.account;
  let row=groups.get(key);
  if(!row){row={id:root.id+'|'+e.business_date,source_event:source.id,date:e.business_date,time:e.payload.entry_time||clock(e.occurred_at),party,reason:e.kind==='reverse'?'Refund / reversal: '+(original?.payload.title||original?.kind):source.payload.money_reason||source.payload.category||source.payload.title||m.title||source.kind,signed:0,account:m.account,notes:[source.payload.notes,source.payload.purchase_ref,source.id.slice(0,8)].filter(Boolean).join(' · '),reference:source.id};groups.set(key,row);}
  row.signed=Math.round((row.signed+Number(m.amount))*100)/100;
 }
 const rows=[...groups.values()].filter(r=>r.signed!==0).map(({signed,...r})=>({...r,amount:Math.abs(signed),direction:signed>0?'IN':'OUT'})).filter(r=>!opts.direction||opts.direction===r.direction).sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time));
 const columns=[['date','Date'],['time','Time'],['party','Person / Supplier'],['reason','Reason'],['amount','Amount','money'],['account','Payment Method'],['notes','Reference / Notes']].map(([key,label,type='text'])=>({key,label,type}));
 const incoming=rows.filter(r=>r.direction==='IN'),outgoing=rows.filter(r=>r.direction==='OUT');
 return {title:MONEY_REPORT,columns,rows,moneyTables:[{title:'Money In',columns,rows:incoming},{title:'Money Out',columns,rows:outgoing}],totals:{incoming:sum(incoming,r=>r.amount),outgoing:sum(outgoing,r=>r.amount),incomingCount:new Set(incoming.map(r=>r.id)).size,outgoingCount:new Set(outgoing.map(r=>r.id)).size}};
}
export function moneyPayload(form,state){
 const amount=Number(form.amount);
 if(form.direction==='OUTSTANDING'){
  if(!Number.isFinite(amount)||amount<=0||Math.abs(Math.round(amount*100)-amount*100)>0.00001)throw Error('Enter a positive amount with at most two decimals.');
  if(!form.party.trim()||!OUTSTANDING_REASONS[form.outstanding_direction]?.includes(form.reason))throw Error('Choose a person and outstanding reason.');
  if(form.related_id)throw Error('This balance already exists. Select Money In or Money Out to settle the existing record.');
  if(form.related_imei&&state.obligations.some(o=>remaining(o)>0&&o.direction===form.outstanding_direction&&state.events.find(e=>e.id===o.id)?.payload.imei===form.related_imei||remaining(o)>0&&o.direction===form.outstanding_direction&&state.events.find(e=>e.id===o.id)?.payload.related_imei===form.related_imei))throw Error('This mobile already has an outstanding record. Settle the existing record instead.');
  return {kind:'balance',direction:form.outstanding_direction,move_money:false,amount,party:form.party.trim(),title:form.reason,notes:form.notes,due_date:form.due_date||null,related_imei:form.related_imei||null,business_date:form.date,date_confirmed:form.confirmed,payments:[]};
 }
 if(linkedReason(form.reason)&&form.selected_ids?.length){
  const rows=outstandingRows(state,form.party,form.direction==='IN'?'RECEIVABLE':'PAYABLE').filter(o=>o.party.trim().toLowerCase()===form.party.trim().toLowerCase());
  const allocations=allocatePayment(rows,form.selected_ids,amount);
  return {kind:'settle_batch',direction:form.direction,amount,allocations,party:form.party.trim(),title:form.reason,money_reason:form.reason,notes:form.notes,entry_time:form.time,business_date:form.date,date_confirmed:form.confirmed,payments:[{account:form.account,amount}]};
 }
 if(!Number.isFinite(amount)||amount<=0||Math.abs(Math.round(amount*100)-amount*100)>0.00001)throw Error('Enter a positive amount with at most two decimals.');
 if(!form.party.trim())throw Error('Enter the person or supplier name.');
 if(!MONEY_REASONS[form.direction]?.includes(form.reason))throw Error('Choose a reason for this direction.');
 const base={amount,party:form.party.trim(),title:form.reason,money_reason:form.reason,notes:form.notes,business_date:form.date,date_confirmed:form.confirmed,entry_time:form.time,payments:[{account:form.account,amount}]};
 if(linkedReason(form.reason)){
  const o=state.obligations.find(o=>o.id===form.balance_id),e=state.events.find(e=>e.id===o?.id);
  if(!o||e?.reversed_by||o.direction!==(form.direction==='IN'?'RECEIVABLE':'PAYABLE')||o.party.trim().toLowerCase()!==base.party.toLowerCase()||amount>Number(o.amount)-Number(o.settled))throw Error('Select the matching outstanding record and check its remaining amount.');
  return {...base,kind:'settle',balance_id:o.id};
 }
 if(['Advance Given','Loan Given','Supplier Advance','Advance Received','Loan Received'].includes(form.reason))return {...base,kind:'balance',direction:form.direction==='OUT'?'RECEIVABLE':'PAYABLE',move_money:true,...(form.reason==='Supplier Advance'?{purpose:'supplier_advance'}:{})};
 return {...base,kind:'money',direction:form.direction};
}

export const OUTSTANDING_REASONS={RECEIVABLE:['Mobile Sale Balance','Other Product','Previous Udhar','Other Receivable'],PAYABLE:['Supplier Balance','Other Product','Previous Udhar','Other Payable']};
export const remaining=o=>Math.round((Number(o.amount)-Number(o.settled))*100)/100;
export function outstandingRows(state,party='',direction){
 const events=new Map(state.events.map(e=>[e.id,e])),phones=new Map(state.handsets.map(h=>[h.acquired_event,h]));
 return state.obligations.filter(o=>!events.get(o.id)?.reversed_by&&(!direction||o.direction===direction)&&(!party||o.party.toLowerCase().includes(party.toLowerCase()))).map(o=>{
  const e=events.get(o.id),h=phones.get(o.id)||state.handsets.find(h=>h.imei===e?.payload.imei),left=remaining(o);
  return {...o,remaining:left,imei:h?.imei||e?.payload.related_imei||e?.payload.imei||'',model:h?[h.brand,h.model].join(' '):o.title,date:e?.business_date,cost:Number(e?.payload.cost||e?.payload.amount||o.amount),status:left<=0?'Settled':o.due_date&&o.due_date<businessDate()?'Overdue':Number(o.settled)>0?'Partially Paid':'Pending'};
 });
}
export function allocatePayment(rows,ids,amount){
 let cents=Math.round(Number(amount)*100);const allocations=[];
 if(!Number.isFinite(cents)||cents<=0)throw Error('Enter an actual payment amount.');
 for(const o of rows.filter(o=>ids.includes(o.id))){const n=Math.min(cents,Math.round(remaining(o)*100));if(n>0){allocations.push({balance_id:o.id,amount:n/100});cents-=n;}}
 if(cents)throw Error('Payment exceeds the remaining selected balances.');
 return allocations;
}
