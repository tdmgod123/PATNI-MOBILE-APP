export function lookupError(error){
  const status=error?.context?.status||error?.status;
  if(status===404)return 'IMEI lookup backend is not deployed. Create the Supabase Edge Function named tac-lookup. You can enter brand/model manually.';
  if(status===401||status===403)return 'The lookup server could not authorize this owner session. Sign in again and check the function configuration. Manual entry remains available.';
  if(status===503)return 'The lookup backend is unavailable or needs configuration. Enter brand/model manually and check the lookup setup guide.';
  if(error?.name==='FunctionsFetchError'||/failed to (send|fetch)|network/i.test(error?.message||''))return 'Cannot reach the IMEI lookup backend. It may be missing, or a connection/CORS error is blocking it. Manual brand/model entry remains available; see Lookup setup.';
  return 'Lookup unavailable. Manual entry remains available. '+(error?.message||'Check the lookup server connection.');
}
