import {readdir,writeFile} from 'node:fs/promises';
const files=(await readdir('dist/assets')).filter(x=>/\.(js|css)$/.test(x)).map(x=>'/assets/'+x);
const version='patni-'+(await import('node:crypto')).createHash('sha256').update(files.join()).digest('hex').slice(0,12);
await writeFile('dist/sw.js',`const CACHE=${JSON.stringify(version)},FILES=${JSON.stringify(['/','/icon.svg','/icon-192.png','/icon-512.png','/manifest.webmanifest',...files])};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
if(u.pathname.startsWith('/assets/')){e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));return}
e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||new Response('Internet is required. Transaction not saved.',{status:503}))));});`);
console.log('PWA shell prepared; no business records or authentication requests are cached.');
