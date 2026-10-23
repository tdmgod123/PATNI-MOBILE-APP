"""Browser + real local PGlite integration. Fake auth token, fictional shop only."""
import base64,json,os,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
def imei(n):
 b='35678901'+str(n).zfill(6);s=0
 for i,c in enumerate(b):
  v=int(c)*(2 if i%2 else 1);s+=v//10+v%10
 return b+str((-s)%10)
uid='19191919-1919-4919-8919-191919191919';token=part({'alg':'HS256','typ':'JWT'})+'.'+part({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture-only'
session={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':{'id':uid,'email':'owner@example.com','app_metadata':{'provider':'email'},'user_metadata':{}}}
backend='http://127.0.0.1:4175'
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox']);context=browser.new_context(viewport={'width':1366,'height':1000})
 context.add_init_script('if(!localStorage.getItem("sb-staging-fixture-auth-token"))localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 def route_handler(route):
  if '/rest/v1/rpc/' in route.request.url:
   name=route.request.url.rsplit('/',1)[-1];response=route.fetch(url=backend+'/rpc/'+name);route.fulfill(response=response);return
  route.fulfill(status=400,content_type='application/json',body='{}')
 context.route('https://staging-fixture.supabase.co/**',route_handler)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));url=os.getenv('QA_URL','http://localhost:4174/')
 def choose(key,value):
  page.get_by_label('Change '+key,exact=True).check();page.get_by_label(key,exact=True).fill(value)
 def save():
  if page.get_by_label('Confirm edit business date',exact=True).count():page.get_by_label('Confirm edit business date',exact=True).check()
  page.get_by_role('button',name='Save changes',exact=True).click()
 def info():return context.request.get(backend+'/fixture/info').json()
 page.goto(url,wait_until='networkidle');before=info()['snapshot'];initial_movements=before['movements']
 page.locator('.sidebar').get_by_role('button',name='Used Stock Report',exact=True).click();page.get_by_role('button',name='ACQUISITION HISTORY',exact=True).click();page.get_by_label('Period',exact=True).select_option('All time')
 assert page.get_by_role('button',name='Edit piece',exact=True).count()==2
 assert page.locator('button:has-text("Edit piece"):enabled').count()==1
 # Missing migration explains why and offers a cloud recheck; it cannot post an edit.
 page.locator('tbody tr').filter(has_text=imei(15002)).get_by_role('button',name='Edit piece',exact=True).click()
 expect(page.get_by_role('heading',name='Enable stock editing',exact=True)).to_be_visible()
 context.route('https://staging-fixture.supabase.co/rest/v1/rpc/snapshot',lambda route:route.fulfill(status=503,content_type='application/json',body=json.dumps({'message':'Fixture connection unavailable'})),times=1)
 page.get_by_role('button',name='Check again',exact=True).click();expect(page.get_by_role('status')).to_contain_text('Cloud check failed');assert len(info()['requests'])==0
 page.get_by_role('button',name='Check again',exact=True).click();expect(page.get_by_role('status')).to_contain_text('still not enabled');assert len(info()['requests'])==0
 assert context.request.post(backend+'/fixture/upgrade').ok
 page.get_by_role('button',name='Check again',exact=True).click();expect(page.get_by_role('heading',name='Edit handset',exact=True)).to_be_visible();expect(page.get_by_label('Handset IMEI',exact=True)).to_have_value(imei(15002));page.get_by_role('button',name='Close stock editor',exact=True).click()
 expect(page.locator('button:has-text("Edit piece"):enabled')).to_have_count(1)
 # One handset: cost + asking rate. No new phone or payment.
 page.locator('.sidebar').get_by_role('button',name='Stock Report',exact=True).click();page.get_by_label('Period',exact=True).select_option('All time');page.locator('.model-card').filter(has_text='A07').click()
 page.locator('tbody tr').filter(has_text=imei(15000)).get_by_role('cell',name=imei(15000),exact=True).click();expect(page.get_by_role('heading',name='Edit handset',exact=True)).to_be_visible()
 choose('Purchase cost · PKR','38000');choose('Expected selling price · PKR','41000');page.get_by_label('Reason for edit',exact=True).fill('Correct original cost and set asking rate');save();expect(page.get_by_role('dialog')).to_have_count(0)
 current=info()['snapshot'];h=next(h for h in current['handsets'] if h['imei']==imei(15000));assert h['cost']==38000 and h['asking_price']==41000;assert len(current['handsets'])==4;assert current['movements']==initial_movements
 # Sale uses the expected rate as an editable suggestion, with separate final confirmation.
 page.locator('.sidebar').get_by_role('button',name='Dashboard',exact=True).click();page.locator('.action-card').filter(has_text='Sell a phone, record payment').click();page.get_by_placeholder('Scan IMEI here…',exact=True).fill(imei(15000));expect(page.get_by_label('Amount · PKR',exact=True)).to_have_value('41000');page.get_by_label('Amount · PKR',exact=True).fill('42000');expect(page.locator('.sale-confirm input')).not_to_be_checked();page.get_by_role('button',name='Close',exact=True).click()
 # Each variant is edited through its individual piece; there is no duplicate folder edit.
 page.locator('.sidebar').get_by_role('button',name='Stock Report',exact=True).click();page.locator('.model-card').filter(has_text='A07').click()
 assert page.get_by_role('button',name='Edit folder prices & details',exact=True).count()==0
 page.locator('tbody tr').filter(has_text=imei(15001)).get_by_role('button',name='Edit piece',exact=True).click()
 choose('Model','Galaxy A07');choose('Expected selling price · PKR','42000');page.get_by_label('Reason for edit',exact=True).fill('Correct this variant model and selling rate');page.wait_for_timeout(450)
 page.reload(wait_until='networkidle');page.get_by_role('button',name='Resume entry',exact=True).click();expect(page.get_by_role('heading',name='Edit handset',exact=True)).to_be_visible();expect(page.get_by_label('Model',exact=True)).to_have_value('Galaxy A07')
 # A concurrent device edit is caught before posting; review refreshed values and explicitly save again.
 assert context.request.post(backend+'/fixture/concurrent').ok;requests_before=len(info()['requests']);save();expect(page.get_by_role('alert')).to_contain_text('Stock changed on another device');assert len(info()['requests'])==requests_before
 save();expect(page.get_by_role('dialog')).to_have_count(0);current=info()['snapshot'];samsung=[h for h in current['handsets'] if h['brand']=='Samsung'];edited=next(h for h in samsung if h['imei']==imei(15001));assert edited['model']=='Galaxy A07' and edited['asking_price']==42000;assert sorted(h['cost'] for h in samsung)==[37000,38000];assert sorted(h['storage'] for h in samsung)==['128GB','64GB'];assert current['movements']==initial_movements
 # Used handset editing and before/after audit are available from the same report.
 page.locator('.sidebar').get_by_role('button',name='Used Stock Report',exact=True).click();page.get_by_role('button',name='ACQUISITION HISTORY',exact=True).click();page.get_by_label('Period',exact=True).select_option('All time');page.locator('tbody tr').filter(has_text=imei(15002)).get_by_role('button',name='Edit piece',exact=True).click()
 choose('Purchase cost · PKR','25000');choose('Expected selling price · PKR','28000');page.get_by_label('Reason for edit',exact=True).fill('Used phone verified acquisition correction');save();expect(page.get_by_role('dialog')).to_have_count(0)
 page.locator('tbody tr').filter(has_text=imei(15002)).get_by_role('button',name='History',exact=True).click();expect(page.locator('.stock-edit-history')).to_contain_text('Used phone verified acquisition correction');expect(page.locator('.stock-edit-history')).to_contain_text('Rs. 20,000');expect(page.locator('.stock-edit-history')).to_contain_text('Rs. 25,000');page.get_by_role('button',name='Close history',exact=True).click()
 current=info()['snapshot'];assert len(current['handsets'])==4;assert len([e for e in current['events'] if e['kind']=='stock'])==4;assert current['movements']==initial_movements;assert not errors,errors
 page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(350);assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 if page.locator('.sidebar').evaluate('(e)=>e.getBoundingClientRect().left>=0'):
  page.locator('.sidebar').get_by_role('button',name='Used Stock Report',exact=True).click();page.get_by_role('button',name='ACQUISITION HISTORY',exact=True).click()
 page.locator('tbody tr').filter(has_text=imei(15002)).get_by_role('button',name='Edit piece',exact=True).click();choose('Expected selling price · PKR','29000');page.get_by_label('Reason for edit',exact=True).fill('Mobile selling rate correction');save();expect(page.get_by_role('dialog')).to_have_count(0)
 assert next(h for h in info()['snapshot']['handsets'] if h['imei']==imei(15002))['asking_price']==29000;assert not errors,errors
 page.get_by_role('button',name='Toggle menu',exact=True).click();page.locator('.sidebar').get_by_role('button',name='Stock Report',exact=True).click();page.locator('.model-card').filter(has_text='Galaxy A07').click();page.wait_for_timeout(350);assert page.get_by_role('button',name='Edit folder prices & details',exact=True).count()==0;expect(page.get_by_role('button',name='Edit piece',exact=True)).to_be_visible();assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 Path('artifacts/stock-edit-ui-results.json').write_text(json.dumps({'environment':'real local PGlite SQL through intercepted APIs; fake auth; no live shop data changed','skippedPaymentAndEditUpgradeVerified':True,'missingUpdateHasActionableSetupAndRecheck':True,'failedCloudRecheckShowsConnectionError':True,'imeiClickOpensEditor':True,'historyHasSeparateAction':True,'duplicateFolderEditAbsent':True,'singleHandsetCostAndSellingRateEdited':True,'individualVariantModelAndRateEdited':True,'storageAndUntickedCostsPreserved':True,'draftSurvivesRefresh':True,'concurrentChangeRequiresReview':True,'saleSuggestionRemainsEditableAndUnconfirmed':True,'usedPhoneAuditVisible':True,'stockCountAndCashMovementsUnchanged':True,'soldStockEditDisabled':True,'mobileEditSaved':True,'mobileWidth':390,'errors':errors},indent=2))
 context.close();browser.close();print('Stock edit browser + local PostgreSQL passed: individual pieces, asking rates, sale suggestion, persistent drafts, concurrency review and audit; no live shop data changed.')
