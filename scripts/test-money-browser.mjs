// Local HTTP fixtures only. No remote business database is used.
import {spawn} from 'node:child_process';
const env={...process.env,VITE_REVIEW_ONLY:'false',VITE_SUPABASE_URL:'https://staging-fixture.supabase.co',VITE_SUPABASE_ANON_KEY:'sb_publishable_fixture_only',MONEY_FIXTURE_PORT:'4187',MONEY_FIXTURE_URL:'http://127.0.0.1:4187',QA_URL:'http://127.0.0.1:4188/'};
const children=new Set();
function launch(command,args,override={}){const p=spawn(command,args,{env:{...env,...override},stdio:'inherit'});children.add(p);p.on('exit',()=>children.delete(p));return p;}
async function ready(url){for(let i=0;i<100;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,200));}throw Error('Local test server did not start: '+url);}
async function stop(p){if(p.exitCode!==null)return;await new Promise(resolve=>{p.once('exit',resolve);p.kill('SIGTERM');});}
try{
 const vite=launch('node',['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4188','--strictPort']);await ready(env.QA_URL);
 for(const file of ['tests/money-ui-browser.py','tests/outstanding-ui-browser.py','tests/partial-sale-ui-browser.py','tests/clean-start-ui-browser.py']){
  const fixture=launch('node',['tests/money-fixture.mjs']);await ready(env.MONEY_FIXTURE_URL+'/fixture/info');
  const test=launch('python',[file]);const code=await new Promise((resolve,reject)=>{test.once('error',reject);test.once('exit',resolve);});await stop(fixture);if(code!==0)throw Error(file+' exited '+code);
 }
 await stop(vite);
 const review=launch('node',['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4188','--strictPort'],{VITE_REVIEW_ONLY:'true'});await ready(env.QA_URL);
 const check=launch('python',['tests/clean-start-ui-browser.py'],{EXPECT_REVIEW_ONLY:'1'});const code=await new Promise((resolve,reject)=>{check.once('error',reject);check.once('exit',resolve);});if(code!==0)throw Error('Read-only preview test failed');await stop(review);
}catch(e){console.error(e.message);process.exitCode=1;}finally{for(const p of children)p.kill('SIGTERM');}
