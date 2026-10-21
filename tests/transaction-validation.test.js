import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {transactionPartyError,canReviewUnpaidStock,pendingStockDraft} from '../src/transaction-validation.js';
import {businessDate,makeIMEI,getMetrics,sum} from '../src/engine.js';
const stock={kind:'stock',imei:makeIMEI(9100),brand:'Samsung',model:'S7',storage:'64GB',stock_type:'USED',cost:20000,party:'',on_credit:true,payments:[{account:'Cash',amount:8000}],business_date:businessDate(),date_confirmed:true};

test('unpaid used and box-pack purchases require a seller; fully paid and unallocated stock do not invent a debt',()=>{
 for(const stock_type of ['USED','BOX PACK']){
  assert.match(transactionPartyError({...stock,stock_type}),/supplier \/ seller name/);
  assert.match(transactionPartyError({...stock,stock_type,party:'   '}),/Entry not saved/);
  assert.equal(transactionPartyError({...stock,stock_type,party:'Actual seller'}),'');
  assert.equal(transactionPartyError({...stock,stock_type,payments:[{account:'Cash',amount:20000}]}),'');
  assert.equal(transactionPartyError({...stock,stock_type,on_credit:false,payments:[]}),'');
 }
});
test('credit sales and unpaid expenses need a named party; split payments use PKR cents',()=>{
 assert.match(transactionPartyError({kind:'sale',amount:40000,payments:[{amount:20000}]}),/customer name/);
 assert.equal(transactionPartyError({kind:'sale',amount:40000,payments:[{amount:20000},{amount:20000}]}),'');
 assert.match(transactionPartyError({kind:'expense',amount:1000,payments:[]}),/who is owed/);
 assert.equal(transactionPartyError({kind:'expense',amount:1000,payments:[{amount:1000}]}),'');
 assert.equal(transactionPartyError({kind:'stock',cost:0.3,on_credit:true,payments:[{amount:0.1},{amount:0.2}]}),'');
});
test('only the invalid stock request can become an editable form; valid unknown commits keep their retry path',()=>{
 const invalid={type:'pending',id:crypto.randomUUID(),payload:stock};
 assert.equal(canReviewUnpaidStock(invalid),true);
 assert.equal(canReviewUnpaidStock({...invalid,payload:{...stock,party:'Seller'}}),false);
 assert.equal(canReviewUnpaidStock({...invalid,payload:{...stock,payments:[{account:'Cash',amount:20000}]}}),false);
 assert.equal(canReviewUnpaidStock({...invalid,payload:{...stock,kind:'sale'}}),false);
 assert.equal(canReviewUnpaidStock(null),false);
 const draft=pendingStockDraft(invalid);assert.equal(draft.module,'used');assert.equal(draft.form.imei,stock.imei);assert.equal(draft.form.cost,20000);assert.deepEqual(draft.form.payments,stock.payments);assert.equal(draft.form.mode,'new');assert.equal(draft.form.party,'');assert.equal(draft.form.date_confirmed,true);
});
test('real PostgreSQL constraint reproduces the reported error with total rollback; corrected used purchase posts once',async()=>{
 const d=new PGlite();try{
  const owner='99999999-9999-4999-8999-999999999999';
  await d.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('${owner}','fixture@example.invalid',now(),'{"provider":"email"}');select set_config('request.jwt.claim.sub','${owner}',false);`);
  for(const file of ['001_core.sql','002_production_launch.sql','003_owner_access.sql','004_safe_updates.sql','005_ledger_epoch.sql'])await d.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  await d.exec("update owner_config set email='fixture@example.invalid' where id=true;select owner_start_shop(true)");
  await d.query('select post_opening_batch($1,$2)',[JSON.stringify({business_date:businessDate(),confirmed:true,wallets:[],handsets:[],balances:[]}),crypto.randomUUID()]);
  await d.exec('set role authenticated');const id=crypto.randomUUID(),post=p=>d.query('select post_event($1,$2)',[JSON.stringify(p),id]);
  await assert.rejects(post(stock),/obligations_party_check/);
  let s=(await d.query('select snapshot() as s')).rows[0].s;for(const key of ['events','handsets','obligations','movements','journal'])assert.equal(s[key].length,0,key);
  const corrected={...stock,party:'Used seller fixture'};await post(corrected);await post(corrected);
  s=(await d.query('select snapshot() as s')).rows[0].s;assert.equal(s.handsets.length,1);assert.equal(s.handsets[0].stock_type,'USED');assert.equal(s.handsets[0].cost,20000);assert.equal(s.obligations[0].amount,12000);assert.equal(s.obligations[0].party,corrected.party);assert.equal(s.movements.length,1);assert.equal(getMetrics(s).cashOut,8000);assert.equal(getMetrics(s).expenses,0);assert.equal(sum(s.journal,j=>j.amount),0);
  await d.query('select post_event($1,$2)',[JSON.stringify({...stock,imei:makeIMEI(9101),payments:[{account:'Bank',amount:20000}]}),crypto.randomUUID()]);
  await d.query('select post_event($1,$2)',[JSON.stringify({...stock,imei:makeIMEI(9102),on_credit:false,payments:[]}),crypto.randomUUID()]);
  s=(await d.query('select snapshot() as s')).rows[0].s;assert.equal(s.handsets.length,3);assert.equal(s.obligations.length,1);assert.equal(s.movements.length,2);assert.equal(getMetrics(s).inventory,60000);assert.equal(sum(s.journal,j=>j.amount),0);
 }finally{await d.close()}
});
