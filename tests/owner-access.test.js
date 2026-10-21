import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {businessDate} from '../src/engine.js';
const owner='22222222-2222-4222-8222-222222222222';
async function database(){
 const d=new PGlite();
 await d.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('${owner}','owner@example.com',now(),'{"provider":"email"}');select set_config('request.jwt.claim.sub','${owner}',false);`);
 for(const f of ['001_core.sql','002_production_launch.sql','003_owner_access.sql'])await d.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 await d.exec("update owner_config set email='owner@example.com'");return d;
}
const snapshot=async d=>(await d.query('select snapshot() as s')).rows[0].s;
test('verified email owner can sign in; unverified email and other accounts remain denied',async()=>{
 const d=await database();try{
  assert.equal((await snapshot(d)).events.length,0);
  await d.exec('set role authenticated');assert.equal((await snapshot(d)).settings.email,'owner@example.com');
  await assert.rejects(d.exec("update owner_config set email='attacker@example.com'"),/permission denied/);
  await assert.rejects(d.exec('update launch_control set trading_enabled=true'),/permission denied/);
  await d.exec('reset role');
  await d.exec(`update auth.users set email_confirmed_at=null where id='${owner}'`);await assert.rejects(snapshot(d),/verified owner/);
  await d.exec(`update auth.users set email_confirmed_at=now(),email='other@example.com' where id='${owner}'`);await assert.rejects(snapshot(d),/verified owner/);
  await d.exec(`update auth.users set email='owner@example.com',raw_app_meta_data='{"provider":"google"}' where id='${owner}'`);assert.equal((await snapshot(d)).events.length,0);
  await d.exec(`update owner_config set owner_id='33333333-3333-4333-8333-333333333333'`);await assert.rejects(snapshot(d),/verified owner/);
 }finally{await d.close()}
});
test('owner startup is explicit, private and audited without pretending external checks passed',async()=>{
 const d=await database();try{
  await d.exec('set role anon');await assert.rejects(d.exec('select owner_start_shop(true)'),/permission denied/);await d.exec('reset role');
  await d.exec(`update auth.users set email='other@example.com' where id='${owner}';set role authenticated`);await assert.rejects(d.exec('select owner_start_shop(true)'),/verified owner/);await d.exec(`reset role;update auth.users set email='owner@example.com' where id='${owner}'`);
  await assert.rejects(d.exec('select owner_start_shop(false)'),/must confirm/);
  const payload={kind:'expense',amount:100,title:'Not allowed before opening',business_date:businessDate(),date_confirmed:true,payments:[{account:'Cash',amount:100}]};
  await d.exec('set role authenticated;select owner_start_shop(true);select owner_start_shop(true)');
  let s=await snapshot(d);assert.equal(s.launch.trading_enabled,true);assert.equal(s.launch.opening_complete,false);assert.equal(s.launch_audit.filter(e=>e.action==='OWNER_START').length,1);assert(s.launch_checks.every(c=>c.passed===false));
  await assert.rejects(d.query('select post_event($1,$2)',[JSON.stringify(payload),crypto.randomUUID()]),/Trading is locked/);
  const opening={business_date:businessDate(),confirmed:true,wallets:[],handsets:[],balances:[]},id=crypto.randomUUID();
  await d.query('select post_opening_batch($1,$2)',[JSON.stringify(opening),id]);await d.query('select post_opening_batch($1,$2)',[JSON.stringify(opening),id]);
  await d.query('select post_event($1,$2)',[JSON.stringify(payload),crypto.randomUUID()]);s=await snapshot(d);
  assert.equal(s.events.length,1);assert.equal(s.opening_runs.length,1);assert.equal(s.movements.length,1);assert.equal(s.events[0].kind,'expense');assert(s.launch_checks.every(c=>!c.passed));
  await d.exec('reset role');
  await d.exec(await readFile(new URL('../supabase/migrations/003_owner_access.sql',import.meta.url),'utf8'));
  assert.equal((await snapshot(d)).events.length,1,'Applying the access update again must preserve records');
 }finally{await d.close()}
});
test('owner startup refuses unhealthy records or disabled privacy protections',async()=>{
 const d=await database();try{
  await d.exec('alter table handsets disable row level security');await assert.rejects(d.exec('select owner_start_shop(true)'),/RLS policies/);
  assert.equal((await snapshot(d)).launch.trading_enabled,false);
  await d.exec('alter table handsets enable row level security');
  await d.exec(`insert into events(id,kind,business_date,occurred_at,payload) values('44444444-4444-4444-8444-444444444444','test',current_date,now(),'{}');insert into journal(event_id,account,amount) values('44444444-4444-4444-8444-444444444444','Fixture imbalance',1)`);
  await assert.rejects(d.exec('select owner_start_shop(true)'),/unbalanced transaction/);
 }finally{await d.close()}
});
