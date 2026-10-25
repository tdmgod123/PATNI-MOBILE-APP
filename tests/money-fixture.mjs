// Disposable local PostgreSQL fixture. Never connects to a remote Supabase project.
import {createServer} from 'node:http';import {readFile,readdir} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';import {businessDate} from '../src/engine.js';
const db=new PGlite(),requests=[];
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('19191919-1919-4919-8919-191919191919','owner@example.com',now(),'{"provider":"email"}');select set_config('request.jwt.claim.sub','19191919-1919-4919-8919-191919191919',false)`);
for(const file of (await readdir('supabase/migrations')).sort())await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
await db.exec("update owner_config set email='owner@example.com' where id=true;select owner_start_shop(true)");
await db.query('select post_opening_batch($1,$2)',[JSON.stringify({confirmed:true,business_date:businessDate(),wallets:[],handsets:[],balances:[]}),crypto.randomUUID()]);await db.exec('set role authenticated');
let queue=Promise.resolve();
const server=createServer((req,res)=>{queue=queue.then(async()=>{try{let body='';for await(const c of req)body+=c;const args=body?JSON.parse(body):{};let data;
if(req.url==='/fixture/info')data={snapshot:(await db.query('select snapshot() as s')).rows[0].s,requests};
else if(req.url==='/rpc/snapshot')data=(await db.query('select snapshot() as s')).rows[0].s;
else if(req.url==='/rpc/post_event'){requests.push(args);data=(await db.query('select post_event($1,$2)',[JSON.stringify(args.p),args.request_id])).rows[0].post_event;}
else{res.writeHead(404);res.end('{}');return;}res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(data));
}catch(e){res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({message:e.message,code:e.code||'FIXTURE_ERROR'}));}})});
server.listen(Number(process.env.MONEY_FIXTURE_PORT||4185),'127.0.0.1',()=>console.log('Money fixture ready: local SQL only'));
process.on('SIGTERM',()=>server.close(async()=>{await db.close();process.exit(0)}));
