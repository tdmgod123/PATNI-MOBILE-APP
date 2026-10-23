"""Used availability folders + prepaid supplier receipt against real local SQL. Fictional only."""
exec(open('tests/final-update-browser.py').read().split('with sync_playwright() as p:')[0])
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,args=['--no-sandbox']);context=b.new_context(viewport={'width':1366,'height':768})
 context.add_init_script('if(!localStorage.getItem("sb-staging-fixture-auth-token"))localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')');assert context.request.post(backend+'/fixture/upgrade').ok
 def route(r):
  if '/rest/v1/rpc/' in r.request.url:r.fulfill(response=r.fetch(url=backend+'/rpc/'+r.request.url.rsplit('/',1)[-1]));return
  r.fulfill(status=400,content_type='application/json',body='{}')
 context.route('https://staging-fixture.supabase.co/**',route)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto('http://localhost:4174/',wait_until='networkidle')
 def nav(name):page.locator('.sidebar').get_by_role('button',name=name,exact=True).click()
 def date():
  if page.locator('.date-confirm input').count():page.locator('.date-confirm input').check()
 def data():return context.request.get(backend+'/fixture/info').json()['snapshot']
 def fits():
  x=page.get_by_role('dialog').evaluate('(e)=>{const b=e.querySelector(".modal-body");return {scroll:b.scrollHeight,client:b.clientHeight}}');assert x['scroll']<=x['client']+1,x
 # Used report now opens available model folders and hides sold phones; history remains explicit.
 nav('Used Stock Report');expect(page.get_by_role('button',name='AVAILABLE USED STOCK',exact=True)).to_have_class('selected');expect(page.locator('.model-card')).to_have_count(1);page.locator('.model-card').click();expect(page.locator('tbody tr')).to_have_count(1);expect(page.locator('tbody')).to_contain_text(imei(15002));expect(page.locator('tbody')).not_to_contain_text(imei(15003))
 page.get_by_role('button',name='ACQUISITION HISTORY',exact=True).click();page.get_by_label('Period',exact=True).select_option('All time');expect(page.locator('tbody tr')).to_have_count(2)
 # Actual pending handover removes available used phone until restock.
 nav('Dashboard');page.locator('.action-card').filter(has=page.get_by_role('heading',name='PENDING',exact=True)).click();page.get_by_placeholder('Scan IMEI here…',exact=True).fill(imei(15002));page.get_by_label('Receiving shopkeeper',exact=True).fill('Fixture receiving shop');date();page.get_by_role('button',name='Save transaction',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0)
 nav('Used Stock Report');expect(page.locator('.model-card')).to_have_count(0);nav('Pending Report');page.get_by_label('Period',exact=True).select_option('All time');page.get_by_role('button',name='Restock',exact=True).click();nav('Used Stock Report');expect(page.locator('.model-card')).to_have_count(1)
 # Cashbook advance, then receiving a phone uses existing money instead of Pay full again.
 nav('Dashboard');page.locator('.action-card').filter(has=page.get_by_role('heading',name='CASHBOOK',exact=True)).click();page.get_by_label('Movement type',exact=True).select_option('supplier_advance');page.get_by_label('Amount · PKR',exact=True).fill('100000');page.get_by_label('Person / party',exact=True).fill('Market supplier fixture');page.get_by_label('Title / reason',exact=True).fill('Advance for ordered phone');page.get_by_role('button',name='Pay full',exact=True).click();date();page.get_by_role('button',name='Save transaction',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0)
 before=data();cash_before=sum(float(m['amount']) for m in before['movements'] if m['account']=='Cash');advance=next(o for o in before['obligations'] if o['party']=='Market supplier fixture')
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='USED STOCK IN',exact=True)).click();page.get_by_placeholder('Scan IMEI here…',exact=True).fill(imei(54000));page.get_by_label('Brand',exact=True).fill('Samsung');page.get_by_label('Model',exact=True).fill('S24');page.get_by_label('Storage',exact=True).fill('256GB');page.get_by_label('Purchase cost · PKR',exact=True).fill('100000');page.get_by_label('Apply earlier supplier advance',exact=True).select_option(advance['id']);expect(page.get_by_label('Advance applied · PKR',exact=True)).to_have_value('100000');expect(page.get_by_role('button',name='Pay full',exact=True)).to_be_disabled();fits();date();page.get_by_role('button',name='Save handset',exact=True).click();expect(page.locator('.form-message')).to_contain_text('added once');page.get_by_role('button',name='Close form',exact=True).click()
 after=data();assert len(after['handsets'])==len(before['handsets'])+1;assert sum(float(m['amount']) for m in after['movements'] if m['account']=='Cash')==cash_before;assert next(o for o in after['obligations'] if o['id']==advance['id'])['settled']==100000
 nav('Purchase Report');page.get_by_label('Period',exact=True).select_option('All time');row=page.locator('tbody tr').filter(has_text=imei(54000));expect(row).to_contain_text('100,000');expect(row.get_by_role('button',name='Record payment',exact=True)).to_be_disabled()
 nav('Cashbook Report');expect(page.locator('th').filter(has_text='Movement qty')).to_have_count(1);expect(page.locator('tfoot td').nth(6)).to_have_text('')
 nav('Daily Report');expect(page.locator('.closing-panel')).to_contain_text('creates no sale, expense or cash movement');assert not errors,errors
 page.set_viewport_size({'width':390,'height':844});page.reload(wait_until='networkidle');page.get_by_role('button',name='Toggle menu',exact=True).click();nav('Used Stock Report');assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390;expect(page.locator('.model-card')).to_have_count(2)
 Path('artifacts/stock-advance-ui-results.json').write_text(json.dumps({'environment':'fictional real local PGlite SQL, intercepted APIs; no live shop data','usedAvailableFolderDefault':True,'soldAndPendingExcluded':True,'acquisitionHistoryPreserved':True,'pendingRestockUpdatesFolders':True,'supplierAdvanceAppliedWithoutSecondCashOut':True,'fullyCoveredPurchasePaymentDisabled':True,'advancedFormFits1366x768':True,'cashbookQuantityNotAnInventoryGrandTotal':True,'mobileFoldersFit390':True,'errors':errors},indent=2))
 context.close();b.close();print('Used stock + advance browser tests passed with real SQL; no live data touched.')
