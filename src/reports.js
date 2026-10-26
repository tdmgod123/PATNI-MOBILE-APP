import { clock, sum, money, getMetrics, businessDate, effectiveMovements, allocatedAmount } from './engine.js';
import {normalizeStorage} from './storage.js';
import {MONEY_REPORT,moneyReport} from './money.js';
import {editValues} from './stock-edits.js';
export const REPORTS = ['Daily Report', 'Stock Report', 'Sale Report', 'Used Stock Report', 'Pending Report', 'Expense Report', MONEY_REPORT, 'Outstanding Report'];
export const col = (key, label, type = 'text') => ({
  key,
  label,
  type
});
const dateCols = [col('date', 'Business date'), col('time', 'Time')],
  phoneCols = [col('brand', 'Company'), col('model', 'Model'), col('storage', 'Storage'), col('imei', 'IMEI')];
const quantity = col('qty', 'Qty', 'number'),
  cost = col('cost', 'Purchase cost', 'money'),
  status = col('status', 'Status', 'status');
const table = (title, columns, rows) => ({
  title,
  columns,
  rows
});
export function historicalPhones(s, to) {
  const rows = new Map();
  for (const e of [...s.events].filter(e => e.business_date <= to).sort((a, b) => a.seq - b.seq)) {
    const p = e.payload;
    let h = rows.get(p.imei);
    if (['stock','opening_stock'].includes(e.kind)) rows.set(p.imei, {
      ...p,
      imei: p.imei,
      cost: Number(p.cost),
      supplier:p.party || null,asking_price:p.asking_price || null,
      status: 'AVAILABLE',
      acquired_event: e.id,
      date: e.business_date,
      time: clock(e.occurred_at),
      qty: 1,funding:p.owner_funded?'Owner Funded':p.on_credit?'Supplier Credit':'Shop / historical',entry_origin:p.entry_origin||'PURCHASE'
    });else if (e.kind === 'stock_edit') {
      for (const target of p.targets || []) {const edited=rows.get(target.imei);if(edited)Object.assign(edited,p.changes,{last_edit_event:e.id});}
    }else if (h && e.kind === 'pending') {
      h.status = 'PENDING';
      h.pending_party = p.party;
    } else if (h && e.kind === 'restock') {
      h.status = 'AVAILABLE';
      h.pending_party = '';
    } else if (h && e.kind === 'sale') {
      h.status = 'SOLD';
      h.sale = +p.amount;
      h.sold_event = e.id;
      h.pending_party = '';
    } else if (e.kind === 'reverse') {
      const prev = s.events.find(x => x.id === p.event_id);
      if(prev?.kind==='stock_edit')for(const a of s.stock_edits || []){if(a.event_id===e.id){const edited=rows.get(a.imei);if(edited)Object.assign(edited,editValues(a.after_values));}}
      h = rows.get(prev?.payload.imei);
      if (h && ['stock','opening_stock'].includes(prev.kind)) h.status = 'REVERSED';
      if (h && prev.kind === 'sale') {
        h.status = 'AVAILABLE';
        h.sale = 0;
        h.sold_event = null;
      }
    }
  }
  return [...rows.values()].filter(h=>h.status!=='REVERSED').map(h=>({...h,storage:normalizeStorage(h.storage)}));
}
export function reportData(s, name, from = '', to = '9999-12-31', opts = {}) {
  if(opts.operational){
    const report=reportData(s,name,from,to,{...opts,operational:false});
    const events=new Map(s.events.map(e=>[e.id,e]));
    const hidden=new Set(s.events.filter(e=>e.reversed_by&&events.get(e.reversed_by)?.business_date<=to&&['amend','remove'].includes(events.get(events.get(e.reversed_by)?.payload.correction_group)?.kind)).map(e=>e.id));
    const keep=row=>{const e=events.get(row.id||row.acquired_event);return !hidden.has(e?.id)&&!(e?.kind==='reverse'&&e.payload.correction_group)&&!(e?.kind==='remove');};
    if(report.sections)return {...report,sections:report.sections.map(t=>({...t,rows:t.rows.filter(keep)})),cashbook:{...report.cashbook,rows:report.cashbook.rows.filter(keep)}};
    return {...report,rows:report.rows.filter(keep)};
  }
  if(name==='Outstanding Report')return reportData(s,'Balance Report',from,to,{...opts,open:true});
  if(name===MONEY_REPORT)return moneyReport(s,from,to,opts);
  if (to === '9999-12-31') to = businessDate();
  const all = s.events.filter(e => e.business_date <= to),
    inPeriod = e => e.business_date >= from && e.business_date <= to,
    selected = all.filter(inPeriod),
    event = id => s.events.find(e => e.id === id),
    reversed = e => e.reversed_by && all.some(x => x.id === e.reversed_by),
    phones = historicalPhones(s, to),
    phone = imei => phones.find(x => x.imei === imei) || s.handsets.find(x => x.imei === imei) || {},
    base = e => ({
      date: e.business_date,
      time: clock(e.occurred_at),
      id: e.id,
      ...e.payload
    }),
    active = selected.filter(e => !reversed(e));
  const added = type => phones.filter(h => h.stock_type === type && h.date >= from && h.date <= to && h.status !== 'REVERSED' && (type==='USED'||h.entry_origin!=='OPENING'));
  if (name === 'Stock Report' || name === 'Used Stock Report') return table(name, [...dateCols, ...phoneCols, quantity, cost, col('asking_price','Expected selling price','money'), col('sale', 'Sale value', 'money'), status,col('funding','Funding'), col('pending_party', 'Pending party'),col('entry_origin','Entry type')], opts.current ? phones.filter(h => h.stock_type === (name==='Used Stock Report'?'USED':'BOX PACK') && h.status === 'AVAILABLE') : added(name === 'Used Stock Report' ? 'USED' : 'BOX PACK'));
  if (name === 'Sale Report') {
    const rows = selected.filter(e => e.kind === 'sale' || e.kind === 'reverse' && event(e.payload.event_id)?.kind === 'sale').map(e => {
      const reversal = e.kind === 'reverse',
        source = reversal ? event(e.payload.event_id) : e,
        h = phone(source.payload.imei),
        sign = reversal ? -1 : 1;
      return {
        ...base(source),
        date: e.business_date,
        time: clock(e.occurred_at),
        id: e.id,
        ...Object.fromEntries(['brand', 'model', 'storage', 'stock_type'].map(k => [k, h[k]])),
        cost: sign * sum(s.journal.filter(j=>(j.event_id===source.id||all.some(e=>e.id===j.event_id&&e.kind==='stock_cost_adjustment'&&e.payload.sale_id===source.id)) && j.account==='Cost of goods sold'),j=>j.amount),
        sale: sign * +source.payload.amount,
        profit: sign * (+source.payload.amount - sum(s.journal.filter(j=>(j.event_id===source.id||all.some(e=>e.id===j.event_id&&e.kind==='stock_cost_adjustment'&&e.payload.sale_id===source.id)) && j.account==='Cost of goods sold'),j=>j.amount)),
        qty: sign,
        method: reversal ? 'RETURN / REVERSAL' : (source.payload.payments || []).map(p => p.account + ' ' + money(p.amount)).join(' + ') || 'Credit / Udhaar'
      };
    }).filter(r => !opts.type || r.stock_type === opts.type);
    return table(name, [...dateCols, ...phoneCols, col('stock_type', 'Type'), quantity, cost, col('sale', 'Sale amount', 'money'), col('profit', 'Gross profit', 'money'), col('method', 'Payment'), col('party', 'Customer')], rows);
  }
  if (name === 'Expense Report') {
    return table(name, [...dateCols, col('title', 'Title'), col('category', 'Category'), col('party', 'Paid to'), col('amount', 'Amount', 'money'), col('paid', 'Amount paid', 'money'), col('method', 'Payment method'), status], selected.filter(e => e.kind === 'expense' || e.kind === 'reverse' && event(e.payload.event_id)?.kind === 'expense').map(e => {
      const reversal = e.kind === 'reverse',
        source = reversal ? event(e.payload.event_id) : e,
        sign = reversal ? -1 : 1;
      const paid = sum(source.payload.payments || [], p => p.amount) + sum(all.filter(x => allocatedAmount(s,x,source.id)>0 && !reversed(x)), x => allocatedAmount(s,x,source.id));
      return {
        ...base(source),
        date: e.business_date,
        time: clock(e.occurred_at),
        id: e.id,
        amount: sign * +source.payload.amount,
        paid: sign * paid,
        status: reversal ? 'REVERSED' : paid >= +source.payload.amount ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID',
        method: (source.payload.payments || []).map(p => p.account).join(', ') || 'Unpaid'
      };
    }));
  }
  if (name === 'Purchase Report') {
    return table(name, [...dateCols, col('party', 'Supplier'),col('title','Item / description'), col('stock_type', 'Product type'), ...phoneCols, quantity,{...col('unit_cost','Unit cost','money'),total:false}, cost, col('cash_paid','Actual purchase payments','money'), col('advance_applied','Earlier advance applied','money'), col('paid', 'Paid / covered', 'money'), col('outstanding', 'Outstanding payable', 'money'), status, col('purchase_ref', 'Reference')], selected.filter(e => ['stock','item_purchase'].includes(e.kind) || e.kind === 'reverse' && ['stock','item_purchase'].includes(event(e.payload.event_id)?.kind)).map(e => {
      const reversal = e.kind === 'reverse',
        source = reversal ? event(e.payload.event_id) : e,
        sign = reversal ? -1 : 1,
        handset=source.kind==='stock'?phone(source.payload.imei):null,
        purchaseCost=handset?.acquired_event===source.id?Number(handset.cost):+(source.payload.amount||source.payload.cost);
      const cashPaid = sum(source.payload.payments || [], p => p.amount) + sum(all.filter(x => allocatedAmount(s,x,source.id)>0 && !reversed(x)), x => allocatedAmount(s,x,source.id));
      const advanceApplied=Number(source.payload.advance_amount||0),ownerPaid=source.payload.owner_funded?purchaseCost:0,paid=cashPaid+advanceApplied+ownerPaid;
      return {
        ...base(source),
        ...(handset?Object.fromEntries(['brand','model','storage','color','purchase_ref'].map(k=>[k,handset[k]])):{}),
        party:handset?handset.supplier || '':source.payload.party,
        date: e.business_date,
        time: clock(e.occurred_at),
        id: e.id,
        qty: sign*(source.payload.quantity||1),
        unit_cost:source.kind==='stock'?purchaseCost:+source.payload.unit_cost,cost:sign*purchaseCost,
        paid: sign * paid,cash_paid:sign*cashPaid,advance_applied:sign*advanceApplied,
        payment_remaining: reversal || reversed(source) ? 0 : Math.max(0,Math.round((purchaseCost-paid)*100)/100),
        status: reversal || reversed(source) ? 'REVERSED' : paid >= purchaseCost ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID',
        outstanding: source.payload.on_credit ? sign * (purchaseCost - paid) : 0
      };
    }));
  }
  if (name === 'Balance Report') {
    return table(name, [col('party', 'Party'), col('title', 'Title'), col('direction', 'Type'), col('date', 'Date'), col('due_date', 'Due date'), col('amount', 'Original amount', 'money'), col('settled', 'Received / paid', 'money'), col('outstanding', 'Outstanding', 'money'), status, col('id', 'Reference')], all.filter(e => ['balance','opening_balance','sale','expense','stock','item_purchase'].includes(e.kind) && !reversed(e)).flatMap(e => {
      const o = s.obligations.find(o => o.id === e.id);
      if (!o) return [];
      const advanceUsed=sum(all.filter(x=>x.kind==='stock'&&x.payload.advance_id===e.id&&!reversed(x)),x=>x.payload.advance_amount);
      const settled = advanceUsed+sum(all.filter(x => allocatedAmount(s,x,e.id)>0 && !reversed(x)), x => allocatedAmount(s,x,e.id));
      const initialPaid=sum(e.payload.payments||[],p=>p.amount);
      const amount=e.kind==='stock' && e.payload.on_credit?Number(phone(e.payload.imei).cost)-initialPaid-Number(e.payload.advance_amount||0):Number(o.amount);
      if(amount===0 && e.kind==='stock' && Number(e.payload.cost)===initialPaid)return [];
      const outstanding = amount - settled;
      const relevant = inPeriod(e) || selected.some(x => x.payload.balance_id === e.id) || opts.open;
      return relevant ? [{
        ...o,amount,party:e.kind==='stock'?(phone(e.payload.imei).supplier || o.party):o.party,
        date: e.business_date,
        settled,
        outstanding,
        status: outstanding <= 0 ? 'SETTLED' : o.due_date && o.due_date < to ? 'OVERDUE' : settled>0?'PARTIALLY PAID':'PENDING'
      }] : [];
    }));
  }
  if (name === 'Pending Report') {
    return table(name, [...dateCols, col('party', 'Shopkeeper'), ...phoneCols, cost, col('expected', 'Expected price', 'money'), status, col('resolution', 'Resolution date')], selected.filter(e => e.kind === 'pending').map(e => {
      const next = all.filter(x => x.seq > e.seq && x.payload.imei === e.payload.imei && ['sale', 'restock'].includes(x.kind)).sort((a, b) => a.seq - b.seq)[0];
      return {
        ...base(e),
        ...Object.fromEntries(['brand', 'model', 'storage', 'cost'].map(k => [k, phone(e.payload.imei)[k]])),
        status: next ? next.kind === 'sale' ? 'SOLD' : 'RESTOCKED' : 'PENDING',
        resolution: next?.business_date || '—'
      };
    }));
  }
  if (name === 'Cashbook Report') {
    const rows = [];
    let running = sum(s.movements.filter(m => (event(m.event_id)?.business_date < from || (m.opening&&event(m.event_id)?.business_date<=to)) && (!opts.account || m.account === opts.account) && (!opts.party || m.party?.toLowerCase().includes(opts.party.toLowerCase()))), m => m.amount);
    for (const e of selected.sort((a, b) => a.business_date.localeCompare(b.business_date) || a.seq - b.seq)) for (const m of effectiveMovements(s).filter(m => m.event_id === e.id && !m.opening && (!opts.account || m.account === opts.account) && (!opts.party || m.party?.toLowerCase().includes(opts.party.toLowerCase())))) {
      running = Math.round((running + Number(m.amount)) * 100) / 100;
      rows.push({
        date: e.business_date,
        time: clock(e.occurred_at),
        id: e.id,
        source_event:m.source_event,
        title: m.title,
        party: m.party,
        imei: e.payload.imei,
        qty: e.payload.imei ? 1 : '',
        account: m.account,
        cashIn: m.amount > 0 ? m.amount : 0,
        cashOut: m.amount < 0 ? -m.amount : 0,
        running
      });
    }
    return table(name, [...dateCols, col('id', 'Transaction ID'), col('title', 'Transaction'), col('party', 'Party'), col('imei', 'IMEI / reference'), {...quantity,label:'Movement qty',total:false}, col('account', 'Account'), col('cashIn', 'Cash In', 'money'), col('cashOut', 'Cash Out', 'money'), col('running', opts.party ? 'Net party movements' : 'Running balance', 'money')], rows);
  }
  if (name === 'Daily Report') {
    const sales = reportData(s, 'Sale Report', from, to),
      metrics = getMetrics(s, from, to);
    const closing = from === to ? s.closings.find(c => c.business_date === to) : null;
    metrics.actual_cash = closing?.actual_cash ?? null;
    metrics.cash_difference = metrics.actual_cash === null ? null : metrics.actual_cash - metrics.closing;
    return {
      title: name,
      sections: [reportData(s, 'Stock Report', from, to), reportData(s, 'Used Stock Report', from, to), reportData(s, 'Purchase Report', from, to), reportData(s, 'Expense Report', from, to), reportData(s, 'Balance Report', from, to), table('Today Total Sales', [col('type', 'Stock type'), quantity, col('sale', 'Sales', 'money'), cost, col('profit', 'Gross profit', 'money')], ['BOX PACK', 'USED'].map(type => {
        const rows = sales.rows.filter(x => x.stock_type === type);
        return {
          type,
          qty: sum(rows, x => x.qty),
          sale: sum(rows, x => x.sale),
          cost: sum(rows, x => x.cost),
          profit: sum(rows, x => x.profit)
        };
      }))],
      cashbook: reportData(s, 'Cashbook Report', from, to, {
        account: 'Cash'
      }),
      metrics
    };
  }
  return table(name, [], []);
}
export function groupPhones(rows) {
  const map = new Map();
  for (const h of rows) {
    const key = h.brand + '|' + h.model;
    const g = map.get(key) || {
      key,
      brand: h.brand,
      model: h.model,
      rows: [],
      value: 0,
      variants: {}
    };
    g.rows.push(h);
    g.value += +h.cost;
    const storage=normalizeStorage(h.storage);g.variants[storage] = (g.variants[storage] || 0) + 1;
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}
