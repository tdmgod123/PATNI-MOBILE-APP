import {userError} from './user-errors';
import { createClient } from '@supabase/supabase-js';
import {safePublicKey,safeSupabaseUrl} from './public-config';
import {transactionPartyError} from './transaction-validation';
const publicKey=import.meta.env.VITE_SUPABASE_ANON_KEY||'';
export const configured=!!(safeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL)&&safePublicKey(publicKey));
export const supabase = configured ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: {
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true
  }
}) : null;
export const projectKey = safeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL) ? new URL(import.meta.env.VITE_SUPABASE_URL).hostname : "unconfigured";
export function rememberedSession(){try{const token=JSON.parse(localStorage.getItem("sb-"+projectKey.split(".")[0]+"-auth-token")||"null");return token?.user?.id&&token?.access_token?token:null}catch{return null}}
export const reviewOnly=import.meta.env.VITE_REVIEW_ONLY==='true';
export async function rpc(name, args = {}, {timeoutMs=15000} = {}) {
  if(reviewOnly&&!['snapshot','is_owner'].includes(name))throw Object.assign(Error('Read-only review: live records are unchanged. Owner approval and database checks are required before testing writes.'),{code:'READ_ONLY'});
  if (!supabase) throw Error('The cloud database has not been configured. Transaction not saved.');
  const controller=new AbortController();let timer;
  // Bound slow requests even while the SDK is waiting for an auth token refresh.
  // A timeout is an UNKNOWN commit, never proof that the server rolled back.
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Object.assign(Error('Connection timed out. Confirmation is pending; retry the SAME transaction ID.'),{code:'TIMEOUT'}));},timeoutMs)});
  let result;try{result=await Promise.race([Promise.resolve(supabase.rpc(name,args).abortSignal(controller.signal)),timeout])}finally{clearTimeout(timer)}
  const {data,error}=result;
  if (error) {
    const message = /obligations_party_check/.test(error.message || '')
      ? transactionPartyError(args.p) || 'Enter the party name for the unpaid balance. This transaction was not saved.'
      : userError(error);
    throw Object.assign(Error(message),{code:error.code});
  }
  return data;
}
// IndexedDB retains only an unconfirmed form/request, never the authoritative ledger.
function drafts() {
  return new Promise((resolve, reject) => {
    const q = indexedDB.open('patni-unconfirmed', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('drafts');
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}
export async function draft(action, value, key = 'current') {
  const db = await drafts();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('drafts', action === 'get' ? 'readonly' : 'readwrite'),
      store = tx.objectStore('drafts');
    let result, failure;
    const run = () => {
      const q = action === 'get' ? store.get(key) : action === 'delete' ? store.delete(key) : store.put(value, key);
      q.onsuccess = () => { result = q.result; };
    };
    if (action === 'put' && ['current','opening'].includes(key)) {
      const marker = store.get('ledger-epoch');
      marker.onsuccess = () => {
        if (marker.result && marker.result !== value?.ledger_epoch) {
          failure = Error('The shop was reset. Reload and start a new entry.');
          tx.abort();
        } else run();
      };
    } else run();
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onabort = tx.onerror = () => { db.close(); reject(failure || tx.error); };
  });
}
// A new cloud ledger invalidates only old test drafts, never the owner session.
export async function syncBookEpoch(epoch) {
  if (!epoch) return false;
  const db = await drafts();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('drafts','readwrite'), store = tx.objectStore('drafts');
    let changed = false;
    const q = store.get('ledger-epoch');
    q.onsuccess = () => {
      changed = q.result !== epoch;
      if (changed) {
        store.delete('current'); store.delete('opening'); store.put(epoch,'ledger-epoch');
      }
    };
    tx.oncomplete = () => { db.close(); resolve(changed); };
    tx.onabort = tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
