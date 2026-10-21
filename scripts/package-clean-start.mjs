// Produce a complete, explicit ADMIN maintenance script; never run during app startup.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const resetId=(await readFile('supabase/maintenance/clean-start-request-id.txt','utf8')).trim();
const body=s=>s.replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'');
const repair=body(await readFile('supabase/migrations/004_safe_updates.sql','utf8'));
const epoch=body(await readFile('supabase/migrations/005_ledger_epoch.sql','utf8'));
const helpers=await readFile('supabase/maintenance/clean_start_helpers.sql','utf8');
const text=`-- PATNI MOBILE ZONE: OWNER-REQUESTED CLEAN START AFTER TESTING
-- DESTRUCTIVE: resets ALL existing business entries and opening money/stock/debts.
-- Use ONLY after confirming the current entries are test data, before real trading.
-- Close all app tabs on all devices; first download Backup & Restore > Export all data.
-- Run the ENTIRE file in Supabase SQL Editor as project administrator (postgres).
-- The transaction saves a private pre-reset archive BEFORE deleting records.
-- Owner login, RLS, schema, settings, TAC mappings and API usage history are preserved.
-- This fixed request ID makes rerunning THIS SAME file a no-op for business entries.
-- Do not edit its UUID to run another reset after adding genuine stock.
begin;
${repair}
${epoch}
${helpers}
select patni_admin.clean_start_after_testing('${resetId}'::uuid,'RESET TEST ENTRIES TO ZERO') as clean_start_receipt;
-- Current counts (on a retry they may contain genuine entries, which are preserved).
select (select count(*) from public.events) as business_transactions,
 (select count(*) from public.handsets) as handsets,
 (select count(*) from public.obligations) as balances,
 (select count(*) from public.movements) as money_movements,
 (select count(*) from public.journal) as journal_rows,
 (select count(*) from public.resale_items) as accessory_purchases,
 (select count(*) from public.daily_closings) as daily_closings,
 (select count(*) from patni_admin.clean_start_backups where id='${resetId}'::uuid) as private_backups,
 (select opening_complete and trading_enabled from public.launch_control where id=true) as shop_entry_enabled;
commit;
-- To inspect/download the pre-reset archive privately in SQL Editor:
-- select backup->'business_backup' as business_backup from patni_admin.clean_start_backups where id='${resetId}'::uuid;
-- Restore that JSON ONLY into a separate empty project to inspect old test data.
`;
await mkdir('public/maintenance',{recursive:true});
await writeFile('public/maintenance/clean-start.sql.txt',text);
console.log('Complete administrator SQL prepared; no database operation was executed.');
