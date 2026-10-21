// Local-only browser QA backend: real PGlite SQL with fictional owner and phones.
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {makeIMEI,businessDate} from '../src/engine.js';
import {editTarget} from '../src/stock-edits.js';
const db=new PGlite(),owner='19191919-1919-4919-8919-191919191919',requests=[];
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('${owner}','owner@example.com',now(),'{"provider":"email"}');select set_config('request.jwt.claim.sub','${owner}',false);`);
for(const f of ['001_core.sql','002_production_launch.sql','003_owner_access.sql','004_safe_updates.sql','005_ledger_epoch.sql'])await db.exec(await readFile('supabase/migrations/'+f,'utf8'));
await db.exec("update owner_config set email='owner@example.com' where id=true;select owner_start_shop(true)");
await db.query('select post_opening_batch($1,$2)',[JSON.stringify({confirmed:true,business_date:'2026-10-01',wallets:[],handsets:[],balances:[]}),crypto.randomUUID()]);
const post=async p=>(await db.query('select post_event($1,$2)',[JSON.stringify({business_date:businessDate(),date_confirmed:true,...p}),crypto.randomUUID()])).rows[0].post_event;
for(let i=0;i<4;i++)await post({kind:'stock',imei:makeIMEI(15000+i),brand:i<2?'Samsung':'Vivo',model:i<2?'A07':'Y29',storage:i%2?'128GB':'64GB',cost:i<2?37000:20000,stock_type:i<2?'BOX PACK':'USED',party:i===1?'Supplier fixture':'',on_credit:i===1,payments:i===1?[{account:'Cash',amount:5000}]:[]});
await post({kind:'sale',imei:makeIMEI(15003),amount:30000,payments:[{account:'Cash',amount:30000}]});
await db.exec('set role authenticated');
const snapshot=async()=>(await db.query('select snapshot() as s')).rows[0].s;
let queue=Promise.resolve();
const server=createServer((req,res)=>{queue=queue.then(async()=>{try{
 let body='';for await(const chunk of req)body+=chunk;const args=body?JSON.parse(body):{};let data;
 if(req.url==='/fixture/fresh-start'){await db.exec('reset role');await db.exec(await readFile('public/maintenance/final-fresh-start.sql.txt','utf8'));await db.exec('set role authenticated');data={reset:true};}
 else if(req.url==='/fixture/upgrade'){await db.exec('reset role');await db.exec(await readFile('public/database-setup/stock-and-payments.sql.txt','utf8'));await db.exec('set role authenticated');data={upgraded:true};}
 else if(req.url==='/fixture/info')data={snapshot:await snapshot(),requests};
 else if(req.url==='/fixture/concurrent'){const s=await snapshot(),h=s.handsets.find(h=>h.imei===makeIMEI(15001));await post({kind:'stock_edit',targets:[editTarget(h)],changes:{asking_price:44000},reason:'Another device fixture update'});data={changed:true};}
 else if(req.url==='/rpc/snapshot')data=await snapshot();
 else if(req.url==='/rpc/post_event'){requests.push(args);data=(await db.query('select post_event($1,$2)',[JSON.stringify(args.p),args.request_id])).rows[0].post_event;}
 else{res.writeHead(404,{'content-type':'application/json'});res.end(JSON.stringify({message:'Unknown fixture route'}));return;}
 res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(data));
 }catch(error){res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({message:error.message,code:error.code || 'FIXTURE_ERROR'}));}}).catch(()=>{});});
server.listen(4175,'127.0.0.1',()=>console.log('Local SQL fixture ready on 4175. No production credentials or business data.'));
process.on('SIGTERM',()=>server.close(async()=>{await db.close();process.exit(0)}));
