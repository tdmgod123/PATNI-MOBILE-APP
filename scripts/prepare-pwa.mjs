import {readdir,writeFile} from 'node:fs/promises';
const out=process.argv[2]||'dist';
const files=(await readdir(out+'/assets')).filter(x=>/\.(js|css)$/.test(x)).map(x=>'/assets/'+x);
const version='patni-'+(await import('node:crypto')).createHash('sha256').update(files.join()).digest('hex').slice(0,12);
await writeFile(out+'/sw.js',`const CACHE=${JSON.stringify(version)},FILES=${JSON.stringify(['/','/icon.svg','/icon-192.png','/icon-512.png','/manifest.webmanifest',...files])};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
if(u.pathname.startsWith('/assets/')){e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreVary:true})).then(r=>r||fetch(e.request)));return}
if(e.request.mode==='navigate'){e.respondWith((async()=>{const local=await caches.match('/');if(local){e.waitUntil(fetch(e.request).then(r=>{if(r.ok)return caches.open(CACHE).then(c=>c.put('/',r))}).catch(()=>{}));return local}return fetch(e.request)})());return}\ne.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});`);
console.log('PWA shell prepared; offline shell ready; business snapshots/outbox use owner-scoped IndexedDB, not service-worker API caching.');
