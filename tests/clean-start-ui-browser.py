"""Reset-epoch UI tests with intercepted cloud endpoints; no live data reset."""
import base64,json,os,time,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
uid='77777777-7777-4777-8777-777777777777'
token=part({'alg':'HS256','typ':'JWT'})+'.'+part({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture-only'
session={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':{'id':uid,'email':'fixture@example.invalid','app_metadata':{'provider':'email'},'user_metadata':{}}}
state={'events':[],'handsets':[],'movements':[],'obligations':[],'journal':[],'closings':[],'opening_runs':[],'settings':{'business_name':'PATNI MOBILE ZONE','email':'fixture@example.invalid'},'launch':{'environment':'PRODUCTION','trading_enabled':True,'opening_complete':True,'owner_start_available':True},'launch_checks':[]}
epoch='88888888-8888-4888-8888-888888888888'
read_drafts='''async()=>{const db=await new Promise((ok,no)=>{const q=indexedDB.open('patni-unconfirmed',1);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});return await new Promise((ok,no)=>{const t=db.transaction('drafts','readonly'),s=t.objectStore('drafts'),out={};for(const key of ['current','opening','ledger-epoch']){const q=s.get(key);q.onsuccess=()=>{out[key]=q.result??null}}t.oncomplete=()=>{db.close();ok(out)};t.onerror=()=>no(t.error)})}'''
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);context=browser.new_context(viewport={'width':1366,'height':1000})
 context.add_init_script('if(!localStorage.getItem("sb-staging-fixture-auth-token"))localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 posts=[]
 def handler(route):
  if route.request.url.endswith('/rest/v1/rpc/snapshot'):route.fulfill(content_type='application/json',body=json.dumps(state));return
  if route.request.url.endswith('/rest/v1/rpc/post_event'):
   item=route.request.post_data_json;posts.append(item);assert item['p']['ledger_epoch']==epoch
   state['events'].append({'id':item['request_id'],'kind':'stock','seq':1,'payload':item['p'],'business_date':item['p']['business_date'],'occurred_at':'2026-10-20T12:00:00Z'})
   route.fulfill(content_type='application/json',body=json.dumps(item['request_id']));return
  route.fulfill(status=400,content_type='application/json',body='{}')
 context.route('https://staging-fixture.supabase.co/**',handler)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(os.getenv('QA_URL','http://localhost:4174/'),wait_until='networkidle');assert page.locator('.action-card').count()==6
 if os.getenv('EXPECT_REVIEW_ONLY')=='1':
  expect(page.get_by_text('Existing Supabase project · Read-only review.',exact=False)).to_be_visible()
  page.locator('.action-card').filter(has=page.get_by_role('heading',name='STOCK IN',exact=True)).click();expect(page.get_by_role('dialog')).to_have_count(0)
  result=page.evaluate("async()=>{const m=await import('/src/cloud.js');const codes=[];for(const name of ['post_event','restore_backup','owner_start_shop','close_day','update_settings']){try{await m.rpc(name,{})}catch(e){codes.push(e.code)}}return codes}")
  assert result==['READ_ONLY']*5,result
  assert len(posts)==0;assert not errors,errors
  browser.close();print('Read-only same-project preview passed: records readable; transaction, reset/restore, setup and settings writes blocked before network.');sys.exit(0)
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='STOCK IN',exact=True)).click();page.get_by_label('Brand',exact=True).fill('Old test brand');page.wait_for_timeout(400)
 assert page.evaluate(read_drafts)['current']['form']['brand']=='Old test brand'
 page.evaluate('''async()=>{const db=await new Promise(ok=>{const q=indexedDB.open('patni-unconfirmed',1);q.onsuccess=()=>ok(q.result)});await new Promise(ok=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put({type:'opening-pending',id:'old-test',payload:{handsets:[{imei:'old-test'}]}},'opening');tx.oncomplete=ok});db.close()}''')
 page.evaluate('''async()=>{const q=indexedDB.open('patni-unconfirmed',1);const db=await new Promise(ok=>q.onsuccess=()=>ok(q.result));await new Promise(ok=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put({brand:'Old supplier phone',ledger_epoch:'old'},'last-model:staging-fixture.supabase.co|77777777-7777-4777-8777-777777777777');tx.objectStore('drafts').put([{id:'old-queued-fixture',payload:{kind:'stock',ledger_epoch:'old'}}],'outbox:staging-fixture.supabase.co|77777777-7777-4777-8777-777777777777');tx.oncomplete=ok});db.close()}''')
 state['launch']['ledger_epoch']=epoch
 page.evaluate('window.dispatchEvent(new Event("focus"))');expect(page.get_by_role('dialog')).to_have_count(0)
 page.wait_for_timeout(500);items=page.evaluate(read_drafts);assert items=={'current':None,'opening':None,'ledger-epoch':epoch},items
 retired=page.evaluate('''async()=>{const q=indexedDB.open('patni-unconfirmed',1);const db=await new Promise(ok=>q.onsuccess=()=>ok(q.result));return await new Promise(ok=>{const tx=db.transaction('drafts','readonly'),store=tx.objectStore('drafts'),out={};for(const [name,key] of [['model','last-model:staging-fixture.supabase.co|77777777-7777-4777-8777-777777777777'],['queue','outbox:staging-fixture.supabase.co|77777777-7777-4777-8777-777777777777'],['retired','retired-outbox:staging-fixture.supabase.co|77777777-7777-4777-8777-777777777777']]){const r=store.get(key);r.onsuccess=()=>out[name]=r.result??null}tx.oncomplete=()=>{db.close();ok(out)}})}''')
 assert retired['model'] is None,retired
 assert retired['queue']==[],retired
 assert retired['retired'][0]['id']=='old-queued-fixture',retired
 assert page.evaluate('!!localStorage.getItem("sb-staging-fixture-auth-token")')
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='STOCK IN',exact=True)).click();page.get_by_label('Brand',exact=True).fill('Samsung')
 page.wait_for_timeout(400);items=page.evaluate(read_drafts);assert items['current']['ledger_epoch']==epoch
 page.evaluate('window.dispatchEvent(new Event("focus"))');page.wait_for_timeout(400)
 expect(page.get_by_role('dialog')).to_be_visible();expect(page.get_by_label('Brand',exact=True)).to_have_value('Samsung')
 page.get_by_placeholder('Scan IMEI here…',exact=True).fill('490154203237518')
 page.get_by_label('Storage',exact=True).select_option('128 GB');page.get_by_label('Owner Funded / Paid by Owner',exact=False).check();page.get_by_label('Model',exact=True).fill('A07');page.get_by_label('Purchase cost · PKR',exact=True).fill('37000')
 if page.locator('.date-confirm input').count():page.locator('.date-confirm input').check()
 page.get_by_role('button',name='Save handset',exact=True).click();expect(page.locator('.form-message')).to_contain_text('added once');assert len(posts)==1
 assert posts[0]['p']['payments']==[]
 page.get_by_role('button',name='Close form',exact=True).click();page.reload(wait_until='networkidle')
 assert page.locator('.action-card').count()==6;assert page.evaluate('!!localStorage.getItem("sb-staging-fixture-auth-token")')
 assert not errors,errors
 Path('artifacts/clean-start-ui-results.json').write_text(json.dumps({'environment':'intercepted APIs; no live database reset','oldTestFormsCleared':True,'oldOpeningDraftCleared':True,'ownerSessionPreserved':True,'sameEpochFormPreserved':True,'freshPostCarriesCloudEpoch':True,'stockCostDoesNotCreatePayment':True,'reloadStillSignedIn':True,'errors':errors},indent=2))
 context.close();browser.close();print('Clean-start UI passed: stale test drafts removed, owner session retained, current forms preserved, fresh submit carries cloud epoch. Intercepted endpoints only.')
