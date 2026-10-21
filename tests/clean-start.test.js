import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {makeIMEI,getMetrics,sum} from '../src/engine.js';
const owner='77777777-7777-4777-8777-777777777777';
const resetId=(await readFile(new URL('../supabase/maintenance/clean-start-request-id.txt',import.meta.url),'utf8')).trim();
const script=await readFile(new URL('../public/maintenance/clean-start.sql.txt',import.meta.url),'utf8');
const helpers=await readFile(new URL('../supabase/maintenance/clean_start_helpers.sql',import.meta.url),'utf8');
async function database(){
 const d=new PGlite();
 await d.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('${owner}','owner@example.com',now(),'{"provider":"email"}');select set_config('request.jwt.claim.sub','${owner}',false);`);
 for(const file of ['001_core.sql','002_production_launch.sql','003_owner_access.sql','004_safe_updates.sql','005_ledger_epoch.sql'])await d.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
 await d.exec("update owner_config set email='owner@example.com' where id=true;select owner_start_shop(true)");return d;
}
const snap=async d=>(await d.query('select snapshot() as s')).rows[0].s;
const stock=n=>({kind:'stock',imei:makeIMEI(n),brand:'Samsung',model:'A07',storage:'64GB',cost:37000,stock_type:'BOX PACK'});
const post=(d,p)=>d.query('select post_event($1,$2)',[JSON.stringify({business_date:'2026-10-01',date_confirmed:true,...p}),crypto.randomUUID()]);
async function seed(d){
 await d.query('select post_opening_batch($1,$2)',[JSON.stringify({confirmed:true,business_date:'2026-10-01',wallets:[{account:'Cash',amount:10000}],handsets:[],balances:[]}),crypto.randomUUID()]);
 await post(d,stock(701));await post(d,{...stock(702),stock_type:'USED',party:'Supplier fixture',on_credit:true,payments:[{account:'Cash',amount:10000}]});
 await post(d,{kind:'sale',imei:makeIMEI(701),amount:40000,payments:[{account:'Cash',amount:40000}]});
 await post(d,{kind:'pending',imei:makeIMEI(702),party:'Shop fixture'});
 await post(d,{kind:'expense',title:'Rent fixture',amount:2000,payments:[{account:'Cash',amount:2000}]});
 await post(d,{kind:'balance',title:'Advance fixture',party:'Saim fixture',direction:'RECEIVABLE',amount:5000,move_money:true,payments:[{account:'Cash',amount:5000}]});
 await post(d,{kind:'item_purchase',title:'Cables fixture',quantity:2,unit_cost:100,amount:200});
 await d.exec("select close_day('2026-10-01',null);insert into tac_cache(tac,brand,model,provider) values('35678901','Samsung','A07','fixture');insert into lookup_requests(id,tac,status) values(gen_random_uuid(),'35678901','SUCCESS');");
}
const reset= d=>d.query('select patni_admin.clean_start_after_testing($1,$2) as r',[resetId,'RESET TEST ENTRIES TO ZERO']);
test('complete clean-start SQL backs up and zeros linked records; archive restores in an empty test project',async()=>{
 const d=await database();let restored;try{
  await seed(d);const before=await snap(d),metrics=getMetrics(before);
  await d.exec(script);const after=await snap(d);
  for(const key of ['events','handsets','obligations','movements','journal','closings'])assert.equal(after[key].length,0,key);
  assert.equal(after.opening_runs.length,1);assert.equal(after.opening_runs[0].id,resetId);
  assert.equal(after.launch.trading_enabled,true);assert.equal(after.launch.opening_complete,true);assert.ok(after.launch.ledger_epoch);
  for(const key of ['inventory','receivable','payable','sales','net','closing','cashIn','cashOut','opening'])assert.equal(getMetrics(after)[key],0,key);
  assert.equal(after.settings.email,before.settings.email);assert.deepEqual(after.tac_cache,before.tac_cache);assert.deepEqual(after.launch_checks,before.launch_checks);
  assert.equal((await d.query('select count(*)::int as n from lookup_requests')).rows[0].n,1);
  const row=(await d.query('select * from patni_admin.clean_start_backups')).rows[0];assert.equal(row.row_counts.events,before.events.length);assert.equal(row.backup.tables.handsets.length,2);assert.deepEqual(row.backup.tables.movements,before.movements);
  assert.equal((await d.query("select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','patni_admin') and c.relkind='r' and not c.relrowsecurity")).rows[0].n,0);
  restored=await database();await restored.query('select restore_backup($1)',[JSON.stringify(row.backup.business_backup)]);
  const s=await snap(restored);assert.equal(s.events.length,before.events.length);assert.deepEqual(getMetrics(s),metrics);assert.equal(sum(s.journal,j=>j.amount),0);
 }finally{await d.close();if(restored)await restored.close()}
});
test('private reset denies browser roles; old test retries rejected; same reset file preserves later real stock',async()=>{
 const d=await database();try{
  await seed(d);await d.exec(script);const epoch=(await snap(d)).launch.ledger_epoch;
  for(const role of ['anon','authenticated']){
   await d.exec('set role '+role);
   await assert.rejects(d.query('select * from patni_admin.clean_start_backups'),/permission denied/);
   await assert.rejects(reset(d),/permission denied/);await d.exec('reset role');
  }
  await d.exec('set role authenticated');
  await assert.rejects(post(d,stock(800)),/shop was reset/);
  await assert.rejects(post(d,{...stock(800),ledger_epoch:crypto.randomUUID()}),/shop was reset/);
  await post(d,{...stock(800),ledger_epoch:epoch});
  await d.exec('reset role');await d.exec(script);const after=await snap(d);
  assert.equal(after.handsets.length,1);assert.equal(after.handsets[0].imei,makeIMEI(800));assert.equal(after.launch.ledger_epoch,epoch);
  assert.equal((await reset(d)).rows[0].r.already_completed,true);
  assert.equal((await d.query('select count(*)::int as n from patni_admin.clean_start_backups')).rows[0].n,1);
 }finally{await d.close()}
});
test('a cleanup failure atomically rolls back both deletion and backup; retry then succeeds',async()=>{
 const d=await database();try{
  await seed(d);const before=await snap(d);await d.exec(helpers);
  await d.exec("create function fixture_delete_failure() returns trigger language plpgsql as $$begin raise exception 'Fixture cleanup failure';end$$;create trigger fixture_delete_failure before delete on journal for each row execute function fixture_delete_failure()");
  await assert.rejects(d.exec(script),/Fixture cleanup failure/);await d.exec('rollback');
  const after=await snap(d);assert.deepEqual(after.events,before.events);assert.deepEqual(after.handsets,before.handsets);assert.deepEqual(after.movements,before.movements);assert.equal(after.launch.ledger_epoch,null);
  assert.equal((await d.query('select count(*)::int as n from patni_admin.clean_start_backups')).rows[0].n,0);
  await d.exec('drop trigger fixture_delete_failure on journal');await d.exec(script);assert.equal((await snap(d)).events.length,0);
 }finally{await d.close()}
});
