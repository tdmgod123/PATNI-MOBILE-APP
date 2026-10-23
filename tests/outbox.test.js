import test from 'node:test';import assert from 'node:assert/strict';
import {appendQueued,drainOutbox,validateQueued} from '../src/outbox.js';import {emptyState,makeIMEI,salesActivity,getMetrics,applyDemo} from '../src/engine.js';
const state=()=>({...emptyState(),launch:{ledger_epoch:'epoch-a'}});
const stock=(n=1)=>({kind:'stock',imei:makeIMEI(40000+n),brand:'Samsung',model:'A07',storage:'64GB',stock_type:'BOX PACK',cost:37000,business_date:'2026-10-22',ledger_epoch:'epoch-a',payments:[]});
const item=(p=stock())=>({id:crypto.randomUUID(),payload:p,created_at:new Date().toISOString(),status:'queued',attempts:0});
function store(initial=[]){let rows=structuredClone(initial);return {read:async()=>structuredClone(rows),change:async fn=>{rows=fn(rows);return rows}}}
test('offline validation prevents local/cached duplicate IMEIs, overpayment and correction queues',()=>{
 const s=state(),r=item();const rows=appendQueued([],r,s);assert.throws(()=>appendQueued(rows,item(r.payload),s),/already has an entry/);s.handsets.push({imei:r.payload.imei});assert.throws(()=>validateQueued(r.payload,s,[]),/Duplicate/);
 assert.throws(()=>validateQueued({...stock(),payments:[{account:'Cash',amount:38000}]},state(),[]),/exceeds/);
 assert.throws(()=>validateQueued({kind:'remove'},state(),[]),/require/);
 assert.throws(()=>validateQueued({...stock(),cost:1.001},state(),[]),/two decimals/);
});
test('unknown commit replays the exact ID/payload once, then proceeds FIFO without posting a second payment',async()=>{
 const a=item(),b=item(stock(2)),s=store([a,b]),committed=new Map(),calls=[];let drop=true;
 const args={...s,snapshot:async()=>state(),post:async(p,id)=>{calls.push(id);if(committed.has(id))assert.deepEqual(committed.get(id),p);else committed.set(id,structuredClone(p));if(drop){drop=false;throw Error('Network response lost after server commit')}}};
 let result=await drainOutbox(args);assert.equal(result.connection,true);assert.equal((await s.read())[0].status,'uncertain');assert.equal(committed.size,1);
 result=await drainOutbox(args);assert.equal(result.sent,2);assert.deepEqual(calls,[a.id,a.id,b.id]);assert.equal(committed.size,2);assert.equal((await s.read()).length,0);
});
test('database conflict pauses the queue, retains both entries and never silently changes payloads',async()=>{
 const a=item(),b=item(stock(2)),s=store([a,b]);let calls=0;
 await drainOutbox({...s,snapshot:async()=>state(),post:async()=>{calls++;throw Object.assign(Error('Duplicate IMEI on another device'),{code:'23505'})}});
 assert.equal(calls,1);let rows=await s.read();assert.equal(rows.length,2);assert.equal(rows[0].status,'blocked');assert.equal(rows[0].errorCode,'23505');assert.deepEqual(rows[0].payload,a.payload);
 await drainOutbox({...s,snapshot:async()=>state(),post:async()=>calls++});assert.equal(calls,1);
});
test('a reset or failed authentication cannot flush old device entries into another ledger',async()=>{
 const a=item(),s=store([a]);let calls=0;
 await drainOutbox({...s,snapshot:async()=>({...state(),launch:{ledger_epoch:'epoch-b'}}),post:async()=>calls++});assert.equal(calls,0);assert.equal((await s.read())[0].status,'blocked');
 const other=store([item()]);await assert.rejects(drainOutbox({...other,snapshot:async()=>{throw Error('Unauthorized')},post:async()=>calls++}),/Unauthorized/);assert.equal((await other.read()).length,1);assert.equal(calls,0);
});
test('a returned prior-day sale is negative on reversal day and zero across both days, with stock/cash reconciled',()=>{
 let s=emptyState(),imei=makeIMEI(45000);s=applyDemo(s,{...stock(),imei,cost:44500,business_date:'2026-10-20'},'stock');
 s=applyDemo(s,{kind:'sale',imei,amount:45000,payments:[{account:'Cash',amount:45000}],business_date:'2026-10-21'},'sale');
 s=applyDemo(s,{kind:'reverse',event_id:'sale',business_date:'2026-10-22',reason:'Accidental sale'},'undo');
 assert.equal(getMetrics(s,'2026-10-22','2026-10-22').sales,-45000);assert.equal(getMetrics(s,'2026-10-22','2026-10-22').gross,-500);
 assert.deepEqual(salesActivity(s,'2026-10-22','2026-10-22'),{grossSales:0,returns:45000,netSales:-45000});assert.equal(getMetrics(s).sales,0);assert.equal(getMetrics(s).gross,0);assert.equal(getMetrics(s).closing,0);assert.equal(s.handsets[0].status,'AVAILABLE');
});

test('legacy unreset ledger with a null epoch can queue; a later reset still blocks it',async()=>{
 const legacy={...state(),launch:{ledger_epoch:null}},row=item({...stock(),ledger_epoch:null});validateQueued(row.payload,legacy,[]);const a=store([row]);let calls=0;await drainOutbox({...a,snapshot:async()=>legacy,post:async()=>calls++});assert.equal(calls,1);assert.equal((await a.read()).length,0);
 const b=store([row]);await drainOutbox({...b,snapshot:async()=>state(),post:async()=>calls++});assert.equal(calls,1);assert.equal((await b.read())[0].status,'blocked');
});
