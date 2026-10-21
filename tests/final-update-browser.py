"""Final UI + real local SQL checks. Fictional fixture only; no production writes."""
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
 b=p.chromium.launch(headless=True,args=['--no-sandbox']);context=b.new_context(viewport={'width':1366,'height':768});context.add_init_script('if(!localStorage.getItem("sb-staging-fixture-auth-token"))localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 assert context.request.post(backend+'/fixture/upgrade').ok
 def route(route):
  if '/rest/v1/rpc/' in route.request.url:route.fulfill(response=route.fetch(url=backend+'/rpc/'+route.request.url.rsplit('/',1)[-1]));return
  route.fulfill(status=400,content_type='application/json',body='{}')
 context.route('https://staging-fixture.supabase.co/**',route)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto(os.getenv('QA_URL','http://localhost:4174/'),wait_until='networkidle')
 def info():return context.request.get(backend+'/fixture/info').json()['snapshot']
 def nav(name):
  if page.viewport_size['width']<950 and page.locator('.sidebar').evaluate('(e)=>e.getBoundingClientRect().left<0'):page.get_by_role('button',name='Toggle menu',exact=True).click()
  page.locator('.sidebar').get_by_role('button',name=name,exact=True).click()
 def date():
  check=page.locator('.date-confirm input');
  if check.count() and check.is_visible():check.check()
 def fits():
  modal=page.get_by_role('dialog');g=modal.evaluate('(e)=>{const b=e.querySelector(".modal-body"),r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,scroll:b.scrollHeight,client:b.clientHeight}}');assert g['top']>=0 and g['bottom']<=page.viewport_size['height']+1,g;assert g['scroll']<=g['client']+1,g
 expect(page.locator('.action-card')).to_have_count(8)
 cards=page.locator('.action-card').evaluate_all('xs=>xs.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})');assert len(set(round(c['y']) for c in cards))==2;assert len(set(round(c['h']) for c in cards))==1
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='STOCK IN',exact=True)).click();fits()
 for label in ['Purchase reference','Due date · optional','Notes · optional']:assert page.get_by_label(label,exact=True).count()==0,label
 assert page.locator('.scan-counters:visible').count()==0
 page.get_by_placeholder('Scan IMEI here…',exact=True).fill(imei(33000));page.get_by_label('Brand',exact=True).fill('Samsung');page.get_by_label('Model',exact=True).fill('A07');page.get_by_label('Storage',exact=True).fill('64GB');page.get_by_label('Purchase cost · PKR',exact=True).fill('37000');date();page.get_by_role('button',name='Save handset',exact=True).click();expect(page.locator('.form-message')).to_contain_text('added once');fits();assert len(info()['handsets'])==5
 page.get_by_role('button',name='Close form',exact=True).click()
 for name in ['SALE','USED STOCK IN','PENDING','BALANCE','EXPENSE','CASHBOOK']:
  page.locator('.action-card').filter(has=page.get_by_role('heading',name=name,exact=True)).click();fits();page.get_by_role('button',name='Close form',exact=True).click()
 nav('Purchase Report');page.get_by_role('button',name='Other resale inventory',exact=True).click();fits();page.get_by_role('button',name='Close form',exact=True).click();nav('Dashboard')
 # Expense edit/remove must update actual SQL, without a second full payment.
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='EXPENSE',exact=True)).click();page.get_by_label('Amount · PKR',exact=True).fill('1000');page.get_by_label('Title / reason',exact=True).fill('Rent UI fixture');page.get_by_role('button',name='Pay full',exact=True).click();date();page.get_by_role('button',name='Save transaction',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0)
 nav('Expense Report');page.get_by_label('Period',exact=True).select_option('All time');page.get_by_role('button',name='Edit',exact=True).click();fits();page.get_by_label('Corrected amount',exact=True).fill('1500');page.get_by_label('Corrected Cash payment',exact=True).fill('1500');page.get_by_label('Correction reason',exact=True).fill('Actual rent amount corrected')
 if page.get_by_label('Confirm correction date',exact=True).count():page.get_by_label('Confirm correction date',exact=True).check()
 page.get_by_role('button',name='Save correction',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);s=info();assert sum(float(x['amount']) for x in s['movements'] if x['account']=='Cash')==23500
 page.locator('button:has-text("Remove"):enabled').last.click();page.get_by_label('Correction reason',exact=True).fill('Remove incorrect expense fixture')
 if page.get_by_label('Confirm correction date',exact=True).count():page.get_by_label('Confirm correction date',exact=True).check()
 page.get_by_role('button',name='Remove entry',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);s=info();assert sum(float(x['amount']) for x in s['movements'] if x['account']=='Cash')==25000
 nav('Dashboard');page.get_by_role('button',name='Correct balance',exact=True).click();page.get_by_label('Actual correct balance',exact=True).fill('50000');page.get_by_label('Balance correction reason',exact=True).fill('Actual drawer count confirmed')
 if page.get_by_label('Confirm wallet date',exact=True).count():page.get_by_label('Confirm wallet date',exact=True).check()
 page.get_by_role('button',name='Set actual balance',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);assert sum(float(x['amount']) for x in info()['movements'] if x['account']=='Cash')==50000
 nav('Stock Report');page.get_by_label('Period',exact=True).select_option('All time');page.locator('.model-card').filter(has=page.get_by_role('heading',name='A07',exact=True)).click();assert page.get_by_role('button',name='Edit folder',exact=True).count()==0;assert page.get_by_role('button',name='Edit folder prices & details',exact=True).count()==0;page.get_by_role('button',name='Edit piece',exact=True).first.click();fits();page.get_by_label('Change Purchase cost · PKR',exact=True).check();page.get_by_label('Purchase cost · PKR',exact=True).fill('38000');page.get_by_label('Change Expected selling price · PKR',exact=True).check();page.get_by_label('Expected selling price · PKR',exact=True).fill('41000');page.get_by_label('Reason for edit',exact=True).fill('Verify piece cost and selling rate')
 if page.get_by_label('Confirm edit business date',exact=True).count():page.get_by_label('Confirm edit business date',exact=True).check()
 page.get_by_role('button',name='Save changes',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);assert any(float(h['cost'])==38000 and float(h['asking_price'] or 0)==41000 for h in info()['handsets'])
 # Narrow windows use explicit details/payment/confirmation stages.
 page.set_viewport_size({'width':390,'height':844});page.reload(wait_until='networkidle');page.locator('.action-card').filter(has=page.get_by_role('heading',name='STOCK IN',exact=True)).click();fits();expect(page.get_by_role('status').filter(has_text='Step')).to_contain_text('Step 1 of 3')
 page.get_by_placeholder('Scan IMEI here…',exact=True).fill(imei(33001));page.get_by_label('Brand',exact=True).fill('OPPO');page.get_by_label('Model',exact=True).fill('A6');page.get_by_label('Purchase cost · PKR',exact=True).fill('42000');page.get_by_role('dialog').get_by_role('button',name='Next',exact=True).click();fits();page.get_by_role('button',name='Pay full',exact=True).click();page.get_by_role('dialog').get_by_role('button',name='Next',exact=True).click();expect(page.locator('.entry-step-label')).to_contain_text('Step 3 of 3');assert len(info()['handsets'])==5;date();fits();page.get_by_role('button',name='Save handset',exact=True).click();expect(page.get_by_role('status').filter(has_text='Step')).to_contain_text('Step 1 of 3');page.get_by_role('button',name='Close form',exact=True).click();assert len(info()['handsets'])==6
 assert context.request.post(backend+'/fixture/fresh-start').ok
 page.get_by_title('Refresh cloud records',exact=True).count() # dashboard has no report toolbar; reload is authoritative.
 page.reload(wait_until='networkidle');s=info();assert not s['events'] and not s['handsets'] and not s['movements'];expect(page.locator('.cash-card>strong')).to_have_text('Rs. 0');assert page.locator('.action-card').count()==8;assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 page.set_viewport_size({'width':1366,'height':768});page.reload(wait_until='networkidle');page.locator('.action-card').filter(has=page.get_by_role('heading',name='STOCK IN',exact=True)).click();fits();page.screenshot(path='/tmp/patni-final-stock-form.png');page.get_by_role('button',name='Close form',exact=True).click();page.screenshot(path='/tmp/patni-final-zero-dashboard.png')
 assert not errors,errors
 Path('artifacts/final-update-ui-results.json').write_text(json.dumps({'environment':'fictional real local PostgreSQL; no live shop data changed','desktopViewport':'1366x768','allEightEntryFormsFitDesktop':True,'dashboardCardsEvenGrid':True,'removedFieldsAbsent':True,'zeroBadgesHidden':True,'stockSavedToSql':True,'expenseEditAndRemoveLinked':True,'walletActualBalanceSet':True,'duplicateFolderEditsRemoved':True,'pieceCostAndSellingRateEdited':True,'mobileThreeStepStockSaved':'390x844','freshStartDashboardZeroAfterReload':True,'errors':errors},indent=2))
 context.close();b.close();print('Final UI checks passed with real local PostgreSQL: compact forms, mobile steps, source edit/remove, wallet target and zero-state persistence. No production data touched.')
