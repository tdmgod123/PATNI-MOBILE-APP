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
 for removed in ['Balance Report','Purchase Report','Cashbook Report','Opening balances']:assert page.locator('.sidebar').get_by_role('button',name=removed,exact=True).count()==0
 stock(71001);page.get_by_label('Supplier / seller',exact=True).fill('Supplier');page.get_by_placeholder('Scan IMEI here…').fill(imei(71002));page.get_by_placeholder('Scan IMEI here…').press('Enter');expect(page.locator('.form-message')).to_contain_text(imei(71002)+' added once');page.get_by_role('button',name='Close form',exact=True).click()
 stock(71003,used=True);page.get_by_role('button',name='Close form',exact=True).click();stock(71004,owner=True);page.get_by_role('button',name='Close form',exact=True).click();assert len(info()['handsets'])==4
 # Lookup only fills brand/model, with no prior storage/cost/supplier leakage.
 module('STOCK IN');page.get_by_placeholder('Scan IMEI here…').fill(imei(71009));page.get_by_role('button',name='Lookup',exact=True).click();expect(page.get_by_label('Brand',exact=True)).to_have_value('OPPO');expect(page.get_by_label('Model',exact=True)).to_have_value('A6')
 for label in ['Storage','Purchase cost · PKR','Supplier / seller']:expect(page.get_by_label(label,exact=True)).to_have_value('')
 page.get_by_role('button',name='Close form',exact=True).click()
 # Pending handover keeps the phone out of completed sales, and Restock restores it.
 module('PENDING');page.get_by_placeholder('Scan IMEI here…').fill(imei(71003));page.get_by_label('Receiving shopkeeper',exact=True).fill('Shopkeeper');confirm_date();page.get_by_role('button',name='Save transaction',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);nav('Pending Report');page.get_by_role('button',name='Restock',exact=True).click();expect(page.get_by_role('button',name='Restock',exact=True)).to_have_count(0);nav('Dashboard')
 # Full and partial sales collect only money received.
 for n,paid in [(71001,45000),(71002,20000)]:
  module('SALE');page.get_by_placeholder('Scan IMEI here…').fill(imei(n));page.get_by_label('Amount · PKR',exact=True).fill('45000');page.get_by_label('Customer / party',exact=True).fill('Customer')
  if paid==45000:page.get_by_role('button',name='Pay full',exact=True).click()
  else:page.get_by_label('Payment amount',exact=True).fill(str(paid));page.get_by_role('button',name='Add',exact=True).click()
  page.locator('.sale-confirm input').check();confirm_date();page.get_by_role('button',name='Confirm sale',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0)
 def money_entry(direction,reason,person,amount,linked=False):
  module('MONEY ENTRY');page.get_by_label('Direction',exact=True).select_option(direction);page.get_by_label('Reason / Category',exact=True).select_option(reason);page.get_by_label('Person / Supplier Name',exact=True).fill(person)
  if linked:page.get_by_label('Outstanding record',exact=True).select_option(index=1)
  page.get_by_label('Amount · PKR',exact=True).fill(str(amount));confirm_date();page.get_by_role('button',name='Save Money Entry',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0)
 money_entry('OUT','Loan Given','Sahib',50000);money_entry('IN','Loan Recovery','Sahib',10000,True);money_entry('OUT','Supplier Payment','Supplier',10000,True);money_entry('OUT','Other Payment','Anees',1000)
 nav('Money In / Money Out Report');expect(page.locator('.money-summary')).to_contain_text('75,000');page.get_by_label('Search by Person',exact=True).fill('Anees');expect(page.locator('.money-out tbody tr')).to_have_count(1)
 page.get_by_role('button',name='Edit',exact=True).click();page.get_by_label('Corrected amount',exact=True).fill('1500');page.get_by_label('Correction reason',exact=True).fill('Correct recorded payment');confirm_date();page.get_by_role('button',name='Save correction',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);expect(page.locator('.money-out tbody')).to_contain_text('1,500')
 page.get_by_role('button',name='Delete',exact=True).click();page.get_by_label('Correction reason',exact=True).fill('Delete mistaken payment');confirm_date();page.get_by_role('button',name='Remove entry',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);expect(page.locator('.money-out tbody tr')).to_have_count(0);page.reload(wait_until='networkidle');nav('Money In / Money Out Report');page.get_by_label('Search by Person',exact=True).fill('Anees');expect(page.locator('.money-out tbody tr')).to_have_count(0)
 page.get_by_label('Search by Person',exact=True).fill('');
 page.evaluate('window.print=()=>window.__printRequested=true');page.get_by_role('button',name='Print Report',exact=True).click();assert page.evaluate('window.__printRequested')
 page.get_by_label('Period',exact=True).select_option('Yesterday');expect(page.locator('.money-out tbody tr')).to_have_count(0);page.get_by_label('Period',exact=True).select_option('Today')
 with page.expect_download() as download:page.get_by_role('button',name='Excel',exact=True).click()
 assert download.value.suggested_filename.endswith('.xlsx')
 nav('Stock Report');page.locator('.model-card').first.click();page.get_by_role('button',name='Edit piece',exact=True).click();page.get_by_label('Change Storage',exact=True).check();page.get_by_label('Storage',exact=True).select_option('256 GB');page.get_by_label('Reason for edit',exact=True).fill('Correct selected storage');confirm_date();page.get_by_role('button',name='Save changes',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);assert any(h['storage']=='256 GB' for h in info()['handsets'])
 # Deleting an edited unsold piece unwinds only its own edits, retaining audit history.
 page.locator('.model-card').first.click();page.get_by_role('button',name='Delete',exact=True).click();page.get_by_label('Correction reason',exact=True).fill('Remove incorrect owner funded handset');confirm_date();page.get_by_role('button',name='Remove entry',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);page.reload(wait_until='networkidle');nav('Stock Report');expect(page.locator('.model-card')).to_have_count(0)
 # Mobile layout and form controls.
 page.set_viewport_size({'width':390,'height':844});nav('Dashboard');module('MONEY ENTRY');expect(page.get_by_role('dialog')).to_be_visible();assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390;page.get_by_role('button',name='Close',exact=True).click();nav('Money In / Money Out Report');assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 assert not errors,errors
 print('Browser passed: blank forms, repeat scanning, five storage choices, owner funding, used full payment, full/partial sales, linked money entry, edit/delete persistence, Excel, stock edit, desktop/mobile; local SQL only.')
 b.close()
