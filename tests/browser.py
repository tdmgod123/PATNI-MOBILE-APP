"""Run against npm run dev:training using Python Playwright. Requires installed Chromium.
PLAYWRIGHT_BROWSERS_PATH=/workspace/.browser-cache python3 tests/browser.py
"""
import json,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def imei(n):
 b='35678901'+str(n).zfill(6)
 for c in range(10):
  value=b+str(c);total=0
  for i,v in enumerate(value):
   x=int(v)*(2 if i%2 else 1);total+=x//10+x%10
  if total%10==0:return value

with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(os.getenv('APP_URL','http://localhost:5173/'),wait_until='networkidle')
 expect(page.get_by_role('heading',name='Your shop, at a glance.')).to_be_visible()
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='STOCK IN',exact=True)).click()
 page.get_by_label('Brand',exact=True).fill('Samsung')
 page.get_by_label('Model',exact=True).fill('Galaxy A07')
 page.get_by_label('Storage',exact=True).select_option('64 GB')
 page.get_by_label('Purchase cost · PKR',exact=True).fill('37000')
 page.get_by_label('Supplier / seller',exact=True).fill('Training supplier')
 check=page.locator('.date-confirm input')
 if check.count() and check.is_visible():check.check()
 page.get_by_role('button',name='REPEAT MODEL',exact=True).click()
 scan=page.locator('.scan-input input')
 for i in range(700,710):
  if i==707:page.get_by_label('Storage',exact=True).select_option('128 GB')
  scan.fill(imei(i));scan.press('Enter')
  expect(page.locator('.scan-counters > div').nth(1).locator('strong')).to_have_text(str(i-699))
 scan.fill(imei(700));scan.press('Tab')
 expect(page.locator('.form-message')).to_contain_text('Duplicate IMEI')
 expect(page.locator('.scan-counters > div').nth(2).locator('strong')).to_have_text('1')
 page.get_by_role('button',name='Close form',exact=True).click()
 page.locator('.global-search input').fill('Samsung Galaxy A07')
 expect(page.locator('.search-results')).to_contain_text('64 GB')
 expect(page.locator('.search-results')).to_contain_text('128 GB')
 page.locator('.global-search input').fill('')
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='SALE',exact=True)).click()
 scan=page.locator('.scan-input input');scan.fill(imei(700));scan.press('Enter')
 expect(page.locator('.handset-preview')).to_contain_text('Galaxy A07')
 page.get_by_label('Amount · PKR',exact=True).fill('40000')
 page.get_by_role('button',name='Pay full',exact=True).click()
 page.locator('.sale-confirm input').check()
 check=page.locator('.date-confirm input')
 if check.count() and check.is_visible():check.check()
 page.get_by_role('button',name='Confirm sale',exact=True).click()
 expect(page.locator('.transaction-modal')).to_have_count(0)
 # Open every other operational screen.
 for key in ['USED STOCK IN','PENDING','EXPENSE']:
  page.locator('.action-card').filter(has=page.get_by_role('heading',name=key,exact=True)).click()
  expect(page.locator('.transaction-modal')).to_be_visible()
  page.get_by_role('button',name='Close form',exact=True).click()
 page.locator('.action-card').filter(has=page.get_by_role('heading',name='MONEY ENTRY',exact=True)).click()
 expect(page.get_by_role('dialog',name='Money Entry',exact=True)).to_be_visible()
 page.get_by_role('button',name='Close',exact=True).click()
 # Every dedicated report renders without JavaScript errors.
 for report in ['Daily Report','Stock Report','Sale Report','Used Stock Report','Pending Report','Expense Report','Money In / Money Out Report']:
  page.locator('.sidebar').get_by_role('button',name=report,exact=True).click()
  expect(page.get_by_role('heading',name=report,exact=True).first).to_be_visible()
  if report=='Daily Report':expect(page.locator('.worksheet-section')).to_have_count(6)
 page.locator('.sidebar').get_by_role('button',name='Daily Report',exact=True).click()
 for kind in ['Excel','PDF']:
  with page.expect_download() as download_info:page.get_by_role('button',name=kind,exact=True).click()
  item=download_info.value;destination=Path('artifacts/browser-'+item.suggested_filename);item.save_as(destination)
  assert destination.stat().st_size>1000
 page.locator('.sidebar').get_by_role('button',name='Dashboard',exact=True).click()
 page.screenshot(path='artifacts/dashboard.png',full_page=True)
 assert not errors,errors
 # Manual backup and safe restoration can be exercised in the disposable workspace.
 page.locator('.sidebar').get_by_role('button',name='Backup & Restore',exact=True).click()
 with page.expect_download() as backup_info:page.get_by_role('button',name='Export all data',exact=True).click()
 backup_path=Path('artifacts/browser-backup.json');backup_info.value.save_as(backup_path)
 page.once('dialog',lambda d:d.accept());page.get_by_role('button',name='Create empty practice workspace',exact=True).click()
 page.locator('input[type=file]').set_input_files(backup_path)
 expect(page.get_by_role('button',name='Validate & restore',exact=True)).to_be_enabled()
 page.once('dialog',lambda d:d.accept());page.get_by_role('button',name='Validate & restore',exact=True).click()
 expect(page.locator('.toast')).to_contain_text('Backup validated and restored')
 page.locator('.sidebar').get_by_role('button',name='Dashboard',exact=True).click()
 # Sample mode explicitly documents reset, never claims durable saving.
 page.reload(wait_until='networkidle');expect(page.locator('.demo-banner')).to_contain_text('reset on refresh')
 expect(page.locator('.summary').first).to_contain_text('200,000')
 mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1)
 mobile.goto(os.getenv('APP_URL','http://localhost:5173/'),wait_until='networkidle')
 assert mobile.locator('body').evaluate('(e)=>e.scrollWidth')<=390
 expect(mobile.locator('.action-card')).to_have_count(6)
 mobile.screenshot(path='artifacts/mobile.png',full_page=True)
 mobile.context.set_offline(True)
 expect(mobile.locator('.warning-banner').filter(has_text='Offline. New entries stay on this device')).to_be_visible()
 if os.getenv('TEST_PWA')=='1':
  mobile.context.set_offline(False)
  mobile.evaluate('navigator.serviceWorker.ready')
  mobile.reload(wait_until='networkidle')
  mobile.context.set_offline(True)
  mobile.reload(wait_until='domcontentloaded')
  expect(mobile.get_by_role('heading',name='Your shop, at a glance.')).to_be_visible()
 Path('artifacts/browser-results.json').write_text(json.dumps({'browser':'Chromium','repeatScans':10,'duplicateRejected':True,'salePosted':True,'reportsRendered':7,'exportsDownloaded':['xlsx','pdf'],'mobileWidth':390,'manualRestore':True,'errors':errors},indent=2))
 browser.close();print('Browser checks passed: 10 scans, duplicate rejection, sale, all modules, 7 reports, XLSX/PDF, mobile layout, offline notice.')
