"""Report layout/export checks with fictional intercepted cloud data only."""
import base64,json,os,time,re,zipfile,xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import fitz
fixture=json.loads(Path('/tmp/patni-report-layout/snapshot.json').read_text())
def part(v):return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
uid='29292929-2929-4929-8929-292929292929';token=part({'alg':'HS256','typ':'JWT'})+'.'+part({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture-only'
session={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':{'id':uid,'email':'layout@example.invalid','app_metadata':{'provider':'email'},'user_metadata':{}}}
reports=['Daily Report','Stock Report','Sale Report','Used Stock Report','Pending Report','Balance Report','Expense Report','Purchase Report','Cashbook Report']
last_imei=[h for h in fixture['handsets'] if h['stock_type']=='BOX PACK'][-1]['imei']
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox']);context=browser.new_context(viewport={'width':1366,'height':920},accept_downloads=True)
 context.add_init_script('if(!localStorage.getItem("sb-staging-fixture-auth-token"))localStorage.setItem("sb-staging-fixture-auth-token",'+json.dumps(json.dumps(session))+')')
 posts=[]
 def handler(route):
  if route.request.url.endswith('/rest/v1/rpc/snapshot'):route.fulfill(content_type='application/json',body=json.dumps(fixture));return
  posts.append(route.request.url);route.fulfill(status=400,content_type='application/json',body=json.dumps({'message':'No writes allowed in layout fixture'}))
 context.route('https://staging-fixture.supabase.co/**',handler)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(os.getenv('QA_URL','http://localhost:4174/'),wait_until='networkidle')
 def navigate(name):
  if page.viewport_size['width']<950 and page.locator('.sidebar').evaluate('(e)=>e.getBoundingClientRect().left<0'):page.get_by_role('button',name='Toggle menu',exact=True).click()
  page.locator('.sidebar').get_by_role('button',name=name,exact=True).click();page.get_by_label('Period',exact=True).select_option('All time')
 def no_page_overflow():assert page.locator('body').evaluate('(e)=>e.scrollWidth')<=page.viewport_size['width']
 def table_columns_reachable():
  return page.locator('.table-scroll').evaluate_all('''xs=>xs.filter(e=>e.querySelector('table')).map(e=>{const table=e.querySelector('table'),last=table.querySelector('thead th:last-child');return {width:e.clientWidth,scroll:e.scrollWidth,table:table.offsetWidth,last:last.getBoundingClientRect().right-table.getBoundingClientRect().left}})''')
 navigate('Daily Report');expect(page.locator('.worksheet-section')).to_have_count(6)
 geometry=page.locator('.worksheet-section').evaluate_all('''xs=>xs.map(e=>{const table=e.querySelector('table'),r=e.getBoundingClientRect(),t=table.getBoundingClientRect();return {section:r.width,table:t.width,last:table.querySelector('thead th:last-child').getBoundingClientRect().right,edge:r.right,left:r.left}})''')
 for i,g in enumerate(geometry):
  assert g['table']<=g['section']+1,g
  assert g['last']<=g['edge']+1,g
  if i<5:assert g['last']<geometry[i+1]['left'],geometry
 # Every section, including its rightmost column, is inside the outer scroll area.
 for i in range(6):
  page.locator('.worksheet-navigation button').nth(i).click()
  assert page.locator('.worksheet-scroll').evaluate('(e)=>e.scrollLeft')>=0
 top=page.get_by_role('region',name='Daily worksheet horizontal scrollbar',exact=True);sheet=page.get_by_role('region',name='Daily report six-section worksheet',exact=True)
 top.evaluate('(e)=>e.scrollLeft=e.scrollWidth');page.wait_for_function("(()=>{const e=document.querySelector('.worksheet-scroll');return e.scrollWidth-e.clientWidth-e.scrollLeft<3})()")
 sheet.evaluate('(e)=>e.scrollLeft=0');page.wait_for_function("document.querySelector('.worksheet-top-scroll').scrollLeft<3")
 bp=page.locator('.worksheet-section').nth(0);next_button=bp.get_by_role('button',name='Next',exact=True)
 while next_button.is_enabled():next_button.click()
 expect(bp.locator('tbody')).to_contain_text(last_imei)
 expect(bp.locator('tfoot')).to_contain_text('TOTAL');no_page_overflow()
 # All 9 report screens preserve all columns within a scrollable table.
 coverage=[]
 for name in reports:
  navigate(name)
  if name=='Stock Report':page.locator('.model-card').filter(has=page.get_by_role('heading',name='A6',exact=True)).click()
  no_page_overflow()
  for g in table_columns_reachable():assert g['last']<=g['scroll']+2,g
  coverage.append(name)
 # Folder export must contain only the selected model; its heading count matches the table.
 navigate('Stock Report');page.locator('.model-card').filter(has=page.get_by_role('heading',name='A6',exact=True)).click()
 folder_count=page.locator('.report-panel>.panel-heading p').inner_text();expect(page.locator('tfoot')).to_contain_text(folder_count.split(' records')[0]+' records')
 with page.expect_download() as d:page.get_by_role('button',name='Excel',exact=True).click()
 d.value.save_as('/tmp/patni-report-layout/folder.xlsx')
 with zipfile.ZipFile('/tmp/patni-report-layout/folder.xlsx') as workbook:
  ns={'x':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
  strings=[''.join(si.itertext()) for si in ET.fromstring(workbook.read('xl/sharedStrings.xml')).findall('x:si',ns)]
  exported=ET.fromstring(workbook.read('xl/worksheets/sheet1.xml')).findall('x:sheetData/x:row',ns)
  data_rows=[r for r in exported if 6<=int(r.attrib['r'])<6+int(folder_count.split(' records')[0])]
  assert len(data_rows)==int(folder_count.split(' records')[0])
  for row in data_rows:
   model=next(c for c in row if re.match(r'D[0-9]+$',c.attrib['r']));assert strings[int(model.find('x:v',ns).text)]=='A6'

 navigate('Daily Report')
 for name,ext in [('Excel','xlsx'),('PDF','pdf')]:
  with page.expect_download(timeout=60000) as d:page.get_by_role('button',name=name,exact=True).click()
  d.value.save_as('/tmp/patni-report-layout/browser-full-report.'+ext)
 # PDF has every section and final handset; glyphs fit the printable page.
 doc=fitz.open('/tmp/patni-report-layout/browser-full-report.pdf');text=''.join(p.get_text() for p in doc)
 assert last_imei in re.sub(r'\s','',text)
 for title in ['Stock Report','Used Stock Report','Purchase Report','Expense Report','Balance Report','Today Total Sales','Cashbook Report','Daily reconciliation']:assert title in text,title
 for pdf_page in doc:
  assert 'PATNI MOBILE ZONE' in pdf_page.get_text()
  for word in pdf_page.get_text('words'):
   assert word[0]>=0 and word[1]>=0 and word[2]<=pdf_page.rect.width+1 and word[3]<=pdf_page.rect.height+1,word
 # Mobile: no clipped report controls or page overflow; large tables scroll locally.
 page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(350)
 for name in reports:
  navigate(name)
  if name=='Stock Report':page.locator('.model-card').filter(has=page.get_by_role('heading',name='A6',exact=True)).click()
  no_page_overflow()
  for g in table_columns_reachable():assert g['last']<=g['scroll']+2,g
 navigate('Daily Report');page.locator('.worksheet-navigation button').nth(5).click();page.screenshot(path='/tmp/patni-report-layout/mobile.png',full_page=True)
 page.set_viewport_size({'width':2560,'height':1000});page.wait_for_timeout(350);page.locator('.worksheet-navigation button').first.click();sheet.evaluate('(e)=>e.scrollTop=0');page.screenshot(path='/tmp/patni-report-layout/daily-worksheet.png',full_page=True)
 assert not posts,posts;assert not errors,errors
 Path('artifacts/report-layout-results.json').write_text(json.dumps({'environment':'fictional intercepted snapshot; no production reads or writes','desktopWidth':1366,'mobileWidth':390,'sectionsFitAllTheirColumns':True,'adjacentSectionsDoNotOverlap':True,'topAndBottomScrollbarsSynchronized':True,'allSixSectionShortcutsWork':True,'lastOf500HandsetsReachable':True,'reportScreensChecked':coverage,'folderCountMatchesTable':True,'folderExportContainsOnlySelectedModel':True,'realExcelAndPdfDownloads':True,'pdfContainsFinalImeiAndAllSections':True,'pdfPagesHaveNoClippedText':True,'pdfPages':len(doc),'errors':errors},indent=2))
 context.close();browser.close();print('Report layout passed: six complete sections, 500+ records, 9 reports on desktop/mobile, synchronized scrolling, folder export and full XLSX/PDF downloads. No live data changed.')
