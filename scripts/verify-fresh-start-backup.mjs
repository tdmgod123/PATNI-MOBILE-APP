// Verify a PRIVATE archive in temporary in-memory PostgreSQL. Never connects to Supabase.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
export async function verifyFreshStartBackup(input){
 let exported=input;if(Array.isArray(exported)&&exported.length===1)exported=exported[0];if(exported?.backup_export)exported=exported.backup_export;
 if(!exported?.backup_id||!exported.archive_sha256||exported.archive?.version!==2||!exported.archive.tables)throw Error('Use the private export_fresh_start_backup JSON for this plan. A normal app export is not a full reset archive.');
 const db=new PGlite();try{
  await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select null::uuid$$;");
  for(const file of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../supabase/maintenance/clean_start_helpers.sql',import.meta.url),'utf8'));
  const actual=(await db.query('select patni_admin.digest($1::jsonb) as checksum',[JSON.stringify(exported.archive)])).rows[0].checksum;
  if(actual!==exported.archive_sha256)throw Error('Archive checksum mismatch. Nothing was restored or verified.');
  await db.query('select patni_admin.restore_business_rows($1::jsonb)',[JSON.stringify(exported.archive.tables)]);
  const names=(await db.query('select patni_admin.business_tables() as names')).rows[0].names;
  const restored=(await db.query('select patni_admin.collect_rows($1::text[]) as tables',[names])).rows[0].tables;
  const source=Object.fromEntries(names.map(name=>[name,exported.archive.tables[name]]));
  const checks=(await db.query('select patni_admin.digest($1::jsonb)=patni_admin.digest($2::jsonb) as matches',[JSON.stringify(restored),JSON.stringify(source)])).rows[0];
  if(!checks.matches)throw Error('Restored rows do not exactly match the archive. Reset is not verified.');
  const counts=Object.fromEntries(names.map(name=>[name,restored[name].length]));
  for(const name of names)if(counts[name]!==exported.row_counts?.[name])throw Error('Archive row-count mismatch: '+name);
  return {backup_id:exported.backup_id,archive_sha256:actual,restore_verified:true,restored_row_counts:counts,verified_at:new Date().toISOString(),verification:'Exact business-row restoration and FK validation in temporary in-memory PostgreSQL; no remote database used'};
 }finally{await db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(!process.argv[2]||!process.argv[3])throw Error('Usage: node scripts/verify-fresh-start-backup.mjs PRIVATE-ARCHIVE.json PRIVATE-RECEIPT.json');if(resolve(process.argv[2])===resolve(process.argv[3]))throw Error('Receipt must use a different file from the original archive.');const receipt=await verifyFreshStartBackup(JSON.parse(await readFile(process.argv[2],'utf8')));await writeFile(process.argv[3],JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});console.log('Backup checksum and exact restore verified. Receipt saved; no live records changed.');}
 catch(error){console.error(error.message);process.exitCode=1;}
}
