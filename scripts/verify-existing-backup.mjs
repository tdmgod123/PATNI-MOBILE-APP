// Test a normal app backup BEFORE migration in temporary memory, never on Supabase.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';import {getMetrics} from '../src/engine.js';
export async function verifyExistingBackup(backup){
 if(backup?.version!==1||!Array.isArray(backup.events)||!Array.isArray(backup.opening_runs))throw Error('Use the complete version 1 app Export all data JSON.');
 if(new Set(backup.events.map(e=>e.id)).size!==backup.events.length)throw Error('Duplicate event IDs in backup.');
 const db=new PGlite();try{
  await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select '99999999-9999-4999-8999-999999999999'::uuid$$;insert into auth.users values('99999999-9999-4999-8999-999999999999','backup-verifier@example.com',now(),'{\"provider\":\"email\"}');");
  for(const file of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  await db.exec("update owner_config set email='backup-verifier@example.com' where id=true");
  await db.query('select restore_backup($1)',[JSON.stringify(backup)]);
  const restored=(await db.query('select snapshot() as s')).rows[0].s;
  const actual=new Map(restored.events.map(e=>[e.id,e]));
  if(actual.size!==backup.events.length)throw Error('Restored event count does not match source backup.');
  for(const e of backup.events){const r=actual.get(e.id);if(!r||r.kind!==e.kind||r.business_date!==e.business_date||r.reversed_by!==e.reversed_by||Date.parse(r.occurred_at)!==Date.parse(e.occurred_at))throw Error('Restored event identity mismatch.');const check=(await db.query('select $1::jsonb=$2::jsonb as matches',[JSON.stringify(r.payload),JSON.stringify(e.payload)])).rows[0];if(!check.matches)throw Error('Restored event payload mismatch.');}
  const unbalanced=(await db.query('select event_id from journal group by event_id having sum(amount)<>0')).rows;if(unbalanced.length)throw Error('Restored journal is unbalanced.');
  return {replay_verified:true,events:actual.size,backup_sha256:createHash('sha256').update(JSON.stringify(backup)).digest('hex'),metrics:getMetrics(restored),verified_at:new Date().toISOString(),limitation:'Compares backup replay only. Compare these metrics with the current live report; live backup completeness and current records are not remotely verified.'};
 }finally{await db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{if(!process.argv[2]||!process.argv[3])throw Error('Usage: node scripts/verify-existing-backup.mjs PRIVATE-APP-BACKUP.json PRIVATE-RECEIPT.json');if(resolve(process.argv[2])===resolve(process.argv[3]))throw Error('Receipt must use a different path.');const receipt=await verifyExistingBackup(JSON.parse(await readFile(process.argv[2],'utf8')));await writeFile(process.argv[3],JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});console.log('App backup replay verified in temporary memory. No live records changed.');}catch(e){console.error(e.message);process.exitCode=1;}}
