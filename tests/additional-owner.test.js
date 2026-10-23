import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
test('two explicitly allowed confirmed emails share one shop; other/unverified users cannot read or self-authorize',async()=>{
 const d=new PGlite();try{
 await d.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('11111111-1111-4111-8111-111111111111','memonboy700@gmail.com',now(),'{"provider":"email"}'),('22222222-2222-4222-8222-222222222222','mobilepatni88@gmail.com',now(),'{"provider":"email"}'),('33333333-3333-4333-8333-333333333333','other@example.com',now(),'{"provider":"email"}');`);
 for(const f of ['001_core.sql','002_production_launch.sql','003_owner_access.sql'])await d.exec(await readFile('supabase/migrations/'+f,'utf8'));
 await d.exec("update owner_config set email='memonboy700@gmail.com',owner_id='11111111-1111-4111-8111-111111111111' where id=true");
 const sql=await readFile('public/database-setup/add-second-email.sql.txt','utf8');await d.exec(sql);await d.exec(sql);
 assert.deepEqual((await d.query('select additional_owner_emails from owner_config')).rows[0].additional_owner_emails,['mobilepatni88@gmail.com']);
 await d.exec('set role authenticated');
 for(const uid of ['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222']){
 await d.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);assert.equal((await d.query('select is_owner() as allowed')).rows[0].allowed,true);assert.equal((await d.query('select snapshot() as s')).rows[0].s.settings.email,'memonboy700@gmail.com');
 await assert.rejects(d.exec("update owner_config set additional_owner_emails=array['other@example.com'] where id=true"),/permission denied/);
 }
 await d.exec("select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false)");assert.equal((await d.query('select count(*)::int as n from owner_config')).rows[0].n,0);await assert.rejects(d.query('select snapshot()'),/owner/);
 await d.exec("reset role;update auth.users set email_confirmed_at=null where email='mobilepatni88@gmail.com';set role authenticated;select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false)");await assert.rejects(d.query('select snapshot()'),/owner/);
 }finally{await d.close()}
});
