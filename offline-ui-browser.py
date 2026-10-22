"""Real local SQL + Chromium: offline reload/queue/replay. No production credentials/data."""
exec(open('tests/final-update-browser.py').read().split('with sync_playwright() as p:')[0])
from playwright.sync_api import expect
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,args=['--no-sandbox']);context=b.new_context(viewport={'width':1366,'height':768},accept_downloads=True)
 context.add_init_script('if(!localStorage.getItem("sb-staging-fixture-auth-token"))localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 assert context.request.post(backend+'/fixture/upgrade').ok
 dropped=[False];force_drop=[False]
 def route(r):
  if '/rest/v1/rpc/' in r.request.url:
   response=r.fetch(url=backend+'/rpc/'+r.request.url.rsplit('/',1)[-1])
   if force_drop[0] and r.request.url.endswith('/post_event'):
    force_drop[0]=False;dropped[0]=True;r.abort('failed');return
   r.fulfill(response=response);return
  r.fulfill(status=400,content_type='application/json',body='{}')
 context.route('https://staging-fixture.supabase.co/**',route)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto('http://localhost:4174/',wait_until='networkidle');expect(page.locator('.connection')).to_contain_text('Cloud confirmed')
 page.evaluate('navigator.serviceWorker.ready');page.wait_for_timeout(1000)
 def data():return context.request.get(backend+'/fixture/info').json()
 def add(n,cost='37000'):
  page.locator('.action-card').filter(has=page.get_by_role('heading',name='STOCK IN',exact=True)).click();page.get_by_placeholder('Scan IMEI here…',exact=True).fill(imei(n));page.get_by_label('Brand',exact=True).fill('Samsung');page.get_by_label('Model',exact=True).fill('A07');page.get_by_label('Storage',exact=True).fill('64GB');page.get_by_label('Purchase cost · PKR',exact=True).fill(cost)
  if page.locator('.date-confirm input').count():page.locator('.date-confirm input').check()
  page.get_by_role('button',name=__import__('re').compile(r'^(Save|Queue) handset$')).click()
  expect(page.locator('.form-message')).to_contain_text('awaiting cloud sync',ignore_case=True)
  page.get_by_role('button',name='Close form',exact=True).click()
 before=len(data()['snapshot']['handsets'])
 # Explicit slow-internet mode permits continuous local saves and no false confirmed stock.
 page.get_by_role('button',name='Work offline / slow internet',exact=True).click();add(46000);add(46001)
 expect(page.locator('.offline-tools')).to_contain_text('2 awaiting cloud sync');assert len(data()['snapshot']['handsets'])==before
 # Device-only queue export is separate from authoritative cloud backup.
 with page.expect_download() as d:page.get_by_role('button',name='Export device queue',exact=True).click()
 queue=json.loads(Path(d.value.path()).read_text());assert len(queue['entries'])==2;original_ids=[r['id'] for r in queue['entries']]
 # True offline navigation from the service worker; cache/auth/queue survive refresh.
 context.set_offline(True);page.reload(wait_until='domcontentloaded');expect(page.locator('.action-card')).to_have_count(8);expect(page.locator('.offline-tools')).to_contain_text('2 awaiting cloud sync');add(46002)
 expect(page.locator('.offline-tools')).to_contain_text('3 awaiting cloud sync');page.reload(wait_until='domcontentloaded');expect(page.locator('.offline-tools')).to_contain_text('3 awaiting cloud sync')
 context.set_offline(False);page.get_by_role('button',name='Reconnect & sync',exact=True).click();expect(page.locator('.offline-tools')).to_contain_text('0 awaiting cloud sync',timeout=30000);assert len(data()['snapshot']['handsets'])==before+3
 posted=[r['request_id'] for r in data()['requests']];assert all(posted.count(x)==1 for x in original_ids)
 # Simulate an RPC that commits but its response is lost; UUID is replayed, never new stock/payment.
 force_drop[0]=True
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='EXPENSE',exact=True)).click();page.get_by_label('Amount · PKR',exact=True).fill('500');page.get_by_label('Title / reason',exact=True).fill('Offline lost response fixture');page.get_by_role('button',name='Pay full',exact=True).click()
 if page.locator('.date-confirm input').count():page.locator('.date-confirm input').check()
 page.get_by_role('button',name='Save transaction',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);expect(page.locator('.offline-tools')).to_contain_text('0 awaiting cloud sync',timeout=30000)
 assert dropped[0];s=data()['snapshot'];expenses=[e for e in s['events'] if e['kind']=='expense' and e['payload']['title']=='Offline lost response fixture'];assert len(expenses)==1;assert len([m for m in s['movements'] if m['event_id']==expenses[0]['id']])==1
 # Local duplicate is rejected without another queued record.
 page.get_by_role('button',name='Work offline / slow internet',exact=True).click()
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='STOCK IN',exact=True)).click();page.get_by_placeholder('Scan IMEI here…',exact=True).fill(imei(46000));page.get_by_label('Brand',exact=True).fill('Samsung');page.get_by_label('Model',exact=True).fill('A07');page.get_by_label('Purchase cost · PKR',exact=True).fill('37000')
 if page.locator('.date-confirm input').count():page.locator('.date-confirm input').check()
 page.get_by_role('button',name=__import__('re').compile(r'^(Save|Queue) handset$')).click();expect(page.locator('.form-message')).to_contain_text('Duplicate');assert not errors,errors
 Path('artifacts/offline-ui-results.json').write_text(json.dumps({'environment':'fictional local PGlite with intercepted requests, fake auth; no live records touched','offlinePageReload':True,'durableQueueAfterReload':True,'threeQueuedHandsetsSyncedOnce':True,'deviceQueueExport':True,'lostCommitResponseReplayedWithoutDuplicateExpense':True,'localDuplicateRejected':True,'errors':errors},indent=2))
 context.close();b.close();print('Offline browser + real local SQL passed: offline reload, durable queue, export, reconnect replay and lost-response idempotency.')
