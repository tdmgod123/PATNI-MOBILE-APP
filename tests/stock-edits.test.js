import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {makeIMEI,getMetrics,sum} from '../src/engine.js';
import {reportData,historicalPhones,groupPhones} from '../src/reports.js';
import {editTarget} from '../src/stock-edits.js';
const combined=await readFile(new URL('../public/database-setup/stock-and-payments.sql.txt',import.meta.url),'utf8');
async function database(opening=true){
 const d=new PGlite(),owner='17171717-1717-4717-8717-171717171717';
 await d.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('${owner}','owner@example.com',now(),'{"provider":"email"}');select set_config('request.jwt.claim.sub','${owner}',false);`);
 for(const f of ['001_core.sql','002_production_launch.sql','003_owner_access.sql','004_safe_updates.sql','005_ledger_epoch.sql'])await d.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 await d.exec("update owner_config set email='owner@example.com' where id=true;select owner_start_shop(true)");
 if(opening)await d.query('select post_opening_batch($1,$2)',[JSON.stringify({confirmed:true,business_date:'2026-10-01',wallets:[],handsets:[],balances:[]}),crypto.randomUUID()]);
 return d;
}
const snap=async d=>(await d.query('select snapshot() as s')).rows[0].s;
async function post(d,p,id=crypto.randomUUID(),date='2026-10-01'){
 await d.query('select post_event($1,$2)',[JSON.stringify({business_date:date,date_confirmed:true,...p}),id]);return id;
}
const stock=(i,extra={})=>({kind:'stock',imei:makeIMEI(11000+i),brand:'Samsung',model:'A07',storage:i%2?'128GB':'64GB',cost:37000,stock_type:'BOX PACK',payments:[],...extra});
const edit=(hs,changes,extra={})=>({kind:'stock_edit',targets:hs.map(editTarget),changes,reason:'Owner verified stock correction',...extra});
test('one combined update installs skipped payment and edit features without changing any real business entries',async()=>{
 const d=await database();try{
  await post(d,stock(1));const before=await snap(d);await d.exec(combined);let s=await snap(d);
  assert.deepEqual(s.events,before.events);assert.equal(s.handsets.length,1);assert.equal(s.launch.stock_edit_available,true);assert.equal(s.launch.purchase_payment_available,true);assert.equal(s.stock_edits.length,0);
  const p=edit(s.handsets,{brand:'OPPO',model:'Correct model',storage:'256GB',cost:39000,asking_price:42000,color:'Blue',supplier:'Market fixture'}),id=crypto.randomUUID();
  await post(d,p,id,'2026-10-02');await post(d,p,id,'2026-10-02');s=await snap(d);
  assert.equal(s.handsets.length,1);assert.equal(s.handsets[0].cost,39000);assert.equal(s.handsets[0].asking_price,42000);assert.equal(s.stock_edits.length,1);assert.equal(s.stock_edits[0].before_values.cost,37000);assert.equal(s.stock_edits[0].after_values.cost,39000);assert.equal(getMetrics(s).cashOut,0);assert.equal(getMetrics(s).net,0);assert.equal(getMetrics(s).inventory,39000);assert.equal(sum(s.journal,j=>j.amount),0);
  const beforeDay=historicalPhones(s,'2026-10-01')[0],afterDay=historicalPhones(s,'2026-10-02')[0];assert.equal(beforeDay.brand,'Samsung');assert.equal(beforeDay.cost,37000);assert.equal(afterDay.brand,'OPPO');assert.equal(afterDay.asking_price,42000);
  const purchase=reportData(s,'Purchase Report','','2026-10-02');assert.equal(purchase.rows.length,1);assert.equal(purchase.rows[0].cost,39000);assert.equal(purchase.rows[0].model,'Correct model');
  const p2={kind:'settle',purchase_payment:true,payment_confirmed:true,imei:s.handsets[0].imei,balance_id:s.handsets[0].acquired_event,amount:39000,payments:[{account:'Cash',amount:39000}]};await post(d,p2,undefined,'2026-10-02');
  s=await snap(d);assert.equal(getMetrics(s).cashOut,39000);assert.equal(reportData(s,'Purchase Report','','2026-10-02').rows[0].status,'PAID');
  const events=s.events;await d.exec(combined);assert.deepEqual((await snap(d)).events,events);
 }finally{await d.close()}
});
test('batch edits are atomic and versioned; stale writes and unsupported changes cannot overwrite stock',async()=>{
 const d=await database();try{
  await d.exec(combined);await post(d,stock(2));await post(d,stock(3));const before=await snap(d),old=edit(before.handsets,{cost:40000});
  await post(d,edit([before.handsets[1]],{asking_price:45000}));const current=await snap(d);
  await assert.rejects(post(d,old),/Stock changed/);assert.deepEqual((await snap(d)).handsets,current.handsets);
  for(const change of [{cost:0},{asking_price:-1},{brand:''},{imei:makeIMEI(100)}])await assert.rejects(post(d,edit(current.handsets,change)));
  const bad=edit(current.handsets,{model:'Renamed'});bad.targets.push(bad.targets[0]);await assert.rejects(post(d,bad),/only appear once/);
  await post(d,edit(current.handsets,{model:'Folder renamed',cost:38000}));const s=await snap(d);assert.equal(groupPhones(s.handsets)[0].model,'Folder renamed');assert.equal(s.handsets.length,2);assert.equal(s.handsets[0].cost,38000);assert.equal(s.handsets[1].asking_price,45000);assert.equal(s.movements.length,0);
 }finally{await d.close()}
});
test('cost corrections adjust supplier liabilities, including zero, with historical balance accuracy and no cash posting',async()=>{
 const d=await database();try{
  await d.exec(combined);const id=await post(d,stock(4,{cost:10000,on_credit:true,party:'Anees fixture',payments:[{account:'Cash',amount:8000}]}));
  let s=await snap(d);const editId=await post(d,edit(s.handsets,{cost:8000}),undefined,'2026-10-02');s=await snap(d);
  assert.equal(s.obligations[0].amount,0);assert.equal(getMetrics(s).payable,0);assert.equal(getMetrics(s).cashOut,8000);
  assert.equal(reportData(s,'Balance Report','','2026-10-01').rows[0].outstanding,2000);assert.equal(reportData(s,'Balance Report','','2026-10-02').rows[0].outstanding,0);
  await post(d,{kind:'reverse',event_id:editId,reason:'Revert verified cost correction'},undefined,'2026-10-03');s=await snap(d);assert.equal(s.handsets[0].cost,10000);assert.equal(getMetrics(s).payable,2000);
  await assert.rejects(post(d,edit(s.handsets,{cost:7000})),/lower than the payments/);
  assert.equal(s.handsets[0].acquired_event,id);assert.equal(sum(s.journal,j=>j.amount),0);
 }finally{await d.close()}
});
test('sold stock is protected; old sale COGS/profit stays correct after a return, edit and resale',async()=>{
 const d=await database();try{
  await d.exec(combined);await post(d,stock(5));const sale=await post(d,{kind:'sale',imei:stock(5).imei,amount:40000,payments:[{account:'Cash',amount:40000}]});let s=await snap(d);
  await assert.rejects(post(d,edit(s.handsets,{cost:38000})),/available or pending/);
  await post(d,{kind:'reverse',event_id:sale,reason:'Customer returned the handset'},undefined,'2026-10-02');s=await snap(d);
  await post(d,edit(s.handsets,{cost:38000,asking_price:42000}),undefined,'2026-10-03');
  await post(d,{kind:'sale',imei:stock(5).imei,amount:42000,payments:[{account:'Cash',amount:42000}]},undefined,'2026-10-03');s=await snap(d);
  const sales=reportData(s,'Sale Report','','2026-10-03').rows;assert.equal(sales[0].cost,37000);assert.equal(sales[0].profit,3000);assert.equal(sales[1].cost,-37000);assert.equal(sales[2].cost,38000);assert.equal(getMetrics(s).gross,4000);
 }finally{await d.close()}
});
test('newest-first edit reversals and backup replay restore values, asking prices and immutable audit rows',async()=>{
 const d=await database();let other;try{
  await d.exec(combined);const acquisition=await post(d,stock(6));let s=await snap(d);const first=await post(d,edit(s.handsets,{cost:38000,asking_price:41000}));s=await snap(d);const second=await post(d,edit(s.handsets,{model:'New model'}));
  await assert.rejects(post(d,{kind:'reverse',event_id:first,reason:'Wrong edit order test'}),/newest/);
  await assert.rejects(post(d,{kind:'reverse',event_id:acquisition,reason:'Need to undo corrections first'}),/related stock edits/);
  await post(d,{kind:'reverse',event_id:second,reason:'Undo last metadata change'});await post(d,{kind:'reverse',event_id:first,reason:'Undo original price change'});s=await snap(d);
  assert.equal(s.handsets[0].cost,37000);assert.equal(s.handsets[0].asking_price,null);assert.equal(s.handsets[0].model,'A07');assert.equal(s.stock_edits.length,4);assert.equal(historicalPhones(s,'2026-10-01')[0].cost,37000);
  const backup=(await d.query('select service_backup() as b')).rows[0].b;
  other=await database(false);await other.exec(combined);await other.query('select restore_backup($1)',[JSON.stringify(backup)]);const restored=await snap(other);
  assert.deepEqual(getMetrics(restored),getMetrics(s));assert.deepEqual(restored.handsets,s.handsets);assert.equal(restored.stock_edits.length,s.stock_edits.length);
 }finally{await d.close();if(other)await other.close()}
});
test('batch of 500 handsets edits all selected IMEIs without duplicates or payments; RLS and private helper access remain enforced',async()=>{
 const d=await database();try{
  await d.exec(combined);for(let i=0;i<500;i++)await post(d,stock(100+i));let s=await snap(d);const start=performance.now();await post(d,edit(s.handsets,{asking_price:42000}));s=await snap(d);
  assert.equal(s.handsets.length,500);assert.equal(s.stock_edits.length,500);assert.equal(s.handsets.filter(h=>h.asking_price===42000).length,500);assert.equal(s.movements.length,0);assert.equal(getMetrics(s).inventory,18500000);
  console.log('500-handset edit fixture duration: '+Math.round(performance.now()-start)+'ms');
  await d.exec('set role anon');await assert.rejects(d.query('select snapshot()'),/permission denied/);await assert.rejects(d.query('select * from stock_edit_audit'),/permission denied/);await d.exec('reset role;set role authenticated');
  await assert.rejects(d.query("select _edit_handset(null,'{}','{}',now(),'fake edit')"),/permission denied/);await d.exec("select set_config('request.jwt.claim.sub','18181818-1818-4818-8818-181818181818',false)");await assert.rejects(post(d,edit(s.handsets.slice(0,1),{asking_price:43000})),/owner/i);
 }finally{await d.close()}
});

test('read-only stock-edit diagnostic distinguishes an incomplete upgrade without altering shop records',async()=>{
 const d=await database();try{
  const sql=await readFile(new URL('../public/database-setup/check-stock-editing.sql.txt',import.meta.url),'utf8');
  const records=async()=>{const s=await snap(d);delete s.exported_at;return s;};
  await post(d,stock(700));let before=await records();
  let check=(await d.query(sql)).rows[0];assert.equal(check.audit_table_installed,false);assert.equal(check.edit_function_installed,false);assert.equal(check.editing_flag,null);assert.equal(check.transaction_handler_supports_edits,false);assert.deepEqual(await records(),before);
  await d.exec(combined);before=await records();check=(await d.query(sql)).rows[0];assert.ok(Object.values(check).every(v=>v===true));assert.deepEqual(await records(),before);
 }finally{await d.close()}
});
