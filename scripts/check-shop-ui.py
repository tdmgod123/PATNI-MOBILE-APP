"""Reproducible local browser validation. No production services or paid API calls.
Requires Python Playwright, system Chromium (or CHROMIUM_PATH), Node and npm ci.
"""
import os,shutil,socket,subprocess,sys,tempfile,time,urllib.request
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def free_port():
 with socket.socket() as s:s.bind(('127.0.0.1',0));return s.getsockname()[1]
def ready(url,process):
 client=urllib.request.build_opener(urllib.request.ProxyHandler({}))
 for _ in range(150):
  if process.poll() is not None:raise RuntimeError('Local validation service exited before becoming ready')
  try:
   with client.open(url,timeout=1) as response:
    if response.status==200:return
  except OSError:pass
  time.sleep(.2)
 raise RuntimeError('Local validation service did not become ready')
processes=[]
with tempfile.TemporaryDirectory(prefix='patni-ui-') as folder:
 handles=[]
 try:
  base=os.environ.copy();base['CHROMIUM_PATH']=base.get('CHROMIUM_PATH') or shutil.which('chromium') or shutil.which('google-chrome') or ''
  if not base['CHROMIUM_PATH']:raise RuntimeError('Install Chromium or set CHROMIUM_PATH')
  def start(command,env,log):
   handle=open(Path(folder)/log,'w');handles.append(handle);process=subprocess.Popen(command,cwd=ROOT,env=env,stdout=handle,stderr=subprocess.STDOUT);processes.append(process);return process
  fixture_port,qa_port,training_port=free_port(),free_port(),free_port()
  qa={**base,'MONEY_FIXTURE_PORT':str(fixture_port),'MONEY_FIXTURE_URL':f'http://127.0.0.1:{fixture_port}','VITE_SUPABASE_URL':'https://staging-fixture.supabase.co','VITE_SUPABASE_ANON_KEY':'sb_publishable_fixture_only','QA_URL':f'http://127.0.0.1:{qa_port}/'}
  fixture=start(['node','tests/money-fixture.mjs'],qa,'fixture.log');ready(qa['MONEY_FIXTURE_URL']+'/fixture/info',fixture)
  server=start(['node','node_modules/vite/bin/vite.js','--mode','qa','--host','127.0.0.1','--port',str(qa_port),'--strictPort'],qa,'qa.log');ready(qa['QA_URL'],server)
  wrapper="import os,runpy,sys;from playwright.sync_api import BrowserType;original=BrowserType.launch;BrowserType.launch=lambda self,**kwargs:original(self,**{**kwargs,'executable_path':os.environ['CHROMIUM_PATH']});runpy.run_path(sys.argv[1],run_name='__main__')"
  for test in ['tests/money-ui-browser.py','tests/email-ui-browser.py','tests/lookup-ui-browser.py']:
   print('Running '+test,flush=True);subprocess.run([sys.executable,'-c',wrapper,test],cwd=ROOT,env=qa,check=True)
  training={**base,'VITE_SUPABASE_URL':'','VITE_SUPABASE_ANON_KEY':'','APP_URL':f'http://127.0.0.1:{training_port}/'}
  server=start(['node','node_modules/vite/bin/vite.js','--mode','training','--host','127.0.0.1','--port',str(training_port),'--strictPort'],training,'training.log');ready(training['APP_URL'],server)
  print('Running tests/browser.py (training only)',flush=True);subprocess.run([sys.executable,'-c',wrapper,'tests/browser.py'],cwd=ROOT,env=training,check=True)
  print('All four local browser workflows passed.',flush=True)
 except Exception:
  for handle in handles:handle.flush()
  for log in Path(folder).glob('*.log'):print(log.name+':\n'+log.read_text()[-4000:],file=sys.stderr)
  raise
 finally:
  for process in reversed(processes):
   if process.poll() is None:
    process.terminate()
    try:process.wait(timeout=5)
    except subprocess.TimeoutExpired:process.kill();process.wait()
  for handle in handles:handle.close()
