export function userError(error){
 const code=String(error?.code||''),message=String(error?.message||'');
 if(code==='23505')return 'Duplicate record — this entry may already be saved. Refresh and check before retrying.';
 if(code==='23514'||code==='22P02'||code==='22003')return 'Check the amount, name and selected record. Nothing was saved.';
 if(code==='P0002')return 'The linked record is no longer available. Refresh and choose it again.';
 if(code==='42501'||/jwt expired|invalid jwt/i.test(message))return 'Sign in again with the shop owner account before continuing.';
 if(['42703','42883','PGRST202','PGRST204'].includes(code))return 'The shop database needs the latest update. Ask the owner to install it before retrying.';
 if(/^23/.test(code))return 'This entry is linked to other records. Review its History before changing or deleting it.';
 if(/network|failed to fetch|fetch failed/i.test(message))return 'Connection unavailable. Keep the same pending entry and retry when connected.';
 return message||'Could not complete this action. Refresh the records and retry the same entry.';
}
