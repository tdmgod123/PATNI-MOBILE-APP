import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {businessDate,makeIMEI,getMetrics,sum} from '../src/engine.js';
const owner='55555555-5555-4555-8555-555555555555';
const repair=await readFile(new URL('../supabase/migrations/004_safe_updates.sql',import.meta.url),'utf8');
async function database(){
 const d=new PGlite();
 await d.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('${owner}','owner@example.com',now(),'{"provider":"email"}');select set_config('request.jwt.claim.sub','${owner}',false);`);
 for(const file of ['001_core.sql','002_production_launch.sql','003_owner_access.sql'])await d.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
 await d.exec("update owner_config set email='owner@example.com' where id=true;select owner_start_shop(true)");return d;
}
const snap=async d=>(await d.query('select snapshot() as s')).rows[0].s;
const functions=async d=>(await d.query("select proname,prosrc,proacl::text as grants from pg_proc where pronamespace='public'::regnamespace and proname in ('post_opening_batch','update_settings','activate_production','restore_backup') order by proname")).rows;
const unfilteredUpdates=source=>[...source.matchAll(/\bupdate\s+(?:public\.)?\w+\s+set\b[^;]*;/gi)].filter(x=>!(/\bwhere\b/i.test(x[0])));
const opening=()=>({business_date:businessDate(),confirmed:true,wallets:[{account:'Cash',amount:10000},{account:'Bank',amount:5000}],handsets:[{imei:makeIMEI(4300),brand:'Samsung',model:'A07',storage:'64GB',cost:37000,stock_type:'BOX PACK'}],balances:[{party:'Customer fixture',direction:'RECEIVABLE',title:'Existing customer balance',amount:1000},{party:'Supplier fixture',direction:'PAYABLE',title:'Existing supplier balance',amount:2000}]});
const save=(d,p,id)=>d.query('select post_opening_batch($1,$2)',[JSON.stringify(p),id]);

test('repair removes all four unfiltered updates without changing grants or existing records',async()=>{
 const d=await database();try{
  const before=await functions(d),s=await snap(d);assert.equal(before.reduce((n,f)=>n+unfilteredUpdates(f.prosrc).length,0),4);
  await d.exec(repair);const after=await functions(d);
  assert.deepEqual(after.map(f=>[f.proname,f.grants]),before.map(f=>[f.proname,f.grants]));
  for(const f of after)assert.equal(unfilteredUpdates(f.prosrc).length,0,f.proname+' must use explicit row predicates');
  const current=await snap(d);assert.deepEqual(current.launch,s.launch);assert.deepEqual(current.events,s.events);
  await d.exec('set role anon');await assert.rejects(d.exec("select post_opening_batch('{}','66666666-6666-4666-8666-666666666666')"),/permission denied/);await d.exec('reset role');
 }finally{await d.close()}
});
test('late opening failure rolls back; exact pending UUID retries once after repair',async()=>{
 const d=await database();try{
  const p=opening(),id=crypto.randomUUID();
  // PGlite has no safeupdate extension. Inject its observed error at the same late
  // UPDATE boundary to verify rollback/recovery; the separate source check covers WHERE.
  await d.exec(`create function fixture_late_failure() returns trigger language plpgsql as $$begin raise exception 'UPDATE requires a WHERE clause';end$$;create trigger fixture_late_failure before update of opening_complete on launch_control for each row execute function fixture_late_failure();set role authenticated`);
  await assert.rejects(save(d,p,id),/UPDATE requires a WHERE clause/);
  let s=await snap(d);assert.equal(s.events.length,0);assert.equal(s.handsets.length,0);assert.equal(s.obligations.length,0);assert.equal(s.opening_runs.length,0);assert.equal(s.launch.opening_complete,false);
  await d.exec('reset role');await d.exec(repair);await d.exec('drop trigger fixture_late_failure on launch_control;drop function fixture_late_failure();set role authenticated');
  await save(d,p,id);await save(d,p,id);s=await snap(d);
  assert.equal(s.events.length,5);assert.equal(s.handsets.length,1);assert.equal(s.obligations.length,2);assert.equal(s.opening_runs.length,1);assert.equal(s.opening_runs[0].id,id);assert.equal(s.launch.opening_complete,true);
  const m=getMetrics(s);assert.equal(m.inventory,37000);assert.equal(m.receivable,1000);assert.equal(m.payable,2000);assert.equal(m.opening,10000);assert.equal(m.cashIn,0);assert.equal(m.cashOut,0);assert.equal(m.sales,0);assert.equal(m.net,0);assert.equal(sum(s.journal,j=>j.amount),0);
  await assert.rejects(save(d,{...p,wallets:[{account:'Cash',amount:999}]},id),/different values/);
  await assert.rejects(save(d,p,crypto.randomUUID()),/cannot overwrite/);
  await d.exec('reset role');await d.exec(repair);assert.equal((await snap(d)).events.length,5);
 }finally{await d.close()}
});
test('repaired settings and restore preserve business values, opening provenance and privacy',async()=>{
 const d=await database();let other;try{
  await d.exec(repair);await save(d,opening(),crypto.randomUUID());
  await d.exec('set role authenticated');await d.query('select update_settings($1)',[JSON.stringify({business_name:'PATNI MOBILE ZONE'})]);await d.exec('reset role');
  const source=await snap(d),backup=(await d.query('select service_backup() as b')).rows[0].b;
  other=await database();await other.exec(repair);await other.exec('set role authenticated');
  await other.query('select restore_backup($1)',[JSON.stringify(backup)]);
  const restored=await snap(other);assert.equal(restored.events.length,source.events.length);assert.equal(restored.opening_runs.length,1);assert.equal(restored.launch.opening_complete,true);assert.equal(restored.launch.trading_enabled,false);assert.equal(getMetrics(restored).inventory,37000);assert.equal(getMetrics(restored).closing,10000);
  assert.equal((await other.query("select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity")).rows[0].n,0);
  await assert.rejects(other.query('select restore_backup($1)',[JSON.stringify(backup)]),/empty database/);
 }finally{await d.close();if(other)await other.close()}
});
