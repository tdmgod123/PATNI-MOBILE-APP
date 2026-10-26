import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { Smartphone, LayoutDashboard, CalendarDays, Package, ShoppingBag, RefreshCw, Clock3, Wallet, Receipt, ArrowDownLeft, ArrowUpRight, BookOpen, Settings, Database, Search, ChevronRight, ChevronDown, Menu, X, Plus, Check, CheckCircle2, AlertCircle, ArrowRight, ScanLine, Cloud, ShieldCheck, Download, FileSpreadsheet, FileText, Folder, LogOut, Loader2, ArrowLeftRight, ExternalLink, ChevronLeft, History, Lock, WifiOff } from 'lucide-react';
import { ACCOUNTS, money, sum, businessDate, closedHours, shiftDate, clock, validIMEI, emptyState, seedDemo, applyDemo, getMetrics, salesActivity } from './engine';
import { REPORTS, reportData, groupPhones, col } from './reports';
import { configured, supabase, reviewOnly, rpc, draft, syncBookEpoch, projectKey, rememberedSession } from './cloud';
import { watchCloudRefresh } from './cloud-refresh';
import {deviceScope,readOutbox,changeOutbox,cacheSnapshot,cachedSnapshot,clearSnapshot,deviceRecord,retainDeviceStorage,retireOutbox} from './offline-store';
import {appendQueued,drainOutbox,isConnectionError,QUEUE_KINDS} from './outbox';
import {OfflineQueue} from './OfflineQueue';
import { OwnerLogin } from './OwnerLogin';
import { StockEditor } from './StockEditor';
import { StockEditSetup } from './StockEditSetup';
import {EntryCorrection,WalletCorrection,entrySource} from './EntryCorrection';
import {ReportEntryActions} from './ReportEntryActions';
import { LookupConnection } from './LookupConnection';
import { lookupError } from './lookup';
import {addActualPayment,assertPaymentAdded,hasPendingPayment} from './payment-entry';
import {transactionPartyError,canReviewUnpaidStock,pendingStockDraft} from './transaction-validation';
import { download, exportReport } from './exports';
import './styles.css';
import {MoneyEntry,MoneyReport} from './MoneyEntry';
import {MONEY_REPORT,moneyReport} from './money';
import {STORAGE_OPTIONS,normalizeStorage} from './storage';
import {SetupRequired,CloudGate,LaunchStatus,OpeningBalances} from './launch';
const TRAINING=import.meta.env.MODE==='training';
const icons = [CalendarDays, Package, ShoppingBag, RefreshCw, Clock3, Receipt, Wallet];
const modules = [{
  name: 'STOCK IN',
  key: 'stock',
  icon: Package,
  color: 'blue',
  desc: 'Add box-pack phones',
  hint: 'Scan & receive'
}, {
  name: 'SALE',
  key: 'sale',
  icon: ShoppingBag,
  color: 'green',
  desc: 'Sell a phone, record payment',
  hint: 'Scan & sell'
}, {
  name: 'USED STOCK IN',
  key: 'used',
  icon: RefreshCw,
  color: 'purple',
  desc: 'Receive pre-owned phones',
  hint: 'Used inventory'
}, {
  name: 'PENDING',
  key: 'pending',
  icon: Clock3,
  color: 'amber',
  desc: 'Phones out with shopkeepers',
  hint: 'Hand over & track'
}, {
  name: 'MONEY ENTRY', key: 'money', icon: Wallet, color: 'cyan', desc: 'Receive, pay or recover money', hint: 'Linked to the right person'
}, {
  name: 'EXPENSE',
  key: 'expense',
  icon: Receipt,
  color: 'rose',
  desc: 'Record shop expenses',
  hint: 'Daily operating costs'
}];
const formatDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric'
});
function Badge({
  children
}) {
  const text = String(children || '—');
  return <span className={'badge ' + (text === 'AVAILABLE' || text === 'PAID' || text === 'SETTLED' ? 'green' : text === 'SOLD' || text === 'OVERDUE' || text === 'UNPAID' ? 'rose' : 'blue')}><i />{text.replaceAll('_', ' ')}</span>;
}
function Field({
  label,
  children,
  hint,
  ...props
}) {
  return <label className="field"><span>{label}</span>{children ? React.Children.map(children, child => React.isValidElement(child) && ['input', 'select', 'textarea'].includes(child.type) ? React.cloneElement(child, {
      'aria-label': label
    }) : child) : <input aria-label={label} {...props} />}  {hint && <small>{hint}</small>}</label>;
}
function App() {
  const [state, setState] = useState(() => TRAINING&&!configured ? seedDemo() : emptyState()),
    [session, setSession] = useState(null),
    [authReady, setAuthReady] = useState(!configured),
    [trainingMode, setDemo] = useState(TRAINING&&!configured),
    [page, setPage] = useState('Dashboard'),
    [nav, setNav] = useState(() => window.innerWidth >= 950),
    [modal, setModal] = useState(null),
    [lastModel, setLastModel] = useState(null),
    [query, setQuery] = useState(''),
    [online, setOnline] = useState(navigator.onLine),
    [sync, setSync] = useState(configured ? 'Sign in required' : 'Sample workspace'),
    [notice, setNotice] = useState(null),
    [loading, setLoading] = useState(false),
    [recovery, setRecovery] = useState(null),
    [unconfirmed, setUnconfirmed] = useState(null),
    [updated, setUpdated] = useState(null),
    [history, setHistory] = useState(null),
    [stockEditSetup,setStockEditSetup] = useState(null),
    [install, setInstall] = useState(null);
  const demo=TRAINING&&trainingMode;
  const [authorized,setAuthorized]=useState(false),[cloudError,setCloudError]=useState('');
  const ownerSessionId=session?.user?.id;
  const scope=ownerSessionId?deviceScope(projectKey,ownerSessionId):null;
  const [queue,setQueue]=useState([]),[workingOffline,setWorkingOffline]=useState(false),[cachedAt,setCachedAt]=useState(null),[syncing,setSyncing]=useState(false),[offlineReady,setOfflineReady]=useState(false);
  const syncLock=useRef(false),refreshFlight=useRef(null),scopeRef=useRef(scope);scopeRef.current=scope;
  const reloadQueue=async()=>{if(scope){const rows=await readOutbox(scope);setQueue(rows);return rows;}return [];};
  const unconfirmedRef=useRef(unconfirmed);unconfirmedRef.current=unconfirmed;
  const busy = useRef(false),
    stateRef = useRef(state);
  stateRef.current = state;
  const [period, setPeriod] = useState('Today'),
    [from, setFrom] = useState(businessDate()),
    [to, setTo] = useState(businessDate()),
    [opts, setOpts] = useState({
      current: true
    }),
    [folder, setFolder] = useState(null);
  const notify = (message, type = 'success') => {
    setNotice({
      message,
      type
    });
  };
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(t);
  }, [notice]);
  const refresh = async () => {
    if (demo) return;
    if(navigator.onLine===false)throw Object.assign(Error('Offline · showing last confirmed records'),{code:'NETWORK'});
    if(refreshFlight.current)return refreshFlight.current;
    const selectedScope=scopeRef.current;
    const run=(async()=>{
    setLoading(true);
    try {
      const s = await rpc('snapshot');
      if(selectedScope!==scopeRef.current)throw Error('Owner session changed. Reload this workspace.');
      if(!s.launch)throw Error('Apply the production-launch migration before enabling business use.');
      const epochChanged = await syncBookEpoch(s.launch.ledger_epoch);
      if (epochChanged || (stateRef.current.launch && stateRef.current.launch.ledger_epoch !== s.launch.ledger_epoch)) {
        setModal(null);setUnconfirmed(null);setRecovery(null);setHistory(null);setStockEditSetup(null);
        setQuery('');setFolder(null);setPage('Dashboard');setLastModel(null);
        if(selectedScope){await deviceRecord('last-model:'+selectedScope,()=>undefined);setQueue(await retireOutbox(selectedScope,s.launch.ledger_epoch));}
        notify('Shop records were reset. Start a fresh stock entry; old test requests have been cleared.');
      }
      stateRef.current = s;
      setState(s);
      setAuthorized(true);setCloudError('');
      setSync('Cloud confirmed');
      setUpdated(new Date());
      if(selectedScope){try{await cacheSnapshot(selectedScope,s);setCachedAt(null)}catch{notify('Cloud records loaded, but offline storage is unavailable. Keep internet connected.','error');}}
      const pending = await draft('get');
      if (pending?.type === 'pending' && s.events.some(e => e.id === pending.id)) {
        await draft('delete');
        setUnconfirmed(null);
        setRecovery(null);
        setModal(null);
      }
      const last=s.events.filter(e=>['stock','opening_stock'].includes(e.kind)).at(-1);
      const lastPhone=s.handsets.find(h=>h.acquired_event===last?.id);
      setLastModel(last?{...last.payload,...(lastPhone || {})}:null);
      return s;
    } catch (e) {
      setCloudError(e.message);setSync('Cloud unavailable · cached records');
      if(!isConnectionError(e)){setAuthorized(false);if(selectedScope)await clearSnapshot(selectedScope);}
      else if(selectedScope){const cached=await cachedSnapshot(selectedScope);if(cached&&selectedScope===scopeRef.current){stateRef.current=cached.snapshot;setState(cached.snapshot);setAuthorized(true);setCachedAt(cached.at);}}
      if(!stateRef.current.launch)notify(e.message,'error');
      throw e;
    } finally {
      setLoading(false);
    }})();
    refreshFlight.current=run;try{return await run}finally{refreshFlight.current=null}
  };
  const syncDevice=async()=>{
    if(!scope||demo||syncLock.current||busy.current||unconfirmedRef.current||workingOffline||navigator.onLine===false)return;
    const run=async()=>{syncLock.current=true;setSyncing(true);try{
      await drainOutbox({read:()=>readOutbox(scope),change:fn=>changeOutbox(scope,fn),snapshot:refresh,post:(p,id)=>{if(scope!==scopeRef.current)throw Object.assign(Error('Owner session changed. Sign in as the original queue owner.'),{code:'OWNER_CHANGED'});return rpc('post_event',{p,request_id:id})},onChange:reloadQueue});
      if(!busy.current)await refresh();
    }catch(e){setSync('Awaiting connection');}finally{syncLock.current=false;setSyncing(false)}};
    if(navigator.locks)await navigator.locks.request('patni-outbox:'+scope,{ifAvailable:true},lock=>lock?run():null);else await run();
  };
  const toggleOffline=async()=>{const next=!workingOffline;setWorkingOffline(next);setSync(next?'Device entry mode · cached records':'Reconnecting…');if(scope)await deviceRecord('offline-mode:'+scope,()=>next);if(!next&&navigator.onLine&&(await readOutbox(scope)).length===0)await refresh().catch(()=>{});};
  const cancelQueued=async(row)=>{
    if(!confirm('Remove this queued entry? Any real money/phone movement still needs a correct business record.'))return;
    const run=async()=>{const current=(await readOutbox(scope)).find(x=>x.id===row.id);if(!current)return;
      if(current.attempts>0){if(current.status!=='blocked')throw Error('This request may already have committed. Reconnect and retry the same ID.');if(!['P0001','P0002','23505','23514','22P02','22003'].includes(current.errorCode))throw Error('This request needs review; export the device queue. It cannot safely be discarded yet.');const latest=await refresh();if(latest.events.some(e=>e.id===row.id))throw Error('Entry is already committed. Use its report correction instead.');}
      await changeOutbox(scope,xs=>xs.filter(x=>x.id!==row.id));await reloadQueue();
    };try{if(navigator.locks)await navigator.locks.request('patni-outbox:'+scope,{ifAvailable:true},lock=>{if(!lock)throw Error('Sync is running. Wait and review the queue.');return run()});else{throw Error('Use an updated Chrome browser to safely remove queued entries.');}}catch(e){notify(e.message,'error');}
  };
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    const installHandler = e => {
      e.preventDefault();
      setInstall(e);
    };
    window.addEventListener('beforeinstallprompt', installHandler);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>setOfflineReady(true)).catch(()=>notify('Offline app download failed. Keep internet connected and reload.','error'));
    if (configured) {
      const restore=navigator.onLine===false?Promise.resolve({data:{session:rememberedSession()}}):supabase.auth.getSession();
      const remembered=rememberedSession();if(remembered){setSession(remembered);setAuthReady(true);}
      restore.then(({
        data,error
      }) => {
        setSession(data.session);
        if(error)notify(error.message,'error');
        setAuthReady(true);
      }).catch(e=>{setAuthReady(true);notify('Sign-in could not be restored: '+e.message,'error')});
      const {
        data
      } = supabase.auth.onAuthStateChange((_e, s) => {
        setSession(s);
        setAuthReady(true);
      });
      return () => {
        data.subscription.unsubscribe();
        window.removeEventListener('online', on);
        window.removeEventListener('offline', on);
        window.removeEventListener('beforeinstallprompt', installHandler);
      };
    }
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
      window.removeEventListener('beforeinstallprompt', installHandler);
    };
  }, []);
  useEffect(() => {
    setAuthorized(false);setState(TRAINING&&demo?seedDemo():emptyState());
    setQueue([]);setCachedAt(null);
    if(!demo&&session){let cancelled=false;(async()=>{try{
      const selectedScope=deviceScope(projectKey,session.user.id),cached=await cachedSnapshot(selectedScope);
      if(cancelled)return;
      if(cached){stateRef.current=cached.snapshot;setState(cached.snapshot);setAuthorized(true);setCachedAt(cached.at);setSync('Cached records · not live');}
      const model=await deviceRecord('last-model:'+selectedScope);if(model&&model.ledger_epoch===cached?.snapshot?.launch?.ledger_epoch)setLastModel(model);
      const mode=!!(await deviceRecord('offline-mode:'+selectedScope));if(cancelled)return;setWorkingOffline(mode);await reloadQueue();
      const x=await draft('get');if(x?.type==='pending')setUnconfirmed(x);else if(x)setRecovery(x);
      await retainDeviceStorage();
      if(navigator.onLine!==false&&!mode)await refresh();
      else if(!cached)setCloudError('Open this device online and sign in once before offline use.');
    }catch(e){if(!cancelled)setCloudError(e.message)}})();return()=>{cancelled=true}}

  // Token renewal must not unmount forms or reset report filters for the same owner.
  }, [ownerSessionId, demo]);
  useEffect(() => {
    if (!session || demo) return;
    return watchCloudRefresh({refresh:async()=>{if(workingOffline)return;if((await readOutbox(scope)).length)await syncDevice();else await refresh();},canRefresh:()=>!busy.current&&!syncLock.current,pollMs:30000});
  }, [ownerSessionId, demo,workingOffline]);
  useEffect(()=>{if(!scope||workingOffline||!queue.length)return;const timer=setTimeout(()=>syncDevice(),1200);return()=>clearTimeout(timer);},[scope,workingOffline,queue.length]);
  useEffect(() => {
    const handler = e => {
      if (busy.current || unconfirmed) {
        e.preventDefault();
        e.returnValue = 'A transaction is not yet confirmed';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [unconfirmed]);
  const changePage = p => {
    setPage(p);
    if(['Stock Report','Used Stock Report'].includes(p)){setPeriod('Today');setFrom(businessDate());setTo(businessDate());}
    setFolder(null);
    setQuery('');
    setOpts(['Stock Report','Used Stock Report'].includes(p) ? {
      current: true
    } : {});
    if (window.innerWidth < 900) setNav(false);
  };
  const choosePeriod = v => {
    setPeriod(v);
    const today = businessDate();
    let a = today,
      b = today;
    if (v === 'Yesterday') a = b = shiftDate(today, -1);
    if (v === 'This month') a = today.slice(0, 7) + '-01';
    if (v === 'Previous month') {
      b = shiftDate(today.slice(0, 7) + '-01', -1);
      a = b.slice(0, 7) + '-01';
    }
    if (v === 'All time') {
      a = '';
      b = '9999-12-31';
    }
    setFrom(a);
    setTo(b);
  };
  const submit = async (p, retry = null) => {
    if(reviewOnly)throw Object.assign(Error('Read-only review: transactions and corrections are disabled until owner-approved testing.'),{code:'READ_ONLY'});
    if (busy.current) throw Error('A scan is still saving. This scan has not been accepted; scan it again after confirmation.');
    if(!demo&&syncLock.current&&!QUEUE_KINDS.has(p.kind))throw Error('Wait for device sync before correcting records.');
    if (unconfirmed && !retry) throw Error('Resolve the unconfirmed transaction before entering another.');
    if(!demo&&(!navigator.onLine||workingOffline)&&!QUEUE_KINDS.has(p.kind))throw Error('Reconnect before editing/removing confirmed records or correcting balances.');
    const partyError = transactionPartyError(retry?.payload || p);
    if (partyError) throw Error(partyError);
    busy.current = true;
    const id = retry?.id || crypto.randomUUID();
    try {
      if (demo) {
        const next = applyDemo(stateRef.current, p, id);
        stateRef.current = next;
        setState(next);
        return id;
      }
      const epoch = stateRef.current.launch?.ledger_epoch;
      if (retry) {
        p = retry.payload;
        if (epoch && p.ledger_epoch !== epoch) throw Error('The shop was reset. Reload and start a new entry; do not retry an old test request.');
      } else if (epoch) p = {...p,ledger_epoch:epoch};
      if(!retry&&!QUEUE_KINDS.has(p.kind)&&(await readOutbox(scope)).length)throw Error('Sync the device queue before correcting confirmed records.');
      const item = {
        type: 'pending',
        ledger_epoch: p.ledger_epoch || null,
        payload: p,
        id
      };
      const enqueue=async(status='queued')=>{
        const queued={...item,status,attempts:status==='uncertain'?1:0,created_at:new Date().toISOString()};
        const rows=await changeOutbox(scope,xs=>appendQueued(xs,queued,stateRef.current));setQueue(rows);
        await draft('delete');setUnconfirmed(null);setRecovery(null);setSync('Awaiting cloud sync');return {id,queued:true};
      };
      if(!retry&&(!navigator.onLine||workingOffline||syncLock.current||(await readOutbox(scope)).length))return await enqueue();
      await draft('put', item);
      setUnconfirmed(item);
      setSync('Saving…');
      try {await rpc('post_event', {p,request_id:id});}
      catch(error){
        if(!retry&&QUEUE_KINDS.has(p.kind)&&isConnectionError(error))return await enqueue('uncertain');
        // A definite PostgreSQL rejection rolls the atomic correction back.
        // Network/unknown results keep their durable retry ID.
        if(['amend','remove','wallet_adjustment','stock_edit','imei_correction','settle_batch'].includes(p.kind)&&['P0001','P0002','23514','23505','22P02'].includes(error.code)){
          await draft('delete');setUnconfirmed(null);setSync('Not saved — review correction');
        }
        throw error;
      }
      await draft('delete');
      setUnconfirmed(null);
      setRecovery(null);
      try {
        await refresh();
      } catch {
        setSync('Saved; refresh needed');
        notify('Transaction committed. Reload the cloud records when connected.', 'error');
      }
      return id;
    } finally {
      busy.current = false;
    }
  };
  const openStockEdit = async (imei,group=false,rethrow=false) => {
    if(demo){notify('Stock editing is available in the cloud owner workspace.','error');return false;}
    if (busy.current || unconfirmed) {notify('Resolve the unconfirmed transaction first.','error');return;}
    try {
      const latest=await refresh();
      if(!latest.launch?.stock_edit_available){setStockEditSetup({imei,group});return false;}
      const phone=latest.handsets.find(h=>h.imei===imei);
      if(!phone)throw Error('Handset was not found. Refresh stock records.');
      const targets=group?latest.handsets.filter(h=>h.brand===phone.brand&&h.model===phone.model&&h.stock_type===phone.stock_type&&h.status==='AVAILABLE'):[phone];
      if(!targets.length || targets.some(h=>!['AVAILABLE','PENDING','SOLD'].includes(h.status)))throw Error('Select active handsets.');
      setStockEditSetup(null);setHistory(null);setModal({key:'stock_edit',prefill:{targets}});return true;
    } catch(error){notify(error.message,'error');if(rethrow)throw error;return false;}
  };
  const openReportCorrection=async(row,mode)=>{
    if(busy.current||unconfirmed){notify('Resolve the unconfirmed transaction first.','error');return;}
    try{
      const latest=await refresh(),source=entrySource(latest,row);
      if(!source)throw Error('This is a summary. Open its detailed report to correct individual entries.');
      if(mode==='edit'&&['stock','opening_stock'].includes(source.kind)){await openStockEdit(source.payload.imei);return;}
      if(mode==='edit'&&source.kind==='wallet_adjustment'){setModal({key:'wallet_adjust',prefill:{account:source.payload.account}});return;}
      setModal({key:'entry_correction',prefill:{id:source.id,mode}});
    }catch(e){notify(e.message,'error');}
  };
  const showReportHistory=row=>{const source=entrySource(state,row);if(row.imei)setHistory({type:'imei',imei:row.imei});else if(source)setHistory({type:'event',id:source.id});};
  const basicReportActions=row=><div className="report-actions"><ReportEntryActions state={state} row={row} demo={demo} loading={loading} onEdit={()=>openReportCorrection(row,'edit')} onRemove={()=>openReportCorrection(row,'remove')} onHistory={()=>showReportHistory(row)}/></div>;
  const openModule = (key, prefill) => {
    if(reviewOnly){notify('Read-only review: existing records can be inspected. Saving requires approved testing mode.','error');return;}
    if(!demo&&!(state.launch?.environment==='STAGING'||(state.launch?.trading_enabled&&state.launch?.opening_complete))){notify('Complete owner startup and confirm opening balances before entering transactions.','error');changePage('Opening balances');return;}
    if (key === 'purchase') {
      changePage('Purchase Report');
      return;
    }
    if (unconfirmed) {
      notify('Resolve the unconfirmed transaction first.', 'error');
      return;
    }
    if (key === 'purchase_payment' && (demo || !state.launch?.purchase_payment_available)) {
      notify('Enable the purchase payment database update first. No payment was saved.','error');return;
    }
    setModal({
      key,
      prefill
    });
  };
  const retry = async () => {
    try {
      await submit(unconfirmed.payload, unconfirmed);
      setModal(null);
      notify('Transaction confirmed once.');
    } catch (e) {
      notify(e.message, 'error');
    }
  };
  const reviewUnpaidStock = async () => {
    if (busy.current || !canReviewUnpaidStock(unconfirmed)) return;
    const request = unconfirmed;
    busy.current = true;
    try {
      const s = await refresh();
      if (s.events.some(e => e.id === request.id)) {
        notify('This transaction is already saved. Review its stock record.');return;
      }
      if (s.launch.ledger_epoch && s.launch.ledger_epoch !== request.payload.ledger_epoch) return;
      const recovered = pendingStockDraft(request);
      // Replace the pending request with a durable editable form only after the
      // cloud confirms absence. A failed check/write preserves the old request.
      await draft('put',recovered);
      setUnconfirmed(null);setRecovery(null);
      setModal({key:recovered.module,form:recovered.form,instanceKey:'review-'+request.id});
      setSync('Cloud confirmed');
      notify('Cloud checked: this purchase was not saved. Add the seller name or actual payment, then save.');
    } catch (e) { notify(e.message,'error'); }
    finally { busy.current = false; }
  };
  const activity=salesActivity(state,businessDate(),businessDate());
  const todayMoney=moneyReport(state,businessDate(),businessDate());
  const metrics = getMetrics(state, businessDate(), businessDate()),
    allMetrics = getMetrics(state),
    report = useMemo(() => reportData(state, page, from, to, {...opts,operational:true}), [state, page, from, to, opts]);
  const visibleReport=report.sections||report.moneyTables?report:{...report,
    title:folder?report.title+' · '+folder.replace('|',' '):report.title,
    rows:report.rows.filter(r=>(!folder||r.brand+'|'+r.model===folder)&&(!opts.balance||opts.balance==='All'||r.direction===opts.balance||r.status===opts.balance))};
  const unclosed = [...new Set(state.events.map(e => e.business_date))].filter(d => d < businessDate() && !state.closings.some(c => c.business_date === d));
  const available = state.handsets.filter(h => h.status === 'AVAILABLE'),
    groups = groupPhones(available),
    searchGroups = groupPhones(available.filter(h => `${h.imei} ${h.brand} ${h.model} ${h.storage}`.toLowerCase().includes(query.toLowerCase())));
  const exportNow = async type => {
    try {
      setLoading(true);
      await exportReport(visibleReport, `${from || 'All time'} to ${to === '9999-12-31' ? 'present' : to}`, type);
      notify(type.toUpperCase() + ' report downloaded.');
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };
  const checkOnlineClean=async()=>{if(demo)return;if(!navigator.onLine||workingOffline)throw Error('Reconnect before closing a business day.');if(unconfirmedRef.current||(await readOutbox(scope)).length)throw Error('Sync and confirm all device entries before daily closing.');};
  const closeDay = async () => {
    try {
      if (demo) {
        const d = to;
        setState(s => ({
          ...s,
          closings: [...s.closings.filter(c => c.business_date !== d), {
            business_date: d,
            summary: getMetrics(s, d, d),
            actual_cash: null
          }]
        }));
        notify('Sample day closed.');
        return;
      }
      await checkOnlineClean();
      await rpc('close_day', {
        d: to,
        actual: null
      });
      await refresh();
      notify('Daily closing saved.');
    } catch (e) {
      notify(e.message, 'error');
    }
  };
  if (!configured&&!TRAINING) return <SetupRequired/>;
  if (!authReady) return <div className="auth"><Loader2 className="spin" /> Loading secure workspace…</div>;
  if (configured && !session && !demo) return <OwnerLogin auth={supabase.auth} notice={notice}/>;
  if(!demo&&session&&!authorized)return <CloudGate loading={loading||!cloudError} message={cloudError} retry={()=>refresh().catch(()=>{})} signOut={async()=>{await supabase.auth.signOut();setAuthorized(false);setState(emptyState())}}/>;
  const tradingReady=demo||state.launch?.environment==='STAGING'||(state.launch?.trading_enabled&&state.launch?.opening_complete);
  return <div className={'app ' + (!nav ? 'nav-closed' : '')}>
 <aside className={'sidebar ' + (nav ? 'open' : '')}><a className="brand" href="#" onClick={e => {
        e.preventDefault();
        changePage('Dashboard');
      }}><div className="brand-icon"><Smartphone size={23} /></div><div><strong>PATNI</strong><span>MOBILE ZONE</span></div></a><div className="workspace-label">SHOP WORKSPACE</div><button className={'nav-item ' + (page === 'Dashboard' ? 'active' : '')} onClick={() => changePage('Dashboard')}><LayoutDashboard size={19} />Dashboard <span className="nav-active-dot" /></button><div className="nav-section">REPORTS <span>{REPORTS.length}</span></div><nav>{REPORTS.map((r, i) => {
          const Icon = icons[i] || Wallet;
          return <button key={r} className={'nav-item ' + (page === r ? 'active' : '')} onClick={() => changePage(r)}><Icon size={18} />{r}{page === r && <ChevronRight size={15} />}</button>;
        })}</nav><div className="sidebar-bottom">{!demo&&<button className="nav-item" onClick={()=>setHistory({type:'audit'})}><History size={18}/>Administrator audit history</button>}<button className={'nav-item ' + (page === 'Settings' ? 'active' : '')} onClick={() => changePage('Settings')}><Settings size={18} />Settings</button><button className={'nav-item ' + (page === 'Backup & Restore' ? 'active' : '')} onClick={() => changePage('Backup & Restore')}><Database size={18} />Backup & Restore</button><div className="secure-box"><ShieldCheck size={19} /><div><strong>{demo ? 'Sample workspace' : 'Owner workspace'}</strong><span>{demo ? 'Explore with practice data' : 'Protected Google access'}</span></div></div><button className="owner" onClick={async () => {
          if (demo && configured) {
            setDemo(false);
            setState(emptyState());
          } else if (session) {
            await supabase.auth.signOut();
            setState(emptyState());
          } else changePage('Settings');
        }}><div className="avatar">P</div><div><strong>Shop owner</strong><small>{demo ? 'Demo mode' : 'Authorized account'}</small></div>{session ? <LogOut size={16} /> : <ChevronDown size={16} />}</button></div></aside>
 <div className="main-shell"><header className="topbar"><div className="header-left"><button className="icon-button menu-button" aria-label="Toggle menu" onClick={() => setNav(!nav)}><Menu size={21} /></button><div className="header-business"><strong>PATNI MOBILE ZONE</strong><span>Inventory <b>•</b> IMEI <b>•</b> Sales <b>•</b> Accounts</span></div></div><div className="topbar-right"><div className={'connection ' + (!online ? 'offline' : '')}><span className="live-dot" />{!online ? 'Offline' : demo ? 'Sample data' : sync}</div><span className="header-divider" /><CalendarDays size={17} /><span>{formatDate(businessDate())}</span><span className="avatar small">P</span></div></header>
 <main><div className="context-line"><span>Workspace <ChevronRight size={13} /> <b>{page}</b></span><span className="timezone">Asia/Karachi · PKR</span></div>
 {!demo&&<LaunchStatus state={state} refresh={refresh} notify={notify} onOpening={()=>changePage('Opening balances')}/>}
 {demo && <div className="demo-banner"><div><AlertCircle size={16} /><span><strong>Sample workspace</strong> · Practice freely. Sample changes reset on refresh; cloud storage is not configured here.</span></div><button onClick={() => changePage('Settings')}>Set up cloud <ArrowRight size={14} /></button></div>}
 {!online && <div className="warning-banner"><WifiOff size={18} /> Offline. New entries stay on this device awaiting cloud sync. Confirmed totals show the last downloaded records.</div>}
 {!demo&&<OfflineQueue rows={queue} shellReady={offlineReady} cachedAt={cachedAt||(updated?.toISOString())} workingOffline={workingOffline} onToggle={toggleOffline} onSync={syncDevice} syncing={syncing} onCancel={cancelQueued} onRetry={async row=>{await changeOutbox(scope,xs=>xs.map(x=>x.id===row.id?{...x,status:'queued',error:null}:x));await reloadQueue();}} onExport={()=>download(new Blob([JSON.stringify({project:projectKey,owner:ownerSessionId,exported_at:new Date().toISOString(),entries:queue},null,2)],{type:'application/json'}),'PATNI-device-queue-'+new Date().toISOString().slice(0,10)+'.json')}/>}
 {unconfirmed && <div className="warning-banner"><AlertCircle size={18} /><div><strong>Transaction awaiting confirmation.</strong> Retry safely with the same transaction ID. Do not re-enter it.</div>{canReviewUnpaidStock(unconfirmed)&&<button disabled={loading} onClick={reviewUnpaidStock}>Review / fix entry</button>}<button onClick={retry}>Retry / confirm</button><button onClick={() => refresh().catch(() => {})}>Check cloud</button><button onClick={async () => {
            try {
              const s = await refresh();
              if (s.events.some(e => e.id === unconfirmed.id)) return;
              const msg = prompt('The cloud confirms this request is absent. Type DISCARD to abandon it.');
              if (msg === 'DISCARD') {
                await draft('delete');
                setUnconfirmed(null);
                notify('Uncommitted request discarded.');
              }
            } catch (e) {
              notify(e.message, 'error');
            }
          }}>Review discard</button></div>}
 {reviewOnly&&<div className="warning-banner">Existing Supabase project · Read-only review. View records and reports; transaction writes and maintenance are disabled.</div>}
 {unclosed.length > 0 && <div className="warning-banner"><CalendarDays size={18} /><span>{unclosed.length} business day(s) have no saved closing. Review and save them, or configure automatic closing.</span><button onClick={() => {
            changePage('Daily Report');
            setPeriod('Specific date');
            setFrom(unclosed[0]);
            setTo(unclosed[0]);
          }}>Review {formatDate(unclosed[0])}</button></div>}
 {recovery && <div className="warning-banner"><History size={18} /> An unfinished entry was recovered.<button onClick={() => {
            setModal({
              key: recovery.module,
              form: recovery.form,
              prefill: recovery.prefill
            });
            setRecovery(null);
          }}>Resume entry</button></div>}
 {page === 'Dashboard' ? <>
 <div className="page-heading"><div><div className="eyebrow">LET’S MAKE IT A GOOD BUSINESS DAY</div><h1>Your shop, at a glance<span className="heading-dot">.</span></h1><p>Every phone. Every payment. Everything in one place.</p></div><button className="secondary" onClick={() => changePage('Daily Report')}><CalendarDays size={17} /> View daily report <ArrowUpRight size={16} /></button></div>
 <div className="dashboard-top"><div className="overview"><div className="section-kicker">TODAY’S OVERVIEW <span className="pill-muted">Business day · {formatDate(businessDate())}</span></div><div className="summary-cards"><Summary icon={ShoppingBag} label="Today’s net sales" value={money(metrics.sales)} foot={`${state.events.filter(e => e.kind === 'sale' && e.business_date === businessDate() && !e.reversed_by).length} phones sold today`} color="blue" /><Summary icon={Package} label="Available stock" value={<>{metrics.available}<small> phones</small></>} foot={money(sum(available,h=>h.cost)) + ' available stock value'} color="purple" /><Summary icon={ArrowUpRight} label="Gross profit" value={money(metrics.gross)} foot="Today’s sales margin including reversals" color="green" /></div></div><div className="money-dashboard">{[['IN','Money In Today',todayMoney.totals.incoming],['OUT','Money Out Today',todayMoney.totals.outgoing]].map(([direction,label,value])=><button key={direction} className={'panel '+(direction==='IN'?'money-in':'money-out')} onClick={()=>{changePage(MONEY_REPORT);choosePeriod('Today');setOpts({direction})}}><span>{label}</span><strong>{money(value)}</strong><small>Actual payments · all methods</small></button>)}</div></div>

 {activity.returns>0&&<div className="warning-banner"><History size={18}/><div><strong>Returns / corrections today: {money(activity.returns)}</strong><p>Sales posted today {money(activity.grossSales)} − reversals {money(activity.returns)} = net sales {money(metrics.sales)}. A previous day’s sale reversed today can make today negative. All-time net sales {money(allMetrics.sales)} · gross profit {money(allMetrics.gross)}.</p></div><button onClick={()=>{changePage('Sale Report');choosePeriod('All time')}}>View all-time sales</button></div>}
 <div className="global-search"><Search size={21} /><input placeholder="Search available inventory by IMEI, brand, model or storage…" value={query} onChange={e => setQuery(e.target.value)} /><span className="search-tip"><ScanLine size={16} /> Search your stock</span>{query && <button className="icon-button" onClick={() => setQuery('')}><X size={17} /></button>}</div>
 {query && <div className="search-results">{searchGroups.length ? searchGroups.map(g => Object.entries(g.variants).map(([storage, qty]) => <button key={g.key + storage} onClick={() => {
              changePage('Stock Report');
              setOpts({
                current: true
              });
              setFolder(g.key);
              setQuery('');
            }}><span><strong>{g.brand} {g.model}</strong><small>{storage} · {qty} available</small></span><ArrowRight size={18} /></button>)) : <p>No available phones match “{query}”.</p>}</div>}
 <div className="section-title"><div><h2>What would you like to do?</h2><p>Your everyday actions, just one click away.</p></div><span className="scan-ready"><span className="live-dot" /> USB keyboard scanners supported</span></div>
 <div className="action-grid">{modules.map(m => {
              const Icon = m.icon;
              return <button key={m.key} className={'action-card ' + m.color} onClick={() => openModule(m.key)}><div className="action-top"><span className="action-icon"><Icon size={24} /></span><ArrowUpRight size={18} className="action-arrow" /></div><h3>{m.name}</h3><p>{m.desc}</p><div className="action-bottom">{m.hint}<ChevronRight size={14} /></div></button>;
            })}</div>
 <div className="stock-breakdown"><span>Available box pack <b>{available.filter(h=>h.stock_type==='BOX PACK').length}</b></span><span>Available used <b>{available.filter(h=>h.stock_type==='USED').length}</b></span><span>Today sold <b>{reportData(state,'Sale Report',businessDate(),businessDate()).rows.reduce((n,r)=>n+r.qty,0)}</b></span><span>Today expenses <b>{money(metrics.expenses)}</b></span><span>Money transactions <b>{state.movements.filter(m=>!m.opening).length}</b></span></div><div className="dashboard-bottom"><section className="panel activity-panel"><div className="panel-heading"><div><h2>Today’s cash activity</h2><p>A clear trail of every receipt and payment.</p></div><button className="text-button" onClick={() => changePage(MONEY_REPORT)}>View money report <ArrowRight size={15} /></button></div><DataTable data={reportData(state, 'Cashbook Report', businessDate(), businessDate(), {
                account: 'Cash'
              })} compact keys={['time', 'title', 'cashIn', 'cashOut', 'running']} limit={5} /><div className="panel-foot"><ShieldCheck size={14} /> Every payment is linked to its original transaction.</div></section><section className="panel balance-panel"><div className="panel-heading"><div><h2>Keep an eye on</h2><p>Balances & phones to follow up.</p></div><Clock3 size={19} /></div><button className="follow-row" onClick={() => openModule('money',{direction:'IN'})}><span className="follow-icon green"><ArrowDownLeft size={20} /></span><span><small>Money to collect</small><strong>{money(metrics.receivable)}</strong></span><ChevronRight size={17} /></button><button className="follow-row" onClick={() => openModule('money',{direction:'OUT'})}><span className="follow-icon rose"><ArrowUpRight size={20} /></span><span><small>Money to pay</small><strong>{money(metrics.payable)}</strong></span><ChevronRight size={17} /></button><button className="follow-row" onClick={() => changePage('Pending Report')}><span className="follow-icon blue"><Smartphone size={20} /></span><span><small>Phones with shopkeepers</small><strong>{metrics.pending} <em>pending</em></strong></span><ChevronRight size={17} /></button></section></div>
 <div className="accounting-note"><ShieldCheck size={17} /><span><strong>One entry. Everything connected.</strong> Stock cost is an asset. Cash is actual money. Profit is calculated separately.</span><Lock size={14} /></div>
 </> : page === 'Opening balances' ? <OpeningBalances state={state} refresh={refresh} notify={notify} onHistory={id=>setHistory({type:"event",id})}/> : page === 'Settings' ? <SettingsPage demo={demo} state={state} install={install} notify={notify} refresh={refresh} /> : page === 'Backup & Restore' ? <BackupPage state={state} demo={demo} setState={setState} notify={notify} refresh={refresh} /> : <>
 <div className="page-heading"><div><div className="eyebrow">BUSINESS RECORDS</div><h1>{page}</h1><p>{page === 'Daily Report' ? 'One detailed worksheet. The full picture of your business day.' : 'Detailed, traceable records — connected to the original transaction.'}</p></div><div className="button-group"><button className="secondary" disabled={loading} onClick={() => exportNow('xlsx')}><FileSpreadsheet size={17} /> Excel</button><button className="secondary" disabled={loading} onClick={() => exportNow('pdf')}><FileText size={17} /> PDF</button></div></div>
 {page===MONEY_REPORT&&<div className="filterbar"><Field label="Search by Person"><input value={opts.party||''} onChange={e=>setOpts(o=>({...o,party:e.target.value}))}/></Field><Field label="Direction"><select value={opts.direction||''} onChange={e=>setOpts(o=>({...o,direction:e.target.value}))}><option value="">Money In & Money Out</option><option value="IN">Money In</option><option value="OUT">Money Out</option></select></Field><button className="secondary" onClick={()=>window.print()}>Print Report</button><button className="primary" onClick={()=>openModule('money')}>Money Entry</button></div>}
 <div className="filterbar"><Field label="Period"><select value={period} onChange={e => choosePeriod(e.target.value)}>{['Today', 'Yesterday', 'Specific date', 'This month', 'Previous month', 'Selected month', 'Custom range', 'All time'].map(x => <option key={x}>{x}</option>)}</select></Field>{period === 'Selected month' ? <Field label="Month"><input type="month" onChange={e => {
                const v = e.target.value;
                if (v) {
                  setFrom(v + '-01');
                  const dt = new Date(v + '-01T12:00:00Z');
                  dt.setUTCMonth(dt.getUTCMonth() + 1);
                  setTo(shiftDate(dt.toISOString().slice(0, 10), -1));
                }
              }} /></Field> : <><Field label="From"><input type="date" value={from} onChange={e => {
                  setFrom(e.target.value);
                  if (period === 'Specific date') setTo(e.target.value);
                }} /></Field><Field label="Through"><input type="date" value={to === '9999-12-31' ? '' : to} onChange={e => setTo(e.target.value || '9999-12-31')} /></Field></>}<button className="icon-button" title="Refresh cloud records" onClick={() => demo ? notify('Sample records are up to date.') : refresh().catch(() => {})}><RefreshCw size={18} className={loading ? 'spin' : ''} /></button><span className="filter-note">Business dates · Asia/Karachi</span></div>
 {['Stock Report','Used Stock Report'].includes(page) && <><div className="tabs"><button className={opts.current ? 'selected' : ''} onClick={() => {
                setOpts({
                  current: true
                });
                setFolder(null);
              }}>{page==='Used Stock Report'?'AVAILABLE USED STOCK':'TOTAL STOCK'}</button><button className={!opts.current ? 'selected' : ''} onClick={() => {
                setOpts({
                  current: false
                });
                setFolder(null);
              }}>{page==='Used Stock Report'?'ACQUISITION HISTORY':'TODAY STOCK / PERIOD ADDED'}</button></div><div className="inline-note">{opts.current ? `Available ${page==='Used Stock Report'?'used':'box-pack'} stock as of ${to === '9999-12-31' ? 'today' : formatDate(to)}. Sold and pending handsets excluded.` : 'Stock added during the selected period. Status is shown at the reporting cutoff.'}</div></>}
 {page === 'Sale Report' && <div className="inline-note">Sales history shows sold handsets and returns. Available inventory is in Stock Report / Used Stock Report; pending phones are in Pending Report.</div>}
 {page === 'Sale Report' && <div className="tabs">{[['', 'ALL SALES'], ['BOX PACK', 'BOX PACK SALE'], ['USED', 'USED SALE']].map(([t, l]) => <button key={l} className={(opts.type || '') === t ? 'selected' : ''} onClick={() => setOpts({
              ...opts,
              type: t
            })}>{l}</button>)}</div>}
 {page === 'Cashbook Report' && <><div className="filterbar"><Field label="Payment account"><select value={opts.account || ''} onChange={e => setOpts({
                  ...opts,
                  account: e.target.value
                })}><option value="">All accounts — combined movements</option>{ACCOUNTS.map(a => <option key={a}>{a}</option>)}</select></Field><Field label="Party"><input placeholder="Search party name" value={opts.party || ''} onChange={e => setOpts({
                  ...opts,
                  party: e.target.value
                })} /></Field><button className="primary" onClick={() => openModule('cashbook')}><Plus size={17} /> Money movement</button></div><div className="account-balances">{ACCOUNTS.map(a => <div key={a}><small>{a}</small><strong>{money(sum(state.movements.filter(m => m.account === a && state.events.find(e => e.id === m.event_id)?.business_date <= to), m => m.amount))}</strong><button className="text-button" onClick={()=>setModal({key:'wallet_adjust',prefill:{account:a}})}>Correct balance</button></div>)}</div></>}
 {page === 'Purchase Report' && !demo && !state.launch?.purchase_payment_available && <div className="inline-note">To add a missed payment to an existing purchase, apply the one-time <a href="/PURCHASE-PAYMENTS.md" target="_blank" rel="noreferrer">purchase payment update</a>. Existing stock and purchase reports remain available.</div>}
 {['Stock Report','Used Stock Report'].includes(page) && !demo && !state.launch?.stock_edit_available && <div className="warning-banner"><AlertCircle size={18}/><span>Stock editing has not been confirmed by the cloud. If SQL showed Success, check again.</span><button onClick={()=>setStockEditSetup({imei:null,group:false})}>Check editing setup</button></div>}
 {['Balance Report','Outstanding Report'].includes(page) && <div className="tabs">{['All', 'RECEIVABLE', 'PAYABLE', 'OVERDUE', 'SETTLED'].map(v => <button className={(opts.balance || 'All') === v ? 'selected' : ''} key={v} onClick={() => setOpts({
              ...opts,
              balance: v,
              open: true
            })}>{v}</button>)}<button onClick={() => openModule('balance')}><Plus size={15} /> New balance</button></div>}
 {page===MONEY_REPORT?<MoneyReport report={report} actions={basicReportActions}/>:page === 'Daily Report' ? <DailyReport report={report} from={from} to={to} state={state} demo={demo} setState={setState} refresh={refresh} notify={notify} closeDay={closeDay} beforeClose={checkOnlineClean} rowActions={basicReportActions} /> : (page==='Stock Report'||page==='Used Stock Report'&&opts.current) && !folder ? <><div className="section-title"><div><h2>{opts.current ? 'Available model folders' : 'Models added during period'}</h2><p>Brand → Model → Storage → Individual IMEIs</p></div><strong>{report.rows.length} phones · {money(sum(report.rows, h => h.cost))}</strong></div><div className="model-grid">{groupPhones(report.rows).map(g => <button className="model-card" key={g.key} onClick={() => setFolder(g.key)}><div className="model-brand"><span><Folder size={24} /></span><span>{g.brand}</span><ChevronRight size={18} /></div><h2>{g.model}</h2><div className="variant-list">{Object.entries(g.variants).map(([storage, qty]) => <div key={storage}><span>{storage}</span><strong>{qty} pieces</strong></div>)}</div><div className="model-total"><span>{g.rows.length} phones</span><strong>{money(g.value)}</strong></div></button>)}</div><div className="brand-subtotals">{[...new Set(report.rows.map(h => h.brand))].map(b => <span key={b}><b>{b}</b> {report.rows.filter(h => h.brand === b).length} pcs · {money(sum(report.rows.filter(h => h.brand === b), h => h.cost))}</span>)}</div>{!report.rows.length && <Empty />}</> : <><section className="panel report-panel">{folder && <button className="text-button back-link" onClick={() => setFolder(null)}><ChevronLeft size={16} /> All models</button>}<div className={'panel-heading'+(folder?' stock-folder-heading':'')}><div><h2>{folder ? folder.replace('|', ' ') : report.title}</h2><p>{visibleReport.rows.length} records · Full detail available in exports</p></div>{page === 'Purchase Report' && <div className="button-group"><button className="secondary" onClick={() => openModule('item_purchase')}><Plus size={17}/> Other resale inventory</button><button className="primary" onClick={() => openModule('stock')}><Plus size={17} /> Receive stock</button></div>}</div><DataTable key={[page,from,to,folder,JSON.stringify(opts)].join(':')} data={visibleReport} onRow={r => {
                if (['Stock Report','Used Stock Report'].includes(page) && ['AVAILABLE','PENDING','SOLD'].includes(state.handsets.find(h=>h.imei===r.imei)?.status)) {openStockEdit(r.imei);return;}
                if (['Balance Report','Outstanding Report'].includes(page)) setHistory({
                  type: 'party',
                  row: r
                });else if (r.imei) setHistory({
                  type: 'imei',
                  imei: r.imei
                });else if (r.id) setHistory({
                  type: 'event',
                  id: r.id
                });
              }} actions={r=><div className="report-actions"><ReportEntryActions state={state} row={r} demo={demo} loading={loading} onEdit={()=>openReportCorrection(r,'edit')} onRemove={()=>openReportCorrection(r,'remove')} onHistory={()=>showReportHistory(r)}/>{(['Balance Report','Outstanding Report'].includes(page) ? r => <button className="table-action" disabled={r.outstanding <= 0} onClick={e => {
                e.stopPropagation();
                openModule('settle', r);
              }}>Receive / pay</button> : page === 'Pending Report' ? r => r.status === 'PENDING' ? <div className="button-group"><button className="table-action" onClick={e => {
                  e.stopPropagation();
                  openModule('sale', {
                    imei: r.imei,
                    party: r.party
                  });
                }}>Sold</button><button className="table-action" onClick={async e => {
                  e.stopPropagation();
                  try {
                    await submit({
                      kind: 'restock',
                      imei: r.imei,
                      business_date: businessDate(),
                      date_confirmed: closedHours() && confirm('Shop is currently closed. Confirm business date ' + businessDate() + '?')
                    });
                    notify('Handset restocked without a new purchase.');
                  } catch (e) {
                    notify(e.message, 'error');
                  }
                }}>Restock</button></div> : null : page === 'Purchase Report' ? r => <button className="table-action" disabled={demo || loading || !state.launch?.purchase_payment_available || !(r.payment_remaining > 0)} onClick={async e => {
                  e.stopPropagation();
                  try {
                    const snapshot = await refresh();
                    const live = reportData(snapshot,'Purchase Report','','9999-12-31').rows.find(x=>x.id===r.id);
                    if (!live || !(live.payment_remaining > 0)) { notify('This purchase has no remaining payment to record.');return; }
                    openModule('purchase_payment',{id:live.id,party:live.party || '',title:live.title || live.imei,
                      direction:'PAYABLE',amount:Math.abs(live.cost),settled:live.paid,imei:live.imei || null});
                  } catch (error) { notify(error.message,'error'); }
                }}>Record payment</button> : null )?.(r)}</div>} /></section>{page === 'Sale Report' && <div className="inline-note">Gross profit uses each sold IMEI’s actual purchase cost. Returns appear as negative rows on their reversal date and reconcile with the Cashbook and Profit & Loss.</div>}</>}
 </>}
 <footer><span>PATNI MOBILE ZONE <b>•</b> Built for your business.</span><span><ShieldCheck size={13} />{demo ? 'Sample data · Not a live business ledger' : updated ? 'Last cloud refresh ' + clock(updated) : sync}</span></footer></main></div>
 {modal?.key==='money'?<MoneyEntry state={state} submit={submit} onClose={()=>setModal(null)} notify={notify} demo={demo} initial={modal.form} prefill={modal.prefill} unconfirmed={unconfirmed}/>:modal?.key==='entry_correction' ? <EntryCorrection prefill={modal.prefill} initial={modal.form} state={state} submit={submit} notify={notify} unconfirmed={unconfirmed} onClose={()=>setModal(null)}/> : modal?.key==='wallet_adjust' ? <WalletCorrection prefill={modal.prefill} initial={modal.form} state={state} submit={submit} notify={notify} unconfirmed={unconfirmed} onClose={()=>setModal(null)}/> : modal?.key==='stock_edit' ? <StockEditor key={modal.instanceKey || modal.key} prefill={modal.prefill} initial={modal.form} state={state} submit={submit} notify={notify} unconfirmed={unconfirmed} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);setFolder(null)}}/> : modal && <TransactionModal key={modal.instanceKey || modal.key} module={modal.key} initial={modal.form} prefill={modal.prefill} state={state} lastModel={lastModel} demo={demo} onClose={() => setModal(null)} notify={notify} submit={submit} onModel={p=>{const model={...p,ledger_epoch:state.launch?.ledger_epoch||null};setLastModel(model);if(scope)deviceRecord('last-model:'+scope,()=>model).catch(e=>notify('Model selection could not be retained: '+e.message,'error'))}} offlineEntry={!online||workingOffline||queue.length>0} unconfirmed={unconfirmed} />}
 {stockEditSetup && <StockEditSetup onClose={()=>setStockEditSetup(null)} onCheck={async()=>{if(stockEditSetup.imei)return openStockEdit(stockEditSetup.imei,stockEditSetup.group,true);const latest=await refresh();if(latest.launch?.stock_edit_available){setStockEditSetup(null);notify('Stock editing is enabled. Click a phone or Edit piece.');return true;}return false;}}/>}
 {history && <HistoryModal info={history} state={state} close={() => setHistory(null)} submit={submit} notify={notify} />}
 {notice && <div className={'toast ' + notice.type}>{notice.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}<span>{notice.message}</span><button aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={16} /></button></div>}
 </div>;
}
function Summary({
  icon: Icon,
  label,
  value,
  foot,
  color
}) {
  return <div className="summary"><div><span>{label}</span><Icon size={18} className={color + '-text'} /></div><strong>{value}</strong><p>{foot}</p></div>;
}
function Empty() {
  return <div className="empty"><Package size={30} /><strong>No records for this selection</strong><p>Change the period or add your first transaction.</p></div>;
}
function DataTable({
  data,
  compact = false,
  keys,
  limit,
  onRow,
  actions
}) {
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [data.title, data.rows.length]);
  const columns = keys ? data.columns.filter(c => keys.includes(c.key)) : data.columns,
    size = limit || 50,
    rows = data.rows.slice(page * size, page * size + size);
  return <><div className={'table-scroll ' + (compact ? 'compact' : '')} tabIndex={0} role="region" aria-label={data.title+' table'}><table><thead><tr>{columns.map(c => <th key={c.key} className={c.type === 'money' ? 'numeric' : ''}>{c.label}</th>)}{actions && <th>Actions</th>}</tr></thead><tbody>{rows.map((r, i) => <tr key={(r.id||r.imei||'row')+'|'+(r.account||'')+'|'+i} className={onRow ? 'clickable' : ''} onClick={() => onRow?.(r)}>{columns.map(c => <td key={c.key} className={(c.type === 'money' ? 'numeric ' : '') + (c.key === 'imei' || c.key === 'id' ? 'mono ' : '') + (c.key === 'cashIn' && r[c.key] > 0 ? 'positive ' : c.key === 'cashOut' && r[c.key] > 0 ? 'negative ' : '')}>{r[c.key] == null || r[c.key] === '' ? '—' : c.type === 'status' ? <Badge>{r[c.key]}</Badge> : c.type === 'money' ? money(r[c.key]) : r[c.key]}</td>)}{actions && <td>{actions(r)}</td>}</tr>)}</tbody>{!compact && data.rows.length > 0 && <tfoot><tr>{columns.map((c, i) => <td key={c.key} className={c.type === 'money' ? 'numeric' : ''}>{i === 0 ? 'TOTAL · ' + data.rows.length + ' records' : c.type === 'money' && c.key !== 'running' && c.total!==false ? money(sum(data.rows, r => r[c.key])) : c.type === 'number' && c.total!==false ? sum(data.rows, r => r[c.key]) : c.key === 'running' ? money(data.rows.at(-1)?.running) : ''}</td>)}{actions && <td />}</tr></tfoot>}</table>{!data.rows.length && <Empty />}</div>{data.rows.length > size && <div className="pagination"><span>{page * size + 1}–{Math.min((page + 1) * size, data.rows.length)} of {data.rows.length} records</span><button disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /> Previous</button><button disabled={(page + 1) * size >= data.rows.length} onClick={() => setPage(page + 1)}>Next <ChevronRight size={16} /></button></div>}</>;
}
const DAILY_SECTION_NAMES=['BOX PACK STOCK','USED STOCK','PURCHASE','EXPENSE','BALANCE','TODAY TOTAL SALES'];
function ReportWorksheet({sections,rowActions}){
  const viewport=useRef(null),topScroll=useRef(null),sheet=useRef(null);
  const [width,setWidth]=useState(0);
  useEffect(()=>{
    const measure=()=>setWidth(viewport.current?.scrollWidth || 0);
    const observer=new ResizeObserver(measure);
    if(viewport.current)observer.observe(viewport.current);
    if(sheet.current)observer.observe(sheet.current);
    measure();return()=>observer.disconnect();
  },[]);
  const sync=(source,target)=>{
    if(!target)return;
    const extent=source.scrollWidth-source.clientWidth;
    const next=extent>0?source.scrollLeft/extent*(target.scrollWidth-target.clientWidth):0;
    if(Math.abs(target.scrollLeft-next)>1)target.scrollLeft=next;
  };
  const jump=i=>{
    const target=sheet.current?.children[i],container=viewport.current;
    if(target&&container)container.scrollTo({left:container.scrollLeft+target.getBoundingClientRect().left-container.getBoundingClientRect().left-15});
  };
  return <div className="daily-worksheet"><div className="worksheet-tools"><div className="worksheet-navigation" aria-label="Daily report sections">{sections.map((section,i)=><button className="secondary" key={section.title} onClick={()=>jump(i)}>{String(i+1).padStart(2,'0')} · {DAILY_SECTION_NAMES[i]}</button>)}</div><div className="worksheet-scroll-controls"><button className="table-action" aria-label="Scroll worksheet left" onClick={()=>viewport.current?.scrollBy({left:-viewport.current.clientWidth*.8})}><ChevronLeft size={17}/>Left</button><span>Scroll across for every column · scroll down for more rows</span><button className="table-action" aria-label="Scroll worksheet right" onClick={()=>viewport.current?.scrollBy({left:viewport.current.clientWidth*.8})}>Right<ChevronRight size={17}/></button></div><div className="worksheet-top-scroll" ref={topScroll} tabIndex={0} role="region" aria-label="Daily worksheet horizontal scrollbar" onScroll={e=>sync(e.currentTarget,viewport.current)}><div style={{width,height:1}}/></div></div><div className="worksheet-scroll" ref={viewport} tabIndex={0} role="region" aria-label="Daily report six-section worksheet" onScroll={e=>sync(e.currentTarget,topScroll.current)}><div className="worksheet" ref={sheet}>{sections.map((section,i)=><section className="worksheet-section" key={section.title} aria-label={DAILY_SECTION_NAMES[i]}><div className="worksheet-heading"><span>{String(i+1).padStart(2,'0')}</span><h2>{DAILY_SECTION_NAMES[i]}</h2></div><DataTable data={section} actions={section.rows.some(r=>r.id||r.acquired_event)?rowActions:undefined}/></section>)}</div></div></div>;
}
function DailyReport({
  report,
  from,
  to,
  state,
  demo,
  setState,
  refresh,
  notify,
  closeDay,
  beforeClose,
  rowActions
}) {
  const [actual, setActual] = useState(''),
    [reason, setReason] = useState('');
  const m = report.metrics,
    closing = state.closings.find(c => c.business_date === to);
  return <><div className="inline-note"><ArrowLeftRight size={17} /> Six sections side by side. Scroll horizontally to see the full worksheet. Status is reconstructed at the selected cutoff.</div><ReportWorksheet key={from+'|'+to} sections={report.sections} rowActions={rowActions}/><section className="panel daily-cashbook"><div className="panel-heading"><div><span className="eyebrow">THE FULL MONEY TRAIL</span><h2>Daily cashbook · Cash account</h2><p>Every actual cash receipt and payment, in chronological order.</p></div><Wallet size={25} /></div><DataTable data={report.cashbook} actions={rowActions}/></section><div className="reconcile-grid">{[['Opening cash', m.opening], ['Total cash in', m.cashIn], ['Total cash out', m.cashOut], ['Expected closing cash', m.closing], ['Gross profit', m.gross], ['Operating expenses', m.expenses], ['Net profit / loss', m.net]].map(([l, v]) => <div key={l}><small>{l}</small><strong className={v < 0 ? 'negative' : ''}>{money(v)}</strong></div>)}</div><section className="panel closing-panel"><div><h2>Physical cash reconciliation</h2><a href="/CLOSING-STOCK-ADVANCES.md" target="_blank" rel="noreferrer">Closing & supplier advance guide</a><p>Count only physical Cash, excluding Bank/Easypaisa/JazzCash. Saving records the count and difference; it creates no sale, expense or cash movement.</p><p>{closing ? 'Closing report saved. Actual cash is your physical count. Reopen with a reason to correct the closing.' : 'Expected cash = previous cash + received − paid. Enter your count to compare, then Save daily closing. Automatic closing requires a separately configured scheduler.'}</p></div><Field label="Actual physical cash (PKR)"><input type="number" min="0" step="0.01" value={actual} onChange={e => setActual(e.target.value)} placeholder={closing?.actual_cash ?? 'Optional · leave blank if not counted'} /></Field><div><small>Cash difference</small><strong className={actual !== '' && +actual !== m.closing ? 'negative' : ''}>{actual === '' ? '—' : money(+actual - m.closing)}</strong></div><button className="primary" onClick={async () => {
        try {
          if (from !== to) throw Error('Select a single business date before saving or reopening a closing.');
          if (closing) {
            if (!reason || reason.length < 5) {
              notify('Enter a reopening reason of at least 5 characters.', 'error');
              return;
            }
            if (demo) setState(s => ({
              ...s,
              closings: s.closings.filter(c => c.business_date !== to)
            }));else {
              await rpc('reopen_day', {
                d: to,
                reason
              });
              await refresh();
            }
            notify('Day reopened; prior closing remains in audit history.');
          } else if (demo) {
            setState(s => ({
              ...s,
              closings: [...s.closings, {
                business_date: to,
                actual_cash: actual === '' ? null : +actual,
                summary: m
              }]
            }));
            notify('Sample closing saved.');
          } else {
            await beforeClose?.();
            await rpc('close_day', {
              d: to,
              actual: actual === '' ? null : +actual
            });
            await refresh();
            notify('Closing report saved.');
          }
        } catch (e) {
          notify(e.message, 'error');
        }
      }}>{closing ? 'Reopen with reason' : 'Save daily closing'}</button>{closing && <input placeholder="Reason for reopening" value={reason} onChange={e => setReason(e.target.value)} />}</section></>;
}
function TransactionModal({
  module,
  initial,
  prefill,
  state,
  lastModel,
  demo,
  onClose,
  notify,
  submit,
  onModel,
  offlineEntry=false,
  unconfirmed
}) {
  const stock = ['stock', 'used'].includes(module),
    cash = module === 'cashbook',
    isPurchasePayment = module === 'purchase_payment',
    isSettle = module === 'settle' || isPurchasePayment,
    title = stock ? module === 'used' ? 'Used stock in' : 'Stock in' : module==='item_purchase'?'Purchase resale items':cash ? 'Cashbook · Money movement' : isPurchasePayment ? 'Record purchase payment' : isSettle ? 'Receive / pay balance' : modules.find(m => m.key === module)?.name || module;
  const [form, setForm] = useState({
      imei: prefill?.imei || '',
      brand: '',
      model: '',
      storage: '',
      color: '',
      cost: '',
      party: prefill?.party || '',
      amount: '',
      title: '',
      category: 'Other',
      notes: '',
      business_date: businessDate(),
      date_confirmed: false,
      stock_type: module === 'used' ? 'USED' : 'BOX PACK',
      direction: 'RECEIVABLE',
      due_date: '',
      phone: '',
      on_credit: module === 'stock',owner_funded:false,advance_id:'',advance_amount:'',
      move_money: false,
      mode: 'new',
      cash_kind: 'advance',
      from_account: 'Cash',
      to_account: 'Bank',
      payments: [],
      condition: '',
      purchase_ref: '',
      expected: '',quantity:'1',unit_cost:'',
      ...initial
    }),
    [saving, setSaving] = useState(false),
    [lookup, setLookup] = useState(false),
    [message, setMessage] = useState(null),
    [counts, setCounts] = useState({
      scanned: 0,
      added: 0,
      duplicates: 0,
      errors: 0
    }),
    [saleConfirmed, setSaleConfirmed] = useState(false),
    [paymentConfirmed, setPaymentConfirmed] = useState(false),
    [payAccount, setPayAccount] = useState(initial?.payment_entry?.account||'Cash'),
    [payAmount, setPayAmount] = useState(initial?.payment_entry?.amount??''),
    [formStep,setFormStep]=useState(0),
    [compactForm,setCompactForm]=useState(()=>window.matchMedia('(max-width:700px), (max-height:620px)').matches);
  const formElement=useRef(null);
  useEffect(()=>{const q=window.matchMedia('(max-width:700px), (max-height:620px)'),change=()=>setCompactForm(q.matches);q.addEventListener('change',change);return()=>q.removeEventListener('change',change)},[]);
  const nextStep=()=>{if(module==='sale'&&formStep===1){try{assertPaymentAdded(payAmount)}catch(error){setMessage({type:'error',text:error.message});return;}}const pane=formElement.current?.querySelector('[data-step="'+formStep+'"]');const invalid=[...(pane?.querySelectorAll('input,select,textarea')||[])].find(input=>!input.checkValidity());if(invalid){invalid.reportValidity();return;}setFormStep(x=>Math.min(2,x+1));};
  const scanner = useRef(null),
    saveLock = useRef(false),
    pendingForm = useRef(form),
    scanSnapshot = useRef('');
  const set = (key, value) => setForm(f => ({
    ...f,
    [key]: value
  }));
  const handset = state.handsets.find(h => h.imei === form.imei),
    balance = isSettle ? prefill : null;
  const advances=state.obligations.filter(o=>o.direction==='RECEIVABLE'&&Number(o.amount)>Number(o.settled)&&state.events.some(e=>e.id===o.id&&e.kind==='balance'&&!e.reversed_by&&e.payload.move_money===true));
  useEffect(() => {
    scanner.current?.focus();
  }, []);
  const restoredSaleIMEI=useRef(initial?.imei||null);
  useEffect(()=>{if(module==='sale'){if(restoredSaleIMEI.current&&restoredSaleIMEI.current===handset?.imei){restoredSaleIMEI.current=null;return;}setForm(f=>({...f,amount:handset?.asking_price?String(handset.asking_price):''}));setSaleConfirmed(false)}},[module,handset?.imei]);
  useEffect(()=>{if(module==='sale')setSaleConfirmed(false)},[module,form.amount,form.payments,payAmount,payAccount]);
  useEffect(() => {
    pendingForm.current = form;
    if (demo || unconfirmed) return;
    const t = setTimeout(() => draft('put', {
      type: 'form',
      ledger_epoch: state.launch?.ledger_epoch || null,
      module,
      prefill,
      form:{...form,payment_entry:{account:payAccount,amount:payAmount}}
    }).catch(e => setMessage({
      type: 'error',
      text: 'Draft could not be retained: ' + e.message
    })), 300);
    return () => clearTimeout(t);
  }, [form, payAccount, payAmount, demo, unconfirmed, state.launch?.ledger_epoch]);
  const lookupIMEI = async () => {
    if (!validIMEI(form.imei)) {
      setMessage({
        type: 'error',
        text: 'IMEI must contain 15 digits and pass its check digit. Scan the IMEI label, not the product barcode.'
      });
      return;
    }
    if (form.mode === 'repeat' || lookup) return;
    const scannedIMEI=form.imei;
    setForm(f => ({
      ...f,
      brand: '',
      model: ''
    }));
    setLookup(true);
    try {
      if (demo) {
        setMessage({
          type: 'info',
          text: 'TAC lookup is not connected in sample mode. Enter the brand and model manually; no model has been guessed.'
        });
        return;
      }
      if(reviewOnly)throw Error('IMEI lookup is disabled during read-only review.');
      const {
        data,
        error
      } = await supabase.functions.invoke('tac-lookup', {
        body: {
          imei: scannedIMEI
        }
      });
      if (error) throw error;
      if(!data||typeof data!=='object')throw Error('Unexpected response from the lookup backend.');
      if(pendingForm.current.imei!==scannedIMEI){setMessage({type:'info',text:'IMEI changed during lookup. The earlier result was not applied; look up the current IMEI.'});return}
      if (data?.brand && data.model) {
        setForm(f => ({
          ...f,
          brand: data.brand,
          model: data.model
        }));
        setMessage({
          type: 'success',
          text: `Identified ${data.brand} ${data.model} · ${data.source}. Confirm storage and cost.`
        });
      } else setMessage({
        type: 'info',
        text: data.message || 'Model not identified. Enter brand and model manually.'
      });
    } catch (e) {
      setMessage({
        type: 'error',
        text: lookupError(e)
      });
    } finally {
      setLookup(false);
    }
  };
  const save = async event => {
    event?.preventDefault();
    if(event&&compactForm&&formStep<2){nextStep();return;}
    if (saveLock.current) {
      setMessage({
        type: 'error',
        text: 'Previous scan is saving. This scan was NOT accepted. Keep it in the field and retry after the confirmation.'
      });
      return;
    }
    let f = {
      ...pendingForm.current
    };
    if (unconfirmed) {
      setMessage({
        type: 'error',
        text: 'Resolve the unconfirmed transaction using the recovery bar.'
      });
      return;
    }
    if (stock) setCounts(c => ({
      ...c,
      scanned: c.scanned + 1
    }));
    saveLock.current = true;
    setSaving(true);
    scanSnapshot.current = f.imei;
    try {
      if ((offlineEntry || closedHours() || f.business_date !== businessDate()) && !f.date_confirmed) throw Error('Confirm the selected business date before saving.');
      if(module==='sale')assertPaymentAdded(payAmount);
      let p = {
        business_date: f.business_date,
        date_confirmed: f.date_confirmed,
        party: f.party.trim(),
        notes: f.notes,
        title: f.title,
        phone: f.phone,
        due_date: f.due_date || null,
        payments: f.payments.map(x => ({
          ...x,
          amount: +x.amount
        }))
      };
      if (stock) {
        if (!validIMEI(f.imei)) throw Error('Invalid 15-digit IMEI / check digit. Scan the IMEI label.');
        p = {
          ...p,
          kind: 'stock',
          imei: f.imei,
          brand: f.brand.trim(),
          model: f.model.trim(),
          storage: normalizeStorage(f.storage),
          shop_stock:true,owner_funded:!!f.owner_funded,
          cost: +f.cost,
          color: f.color,
          stock_type: module === 'used' ? 'USED' : 'BOX PACK',
          condition: f.condition,
          purchase_ref: f.purchase_ref,
          on_credit: f.owner_funded?false:module==='stock'?true:f.advance_id?true:f.on_credit,
          payments:module==='stock'||f.owner_funded?[]:p.payments,
          ...(f.advance_id?{advance_id:f.advance_id,advance_amount:Number(f.advance_amount)}:{}),
          title: f.title || `${f.brand} ${f.model} — ${module === 'used' ? 'Used' : 'Box-pack'} purchase`
        };
        if (f.mode === 'repeat' && !f.brand.trim()) throw Error('Choose a model before repeat scanning');
      } else if (module === 'sale') {
        if (!handset || !['AVAILABLE', 'PENDING'].includes(handset.status)) throw Error('Scan an available or pending IMEI');
        if (!saleConfirmed) throw Error('Confirm the exact IMEI and sale value before posting');
        p = {
          ...p,
          kind: 'sale',
          imei: f.imei,
          amount: +f.amount,
          title: `${handset.brand} ${handset.model} — ${handset.stock_type} sale`
        };
      } else if (module === 'pending') p = {
        ...p,
        kind: 'pending',
        imei: f.imei,
        expected: f.expected ? +f.expected : null
      };else if (module === 'expense') p = {
        ...p,
        kind: 'expense',
        amount: +f.amount,
        category: f.category
      };else if(module==='item_purchase')p={...p,kind:'item_purchase',quantity:+f.quantity,unit_cost:+f.unit_cost,amount:+f.amount,on_credit:f.on_credit,stock_type:'ACCESSORY'};
      else if (module === 'balance') p = {
        ...p,
        kind: 'balance',
        amount: +f.amount,
        direction: f.direction,
        move_money: f.move_money
      };else if (isSettle) p = {
        ...p,
        kind: 'settle',
        party: balance.party || f.party.trim(),
        balance_id: balance.id,
        ...(isPurchasePayment ? {purchase_payment:true,payment_confirmed:paymentConfirmed,imei:balance.imei || null,amount:sum(p.payments,x=>x.amount)} : {}),
        title: isPurchasePayment ? `Purchase payment · ${balance.title}` : `Balance ${balance.direction === 'RECEIVABLE' ? 'recovery' : 'payment'} · ${balance.title}`
      };else if (cash) {
        if (f.cash_kind === 'transfer') p = {
          ...p,
          kind: 'transfer',
          amount: +f.amount,
          from_account: f.from_account,
          to_account: f.to_account
        };else if (f.cash_kind === 'opening') p = {
          ...p,
          kind: 'opening',
          amount: +f.amount
        };else p = {
          ...p,
          kind: 'balance',
          amount: +f.amount,
          direction: ['advance','supplier_advance'].includes(f.cash_kind) ? 'RECEIVABLE' : 'PAYABLE',
          ...(f.cash_kind==='supplier_advance'?{purpose:'supplier_advance'}:{}),
          move_money: true,
          title: f.title || (['advance','supplier_advance'].includes(f.cash_kind) ? 'Advance given' : 'Loan received')
        };
      }
      if (['expense', 'balance'].includes(p.kind) && !p.title.trim()) throw Error('Enter a title / reason');
      if (isPurchasePayment && (!paymentConfirmed || sum(p.payments,x=>x.amount)<=0)) throw Error('Add the actual payment and confirm it was made. Stock is already recorded.');
      const outcome=await submit(p);
      if (stock) {
        setFormStep(0);onModel(p);
        setCounts(c => ({
          ...c,
          added: c.added + (outcome?.queued?0:1),
          queued:(c.queued||0)+(outcome?.queued?1:0)
        }));
        setMessage({
          type: outcome?.queued?'info':'success',
          text: outcome?.queued?`${f.imei} retained on this device · awaiting cloud sync`:`${f.imei} added once · ${f.brand} ${f.model} ${f.storage}`
        });
        setForm(current => f.mode==='repeat'?({...current,imei:current.imei===scanSnapshot.current?'':current.imei,advance_id:'',advance_amount:''}):({...current,imei:current.imei===scanSnapshot.current?'':current.imei,brand:'',model:'',storage:'',cost:'',party:'',color:'',condition:'',purchase_ref:'',notes:'',title:'',phone:'',due_date:'',amount:'',payments:[],owner_funded:false,on_credit:module==='stock',advance_id:'',advance_amount:'',mode:'new'}));
      } else {
        notify(outcome?.queued?'Entry retained on this device. Awaiting cloud sync; confirmed reports have not changed.':'Transaction confirmed. Stock, accounts and reports updated.',outcome?.queued?'info':'success');
        if (!demo) await draft('delete');
        onClose();
      }
    } catch (e) {
      const duplicate = /duplicate|unique|already recorded/i.test(e.message);
      if (stock) setCounts(c => ({
        ...c,
        duplicates: c.duplicates + (duplicate ? 1 : 0),
        errors: c.errors + (duplicate ? 0 : 1)
      }));
      setMessage({
        type: 'error',
        text: e.message
      });
    } finally {
      setSaving(false);
      saveLock.current = false;
      scanner.current?.focus();
      scanner.current?.select();
    }
  };
  const paymentsNeeded = (stock && module!=='stock' && !form.owner_funded) || isSettle || ['sale', 'expense', 'cashbook','item_purchase'].includes(module) || module === 'balance' && form.move_money;
  const payTotal = sum(form.payments, p => p.amount),
    value = isSettle ? balance.amount - balance.settled : (stock?Math.max(0,Number(form.cost)-Number(form.advance_amount||0)):Number(form.amount)),
    unpaid = Math.round((value - payTotal) * 100) / 100;
  return <div className="modal-backdrop" onMouseDown={e => {
    if (e.target === e.currentTarget && !saving) onClose();
  }}><section className="modal transaction-modal" role="dialog" aria-modal="true" aria-labelledby="transaction-title"><div className="modal-heading"><div><span className="eyebrow">{stock ? 'SCAN ONCE · SAVE ONCE' : 'CONNECTED BUSINESS TRANSACTION'}</span><h2 id="transaction-title">{title}</h2></div><button className="icon-button" aria-label="Close form" disabled={saving} onClick={onClose}><X /></button></div><form ref={formElement} onSubmit={save}>{compactForm&&<div className="entry-step-label" role="status">Step {formStep+1} of 3 · {['Details','Payment','Confirm'][formStep]}</div>}<div className="modal-body entry-layout"><div className="entry-pane entry-fields" data-step="0" hidden={compactForm&&formStep!==0}>
 {stock && <><div className="tabs"><button type="button" className={form.mode === 'new' ? 'selected' : ''} onClick={() => setForm(f => ({
                ...f,
                mode: 'new',
                brand: '',model:'',storage:'',cost:'',party:'',imei:'',color:'',condition:'',notes:'',purchase_ref:'',payments:[],owner_funded:false,advance_id:'',advance_amount:'',on_credit:module==='stock'
              }))}><Search size={15} /> NEW MODEL</button><button type="button" className={form.mode === 'repeat' ? 'selected' : ''} onClick={() => {
                if (!form.brand && lastModel) setForm(f => ({
                  ...f,
                  ...Object.fromEntries(['brand', 'model', 'storage', 'cost'].map(k => [k, k==='storage'?normalizeStorage(lastModel[k]):lastModel[k]])),
                  mode: 'repeat'
                }));else set('mode', 'repeat');
              }}><ScanLine size={16} /> REPEAT MODEL</button></div><p className="scan-help">{form.mode==='repeat'?'Model locked · Enter/Tab saves each scan':'Scan IMEI or enter brand and model manually'}</p></>}
 {(stock || ['sale', 'pending'].includes(module)) && <><Field label="IMEI · Scan barcode" hint="15-digit IMEI • USB keyboard scanner • Enter or Tab terminator"><div className="scan-input"><ScanLine size={22} /><input ref={scanner} inputMode="numeric" autoComplete="off" value={form.imei} placeholder="Scan IMEI here…" onChange={e => {
                  set('imei', e.target.value.replace(/\s/g, ''));
                  setSaleConfirmed(false);
                }} onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault();
                    if (stock && form.mode === 'repeat') save();else if (stock) lookupIMEI();else if (form.imei && !validIMEI(form.imei)) setMessage({
                      type: 'error',
                      text: 'IMEI format / check digit is invalid'
                    });
                  }
                }} />{stock && form.mode === 'new' && <button type="button" onClick={lookupIMEI} disabled={lookup}>{lookup ? <Loader2 className="spin" size={17} /> : <Search size={17} />} Lookup</button>}</div></Field>{!stock && handset && <div className="handset-preview"><div className="action-icon blue"><Smartphone /></div><div><strong>{handset.brand} {handset.model} · {handset.storage}</strong><small>{handset.stock_type} · Cost {money(handset.cost)} · IMEI {handset.imei}</small></div><Badge>{handset.status}</Badge></div>}</>}
 {stock && <><div className="form-grid"><Field label="Brand"><input required readOnly={form.mode === 'repeat'} value={form.brand} onChange={e => set('brand', e.target.value)} placeholder="e.g. Samsung" /></Field><Field label="Model"><input required readOnly={form.mode === 'repeat'} value={form.model} onChange={e => set('model', e.target.value)} placeholder="e.g. Galaxy A07" /></Field><Field label="Storage"><select required value={normalizeStorage(form.storage)} onChange={e=>set('storage',e.target.value)}><option value="">Select storage</option>{STORAGE_OPTIONS.map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Purchase cost · PKR"><input required type="number" min="0.01" step="0.01" value={form.cost} onChange={e => set('cost', e.target.value)} /></Field><Field label="Supplier / seller" hint={form.on_credit && unpaid > 0 ? "Required for the remaining supplier payable" : "Optional when no supplier balance is created"}><input required={!form.owner_funded && (module==='stock'||form.on_credit && unpaid>0)} readOnly={!!form.advance_id} value={form.party} onChange={e => set('party', e.target.value)} placeholder={form.on_credit && unpaid > 0 ? 'Enter supplier / seller name' : 'Optional'} /></Field>{module === 'used' && <Field label="Condition"><select value={form.condition} onChange={e => set('condition', e.target.value)}>{['','Excellent', 'Good', 'Fair', 'Needs repair'].map(x => <option key={x} value={x}>{x||'Not specified'}</option>)}</select></Field>}</div>{!form.owner_funded&&state.launch?.supplier_advances_available&&advances.length>0&&<div className="form-grid advance-fields"><Field label="Apply earlier supplier advance"><select value={form.advance_id} onChange={e=>{const a=advances.find(x=>x.id===e.target.value);setForm(f=>({...f,advance_id:a?.id||'',advance_amount:a?String(Math.min(Number(a.amount)-Number(a.settled),Math.max(0,Number(f.cost)-sum(f.payments,x=>x.amount)))):'',...(a?{party:a.party,on_credit:true}:{})}));}}><option value="">No earlier advance</option>{advances.map(a=><option key={a.id} value={a.id}>{a.party} · {a.title} · {money(Number(a.amount)-Number(a.settled))}</option>)}</select></Field>{form.advance_id&&<Field label="Advance applied · PKR" hint="Already paid earlier; no new Cash Out"><input type="number" min="0.01" step="0.01" required value={form.advance_amount} onChange={e=>set('advance_amount',e.target.value)}/></Field>}</div>}{module!=='stock'&&!form.owner_funded&&<label className="checkbox"><input type="checkbox" checked={form.on_credit} disabled={!!form.advance_id} onChange={e => set('on_credit', e.target.checked)} /> Record unpaid cost as a supplier payable</label>}<label className="checkbox"><input type="checkbox" checked={form.owner_funded} onChange={e=>setForm(f=>({...f,owner_funded:e.target.checked,payments:[],advance_id:'',advance_amount:'',on_credit:!e.target.checked&&(module==='stock'||f.on_credit)}))}/> Owner Funded / Paid by Owner</label>{module==='stock'&&<p className="inline-note">{form.owner_funded?'Paid personally by owner. Shop cash stays unchanged; no supplier debt is created.':'Stock creates a supplier payable. Pay the supplier separately through Money Entry.'}</p>}<div className="scan-counters" hidden={!Object.values(counts).some(x=>x>0)}>{[['Scanned', counts.scanned], ['Added', counts.added], ['Queued', counts.queued||0], ['Duplicate', counts.duplicates], ['Errors', counts.errors]].filter(([,value])=>value>0).map(([l, v]) => <div key={l}><strong>{v}</strong><span>{l}</span></div>)}</div></>}
 {cash && <><Field label="Movement type"><select value={form.cash_kind} onChange={e => set('cash_kind', e.target.value)}><option value="supplier_advance">Supplier advance — paid before stock arrives</option><option value="advance">Cash out — recoverable advance / loan given</option><option value="loan">Cash in — loan received (payable)</option><option value="transfer">Transfer between payment accounts</option><option value="opening">Owner capital contribution — not sales revenue</option></select></Field><div className="inline-note">Pay an existing supplier or recover an existing balance through Balance Report → Receive / pay. Enter sales and expenses in their own screens.</div>{form.cash_kind === 'transfer' && <div className="form-grid"><Field label="From account"><select value={form.from_account} onChange={e => set('from_account', e.target.value)}>{ACCOUNTS.map(a => <option key={a}>{a}</option>)}</select></Field><Field label="To account"><select value={form.to_account} onChange={e => set('to_account', e.target.value)}>{ACCOUNTS.map(a => <option key={a}>{a}</option>)}</select></Field></div>}</>}
 {isSettle && <div className="balance-highlight"><small>{isPurchasePayment ? 'Existing purchase' : balance.direction} · {balance.party || balance.imei || 'Supplier not recorded'}</small><h2>{money(balance.amount - balance.settled)}</h2><p>{balance.title} · Remaining amount</p></div>}
 {!stock && <div className="form-grid">{!isSettle && <Field label={module === 'pending' ? 'Expected sale price · optional' : 'Amount · PKR'}><input type="number" min="0.01" step="0.01" readOnly={module==='item_purchase'} required={module !== 'pending'} value={module === 'pending' ? form.expected : form.amount} onChange={e => set(module === 'pending' ? 'expected' : 'amount', e.target.value)} /></Field>}{!isSettle && <Field label={module === 'sale' ? 'Customer / party' : module === 'pending' ? 'Receiving shopkeeper' : 'Person / party'}><input required={module === 'pending' || module === 'balance' || (module==='item_purchase'&&form.on_credit) || cash && ['advance','supplier_advance', 'loan'].includes(form.cash_kind)} value={form.party} onChange={e => set('party', e.target.value)} placeholder={module === 'sale' ? 'Required for credit; optional for paid sale' : 'Name / shop name'} /></Field>}{!['sale', 'pending', 'settle', 'purchase_payment'].includes(module) && <Field label="Title / reason"><input required value={form.title} onChange={e => set('title', e.target.value)} placeholder="What is this transaction for?" /></Field>}{module === 'expense' && <Field label="Expense category"><select value={form.category} onChange={e => set('category', e.target.value)}>{['Rent', 'Refreshments', 'Electricity', 'Generator fuel', 'Generator service', 'Salaries', 'Delivery', 'Repairs', 'Other'].map(c => <option key={c}>{c}</option>)}</select></Field>}{module === 'balance' && <Field label="Balance type"><select value={form.direction} onChange={e => set('direction', e.target.value)}><option>RECEIVABLE</option><option>PAYABLE</option></select></Field>}</div>}
 {module==='item_purchase'&&<><div className="form-grid"><Field label="Quantity"><input type="number" min="1" step="1" value={form.quantity} onChange={e=>setForm(f=>({...f,quantity:e.target.value,amount:String(Math.round(+e.target.value*+f.unit_cost*100)/100)}))}/></Field><Field label="Unit cost · PKR"><input type="number" min="0.01" step="0.01" value={form.unit_cost} onChange={e=>setForm(f=>({...f,unit_cost:e.target.value,amount:String(Math.round(+e.target.value*+f.quantity*100)/100)}))}/></Field></div><label className="checkbox"><input type="checkbox" checked={form.on_credit} onChange={e=>set('on_credit',e.target.checked)}/> Record unpaid purchase as supplier payable</label><div className="inline-note">For chargers, covers, cables and other resale inventory. Business-consumption items belong in Expense.</div></>}{module === 'balance' && <label className="checkbox"><input type="checkbox" checked={form.move_money} onChange={e => setForm(f => ({
              ...f,
              move_money: e.target.checked,
              payments: []
            }))} /> Money actually moves now ({form.direction === 'RECEIVABLE' ? 'advance given' : 'loan received'}). Otherwise record an existing opening balance.</label>}
 {module === 'sale' && handset && form.amount && <div className="sale-result"><span>IMEI-linked gross profit</span><strong className={+form.amount - handset.cost < 0 ? 'negative' : 'positive'}>{money(+form.amount - handset.cost)}</strong></div>}
 </div><div className="entry-side"><div className="entry-pane entry-payment" data-step="1" hidden={compactForm&&formStep!==1}>
 {!paymentsNeeded&&<p>No payment is recorded for this entry.</p>}{paymentsNeeded && !(cash && form.cash_kind === 'transfer') && <section className="payment-section"><h3>{form.advance_id?'New payment today (if any)':'Actual payment '+(module==='sale'?'received':'confirmed')}</h3><p>{module === 'sale' ? 'Enter the actual amount and click Add. Only added payments are saved. Leave empty for a full credit sale.' : 'Adding stock does not move money. Add only payments that actually happened.'}</p><div className="payment-entry"><select aria-label="Payment account" value={payAccount} onChange={e => setPayAccount(e.target.value)}>{ACCOUNTS.map(a => <option key={a}>{a}</option>)}</select><input aria-label="Payment amount" type="number" min="0.01" step="0.01" value={payAmount} placeholder="Amount · PKR" onChange={e => setPayAmount(e.target.value)} /><button type="button" className="secondary" onClick={() => {
                try{const payments=addActualPayment(form.payments,payAccount,payAmount,value);pendingForm.current={...form,payments};set('payments',payments);setPayAmount('');setMessage(null)}catch(error){setMessage({type:'error',text:error.message})}
              }}><Plus size={17} /> Add</button><button type="button" className="text-button" onClick={() => {const payments=[{account:payAccount,amount:value}];pendingForm.current={...form,payments};set('payments',payments);setPayAmount('');setMessage(null)}} disabled={!(value > 0)}>Pay full</button></div>{form.payments.map((p, i) => <div className="payment-line" key={p.account}><span><CheckCircle2 size={15} />{p.account}</span><b>{money(p.amount)}</b><button className="icon-button" type="button" aria-label="Remove payment" onClick={() => set('payments', form.payments.filter((_, n) => n !== i))}><X size={15} /></button></div>)}<div className="payment-total"><span>New payment <b>{money(payTotal)}</b>{form.advance_id&&<> · Earlier advance <b>{money(form.advance_amount)}</b></>}</span>{module==='sale'&&<span>Money to Collect <b><output aria-label="Outstanding after sale">{money(unpaid)}</output></b></span>}</div>{module==='sale'&&hasPendingPayment(payAmount)&&<p role="alert" className="inline-note">Payment amount is not added yet. Click Add before confirming the sale.</p>}</section>}
 </div><div className="entry-pane entry-confirmation" data-step="2" hidden={compactForm&&formStep!==2}><div className="form-grid"><Field label="Business date"><input required type="date" value={form.business_date} onChange={e => {
                set('business_date', e.target.value);
                set('date_confirmed', false);
              }} /></Field></div>{(offlineEntry || closedHours() || form.business_date !== businessDate()) && <label className="checkbox date-confirm"><input type="checkbox" checked={form.date_confirmed} onChange={e => set('date_confirmed', e.target.checked)} /> I confirm this transaction belongs to {formatDate(form.business_date)}. Confirm the business date before posting or retaining this entry.</label>}
 {isPurchasePayment && <label className="checkbox purchase-payment-confirm"><input type="checkbox" checked={paymentConfirmed} onChange={e=>setPaymentConfirmed(e.target.checked)}/>I confirm this payment actually happened from the selected account(s). Stock is already recorded.</label>}
 {module === 'sale' && <label className="checkbox sale-confirm"><input type="checkbox" checked={saleConfirmed} onChange={e => setSaleConfirmed(e.target.checked)} /> Confirm sale of IMEI {form.imei || '…'} for {money(form.amount)}. Added payment {money(payTotal)} · Money to Collect {money(unpaid)}. This posts revenue and marks the handset sold.</label>}

 </div></div> {message && <div role="status" className={'form-message ' + message.type}><AlertCircle size={17} /><div>{message.text}{stock&&message.type==='error'&&<p><a href="/IMEI-SETUP.md" target="_blank" rel="noreferrer">Lookup setup & troubleshooting</a></p>}</div></div>}</div><div className="modal-footer"><span><ShieldCheck size={15} />{demo ? 'Sample entry · not cloud saved' : offlineEntry?'Device only · awaiting cloud sync':'Success appears after database commit'}</span><button type="button" className="secondary" disabled={saving} onClick={onClose}>Close</button>{compactForm&&formStep>0&&<button type="button" className="secondary" onClick={()=>setFormStep(x=>x-1)}>Back</button>}{compactForm&&formStep<2?<button key="next-step" type="button" className="primary" onClick={nextStep}>Next</button>:<button key="save-entry" className="primary" disabled={saving || !!unconfirmed} type="submit">{saving ? <Loader2 className="spin" size={17} /> : <Check size={17} />} {saving ? 'Confirming…' : offlineEntry ? (stock?'Queue handset':'Queue transaction') : stock ? 'Save handset' : module === 'sale' ? 'Confirm sale' : 'Save transaction'}</button>}</div></form></section></div>;
}
function SettingsPage({
  demo,
  state,
  install,
  notify,
  refresh
}) {
  const [name, setName] = useState(state.settings?.business_name || 'PATNI MOBILE ZONE');
  return <><div className="page-heading"><div><div className="eyebrow">YOUR BUSINESS, YOUR SETTINGS</div><h1>Settings</h1><p>Clear configuration, secure connections, and a healthy database.</p></div><ShieldCheck size={28} /></div><div className="settings-grid"><section className="panel settings-card"><h2>Business details</h2><Field label="Business name"><input value={name} onChange={e => setName(e.target.value)} /></Field><div className="setting-row"><span>Currency</span><b>Pakistani Rupee · PKR</b></div><div className="setting-row"><span>Time zone</span><b>Asia/Karachi</b></div><div className="setting-row"><span>Business session</span><b>12:00 PM – 01:00 AM next day</b></div><button className="primary" onClick={async () => {
          try {
            if (demo) throw Error('Connect Supabase to save business settings.');
            await rpc('update_settings', {
              p: {
                business_name: name
              }
            });
            await refresh();
            notify('Business name updated.');
          } catch (e) {
            notify(e.message, 'error');
          }
        }}>Save details</button></section><section className="panel settings-card"><h2>Owner account & cloud</h2><div className="setting-row"><span>Database</span><Badge>{demo ? 'NOT CONFIGURED' : 'CONNECTED'}</Badge></div><div className="setting-row"><span>Owner</span><b>{state.settings?.email || 'Not configured'}</b></div><div className="setting-row"><span>Sign-in provider</span><b>Email code / Google · Supabase Auth</b></div><p className="help-copy">Authentication, PostgreSQL storage, and Google Drive backups are separate services. Configure the owner in the database before using real shop records.</p><a className="secondary inline-button" href="/SETUP.md" target="_blank" rel="noreferrer"><BookOpen size={17} /> Open setup guide <ExternalLink size={14} /></a></section><section className="panel settings-card"><h2>IMEI lookup & scanner</h2><div className="setting-row"><span>Last successful provider request</span><b>{state.integrations?.last_success?formatDate(state.integrations.last_success.slice(0,10)):'Not verified'}</b></div><div className="setting-row"><span>Provider-reported remaining requests</span><b>{state.integrations?.remaining??'Unknown — check provider account'}</b></div><div className="setting-row"><span>Lookup provider</span><b>{state.integrations?.provider||'Not configured / not verified'}</b></div><div className="setting-row"><span>Local TAC cache</span><b>{state.tac_mappings ?? 0} saved mappings · new model only</b></div><div className="setting-row"><span>Scanner terminator</span><b>Enter or Tab</b></div><div className="setting-row"><span>IMEI validation</span><b>15 digits + Luhn check</b></div><p className="help-copy">USB scanners work as keyboards. Click the IMEI field, scan the IMEI barcode, and wait for confirmation. Repeat Model makes no API requests. Keys and quota limits belong in backend secrets.</p><LookupConnection demo={demo}/></section><section className="panel settings-card"><h2>Database & recovery health</h2><div className="setting-row"><span>Transactions</span><b>{state.events.length}</b></div><div className="setting-row"><span>Unique handset records</span><b>{state.handsets.length}</b></div><div className="setting-row"><span>Journal balance check</span><Badge>{sum(state.journal, j => j.amount) === 0 ? 'BALANCED' : 'REVIEW REQUIRED'}</Badge></div><div className="setting-row"><span>Scheduled backup delivery</span><b>{state.backup_status ? state.backup_status.status + ' · ' + formatDate(state.backup_status.created_at.slice(0, 10)) : 'Requires deployment configuration'}</b></div><div className="setting-row"><span>Notifications</span><b>In-app reminders · email not enabled</b></div><button className="secondary" onClick={async () => {
          if (install) {
            await install.prompt();
          } else notify('In Chrome, use the address-bar install icon or menu → Cast, save and share → Install page as app.');
        }}><Download size={17} /> Install on Chromebook</button></section></div><div className="inline-note">Offline entries are retained in this browser until the server confirms them. Initial sign-in, corrections, opening setup and IMEI API lookup require internet. Export the device queue before clearing site data or changing device.</div></>;
}
function BackupPage({
  state,
  demo,
  setState,
  notify,
  refresh
}) {
  const [file, setFile] = useState(null),
    [restoreBusy, setRestoreBusy] = useState(false);
  return <><div className="page-heading"><div><div className="eyebrow">BUSINESS CONTINUITY</div><h1>Backup & Restore</h1><p>Your records belong to the business, even when your device changes.</p></div><Database size={29} /></div><div className="settings-grid"><section className="panel settings-card"><span className="action-icon blue"><Download /></span><h2>Download all business data</h2><p>Export an ordered transaction backup. It includes the information needed to rebuild inventory, balances, cashbook, and accounting.</p><div className="setting-row"><span>Business events</span><b>{state.events.length}</b></div><div className="setting-row"><span>Backup version</span><b>1 · JSON</b></div><button className="primary" onClick={async () => {
          try {
            const s = demo ? state : await rpc('snapshot');
            const backup = {
              version: 1,
              exported_at: new Date().toISOString(),
              events: s.events,
              closings: s.closings,opening_runs:s.opening_runs||[],launch_audit:s.launch_audit||[],
              closing_audit: s.closing_audit || [],
              tac_cache: s.tac_cache || []
            };
            download(new Blob([JSON.stringify(backup, null, 2)], {
              type: 'application/json'
            }), `PATNI-BACKUP-${businessDate()}.json`);
            notify('Backup downloaded. Keep an encrypted copy outside this device.');
          } catch (e) {
            notify(e.message, 'error');
          }
        }}><Download size={17} /> Export all data</button><small>No passwords, API secrets, or Google refresh tokens are included. Customer and business data remain sensitive.</small></section><section className="panel settings-card"><span className="action-icon purple"><History /></span><h2>Restore to an empty database</h2><p>Restoration validates and replays each transaction atomically. It refuses to overwrite any existing transaction.</p><Field label="Select PATNI JSON backup"><input type="file" accept=".json,application/json" onChange={async e => {
            try {
              const f = e.target.files[0];
              if (!f) return;
              if (f.size > 32 * 1024 * 1024) throw Error('Backup exceeds 32 MB. Use the database recovery procedure.');
              const b = JSON.parse(await f.text());
              if (b.version !== 1 || !Array.isArray(b.events) || b.events.length === 0) throw Error('Invalid or empty backup');
              setFile(b);
              notify(`${b.events.length} transactions ready for validation.`);
            } catch (e) {
              setFile(null);
              notify(e.message, 'error');
            }
          }} /></Field><button className="secondary" disabled={!file || restoreBusy} onClick={async () => {
          if (!confirm(`Restore ${file.events.length} transactions? Restoration is allowed only into an empty database. Keep the original backup.`)) return;
          setRestoreBusy(true);
          try {
            if (demo) {
              if (state.events.length) throw Error('Sample workspace is not empty. Create an empty practice workspace below first.');
              let s = emptyState();
              for (const e of [...file.events].sort((a, b) => a.seq - b.seq)) s = applyDemo(s, e.payload, e.id, e.occurred_at);
              s.closings = file.closings || [];
              setState(s);
            } else {
              await rpc('restore_backup', {
                b: file
              });
              await refresh();
            }
            notify('Backup validated and restored. Reconcile totals before trading.');
          } catch (e) {
            notify(e.message, 'error');
          } finally {
            setRestoreBusy(false);
          }
        }}><History size={17} /> Validate & restore</button>{demo && <button className="text-button" onClick={() => {
          if (confirm('Clear disposable sample data? This does not touch any cloud database.')) setState(emptyState());
        }}>Create empty practice workspace</button>}</section><section className="panel settings-card"><h2>Automatic backups & daily closing</h2><p><a href="/FINAL-UPDATE.md" target="_blank" rel="noreferrer">Final update and authorized fresh-start instructions</a> · <a href="/hisab_kitab.txt" target="_blank" rel="noreferrer">Hisab kitab / reporting map</a></p><p>Included scheduled-job scripts perform closing and upload dated backups to a configured Google Drive folder. They require server secrets and a scheduler.</p><div className="setting-row"><span>Google Drive delivery</span><Badge>{state.backup_status?.status || 'NOT VERIFIED'}</Badge></div><p className="help-copy">Use Supabase’s managed database backups according to your plan and the included off-site export job. A Google sign-in alone does not authorize Drive backups.</p><a href="/SETUP.md" target="_blank" className="secondary inline-button" rel="noreferrer">Read backup setup <ExternalLink size={14} /></a></section><section className="panel settings-card"><h2>Replace a lost Chromebook</h2><ol><li>Open the deployed application on your replacement device.</li><li>Sign in with the authorized Google owner account.</li><li>Verify cloud records and account totals.</li><li>Install the app and reconnect your USB scanner.</li></ol><p className="help-copy">A database disaster is different from a lost device. Restore a verified backup into a fresh database, reconcile it, then switch the application connection.</p></section></div></>;
}
function HistoryModal({
  info,
  state,
  close,
  submit,
  notify
}) {
  const events = info.type==='audit'?state.events.filter(e=>['amend','remove','imei_correction','stock_edit','stock_cost_adjustment'].includes(e.kind)):info.type === 'party' ? state.events.filter(e => e.id === info.row.id || e.payload.balance_id === info.row.id || e.payload.allocations?.some(a=>a.balance_id===info.row.id)) : info.type === 'imei' ? state.events.filter(e => e.payload.imei === info.imei || e.payload.new_imei === info.imei || e.payload.targets?.some(h=>h.imei===info.imei) || state.stock_edits?.some(a=>a.event_id===e.id&&a.imei===info.imei) || state.events.find(x => x.id === e.payload.event_id)?.payload.imei === info.imei) : state.events.filter(e => e.id === info.id || e.payload.event_id===info.id || e.payload.correction_of===info.id || e.payload.correction_group===info.id || e.id===state.events.find(x=>x.id===info.id)?.payload.correction_of || e.id===state.events.find(x=>x.id===info.id)?.payload.correction_group);
  const [reason, setReason] = useState(''),
    [saving, setSaving] = useState(false);
  return <div className="modal-backdrop"><section className="modal history-modal" role="dialog" aria-modal="true" aria-label="Transaction history"><div className="modal-heading"><div><span className="eyebrow">PERMANENT AUDIT TRAIL</span><h2>{info.type==='audit'?'Administrator audit history':info.type === 'party' ? info.row.party + ' · ' + info.row.title : info.type === 'imei' ? 'IMEI ' + info.imei : 'Transaction detail'}</h2></div><button className="icon-button" onClick={close} aria-label="Close history"><X /></button></div><div className="modal-body"><DataTable data={{
          title: 'History',
          columns: [col('business_date', 'Business date'), col('time', 'Time'), col('kind', 'Event'), col('title', 'Description'), col('amount', 'Value', 'money'), col('id', 'Transaction ID')],
          rows: events.map(e => ({
            ...e,
            ...e.payload,
            time: clock(e.occurred_at),
            amount: e.payload.amount || e.payload.cost || 0,
            title:e.payload.title||e.payload.reason||e.payload.correction_reason||e.kind
          }))
        }} /><div className="stock-edit-history">{(state.stock_edits||[]).filter(a=>events.some(e=>e.id===a.event_id)&&(info.type!=='imei'||a.imei===info.imei)).map(a=><div className="inline-note" key={a.event_id+a.imei}><b>{a.imei} · {a.reason}</b><p>{a.before_values.brand} {a.before_values.model} {a.before_values.storage} → {a.after_values.brand} {a.after_values.model} {a.after_values.storage}</p><p>Purchase cost: {money(a.before_values.cost)} → {money(a.after_values.cost)} · Selling rate: {a.before_values.asking_price?money(a.before_values.asking_price):'—'} → {a.after_values.asking_price?money(a.after_values.asking_price):'—'}</p></div>)}</div>{events.filter(e=>['amend','remove','imei_correction'].includes(e.kind)).map(e=><details className="inline-note" key={'audit-'+e.id}><summary>{e.kind==='imei_correction'?e.payload.imei+' → '+e.payload.new_imei:e.kind.toUpperCase()} · {e.payload.reason} · Recorded {e.recorded_at||e.occurred_at}</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(e.payload,null,2)}</pre></details>)}<div className="inline-note">Use Edit/Delete for an incorrect entry on its original business day. Reverse / return is for a real refund or returned transaction on the current business day.</div><Field label="Reason for reversal"><input value={reason} onChange={e => setReason(e.target.value)} placeholder="At least 5 characters" /></Field>{events.filter(e => !e.reversed_by && info.type!=='audit'&&!['reverse', 'pending', 'restock', 'amend', 'remove','imei_correction','stock_cost_adjustment'].includes(e.kind)).map(e => <div className="reversal-row" key={e.id}><span>{e.kind.toUpperCase()} · {e.payload.title || e.payload.imei} · {money(e.payload.amount || e.payload.cost)}</span><button className="secondary danger" disabled={saving} onClick={async () => {
            if (reason.trim().length < 5) {
              notify('Enter a clear reversal reason.', 'error');
              return;
            }
            if (!confirm(e.kind==='stock_edit'?'Reverse this edit for all '+e.payload.targets.length+' linked handset(s)?':'Reverse this transaction and its linked money movements?')) return;
            setSaving(true);
            try {
              await submit({
                kind: 'reverse',
                event_id: e.id,
                reason,
                business_date: businessDate(),
                date_confirmed: closedHours() && confirm('Confirm the current business date ' + businessDate() + '?')
              });
              notify('Reversal posted with a permanent audit record.');
              close();
            } catch (e) {
              notify(e.message, 'error');
            } finally {
              setSaving(false);
            }
          }}>{e.kind==='stock_edit'?'Reverse edit ('+e.payload.targets.length+' phones)':'Reverse / return'}</button></div>)}</div></section></div>;
}
createRoot(document.getElementById('root')).render(<App />);
