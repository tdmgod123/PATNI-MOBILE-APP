"""Email login UI with intercepted APIs only: no real email is sent."""
import base64,json,os,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def part(value):return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')
uid='22222222-2222-4222-8222-222222222222'
token=part({'alg':'HS256','typ':'JWT'})+'.'+part({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture-not-a-real-signature'
session={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':{'id':uid,'email':'owner@example.invalid','app_metadata':{'provider':'email'},'user_metadata':{}}}
state={'events':[],'handsets':[],'obligations':[],'movements':[],'journal':[],'closings':[],'opening_runs':[],'settings':{'business_name':'PATNI MOBILE ZONE','email':'owner@example.invalid'},'launch':{'environment':'PRODUCTION','trading_enabled':False,'opening_complete':False,'owner_start_available':True},'launch_checks':[]}
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
 context=browser.new_context(viewport={'width':390,'height':844},is_mobile=True)
 counts={'send':0,'verify':0,'snapshot':0}
 def handler(route):
  path=route.request.url.split('?')[0]
  if path.endswith('/auth/v1/otp'):
   counts['send']+=1
   assert route.request.post_data_json['email']=='owner@example.invalid'
   if counts['send']==1:route.fulfill(status=429,content_type='application/json',body=json.dumps({'error_code':'over_email_send_rate_limit','msg':'Email rate limit exceeded'}));return
   route.fulfill(content_type='application/json',body='{}');return
  if path.endswith('/auth/v1/verify'):
   counts['verify']+=1
   body=route.request.post_data_json
   assert body['type']=='email' and body['email']=='owner@example.invalid'
   if body['token']!='123456':route.fulfill(status=403,content_type='application/json',body=json.dumps({'error_code':'otp_expired','msg':'Token has expired or is invalid'}));return
   route.fulfill(content_type='application/json',body=json.dumps(session));return
  if path.endswith('/rest/v1/rpc/snapshot'):
   counts['snapshot']+=1;route.fulfill(content_type='application/json',body=json.dumps(state));return
  route.fulfill(status=400,content_type='application/json',body=json.dumps({'message':'Unexpected intercepted request'}))
 context.route('https://staging-fixture.supabase.co/**',handler)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(os.getenv('QA_URL','http://localhost:4174/'),wait_until='networkidle')
 expect(page.get_by_role('button',name='Send login code',exact=True)).to_be_visible()
 assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 assert page.locator('.action-card').count()==0
 page.get_by_label('Owner email',exact=True).fill('  OWNER@example.invalid  ')
 # Email inputs trim surrounding whitespace on the browser side as well.
 page.get_by_role('button',name='Send login code',exact=True).click()
 expect(page.get_by_role('alert')).to_contain_text('Email limit reached')
 assert page.locator('.action-card').count()==0
 page.get_by_role('button',name='Send login code',exact=True).click()
 expect(page.get_by_label('Email login code',exact=True)).to_be_visible()
 expect(page.get_by_role('button',name='Resend in 60s',exact=True)).to_be_disabled()
 page.get_by_label('Email login code',exact=True).fill('000000')
 page.get_by_role('button',name='Verify code and sign in',exact=True).click()
 expect(page.get_by_role('alert')).to_contain_text('invalid or expired')
 assert page.locator('.action-card').count()==0
 page.get_by_label('Email login code',exact=True).fill('123456')
 page.get_by_role('button',name='Verify code and sign in',exact=True).click()
 expect(page.get_by_role('heading',name='Start your shop workspace',exact=True)).to_be_visible()
 assert page.locator('.action-card').count()==6
 assert 'PRODUCTION LAUNCH CHECKS' not in page.locator('body').inner_text()
 page.reload(wait_until='networkidle')
 expect(page.get_by_role('heading',name='Start your shop workspace',exact=True)).to_be_visible()
 assert counts['snapshot']>=2
 assert not errors,errors
 Path('artifacts/email-ui-results.json').write_text(json.dumps({'environment':'intercepted APIs; no real email delivery or live token verified','rateLimitVisible':True,'invalidCodeDenied':True,'emailCodeSessionLoadsOwnerSnapshot':True,'sessionSurvivesReload':True,'technicalChecklistRemoved':True,'mobileWidth':390,'counts':counts,'errors':errors},indent=2))
 context.close();browser.close();print('Email UI passed with intercepted APIs: rate limits, invalid codes, verified session gate, persistent reload, mobile layout and simplified startup.')
