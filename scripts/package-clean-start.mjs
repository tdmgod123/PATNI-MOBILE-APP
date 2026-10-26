// Build only an administrator helper installer. Never embed an executable reset.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const helpers=await readFile('supabase/maintenance/clean_start_helpers.sql','utf8');
const text='-- PATNI: SAFE FRESH START HELPER INSTALLER ONLY. SAME EXISTING PROJECT.\n-- This file does NOT reset, restore, migrate or seed business records.\n-- Current owner approval to reset has NOT been given.\n-- Read /SAME-PROJECT-FRESH-START-ROMAN-URDU.md first.\nbegin;\n'+helpers+'\ncommit;\n';
await mkdir('public/maintenance',{recursive:true});await writeFile('public/maintenance/clean-start.sql.txt',text);
console.log('Guarded helper installer packaged. No reset or approval is embedded.');
