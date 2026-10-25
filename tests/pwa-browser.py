"""Production app-shell validation. No sign-in, provider calls or business writes.
Run after npm run build against a production preview using APP_URL.
"""
import os,shutil
from playwright.sync_api import sync_playwright,expect
url=os.getenv('APP_URL','http://127.0.0.1:4196/').rstrip('/')+'/'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
 context=browser.new_context(viewport={'width':390,'height':844},is_mobile=True);page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url,wait_until='networkidle');expect(page.get_by_role('heading',name='PATNI MOBILE ZONE',exact=True)).to_be_visible()
 assert page.locator('.action-card').count()==0
 assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 for path in ['manifest.webmanifest','sw.js','icon.svg','icon-192.png','icon-512.png']:
  response=page.request.get(url+path);assert response.ok,(path,response.status)
 page.evaluate('navigator.serviceWorker.ready');page.wait_for_function('navigator.serviceWorker.controller!==null');page.reload(wait_until='networkidle')
 # Real Vite preview responses use Vary: Origin. Offline module/CSS fetches must
 # match their pre-cached same-origin assets despite the differing Origin header.
 context.set_offline(True);page.reload(wait_until='domcontentloaded');expect(page.get_by_role('heading',name='PATNI MOBILE ZONE',exact=True)).to_be_visible()
 assert page.locator('.action-card').count()==0
 assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 assert not errors,errors
 browser.close();print('Production PWA passed: anonymous gate, mobile width, shell assets and offline reload without JavaScript errors.')
