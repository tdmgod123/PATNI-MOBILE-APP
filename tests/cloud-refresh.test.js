import test from 'node:test';
import assert from 'node:assert/strict';
import {watchCloudRefresh} from '../src/cloud-refresh.js';

function device(){
  const win=new EventTarget(),doc=new EventTarget();
  win.navigator={onLine:true};doc.visibilityState='visible';
  win.setInterval=fn=>{win.tick=fn;return 1};win.clearInterval=()=>{win.tick=null};
  return {win,doc};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('cloud records reload when a phone resumes, reconnects or a visible window polls',async()=>{
  const {win,doc}=device();let calls=0;
  const stop=watchCloudRefresh({win,doc,refresh:async()=>{calls++}});
  doc.visibilityState='hidden';doc.dispatchEvent(new Event('visibilitychange'));await win.tick();assert.equal(calls,0);
  doc.visibilityState='visible';doc.dispatchEvent(new Event('visibilitychange'));await settle();assert.equal(calls,1);
  win.navigator.onLine=false;win.dispatchEvent(new Event('focus'));await settle();assert.equal(calls,1);
  win.navigator.onLine=true;win.dispatchEvent(new Event('online'));await settle();assert.equal(calls,2);
  await win.tick();assert.equal(calls,3);
  stop();win.dispatchEvent(new Event('focus'));doc.dispatchEvent(new Event('visibilitychange'));await settle();assert.equal(calls,3);assert.equal(win.tick,null);
});
test('background refresh does not overlap requests or interrupt an in-flight transaction',async()=>{
  const {win,doc}=device();let calls=0,busy=true,release;
  const stop=watchCloudRefresh({win,doc,canRefresh:()=>!busy,refresh:()=>{calls++;return new Promise(r=>{release=r})}});
  await win.tick();assert.equal(calls,0);busy=false;
  win.dispatchEvent(new Event('online'));win.dispatchEvent(new Event('focus'));doc.dispatchEvent(new Event('visibilitychange'));assert.equal(calls,1);
  release();await settle();win.dispatchEvent(new Event('focus'));assert.equal(calls,2);release();stop();await settle();
});
test('a connection error does not prevent a later retry on device reconnect',async()=>{
  const {win,doc}=device();let calls=0;
  const stop=watchCloudRefresh({win,doc,refresh:async()=>{calls++;if(calls===1)throw Error('Connection lost')}});
  await win.tick();await win.tick();assert.equal(calls,2);stop();
});
