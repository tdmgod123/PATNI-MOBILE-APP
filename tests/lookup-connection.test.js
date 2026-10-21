import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
import {corsHeaders} from '@supabase/supabase-js/cors';
import * as providerHelpers from '../supabase/functions/_shared/imei-provider.js';
import * as httpHelpers from '../supabase/functions/_shared/lookup-http.js';
import {lookupError} from '../src/lookup.js';
import {makeIMEI} from '../src/engine.js';
const origin=httpHelpers.DEFAULT_LOOKUP_ORIGIN;
const source=await readFile(new URL('../supabase/functions/tac-lookup/index.ts',import.meta.url),'utf8');
const compiled=(await transform(source,{loader:'ts',format:'cjs',target:'es2022'})).code;

function runtime({allowed=true,env={},statusError=false}={}){
 let handler;const state={cache:null,status:null,clients:0,adminClients:0,reservations:0,providerRequests:0};
 const settings={SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_ANON_KEY:'fixture-public',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',...env};
 function query(table){return {
  error:null,select(){return this},eq(field,value){this.field=field;this.value=value;return this},
  async maybeSingle(){if(table==='tac_cache')return {data:state.cache?.tac===this.value?state.cache:null,error:null};return {data:state.status,error:statusError?{message:'fixture database unavailable'}:null}},
  async gte(){return {count:state.reservations,error:null}},
  async upsert(value){if(table==='tac_cache')state.cache=value;else state.status=value;return {error:null}},
  update(){return this}
 }}
 const admin={from:query,rpc:async(name,args)=>{assert.equal(name,'reserve_lookup');assert.equal(args.t.length,8);state.reservations++;return {data:99,error:null}}};
 const createClient=(_url,key,options)=>{
  state.clients++;if(key==='fixture-service'){state.adminClients++;return admin}
  return {rpc:async name=>{assert.equal(name,'is_owner');return {data:allowed&&options?.global?.headers?.Authorization==='Bearer fixture-owner',error:null}}};
 };
 const load=name=>name.startsWith('npm:')?{createClient,corsHeaders}:name.includes('imei-provider')?providerHelpers:httpHelpers;
 const mockFetch=async(url,options)=>{state.providerRequests++;assert.equal(url,'https://imei.hicelltek.com/api/v1/tac/lookup');assert.equal(options.headers['X-Api-Key'],'fixture-provider-secret');const tac=JSON.parse(options.body).query;assert.equal(tac.length,8);return Response.json({found:true,tac,brand:{name:'Samsung'},model:'Fixture model',meta:{remaining_lookups:7}})};
 new Function('require','module','exports','Deno','fetch',compiled)(load,{exports:{}},{},{env:{get:key=>settings[key]},serve:fn=>{handler=fn}},mockFetch);
 return {state,call:(body,headers={})=>handler(new Request('https://fixture.supabase.co/functions/v1/tac-lookup',{method:'POST',headers:{Origin:origin,Authorization:'Bearer fixture-owner','Content-Type':'application/json',...headers},body:JSON.stringify(body)})),options:()=>handler(new Request('https://fixture.supabase.co/functions/v1/tac-lookup',{method:'OPTIONS',headers:{Origin:origin}}))};
}
test('lookup errors distinguish missing deployment, connection failures and owner authorization',()=>{
 assert.match(lookupError({context:{status:404}}),/not deployed/);
 assert.match(lookupError({name:'FunctionsFetchError',message:'Failed to send a request to the Edge Function'}),/connection\/CORS/);
 assert.match(lookupError({context:{status:403}}),/owner session/);
});
test('lookup preflight works with the default app origin; foreign and unauthenticated callers are denied',async()=>{
 const service=runtime({env:{APP_ORIGIN:origin+'/'}}),preflight=await service.options();assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
 for(const header of corsHeaders['Access-Control-Allow-Headers'].split(', '))assert(preflight.headers.get('Access-Control-Allow-Headers').includes(header));
 assert.equal((await service.call({action:'status'},{Origin:'https://other.example'})).status,403);assert.equal(service.state.clients,0);
 assert.equal((await service.call({action:'status'},{Authorization:''})).status,403);assert.equal(service.state.adminClients,0);assert.equal(service.state.providerRequests,0);
 assert.equal(httpHelpers.lookupOrigin('http://unsafe.example'),'');
});
test('connected backend without a provider key reports truthful status and manual fallback',async()=>{
 const service=runtime(),response=await service.call({action:'status'}),body=await response.json();assert.equal(response.status,200);assert.equal(body.configured,false);assert.equal(body.provider,'disabled');assert.equal(body.last_verified,null);
 const lookup=await service.call({imei:makeIMEI(2200)});assert.match((await lookup.json()).message,/provider is not configured/);assert.equal(service.state.providerRequests,0);assert.equal(service.state.reservations,0);
 assert(!JSON.stringify(body).includes('fixture-service'));
});
test('lookup status does not invent usage counts when the database status query fails',async()=>{
 const service=runtime({statusError:true}),response=await service.call({action:'status'});assert.equal(response.status,503);assert.match((await response.json()).message,/database status unavailable/);
});
test('server-only provider fixture is cached and a repeat TAC does not make another API request',async()=>{
 const service=runtime({env:{IMEI_PROVIDER:'hicelltek',IMEI_API_KEY:'fixture-provider-secret'}});
 const first=await service.call({imei:makeIMEI(2200)}),result=await first.json();assert.equal(result.brand,'Samsung');assert.equal(result.source,'hicelltek');assert(!JSON.stringify(result).includes('fixture-provider-secret'));
 const next=await service.call({imei:makeIMEI(2201)});assert.equal((await next.json()).source,'saved TAC mapping');assert.equal(service.state.providerRequests,1);assert.equal(service.state.reservations,1);
 const status=await (await service.call({action:'status'})).json();assert.equal(status.configured,true);assert.equal(status.provider_remaining,7);assert(status.last_verified);
});
test('Dashboard deployment copy compiles as a standalone file with no missing local imports',async()=>{
 const code=await readFile(new URL('../public/function-setup/tac-lookup.ts.txt',import.meta.url),'utf8');assert(!/from ['"]\.\.?\//.test(code));
 assert(code.includes('lookupOrigin'));assert(code.includes('providerModel'));assert(code.includes('Authorized, verified owner required'));
 await transform(code,{loader:'ts',format:'esm',target:'es2022'});
});
