import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1366,'height':920})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 url=os.getenv('APP_URL','http://localhost:4173/')
 page.goto(url,wait_until='networkidle')
 expect(page.get_by_role('heading',name='PATNI MOBILE ZONE',exact=True)).to_be_visible()
 expect(page.get_by_text('Business entry is locked',exact=True)).to_be_visible()
 expect(page.get_by_role('button',name='Continue with Google · setup required',exact=True)).to_be_disabled()
 assert page.locator('.action-card').count()==0
 assert page.locator('.summary').count()==0
 assert '200,000' not in page.locator('body').inner_text()
 assert '99,500' not in page.locator('body').inner_text()
 assert 'Explore sample workspace' not in page.locator('body').inner_text()
 page.screenshot(path='artifacts/production-setup-required.png',full_page=True)
 page.get_by_role('link',name='Open activation instructions').evaluate('(a)=>{a.target="_self"}')
 page.get_by_role('link',name='Open activation instructions').click()
 expect(page.locator('body')).to_contain_text('NO GO')
 page.goto(url,wait_until='networkidle')
 page.reload(wait_until='networkidle')
 expect(page.get_by_text('Business entry is locked',exact=True)).to_be_visible()
 mobile=b.new_page(viewport={'width':390,'height':844},is_mobile=True)
 mobile.goto(url,wait_until='networkidle')
 assert mobile.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 mobile.screenshot(path='artifacts/production-mobile.png',full_page=True)
 assert not errors,errors
 Path('artifacts/production-browser-results.json').write_text(json.dumps({'anonymousNoBusinessData':True,'noSampleFigures':True,'signInDisabledWithoutCloud':True,'refreshStillLocked':True,'mobileWidth':390,'errors':errors},indent=2))
 b.close();print('Production safety checks passed: no anonymous business records, no sample figures, no fake Google login, refresh lock, readable mobile screen.')
