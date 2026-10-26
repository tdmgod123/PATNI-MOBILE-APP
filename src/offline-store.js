// Durable device outbox/cache. Confirmed PostgreSQL records remain authoritative.
export function deviceScope(project,userId){if(!project||!userId)throw Error('Sign in online before using offline entry');return project+'|'+userId;}
function open(){return new Promise((resolve,reject)=>{const q=indexedDB.open('patni-unconfirmed',1);q.onupgradeneeded=()=>q.result.createObjectStore('drafts');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
export async function deviceRecord(key,change){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('drafts',change?'readwrite':'readonly'),store=tx.objectStore('drafts');let value,failure;const q=store.get(key);q.onsuccess=()=>{try{value=q.result;if(change){value=change(value);if(value===undefined)store.delete(key);else store.put(value,key);}}catch(e){failure=e;tx.abort();}};tx.oncomplete=()=>{db.close();resolve(value)};tx.onabort=tx.onerror=()=>{db.close();reject(failure||tx.error||Error('Device storage failed'));};});}
export const readOutbox=scope=>deviceRecord('outbox:'+scope).then(x=>x||[]);
export const changeOutbox=(scope,fn)=>deviceRecord('outbox:'+scope,x=>fn(x||[]));
export const cacheSnapshot=(scope,s)=>deviceRecord('snapshot:'+scope,()=>({at:new Date().toISOString(),snapshot:{...s,tac_cache:[]}}));
export const cachedSnapshot=scope=>deviceRecord('snapshot:'+scope);
export const clearSnapshot=scope=>deviceRecord('snapshot:'+scope,()=>undefined);
export async function retainDeviceStorage(){try{return await navigator.storage?.persist?.()}catch{return false}}
// A confirmed new ledger retires old queued requests in one device transaction.
// Keep a local archive for inspection, but never submit them into the fresh book.
export async function retireOutbox(scope,epoch){
 if(!scope||!epoch)return [];
 const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite'),store=tx.objectStore('drafts');let active=[];const q=store.get('outbox:'+scope);
 q.onsuccess=()=>{const rows=q.result||[],retired=rows.filter(row=>row.payload?.ledger_epoch!==epoch);active=rows.filter(row=>row.payload?.ledger_epoch===epoch);
  if(retired.length){const archive=store.get('retired-outbox:'+scope);archive.onsuccess=()=>{const history=archive.result||[],ids=new Set(history.map(row=>row.id));store.put([...history,...retired.filter(row=>!ids.has(row.id)).map(row=>({...row,status:'retired',retired_at:new Date().toISOString(),retired_for_epoch:epoch}))],'retired-outbox:'+scope);};}
  store.put(active,'outbox:'+scope);
 };
 tx.oncomplete=()=>{db.close();resolve(active)};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error('Could not retire old device requests'));};
 });
}
