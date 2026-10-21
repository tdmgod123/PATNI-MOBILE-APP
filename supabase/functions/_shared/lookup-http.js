export const DEFAULT_LOOKUP_ORIGIN='https://patni-mobile-zone.digiguider.chatgpt.site';
export function lookupOrigin(value=DEFAULT_LOOKUP_ORIGIN){
  try{const u=new URL(value||DEFAULT_LOOKUP_ORIGIN);return u.protocol==='https:'&&!u.username&&!u.password?u.origin:''}catch{return ''}
}
export function lookupCors(sdkHeaders,origin){
  return {...sdkHeaders,'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS',Vary:'Origin'};
}
