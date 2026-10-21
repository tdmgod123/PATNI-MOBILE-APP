"""Frontend lifecycle test with intercepted Supabase responses; not real OAuth/cloud verification."""
import json,base64,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
uid='11111111-1111-4111-8111-111111111111'
token=part({'alg':'HS256','typ':'JWT'})+'.'+part({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture-not-a-real-signature'
session={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':{'id':uid,'email':'fixture@example.invalid','app_metadata':{'provider':'google'},'user_metadata':{}}}
state={'version':1,'events':[],'handsets':[],'obligations':[],'movements':[],'journal':[],'closings':[],'opening_runs':[],'settings':{'business_name':'PATNI MOBILE ZONE','email':'fixture@example.invalid'},'launch':{'environment':'PRODUCTION','trading_enabled':False,'opening_complete':False,'owner_start_available':True},'launch_checks':[{'code':'google_owner','label':'Owner Google sign-in','passed':False}]}
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
 url=os.getenv('QA_URL','http://localhost:4174/')
 page=browser.new_page(viewport={'width':1366,'height':1000})
 page.goto(url,wait_until='networkidle')
 expect(page.get_by_role('button',name='Continue with Google',exact=True)).to_be_visible()
 assert page.locator('.action-card').count()==0
 assert page.get_by_role('button',name='Explore sample workspace',exact=True).count()==0
 page.close()
 # A locally present session does not authorize a dashboard. Server confirmation is mandatory.
 denied=browser.new_context();denied.add_init_script('localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 denied.route('https://staging-fixture.supabase.co/rest/v1/rpc/snapshot',lambda route:route.fulfill(status=403,content_type='application/json',body=json.dumps({'message':'Only the authorized Google owner may access business records'})))
 page=denied.new_page();page.goto(url,wait_until='networkidle')
 expect(page.get_by_role('heading',name='Business records unavailable',exact=True)).to_be_visible()
 assert page.locator('.action-card').count()==0
 denied.close()
 context=browser.new_context();context.add_init_script('localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 requests=[];snapshots=[];pending_id=None
 def handler(route):
  global pending_id
  path=route.request.url.rsplit('/',1)[-1]
  if path=='snapshot':snapshots.append(True);route.fulfill(content_type='application/json',body=json.dumps(state));return
  if path=='owner_start_shop':
   assert route.request.post_data_json=={'confirmed':True}
   state['launch']['trading_enabled']=True;route.fulfill(content_type='application/json',body=json.dumps(state['launch']));return
  if path=='post_opening_batch':
   data=route.request.post_data_json;requests.append(data)
   if pending_id is None:
    pending_id=data['request_id'];state['opening_runs']=[{'id':pending_id}];state['launch']['opening_complete']=True
    # Simulate an accepted server commit followed by a lost response.
    route.abort('connectionreset');return
   assert data['request_id']==pending_id
   route.fulfill(content_type='application/json',body=json.dumps(pending_id));return
  route.fulfill(status=400,content_type='application/json',body=json.dumps({'message':'Unexpected fixture request'}))
 context.route('https://staging-fixture.supabase.co/rest/v1/rpc/*',handler)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url,wait_until='networkidle')
 expect(page.get_by_role('heading',name='Start your shop workspace',exact=True)).to_be_visible()
 page.locator('.action-card').first.click()
 expect(page.get_by_role('heading',name='Opening balances',exact=True)).to_be_visible()
 expect(page.get_by_role('button',name='Confirm opening balances',exact=True)).to_be_disabled()
 page.locator('.sidebar').get_by_role('button',name='Dashboard',exact=False).first.click()
 page.get_by_role('button',name='Start shop setup',exact=True).click()
 expect(page.get_by_role('heading',name='Opening balances',exact=True)).to_be_visible()
 page.locator('.checkbox input').check()
 page.get_by_role('button',name='Confirm opening balances',exact=True).click()
 expect(page.get_by_role('button',name='Retry / confirm',exact=True)).to_be_visible()
 page.get_by_role('button',name='Retry / confirm',exact=True).click()
 expect(page.get_by_role('heading',name='Opening setup is complete',exact=True)).to_be_visible()
 assert len(requests)==2
 assert requests[0]==requests[1]
 assert len(state['opening_runs'])==1
 # Token renewal is not a new owner login: it must leave an open form mounted.
 page.locator('.sidebar').get_by_role('button',name='Dashboard',exact=False).first.click()
 page.locator('.action-card').filter(has_text='EXPENSE').click()
 page.get_by_label('Title / reason',exact=True).fill('Unsaved form survives token renewal')
 before=len(snapshots)
 renewed={**session,'access_token':token+'-renewed','expires_at':int(time.time())+7200}
 page.evaluate('s=>{const c=new BroadcastChannel("sb-staging-fixture-auth-token");c.postMessage({event:"TOKEN_REFRESHED",session:s});setTimeout(()=>c.close(),100)}',renewed)
 page.wait_for_timeout(350)
 expect(page.get_by_label('Title / reason',exact=True)).to_have_value('Unsaved form survives token renewal')
 assert len(snapshots)==before,'Token renewal unnecessarily reset the owner workspace'
 # Reconnection triggers a server snapshot and leaves the form intact.
 page.evaluate('window.dispatchEvent(new Event("online"))')
 page.wait_for_function('document.body.innerText.includes("Cloud confirmed")')
 page.wait_for_timeout(150)
 assert len(snapshots)>before
 expect(page.get_by_label('Title / reason',exact=True)).to_have_value('Unsaved form survives token renewal')
 # A completely separate mobile browser loads the same committed cloud ledger.
 second=browser.new_context(viewport={'width':390,'height':844},is_mobile=True)
 second.add_init_script('localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 second.route('https://staging-fixture.supabase.co/rest/v1/rpc/*',handler)
 mobile=second.new_page();mobile.goto(url,wait_until='networkidle')
 mobile.get_by_role('button',name='Toggle menu',exact=True).click()
 mobile.locator('.sidebar').get_by_role('button',name='Opening balances',exact=True).click()
 expect(mobile.get_by_role('heading',name='Opening setup is complete',exact=True)).to_be_visible()
 mobile.reload(wait_until='networkidle')
 assert mobile.locator('.action-card').count()==8
 assert mobile.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 second.close()
 assert not errors,errors
 Path('artifacts/auth-ui-results.json').write_text(json.dumps({'environment':'intercepted frontend fixtures, not real OAuth','noSessionNoDashboard':True,'unverifiedSessionDenied':True,'serverLaunchLockVisible':True,'openingUnknownCommitRetryKeepsId':True,'sameOwnerTokenRefreshKeepsForm':True,'reconnectRefreshesCloud':True,'independentMobileContextLoadsCloudState':True,'requests':len(requests),'errors':errors},indent=2))
 context.close();browser.close();print('Auth UI tests passed with mocked endpoints: access gate, launch lock, idempotent retry, token renewal preserves forms, reconnect refreshes, independent mobile context and reload load cloud state.')
