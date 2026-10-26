import React from 'react';
import {entrySource} from './EntryCorrection';
export function ReportEntryActions({state,row,demo,loading,onEdit,onRemove,onHistory}){
 const source=entrySource(state,row),stock=['stock','opening_stock'].includes(source?.kind);
 const protectedEntry=!source||source.reversed_by||['reverse','amend','remove','restock','stock_edit','imei_correction'].includes(source.kind);
 const unavailable=demo||loading||protectedEntry;
 return <><button className="table-action" disabled={unavailable||(stock&&!['AVAILABLE','PENDING','SOLD'].includes(state.handsets.find(h=>h.acquired_event===source?.id)?.status))} title={protectedEntry?'Historical/corrected entry: use the active entry or History':'Edit this entry and its linked accounts'} onClick={e=>{e.stopPropagation();onEdit()}}>{stock?'Edit piece':'Edit'}</button><button className="table-action danger" disabled={unavailable} title="Cancel the entry with a linked audit correction" onClick={e=>{e.stopPropagation();onRemove()}}>Delete</button><button className="table-action" onClick={e=>{e.stopPropagation();onHistory()}}>History</button></>;
}
