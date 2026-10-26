"""Run money-fixture.mjs and Vite qa on 4184 with staging-fixture public config first.
Uses installed system Chromium; all business writes go to disposable local PGlite.
"""
import base64,json,time,os
from playwright.sync_api import sync_playwright,expect

def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
def imei(n):
 b='35678901'+str(n).zfill(6);total=sum((int(c)*2)//10+(int(c)*2)%10 if i%2 else int(c) for i,c in enumerate(b));return b+str((-total)%10)
backend=os.getenv('MONEY_FIXTURE_URL','http://127.0.0.1:4185')
uid='19191919-1919-4919-8919-191919191919';token=part({'alg':'HS256','typ':'JWT'})+'.'+part({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture-only'
session={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':{'id':uid,'email':'owner@example.com','app_metadata':{'provider':'email'},'user_metadata':{}}}
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);context=b.new_context(viewport={'width':1440,'height':1000});context.add_init_script('localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 def route(r):
  if '/functions/v1/tac-lookup' in r.request.url:r.fulfill(status=200,content_type='application/json',body=json.dumps({'brand':'OPPO','model':'A6','source':'local fixture'}));return
  if '/rest/v1/rpc/' in r.request.url:r.fulfill(response=r.fetch(url=backend+'/rpc/'+r.request.url.rsplit('/',1)[-1]));return
  r.fulfill(status=400,content_type='application/json',body='{}')
 context.route('https://staging-fixture.supabase.co/**',route);page=context.new_page();page.set_default_timeout(10000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto(os.getenv('QA_URL','http://127.0.0.1:4184/'),wait_until='networkidle')
 def info():return context.request.get(backend+'/fixture/info').json()['snapshot']
 def nav(name):
  if page.viewport_size['width']<950 and page.locator('.sidebar').evaluate('(e)=>e.getBoundingClientRect().left<0'):page.get_by_role('button',name='Toggle menu',exact=True).click()
  page.locator('.sidebar').get_by_role('button',name=name,exact=True).click()
 def module(name):
  page.locator('.action-card').filter(has=page.get_by_role('heading',name=name,exact=True)).click()
 def confirm_date():
  for c in page.locator('label.checkbox').all():
   if 'confirm' in c.inner_text().lower() and c.is_visible():c.locator('input[type=checkbox]').check()
 def stock(n,used=False,owner=False):
  module('USED STOCK IN' if used else 'STOCK IN');expect(page.get_by_label('Storage',exact=True)).to_have_value('')
  for label in ['Brand','Model','Purchase cost · PKR','Supplier / seller']:expect(page.get_by_label(label,exact=True)).to_have_value('')
  assert page.get_by_label('Storage',exact=True).locator('option').all_text_contents()==['Select storage','32 GB','64 GB','128 GB','256 GB','512 GB']
  page.get_by_placeholder('Scan IMEI here…').fill(imei(n));page.get_by_label('Brand',exact=True).fill('Samsung');page.get_by_label('Model',exact=True).fill('A07');page.get_by_label('Storage',exact=True).select_option('128 GB');page.get_by_label('Purchase cost · PKR',exact=True).fill('20000');page.get_by_label('Supplier / seller',exact=True).fill('Supplier')
  if owner:page.get_by_label('Owner Funded / Paid by Owner',exact=False).check()
  if used and not owner:page.get_by_role('button',name='Pay full',exact=True).click()
  if not used:assert page.get_by_role('button',name='Pay full',exact=True).count()==0
  confirm_date();page.get_by_role('button',name='Save handset',exact=True).click();expect(page.locator('.form-message')).to_contain_text('added once');expect(page.get_by_label('Brand',exact=True)).to_have_value('');expect(page.get_by_label('Storage',exact=True)).to_have_value('')
  page.get_by_role('button',name='REPEAT MODEL',exact=True).click();expect(page.get_by_label('Brand',exact=True)).to_have_value('Samsung');expect(page.get_by_label('Storage',exact=True)).to_have_value('128 GB');expect(page.get_by_placeholder('Scan IMEI here…')).to_have_value('')
  return
 # Use only fictional local purchases; selected methods must survive save.
 for n in range(74001,74007):stock(n);page.get_by_role('button',name='Close form',exact=True).click()
 def begin_sale(n):
  module('SALE');page.get_by_placeholder('Scan IMEI here…').fill(imei(n));page.get_by_label('Amount · PKR',exact=True).fill('22000');page.get_by_label('Customer / party',exact=True).fill('Partial Sale Test')
 def saved(n,expected_payments,expected_due):
  s=info();sale=next(e for e in s['events'] if e['kind']=='sale' and not e.get('reversed_by') and e['payload']['imei']==imei(n));assert sale['payload']['amount']==22000;assert sale['payload']['payments']==expected_payments,(sale['payload']['payments'],expected_payments);debt=next((o for o in s['obligations'] if o['id']==sale['id']),None);assert (debt['amount']-debt['settled'] if debt else 0)==expected_due;assert sum(m['amount'] for m in s['movements'] if m['event_id']==sale['id'])==sum(x['amount'] for x in expected_payments);assert sum(1 for r in context.request.get(backend+'/fixture/info').json()['requests'] if r['p']['kind']=='sale' and r['p']['imei']==imei(n))==1
 for n,account in [(74001,'Cash'),(74002,'Bank')]:
  begin_sale(n);page.get_by_label('Payment account',exact=True).select_option(account);page.get_by_label('Payment amount',exact=True).fill('17000')
  if account=='Bank':
   page.wait_for_timeout(450);page.reload(wait_until='networkidle');page.get_by_role('button',name='Resume entry',exact=True).click();expect(page.get_by_label('Amount · PKR',exact=True)).to_have_value('22000');expect(page.get_by_label('Payment amount',exact=True)).to_have_value('17000');expect(page.get_by_label('Payment account',exact=True)).to_have_value('Bank')
  before=len(info()['events']);page.locator('.sale-confirm input').check();confirm_date();page.get_by_role('button',name='Confirm sale',exact=True).click();expect(page.get_by_role('dialog')).to_be_visible();expect(page.locator('.form-message')).to_contain_text('Click Add');assert len(info()['events'])==before
  page.get_by_role('button',name='Add',exact=True).click();expect(page.get_by_label('Outstanding after sale',exact=True)).to_have_text('Rs. 5,000');expect(page.get_by_label('Payment amount',exact=True)).to_have_value('');page.locator('.sale-confirm input').check();confirm_date()
  page.locator('.transaction-modal form').evaluate('(form)=>{form.requestSubmit();form.requestSubmit()}');expect(page.get_by_role('dialog')).to_have_count(0);saved(n,[{'account':account,'amount':17000}],5000)
  expect(page.locator('.money-dashboard .money-in')).to_contain_text('17,000' if n==74001 else '34,000');expect(page.locator('.follow-row').filter(has_text='Money to collect')).to_contain_text('5,000' if n==74001 else '10,000');expect(page.locator('.summary').filter(has_text='Gross profit')).to_contain_text('2,000' if n==74001 else '4,000');expect(page.locator('.summary').filter(has_text='Today’s net sales')).to_contain_text('22,000' if n==74001 else '44,000')
 # Full credit is still explicit and valid; full-payment control clears stale input.
 begin_sale(74003);page.locator('.sale-confirm input').check();confirm_date();page.get_by_role('button',name='Confirm sale',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);saved(74003,[],22000)
 begin_sale(74004);page.get_by_label('Payment amount',exact=True).fill('17000');page.get_by_role('button',name='Pay full',exact=True).click();expect(page.get_by_label('Payment amount',exact=True)).to_have_value('');page.locator('.sale-confirm input').check();confirm_date();page.get_by_role('button',name='Confirm sale',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);saved(74004,[{'account':'Cash','amount':22000}],0)
 begin_sale(74005)
 for account,amount in [('Cash',10000),('Cash',2000),('Bank',5000)]:
  page.get_by_label('Payment account',exact=True).select_option(account);page.get_by_label('Payment amount',exact=True).fill(str(amount));page.get_by_role('button',name='Add',exact=True).click()
 expect(page.locator('.payment-line')).to_have_count(2);expect(page.get_by_label('Outstanding after sale',exact=True)).to_have_text('Rs. 5,000');page.locator('.sale-confirm input').check();confirm_date();page.get_by_role('button',name='Confirm sale',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);saved(74005,[{'account':'Cash','amount':12000},{'account':'Bank','amount':5000}],5000)
 # Mobile Next cannot discard an unadded payment on the way to confirmation.
 page.set_viewport_size({'width':390,'height':844});begin_sale(74006);page.get_by_role('button',name='Next',exact=True).click();expect(page.locator('.entry-step-label')).to_contain_text('Step 2 of 3');page.get_by_label('Payment account',exact=True).select_option('Bank');page.get_by_label('Payment amount',exact=True).fill('17000');page.get_by_role('button',name='Next',exact=True).click();expect(page.locator('.entry-step-label')).to_contain_text('Step 2 of 3');expect(page.locator('.form-message')).to_contain_text('Click Add');page.get_by_role('button',name='Add',exact=True).click();page.get_by_role('button',name='Next',exact=True).click();expect(page.locator('.entry-step-label')).to_contain_text('Step 3 of 3');expect(page.locator('.sale-confirm')).to_contain_text('5,000');page.locator('.sale-confirm input').check();confirm_date();page.get_by_role('button',name='Confirm sale',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);saved(74006,[{'account':'Bank','amount':17000}],5000)
 page.reload(wait_until='networkidle');nav('Money In / Money Out Report');expect(page.locator('.money-summary')).to_contain_text('90,000');assert not errors,errors
 print('Partial-sale browser passed: unadded 17000 blocked without saving; Cash/Bank 22000/17000/5000, draft reload, split payments, full credit/full payment, repeated Save and mobile Next all verified against local SQL.')
 b.close()
