import {readFile,writeFile} from 'node:fs/promises';
const body=s=>s.replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'');
const payment=await readFile('supabase/migrations/006_purchase_payments.sql','utf8');
const edit=await readFile('supabase/migrations/007_stock_edits.sql','utf8');
const corrections=await readFile('supabase/migrations/008_entry_corrections.sql','utf8');
const ownerAccess=await readFile('supabase/migrations/009_additional_owner_emails.sql','utf8');
const advances=await readFile('supabase/migrations/010_supplier_advances.sql','utf8');
const money=await readFile('supabase/migrations/011_money_entry.sql','utf8');
const outstanding=await readFile('supabase/migrations/012_outstanding_corrections.sql','utf8');
const combined='-- PATNI MOBILE ZONE: complete non-destructive update through 012, including supplier advances.\n-- Run the ENTIRE file after installed migrations 001-005. Safe if 006 is already present.\n-- Preserves real stock and financial history; no reset and no automatic payments.\nbegin;\n'+body(payment)+'\n'+body(edit)+'\n'+body(corrections)+'\n'+body(ownerAccess)+'\n'+body(advances)+'\n'+body(money)+'\n'+body(outstanding)+'\ncommit;\n';
await writeFile('public/database-setup/stock-and-payments.sql.txt',combined);
await writeFile('public/database-setup/complete-business-update.sql.txt',combined);
await writeFile('public/database-setup/008_entry_corrections.sql.txt',corrections);
await writeFile('public/database-setup/010_supplier_advances.sql.txt',advances);
// Keep previously shared payment links current: they now install both features.
await writeFile('public/database-setup/006_purchase_payments.sql.txt',combined);
await writeFile('public/database-setup/007_stock_edits.sql.txt',edit);
console.log('Combined stock-edit/payment database update packaged; no live database changes executed.');
// One current installer for an existing shop, with explicit before/after counts.
const safeRepair=await readFile('supabase/migrations/004_safe_updates.sql','utf8');
const epochs=await readFile('supabase/migrations/005_ledger_epoch.sql','utf8');
const receipt=stage=>`select '${stage}' as stage,(select count(*) from public.handsets) as stock_records,(select count(*) from public.events) as business_events,(select count(*) from public.movements) as money_movements;\n`;
const installer='-- PATNI MOBILE ZONE: NON-DESTRUCTIVE UPDATE THROUGH 012.\n-- First export a private business backup and pause entries. Existing 001-003 required.\n-- Preserves existing stock, sales, payments, balances, owner emails and RLS. NO RESET.\n-- Run the ENTIRE file as administrator in the SAME Supabase project SQL Editor.\nbegin;\nselect pg_advisory_xact_lock(739241);\n'+receipt('BEFORE')+body(safeRepair)+'\n'+body(epochs)+'\n'+body(combined)+'\n'+receipt('AFTER')+'select supplier_advances_available from public.launch_control where id=true;\ncommit;\n';
await writeFile('public/database-setup/stock-advance-update.sql.txt',installer);

await writeFile('public/database-setup/011_money_entry.sql.txt',money);
await writeFile('public/database-setup/012_outstanding_corrections.sql.txt',outstanding);
