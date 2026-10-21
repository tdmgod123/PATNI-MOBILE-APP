"""Used stock validation/recovery with intercepted APIs; no live shop data changed."""
import base64,json,os,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
uid='99999999-9999-4999-8999-999999999999'
token=part({'alg':'HS256','typ':'JWT'})+'.'+part({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture-only'
session={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':{'id':uid,'email':'fixture@example.invalid','app_metadata':{'provider':'email'},'user_metadata':{}}}
epoch='88888888-8888-4888-8888-888888888888'
state={'events':[],'handsets':[],'movements':[],'obligations':[],'journal':[],'closings':[],'opening_runs':[],'settings':{'business_name':'PATNI MOBILE ZONE','email':'fixture@example.invalid'},'launch':{'environment':'PRODUCTION','trading_enabled':True,'opening_complete':True,'owner_start_available':True,'ledger_epoch':epoch},'launch_checks':[]}
legacy={'type':'pending','id':'33333333-3333-4333-8333-333333333333','ledger_epoch':epoch,'payload':{'kind':'stock','stock_type':'USED','imei':'490154203237518','brand':'Samsung','model':'S7','storage':'64GB','cost':20000,'party':'','title':'Used purchase fixture','business_date':'2026-10-20','date_confirmed':True,'on_credit':True,'payments':[{'account':'Cash','amount':8000}],'ledger_epoch':epoch}}
read_current='''async()=>{const db=await new Promise(ok=>{const q=indexedDB.open('patni-unconfirmed',1);q.onsuccess=()=>ok(q.result)});return await new Promise(ok=>{const tx=db.transaction('drafts','readonly'),q=tx.objectStore('drafts').get('current');q.onsuccess=()=>{db.close();ok(q.result)}})}'''
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox']);context=browser.new_context(viewport={'width':1366,'height':1000})
 context.add_init_script('if(!localStorage.getItem("sb-staging-fixture-auth-token"))localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 posts=[];snapshot_down=False;lose_next_response=False
 def handler(route):
  if route.request.url.endswith('/rest/v1/rpc/snapshot'):
   route.fulfill(status=503 if snapshot_down else 200,content_type='application/json',body=json.dumps({'message':'Fixture cloud check unavailable'} if snapshot_down else state));return
  if route.request.url.endswith('/rest/v1/rpc/post_event'):
   item=route.request.post_data_json;posts.append(item)
   if lose_next_response:route.abort('connectionreset');return
   payload=item['p'];assert payload['stock_type']=='USED';assert payload['ledger_epoch']==epoch
   state['events'].append({'id':item['request_id'],'kind':'stock','seq':len(state['events'])+1,'payload':payload,'business_date':payload['business_date'],'occurred_at':'2026-10-20T12:00:00Z'})
   state['handsets'].append({'imei':payload['imei'],'brand':payload['brand'],'model':payload['model'],'storage':payload['storage'],'cost':payload['cost'],'stock_type':'USED','status':'AVAILABLE','acquired_event':item['request_id']})
   route.fulfill(content_type='application/json',body=json.dumps(item['request_id']));return
  route.fulfill(status=400,content_type='application/json',body='{}')
 context.route('https://staging-fixture.supabase.co/**',handler)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));url=os.getenv('QA_URL','http://localhost:4174/')
 page.goto(url,wait_until='networkidle');assert page.locator('.action-card').count()==8
 page.evaluate('''async value=>{const db=await new Promise(ok=>{const q=indexedDB.open('patni-unconfirmed',1);q.onsuccess=()=>ok(q.result)});await new Promise(ok=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(value,'current');tx.oncomplete=ok});db.close()}''',legacy)
 page.reload(wait_until='networkidle');expect(page.get_by_role('button',name='Review / fix entry',exact=True)).to_be_visible()
 page.get_by_role('button',name='Retry / confirm',exact=True).click();assert len(posts)==0
 snapshot_down=True;page.get_by_role('button',name='Review / fix entry',exact=True).click()
 page.wait_for_timeout(300);assert page.evaluate(read_current)['id']==legacy['id'];expect(page.get_by_role('dialog')).to_have_count(0)
 snapshot_down=False;page.get_by_role('button',name='Review / fix entry',exact=True).click()
 expect(page.get_by_role('heading',name='Used stock in',exact=True)).to_be_visible()
 expect(page.get_by_label('Purchase cost · PKR',exact=True)).to_have_value('20000');expect(page.get_by_placeholder('Scan IMEI here…',exact=True)).to_have_value(legacy['payload']['imei'])
 assert page.get_by_label('Supplier / seller',exact=True).get_attribute('required') is not None
 page.get_by_label('Supplier / seller',exact=True).fill('   ')
 page.get_by_role('button',name='Save handset',exact=True).click();expect(page.locator('.form-message')).to_contain_text('supplier / seller name');assert len(posts)==0
 assert page.get_by_role('button',name='Retry / confirm',exact=True).count()==0
 page.get_by_label('Supplier / seller',exact=True).fill('Used Seller fixture');page.get_by_role('button',name='Save handset',exact=True).click()
 expect(page.locator('.form-message')).to_contain_text('added once');assert len(posts)==1
 assert posts[0]['request_id']!=legacy['id'];assert posts[0]['p']['payments']==legacy['payload']['payments'];assert posts[0]['p']['party']=='Used Seller fixture'
 # A valid request with an unknown commit keeps its UUID and has no edit/repost route.
 lose_next_response=True
 page.get_by_placeholder('Scan IMEI here…',exact=True).fill('356938035643809');page.get_by_role('button',name='Save handset',exact=True).click()
 expect(page.get_by_role('button',name='Retry / confirm',exact=True)).to_be_visible()
 assert page.get_by_role('button',name='Review / fix entry',exact=True).count()==0
 request=page.evaluate(read_current);assert request['type']=='pending';assert request['id']==posts[-1]['request_id']
 expect(page.get_by_role('button',name='Close',exact=True)).to_be_enabled()
 page.get_by_role('button',name='Close',exact=True).click()
 page.get_by_role('button',name='Retry / confirm',exact=True).click();page.wait_for_timeout(250)
 assert posts[-1]['request_id']==request['id'];assert posts[-1]==posts[-2]
 assert not errors,errors
 Path('artifacts/used-stock-ui-results.json').write_text(json.dumps({'environment':'intercepted APIs; no live shop data changed','legacyInvalidPendingRecoveredAfterCloudCheck':True,'failedCloudCheckPreservesRequest':True,'usedImeiCostAndPaymentRetained':True,'supplierRequiredForUnpaidCost':True,'whitespaceRejectedBeforeDatabaseRequest':True,'correctedPurchaseSavedOnce':True,'unknownCommitKeepsSameRetryId':True,'errors':errors},indent=2))
 context.close();browser.close();print('Used stock UI passed: safe legacy recovery, seller validation, payment preservation, one corrected save and unchanged unknown-commit retry IDs. Intercepted APIs only.')
