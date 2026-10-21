import {readFile,writeFile} from 'node:fs/promises';
const body=s=>s.replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'');
const payment=await readFile('supabase/migrations/006_purchase_payments.sql','utf8');
const edit=await readFile('supabase/migrations/007_stock_edits.sql','utf8');
const corrections=await readFile('supabase/migrations/008_entry_corrections.sql','utf8');
const combined='-- PATNI MOBILE ZONE: combined stock editing and missed purchase payment update.\n-- Run the ENTIRE file after installed migrations 001-005. Safe if 006 is already present.\n-- Preserves real stock and financial history; no reset and no automatic payments.\nbegin;\n'+body(payment)+'\n'+body(edit)+'\n'+body(corrections)+'\ncommit;\n';
await writeFile('public/database-setup/stock-and-payments.sql.txt',combined);
await writeFile('public/database-setup/complete-business-update.sql.txt',combined);
await writeFile('public/database-setup/008_entry_corrections.sql.txt',corrections);
// Keep previously shared payment links current: they now install both features.
await writeFile('public/database-setup/006_purchase_payments.sql.txt',combined);
await writeFile('public/database-setup/007_stock_edits.sql.txt',edit);
console.log('Combined stock-edit/payment database update packaged; no live database changes executed.');
