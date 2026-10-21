"""Lookup UI tests against intercepted endpoints; no real provider calls."""
import base64,json,os,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
def imei(n):
 base='35678901'+str(n).zfill(6);total=0
 for i,c in enumerate(base):
  d=int(c)*(2 if i%2 else 1);total+=d//10+d%10
 return base+str((-total)%10)
uid='77777777-7777-4777-8777-777777777777'
token=part({'alg':'HS256','typ':'JWT'})+'.'+part({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture-not-real'
session={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':{'id':uid,'email':'fixture@example.invalid','app_metadata':{'provider':'email'},'user_metadata':{}}}
state={'events':[],'handsets':[],'movements':[],'obligations':[],'journal':[],'closings':[],'opening_runs':[],'settings':{'business_name':'PATNI MOBILE ZONE','email':'fixture@example.invalid'},'launch':{'environment':'PRODUCTION','trading_enabled':True,'opening_complete':True,'owner_start_available':True},'launch_checks':[]}
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox']);context=browser.new_context(viewport={'width':1366,'height':1000})
 context.add_init_script('localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 mode='missing';pending=None;calls=[]
 def handler(route):
  global pending
  if route.request.url.endswith('/rest/v1/rpc/snapshot'):route.fulfill(content_type='application/json',body=json.dumps(state));return
  if '/functions/v1/tac-lookup' in route.request.url:
   calls.append(route.request.post_data_json)
   if mode=='missing':route.fulfill(status=404,content_type='application/json',body=json.dumps({'code':'NOT_FOUND','message':'Requested function was not found'}));return
   if route.request.post_data_json.get('action')=='status':route.fulfill(content_type='application/json',body=json.dumps({'provider':'disabled','configured':False,'attempts_today':0,'daily_limit':20}));return
   if mode=='paused':pending=route;return
   route.fulfill(content_type='application/json',body=json.dumps({'brand':'Samsung','model':'Fixture phone','source':'fixture'}));return
  route.fulfill(status=400,content_type='application/json',body='{}')
 context.route('https://staging-fixture.supabase.co/**',handler)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));url=os.getenv('QA_URL','http://localhost:4174/')
 page.goto(url,wait_until='networkidle');page.locator('.sidebar').get_by_role('button',name='Settings',exact=True).click()
 page.get_by_role('button',name='Check lookup connection',exact=True).click()
 expect(page.locator('.lookup-connection [role=alert]')).to_contain_text('not deployed')
 mode='no_key';page.get_by_role('button',name='Check lookup connection',exact=True).click()
 expect(page.locator('.lookup-connection [role=status]')).to_contain_text('provider key still needed')
 assert all(c=={'action':'status'} for c in calls)
 page.locator('.sidebar').get_by_role('button',name='Dashboard',exact=False).first.click()
 page.locator('.action-card').filter(has_text='Add box-pack phones').click()
 field=page.get_by_placeholder('Scan IMEI here…',exact=True);field.fill(imei(2200));mode='missing'
 page.get_by_role('button',name='Lookup',exact=True).click()
 expect(page.locator('.form-message')).to_contain_text('not deployed')
 expect(page.get_by_label('Brand',exact=True)).to_be_editable();expect(page.get_by_label('Model',exact=True)).to_be_editable()
 mode='paused';page.get_by_role('button',name='Lookup',exact=True).click();page.wait_for_timeout(150);assert pending
 field.fill(imei(2201));page.wait_for_timeout(100)
 pending.fulfill(content_type='application/json',body=json.dumps({'brand':'Old brand','model':'Wrong earlier handset','source':'fixture'}))
 expect(page.locator('.form-message')).to_contain_text('IMEI changed during lookup')
 expect(page.get_by_label('Brand',exact=True)).to_have_value('');expect(page.get_by_label('Model',exact=True)).to_have_value('')
 mode='ready';page.get_by_role('button',name='Lookup',exact=True).click()
 expect(page.get_by_label('Model',exact=True)).to_have_value('Fixture phone')
 page.get_by_role('button',name='Close',exact=True).click()
 page.set_viewport_size({'width':390,'height':844})
 page.locator('.sidebar').get_by_role('button',name='Settings',exact=True).click()
 page.get_by_role('button',name='Check lookup connection',exact=True).click()
 expect(page.locator('.lookup-connection [role=status]')).to_contain_text('provider key still needed')
 assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 assert not errors,errors
 Path('artifacts/lookup-ui-results.json').write_text(json.dumps({'environment':'intercepted APIs, no real provider','missingBackendExplained':True,'statusDoesNotLookupImei':True,'missingKeyReported':True,'manualFieldsRemainUsable':True,'staleImeiResultRejected':True,'mobileWidth':390,'errors':errors},indent=2))
 context.close();browser.close();print('Lookup UI passed: missing deployment, no-key status, manual fallback, stale IMEI protection and mobile layout; endpoints were intercepted.')
