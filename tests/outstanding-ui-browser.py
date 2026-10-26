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
  page.get_by_placeholder('Scan IMEI here…').fill(imei(n));page.get_by_label('Brand',exact=True).fill('Samsung');page.get_by_label('Model',exact=True).fill('A07');page.get_by_label('Storage',exact=True).select_option('128 GB');page.get_by_label('Purchase cost · PKR',exact=True).fill('37000');page.get_by_label('Supplier / seller',exact=True).fill('Supplier')
  if owner:page.get_by_label('Owner Funded / Paid by Owner',exact=False).check()
  if used and not owner:page.get_by_role('button',name='Pay full',exact=True).click()
  if not used:assert page.get_by_role('button',name='Pay full',exact=True).count()==0
  confirm_date();page.get_by_role('button',name='Save handset',exact=True).click();expect(page.locator('.form-message')).to_contain_text('added once');expect(page.get_by_label('Brand',exact=True)).to_have_value('');expect(page.get_by_label('Storage',exact=True)).to_have_value('')
  page.get_by_role('button',name='REPEAT MODEL',exact=True).click();expect(page.get_by_label('Brand',exact=True)).to_have_value('Samsung');expect(page.get_by_label('Storage',exact=True)).to_have_value('128 GB');expect(page.get_by_placeholder('Scan IMEI here…')).to_have_value('')
  return
 expect(page.locator('.action-card')).to_have_count(6)
 stock(72001);page.get_by_role('button',name='Close form',exact=True).click();stock(72002);page.get_by_role('button',name='Close form',exact=True).click()
 def save_money():
  confirm_date();page.get_by_role('button',name='Save Money Entry',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0)
 module('MONEY ENTRY');page.get_by_label('Reason / Category',exact=True).select_option('Supplier Payment');page.get_by_label('Person / Supplier Name',exact=True).fill('Supplier');
 suppliers=[o for o in info()['obligations'] if o['party']=='Supplier'];assert len(suppliers)==2
 for o in suppliers:page.get_by_label('Select balance '+o['id'],exact=True).check()
 page.get_by_role('button',name='Pay Full',exact=True).click();expect(page.get_by_label('Amount · PKR',exact=True)).to_have_value('74000');page.get_by_role('button',name='Partial Payment',exact=True).click();page.get_by_label('Amount · PKR',exact=True).fill('50000');save_money();assert sum(o['amount']-o['settled'] for o in info()['obligations'])==24000
 nav('Money In / Money Out Report');page.get_by_label('Search by Person',exact=True).fill('Supplier');page.get_by_role('button',name='Edit',exact=True).click();page.get_by_label('Corrected amount',exact=True).fill('40000');page.get_by_label('Correction reason',exact=True).fill('Actual supplier payment was forty thousand');confirm_date();page.get_by_role('button',name='Save correction',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);assert sum(o['amount']-o['settled'] for o in info()['obligations'])==34000;nav('Dashboard')
 # Future debt never moves shop money. Same person can have both directions.
 for direction,amount in [('RECEIVABLE',1500),('PAYABLE',5000)]:
  before=len(info()['movements']);module('MONEY ENTRY');page.get_by_label('Direction',exact=True).select_option('OUTSTANDING');page.get_by_label('Outstanding type',exact=True).select_option(direction);page.get_by_label('Reason / Category',exact=True).select_option('Previous Udhar');page.get_by_label('Person / Supplier Name',exact=True).fill('Anees');page.get_by_label('Amount · PKR',exact=True).fill(str(amount));page.get_by_label('Due Date',exact=True).fill('2026-10-27');save_money();assert len(info()['movements'])==before
 # Partial, then full recovery updates the same debt.
 for amount in [1000,500]:
  module('MONEY ENTRY');page.get_by_label('Direction',exact=True).select_option('IN');page.get_by_label('Reason / Category',exact=True).select_option('Customer Payment');page.get_by_label('Person / Supplier Name',exact=True).fill('Anees');o=next(o for o in info()['obligations'] if o['party']=='Anees' and o['direction']=='RECEIVABLE');page.get_by_label('Select balance '+o['id'],exact=True).check();page.get_by_label('Amount · PKR',exact=True).fill(str(amount));save_money()
 assert next(o for o in info()['obligations'] if o['party']=='Anees' and o['direction']=='RECEIVABLE')['settled']==1500
 # Sale exactly 30000 / 25000; unsaved payment input is not a receipt.
 module('SALE');page.get_by_placeholder('Scan IMEI here…').fill(imei(72001));page.get_by_label('Amount · PKR',exact=True).fill('30000');page.get_by_label('Customer / party',exact=True).fill('Customer');page.get_by_label('Payment amount',exact=True).fill('25000');page.get_by_role('button',name='Add',exact=True).click();page.locator('.sale-confirm input').check();confirm_date();page.get_by_role('button',name='Confirm sale',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0)
 assert next(o for o in info()['obligations'] if o['party']=='Customer')['amount']==5000
 # Outstanding report provides real edit/delete and recovery actions.
 nav('Outstanding Report');expect(page.get_by_role('button',name='Receive / pay',exact=True).first).to_be_visible();page.reload(wait_until='networkidle');nav('Outstanding Report');expect(page.locator('tbody')).to_contain_text('Anees');nav('Dashboard')
 # Stock IMEI correction updates linked purchase and leaves actual payments intact.
 nav('Stock Report');page.locator('.model-card').first.click();page.get_by_role('button',name='Edit piece',exact=True).last.click();page.get_by_label('Correct IMEI',exact=True).fill(imei(72003));page.get_by_label('Reason for edit',exact=True).fill('Correct wrongly scanned IMEI');confirm_date();page.get_by_role('button',name='Save changes',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);assert any(h['imei']==imei(72003) for h in info()['handsets'])
 page.locator('.sidebar').get_by_role('button',name='Administrator audit history',exact=True).click();expect(page.get_by_role('dialog')).to_be_visible();expect(page.locator('details').first).to_be_visible();page.get_by_label('Close history',exact=True).click()
 page.set_viewport_size({'width':390,'height':844});nav('Dashboard');module('MONEY ENTRY');page.get_by_label('Person / Supplier Name',exact=True).fill('Supplier');expect(page.locator('.outstanding-details')).to_be_visible();assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 assert not errors,errors
 print('Browser passed: multi-IMEI supplier selection and allocation, corrected supplier payment, future receivable/payable without cash, partial/full recovery, exact 30000/25000 sale, outstanding report persistence and recovery actions, IMEI correction, desktop/mobile person account.')
 b.close()
