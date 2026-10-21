"""Saved-purchase payment UI with intercepted APIs; no production payment made."""
import base64,json,os,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
def imei(n):
 b='35678901'+str(n).zfill(6);s=0
 for i,c in enumerate(b):
  x=int(c)*(2 if i%2 else 1);s+=x//10+x%10
 return b+str((-s)%10)
uid='15151515-1515-4515-8515-151515151515';epoch='88888888-8888-4888-8888-888888888888'
token=part({'alg':'HS256','typ':'JWT'})+'.'+part({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture-only'
session={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':{'id':uid,'email':'fixture@example.invalid','app_metadata':{'provider':'email'},'user_metadata':{}}}
state={'events':[],'handsets':[],'movements':[],'obligations':[],'journal':[],'closings':[],'opening_runs':[],'settings':{'business_name':'PATNI MOBILE ZONE','email':'fixture@example.invalid'},'launch':{'environment':'PRODUCTION','trading_enabled':True,'opening_complete':True,'owner_start_available':True,'ledger_epoch':epoch,'purchase_payment_available':False},'launch_checks':[]}
for n in range(9):
 id=f'16161616-1616-4616-8616-{n:012d}';p={'kind':'stock','stock_type':'USED','imei':imei(9800+n),'brand':'Samsung','model':'Used fixture','storage':'64GB','cost':10000,'party':'','title':'Used purchase fixture','business_date':'2026-10-01','payments':[{'account':'Cash','amount':10000}] if n<7 else []}
 state['events'].append({'id':id,'kind':'stock','seq':n+1,'business_date':p['business_date'],'occurred_at':'2026-10-01T12:00:00+05:00','payload':p})
 state['handsets'].append({**p,'status':'AVAILABLE','acquired_event':id})
 if n<7:state['movements'].append({'id':n+1,'event_id':id,'account':'Cash','amount':-10000,'opening':False,'title':p['title']})
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox']);context=browser.new_context(viewport={'width':1366,'height':1000})
 context.add_init_script('if(!localStorage.getItem("sb-staging-fixture-auth-token"))localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 posts=[];lost_response=True
 def handler(route):
  global lost_response
  if route.request.url.endswith('/rest/v1/rpc/snapshot'):route.fulfill(content_type='application/json',body=json.dumps(state));return
  if route.request.url.endswith('/rest/v1/rpc/post_event'):
   item=route.request.post_data_json;posts.append(item);payload=item['p'];id=item['request_id']
   assert payload['kind']=='settle' and payload['purchase_payment'] and payload['payment_confirmed'];assert payload['amount']==10000
   if not any(x['id']==id for x in state['events']):
    assert payload['balance_id'] in [x['id'] for x in state['events'] if x['kind']=='stock']
    state['events'].append({'id':id,'kind':'settle','seq':len(state['events'])+1,'business_date':payload['business_date'],'occurred_at':'2026-10-20T12:00:00+05:00','payload':payload})
    state['movements'].append({'id':len(state['movements'])+1,'event_id':id,'account':payload['payments'][0]['account'],'amount':-10000,'opening':False,'title':payload['title']})
   if lost_response:lost_response=False;route.abort('connectionreset');return
   route.fulfill(content_type='application/json',body=json.dumps(id));return
  route.fulfill(status=400,content_type='application/json',body='{}')
 context.route('https://staging-fixture.supabase.co/**',handler)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(os.getenv('QA_URL','http://localhost:4174/'),wait_until='networkidle');page.locator('.sidebar').get_by_role('button',name='Purchase Report',exact=True).click();page.get_by_label('Period',exact=True).select_option('All time')
 assert page.get_by_role('button',name='Record payment',exact=True).count()==9
 assert page.get_by_role('link',name='purchase payment update',exact=True).is_visible();assert page.locator('button:has-text("Record payment"):enabled').count()==0
 state['launch']['purchase_payment_available']=True;page.get_by_title('Refresh cloud records',exact=True).click()
 expect(page.locator('button:has-text("Record payment"):enabled')).to_have_count(2)
 row=page.locator('tbody tr').filter(has_text=imei(9807));row.get_by_role('button',name='Record payment',exact=True).click()
 expect(page.get_by_role('heading',name='Record purchase payment',exact=True)).to_be_visible()
 page.get_by_role('button',name='Save transaction',exact=True).click();expect(page.locator('.form-message')).to_contain_text('confirm it was made');assert len(posts)==0
 page.get_by_label('Payment account',exact=True).select_option('Bank');page.get_by_role('button',name='Pay full',exact=True).click();page.wait_for_timeout(450)
 # Reload must retain both the entered account payment and its original purchase reference.
 page.reload(wait_until='networkidle');page.get_by_role('button',name='Resume entry',exact=True).click()
 expect(page.get_by_role('heading',name='Record purchase payment',exact=True)).to_be_visible();expect(page.locator('.payment-line')).to_contain_text('Bank')
 page.locator('.purchase-payment-confirm input').check()
 if page.locator('.date-confirm input').count():page.locator('.date-confirm input').check()
 page.get_by_role('button',name='Save transaction',exact=True).click();expect(page.get_by_role('button',name='Close',exact=True)).to_be_enabled();page.get_by_role('button',name='Close',exact=True).click()
 page.get_by_role('button',name='Retry / confirm',exact=True).click()
 expect(page.get_by_role('button',name='Retry / confirm',exact=True)).to_have_count(0);assert posts[0]==posts[1]
 # Reload returns to dashboard; return to the all-time purchase register.
 page.locator('.sidebar').get_by_role('button',name='Purchase Report',exact=True).click();page.get_by_label('Period',exact=True).select_option('All time')
 expect(page.locator('button:has-text("Record payment"):enabled')).to_have_count(1)
 page.locator('tbody tr').filter(has_text=imei(9808)).get_by_role('button',name='Record payment',exact=True).click()
 page.get_by_role('button',name='Pay full',exact=True).click();page.locator('.purchase-payment-confirm input').check()
 if page.locator('.date-confirm input').count():page.locator('.date-confirm input').check()
 page.get_by_role('button',name='Save transaction',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0)
 expect(page.locator('button:has-text("Record payment"):enabled')).to_have_count(0)
 assert len(state['handsets'])==9;assert len([x for x in state['events'] if x['kind']=='stock'])==9;assert len(state['movements'])==9;assert posts[-1]['p']['payments'][0]['account']=='Cash';assert not errors,errors
 page.set_viewport_size({'width':390,'height':844});assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 Path('artifacts/purchase-payment-ui-results.json').write_text(json.dumps({'environment':'intercepted APIs; no live payment made','missingDatabaseUpdateBlocksPayment':True,'ninePurchasesRetained':True,'confirmationRequired':True,'accountAndPurchaseReferenceSurviveRefresh':True,'lostResponseRetryUsesSameUUID':True,'twoActualPaymentsPostedOnce':True,'paidRowsCannotBePaidAgain':True,'mobileWidth':390,'errors':errors},indent=2))
 context.close();browser.close();print('Purchase payment UI passed with intercepted APIs: setup guard, original purchase links, actual-payment confirmation, draft reload, same-ID retry and unchanged stock count.')
