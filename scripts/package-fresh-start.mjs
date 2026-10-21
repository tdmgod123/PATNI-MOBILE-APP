import {readFile,writeFile} from 'node:fs/promises';
const id=(await readFile('supabase/maintenance/fresh-start-request-id.txt','utf8')).trim();
const helpers=await readFile('supabase/maintenance/clean_start_helpers.sql','utf8');
const script=`-- PATNI MOBILE ZONE: OWNER AUTHORIZED RESET OF ALL BUSINESS DATA, INCLUDING REAL ENTRIES.
-- FIRST download Backup & Restore > Export all data. Close app tabs on all devices.
-- Run as project administrator in the SAME Supabase project's SQL Editor.
-- Owner confirmed: after backup, reset every inventory item, sale, payment, debt and opening balance.
-- A private database archive is saved atomically before deleting entries.
-- Schema, owner login, RLS, settings, TAC cache and API quota history are retained.
-- This fixed request ID makes retrying this same file a no-op for new business entries.
-- Applying the normal business update does NOT run this reset.
begin;
${helpers}
select patni_admin.clean_start_after_testing('${id}'::uuid,'RESET TEST ENTRIES TO ZERO') as reset_receipt;
update patni_admin.clean_start_backups set reason='Owner explicitly authorized ALL real and test business entries reset after backup, 21 October 2026' where id='${id}'::uuid;
select (select count(*) from public.handsets) as stock,
 (select count(*) from public.events) as business_events,
 (select count(*) from public.movements) as wallet_entries,
 (select count(*) from public.obligations) as balances,
 (select coalesce(sum(amount),0) from public.movements where account='Cash') as cash_balance,
 (select count(*) from patni_admin.clean_start_backups where id='${id}'::uuid) as private_archive;
commit;
-- Download/inspect the archived business JSON privately if required:
-- select backup->'business_backup' from patni_admin.clean_start_backups where id='${id}'::uuid;
-- Restore only into an empty SEPARATE project for recovery testing; do not overwrite newer records.
`;
await writeFile('public/maintenance/fresh-start-all.sql.txt',script);
const body=s=>s.replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'');
const update=await readFile('public/database-setup/complete-business-update.sql.txt','utf8');
await writeFile('public/maintenance/final-fresh-start.sql.txt','-- OWNER AUTHORIZED: COMPLETE UPDATE + PRIVATE BACKUP + ZERO ALL REAL/TEST ENTRIES.\n-- First download your real business JSON backup. Run the ENTIRE script as administrator.\nbegin;\n'+body(update)+'\n'+body(script)+'\ncommit;\n');
console.log('Owner-authorized fresh-start SQL packaged. No live data was reset.');
