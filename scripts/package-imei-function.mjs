import {readFile,writeFile,mkdir} from 'node:fs/promises';
const entry=new URL('../supabase/functions/tac-lookup/index.ts',import.meta.url);
let source=await readFile(entry,'utf8');
for(const file of ['imei-provider.js','lookup-http.js']){
  const text=await readFile(new URL('../supabase/functions/_shared/'+file,import.meta.url),'utf8');
  const pattern=new RegExp("import \\{[^}]+\\} from '../_shared/"+file.replaceAll('.','\\.')+"';");
  if(!pattern.test(source))throw Error('Shared import not found: '+file);
  source=source.replace(pattern,text);
}
if(/from ['"]\.\.?\//.test(source))throw Error('The dashboard copy must have no relative imports.');
const output=new URL('../public/function-setup/',import.meta.url);await mkdir(output,{recursive:true});
const complete='// Generated single-file Dashboard deployment. No credentials are embedded.\n'+source;
await writeFile(new URL('tac-lookup.ts.txt',output),complete);
const escaped=complete.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
await writeFile(new URL('index.html',output),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PATNI MOBILE ZONE — lookup function</title><style>body{font:18px/1.6 system-ui;background:#101c30;color:#e8effa;max-width:1050px;padding:28px 20px;margin:auto}a{color:#8ac7ff}pre{padding:20px;background:#091422;overflow:auto;max-height:65vh;font:15px/1.6 monospace}button{font:inherit;padding:12px 20px;border:0;border-radius:8px;cursor:pointer;background:#cbe4ff;color:#10243d}</style><h1>PATNI MOBILE ZONE</h1><h2>Complete IMEI lookup function</h2><p>Supabase → Edge Functions → Deploy via Editor. Name the function <strong>tac-lookup</strong>, replace its index.ts with the complete code below and deploy. This is TypeScript, not SQL. No provider key is included.</p><p><a href="/IMEI-SETUP.md">Deployment and provider setup instructions</a> · <a href="tac-lookup.ts.txt">Open complete code as text</a></p><button id="copy">Copy complete function code</button><p id="message" role="status"></p><pre id="code">${escaped}</pre><script>document.getElementById('copy').onclick=async()=>{try{await navigator.clipboard.writeText(document.getElementById('code').textContent);document.getElementById('message').textContent='Complete function copied. Paste it into the Supabase Edge Function editor.'}catch{document.getElementById('message').textContent='Open the text link and copy all the code manually.'}}</script></html>`);
console.log('Prepared single-file tac-lookup for the Supabase Dashboard; server-only credentials stay in Edge Function secrets.');
