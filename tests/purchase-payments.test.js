import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {makeIMEI,getMetrics,sum} from '../src/engine.js';
import {reportData} from '../src/reports.js';
const upgrade=await readFile(new URL('../supabase/migrations/006_purchase_payments.sql',import.meta.url),'utf8');
async function database(opening=true){
 const d=new PGlite(),owner='13131313-1313-4313-8313-131313131313';
 await d.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('${owner}','owner@example.com',now(),'{"provider":"email"}');select set_config('request.jwt.claim.sub','${owner}',false);`);
 for(const f of ['001_core.sql','002_production_launch.sql','003_owner_access.sql','004_safe_updates.sql','005_ledger_epoch.sql'])await d.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 await d.exec("update owner_config set email='owner@example.com' where id=true;select owner_start_shop(true)");
 if(opening)await d.query('select post_opening_batch($1,$2)',[JSON.stringify({confirmed:true,business_date:'2026-10-01',wallets:[],handsets:[],balances:[]}),crypto.randomUUID()]);
 return d;
}
const snap=async d=>(await d.query('select snapshot() as s')).rows[0].s;
const stock=(i,extra={})=>({kind:'stock',stock_type:'USED',imei:makeIMEI(9600+i),brand:'Samsung',model:'Used fixture',storage:'64GB',cost:10000,payments:[],...extra});
async function post(d,p,id=crypto.randomUUID(),date='2026-10-01'){
 await d.query('select post_event($1,$2)',[JSON.stringify({business_date:date,date_confirmed:true,...p}),id]);return id;
}
const payment=(id,imei,amount=10000,account='Cash')=>({kind:'settle',purchase_payment:true,payment_confirmed:true,balance_id:id,imei,amount,title:'Actual purchase payment fixture',payments:[{account,amount}]});
test('9 used phones, 7 paid and 2 missed payments: upgrade preserves data, later payments do not duplicate purchases',async()=>{
 const d=await database();let other;try{
  const ids=[];for(let i=0;i<9;i++)ids.push(await post(d,stock(i,{payments:i<7?[{account:'Cash',amount:10000}]:[]})));
  const before=await snap(d);assert.equal(reportData(before,'Purchase Report','','2026-10-01').rows.length,9);assert.equal(getMetrics(before).cashOut,70000);
  const grants=await d.query("select proacl::text as acl from pg_proc where oid='public._post(jsonb,uuid,timestamp with time zone,boolean)'::regprocedure");
  await d.exec(upgrade);assert.deepEqual((await snap(d)).events,before.events);assert.deepEqual(await d.query("select proacl::text as acl from pg_proc where oid='public._post(jsonb,uuid,timestamp with time zone,boolean)'::regprocedure"),grants);
  await d.exec('set role authenticated');
  const p7=payment(ids[7],stock(7).imei),p8=payment(ids[8],stock(8).imei),retryId=crypto.randomUUID();
  await post(d,p7,retryId,'2026-10-02');await post(d,p7,retryId,'2026-10-02');await post(d,p8,undefined,'2026-10-02');
  await assert.rejects(post(d,p7,undefined,'2026-10-02'),/remaining purchase/);
  const s=await snap(d),r=reportData(s,'Purchase Report','','2026-10-02'),m=getMetrics(s);
  assert.equal(s.handsets.length,9);assert.equal(s.events.filter(x=>x.kind==='stock').length,9);assert.equal(r.rows.length,9);assert.equal(r.rows.filter(x=>x.status==='PAID').length,9);assert.equal(sum(r.rows,x=>x.cost),90000);assert.equal(sum(r.rows,x=>x.paid),90000);assert.equal(s.movements.length,9);assert.equal(m.cashOut,90000);assert.equal(m.closing,-90000);assert.equal(m.inventory,90000);assert.equal(m.net,0);assert.equal(s.obligations.length,0);assert.equal(sum(s.journal,j=>j.amount),0);
  const old=reportData(s,'Purchase Report','','2026-10-01');assert.equal(old.rows.filter(x=>x.paid===0).length,2);assert.equal(reportData(s,'Cashbook Report','2026-10-02','2026-10-02',{account:'Cash'}).rows.length,2);
  await d.exec('reset role');const backup=(await d.query('select service_backup() as b')).rows[0].b;
  other=await database(false);await other.exec(upgrade);await other.query('select restore_backup($1)',[JSON.stringify(backup)]);const restored=await snap(other);assert.deepEqual(getMetrics(restored),m);assert.deepEqual(reportData(restored,'Purchase Report','','2026-10-02').rows,r.rows);
  const beforeRepeat=(await snap(d)).events;await d.exec(upgrade);assert.deepEqual((await snap(d)).events,beforeRepeat);
 }finally{await d.close();if(other)await other.close()}
});
test('supplier-credit payments reduce the payable; unallocated payments clear only original acquisition value',async()=>{
 const d=await database();try{
  await d.exec(upgrade);const credit=await post(d,stock(20,{on_credit:true,party:'Supplier fixture',payments:[{account:'Cash',amount:2000}]}));
  await post(d,payment(credit,stock(20).imei,3000,'Bank'));let s=await snap(d);assert.equal(s.obligations[0].settled,3000);assert.equal(getMetrics(s).payable,5000);assert.equal(getMetrics(s).cashOut,2000);assert.equal(sum(s.movements.filter(x=>x.account==='Bank'),x=>x.amount),-3000);
  await post(d,payment(credit,stock(20).imei,5000));s=await snap(d);assert.equal(getMetrics(s).payable,0);assert.equal(reportData(s,'Purchase Report','','2026-10-01').rows[0].paid,10000);
  const partial=await post(d,stock(21));await post(d,payment(partial,stock(21).imei,4000));s=await snap(d);assert.equal(s.obligations.length,1);assert.equal(sum(s.journal.filter(x=>x.account==='Opening equity / unallocated acquisition'),x=>x.amount),-6000);assert.equal(getMetrics(s).net,0);
 }finally{await d.close()}
});
test('payments and reversals preserve stock history; original purchase cannot be reversed before linked payments',async()=>{
 const d=await database();try{
  await d.exec(upgrade);const id=await post(d,stock(30)),payId=await post(d,payment(id,stock(30).imei));
  await assert.rejects(post(d,{kind:'reverse',event_id:id,reason:'Original purchase correction'}),/linked purchase payments/);
  await post(d,{kind:'reverse',event_id:payId,reason:'Payment entered in wrong wallet'});let s=await snap(d);assert.equal(getMetrics(s).closing,0);assert.equal(s.handsets.length,1);assert.equal(reportData(s,'Purchase Report','','2026-10-01').rows[0].paid,0);
  await post(d,payment(id,stock(30).imei,10000,'Bank'));s=await snap(d);assert.equal(reportData(s,'Purchase Report','','2026-10-01').rows[0].paid,10000);assert.equal(getMetrics(s).closing,0);assert.equal(sum(s.journal,j=>j.amount),0);
 }finally{await d.close()}
});
test('wrong source, IMEI, date, amount and missing confirmation all roll back; non-owner and anonymous callers denied',async()=>{
 const d=await database();try{
  await d.exec(upgrade);const id=await post(d,stock(40));const base=payment(id,stock(40).imei),before=await snap(d);
  for(const [p,date,pattern] of [[{...base,payment_confirmed:false},'2026-10-01',/Confirm/],[{...base,imei:stock(41).imei},'2026-10-01',/IMEI/],[{...base,amount:11000,payments:[{account:'Cash',amount:11000}]},'2026-10-01',/remaining/],[{...base,amount:9},'2026-10-01',/must match/],[base,'2026-09-30',/precede/]])await assert.rejects(post(d,p,undefined,date),pattern);
  const expense=await post(d,{kind:'expense',amount:1000,title:'Rent fixture',payments:[{account:'Cash',amount:1000}]});await assert.rejects(post(d,{...base,balance_id:expense}),/active recorded purchase/);
  let s=await snap(d);assert.equal(s.events.length,before.events.length+1);assert.equal(s.movements.length,1);assert.equal(s.journal.filter(x=>x.account==='Inventory').length,1);
  await d.exec('set role anon');await assert.rejects(post(d,base),/permission denied/);await d.exec('reset role');await d.exec("select set_config('request.jwt.claim.sub','14141414-1414-4414-8414-141414141414',false);set role authenticated");await assert.rejects(post(d,base),/owner/i);
 }finally{await d.close()}
});
