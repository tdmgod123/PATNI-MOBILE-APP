export const ACCOUNTS = ['Cash', 'Bank', 'Easypaisa', 'JazzCash', 'Other'];
export const money = n => 'Rs. ' + Number(n || 0).toLocaleString('en-PK', {
  maximumFractionDigits: 2
});
export const sum = (xs, f = x => x) => Math.round(xs.reduce((a, x) => a + Number(f(x) || 0), 0) * 100) / 100;
export function localParts(t = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date(t)).reduce((a, x) => ({
    ...a,
    [x.type]: x.value
  }), {});
}
export function shiftDate(d, n) {
  const t = new Date(d + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function businessDate(t = new Date()) {
  const p = localParts(t),
    d = `${p.year}-${p.month}-${p.day}`;
  return Number(p.hour) < 1 ? shiftDate(d, -1) : d;
}
export function closedHours(t = new Date()) {
  const h = Number(localParts(t).hour);
  return h >= 1 && h < 12;
}
export function clock(t) {
  const p = localParts(t);
  return `${p.hour}:${p.minute}`;
}
export function validIMEI(v) {
  if (!/^\d{15}$/.test(v)) return false;
  return [...v].reduce((s, c, i) => {
    let n = +c;
    if (i % 2 === 1) n *= 2;
    return s + Math.floor(n / 10) + n % 10;
  }, 0) % 10 === 0;
}
export function makeIMEI(n) {
  const base = ('35678901' + String(n).padStart(6, '0')).slice(0, 14);
  for (let i = 0; i < 10; i++) if (validIMEI(base + i)) return base + i;
}
export function emptyState() {
  return {
    version: 1,
    events: [],
    handsets: [],
    obligations: [],
    movements: [],
    journal: [],
    closings: [],
    settings: {
      business_name: 'PATNI MOBILE ZONE',
      email: 'Not configured',
      timezone: 'Asia/Karachi',
      opening: '12:00',
      closing: '01:00'
    }
  };
}
// Isolated, disposable training engine. Production writes execute the SQL RPC only.
export function applyDemo(input, p, id = crypto.randomUUID(), at = new Date().toISOString()) {
  const existing = input.events.find(e => e.id === id);
  if (existing) {
    if (JSON.stringify(existing.payload) !== JSON.stringify(p)) throw Error('Retry key used for different data');
    return input;
  }
  const s = structuredClone(input),
    d = p.business_date || businessDate(at);
  if (s.closings.some(c => c.business_date === d)) throw Error('This business day is closed');
  const e = {
      id,
      seq: s.events.length + 1,
      kind: p.kind,
      business_date: d,
      occurred_at: at,
      payload: structuredClone(p)
    },
    n = Number(p.amount ?? p.cost ?? 0);
  if (!Number.isFinite(n) || n < 0 || Math.abs(Math.round(n * 100) - n * 100) > 0.00001) throw Error('Enter a valid amount with at most two decimal places');
  const j = (a, v) => {
    if (v) s.journal.push({
      event_id: id,
      account: a,
      amount: v
    });
  };
  const pay = sign => {
    const seen = new Set();
    return sum(p.payments || [], x => {
      if (!ACCOUNTS.includes(x.account) || seen.has(x.account) || !(+x.amount > 0)) throw Error('Use one positive payment per account');
      seen.add(x.account);
      s.movements.push({
        id: s.movements.length + 1,
        event_id: id,
        account: x.account,
        amount: +x.amount * sign,
        party: p.party,
        title: p.title || p.kind
      });
      j('Wallet:' + x.account, +x.amount * sign);
      return +x.amount;
    });
  };
  const obligation = (direction, amount) => {
    if (amount > 0) {
      if (!p.party?.trim()) throw Error('A party is required for an outstanding balance');
      s.obligations.push({
        id,
        direction,
        party: p.party,
        title: p.title || p.kind,
        amount,
        settled: 0,
        due_date: p.due_date,
        phone: p.phone,
        notes: p.notes
      });
    }
  };
  const h = () => {
    const x = s.handsets.find(h => h.imei === p.imei);
    if (!x) throw Error('IMEI not found in inventory');
    return x;
  };
  switch (p.kind) {
    case 'stock':
      {
        if (!validIMEI(p.imei)) throw Error('Invalid IMEI. Scan the 15-digit IMEI barcode');
        if (s.handsets.some(h => h.imei === p.imei)) throw Error('Duplicate IMEI — already recorded');
        if (!p.brand?.trim() || !p.model?.trim() || !p.storage?.trim() || n <= 0) throw Error('Brand, model, storage and positive cost are required');
        const paid = pay(-1);
        if (paid > n) throw Error('Payment exceeds cost');
        if(p.owner_funded&&(paid||p.on_credit||p.advance_id))throw Error('Owner-funded stock cannot use shop money or supplier credit');
        s.handsets.push({
          ...p,
          cost: n,
          status: 'AVAILABLE',
          supplier: p.party,
          acquired_event: id
        });
        j('Inventory', n);
        if (p.on_credit) {
          obligation('PAYABLE', n - paid);
          j('Payable', -(n - paid));
        } else j(p.owner_funded?'Owner funded inventory':'Opening equity / unallocated acquisition', -(n - paid));
        break;
      }
    case 'sale':
      {
        const x = h();
        if (!['AVAILABLE', 'PENDING'].includes(x.status)) throw Error('Handset is not available for sale');
        if (n <= 0) throw Error('Sale value must be positive');
        const paid = pay(1);
        if (paid > n) throw Error('Payment exceeds sale');
        j('Revenue', -n);
        j('Cost of goods sold', x.cost);
        j('Inventory', -x.cost);
        j('Receivable', n - paid);
        obligation('RECEIVABLE', n - paid);
        x.status = 'SOLD';
        x.sold_event = id;
        x.pending_party = null;
        break;
      }
    case 'pending':
      {
        const x = h();
        if (x.status !== 'AVAILABLE' || !p.party?.trim()) throw Error('Select an available handset and a party');
        x.status = 'PENDING';
        x.pending_party = p.party;
        break;
      }
    case 'restock':
      {
        const x = h();
        if (x.status !== 'PENDING') throw Error('Only pending phones can be restocked');
        x.status = 'AVAILABLE';
        x.pending_party = null;
        break;
      }
    case 'expense':
      {
        if (n <= 0) throw Error('Expense must be positive');
        const paid = pay(-1);
        if (paid > n) throw Error('Payment exceeds expense');
        j('Operating expenses', n);
        j('Payable', -(n - paid));
        obligation('PAYABLE', n - paid);
        break;
      }
    case 'balance':
      {
        if (n <= 0) throw Error('Balance must be positive');
        obligation(p.direction, n);
        j(p.direction === 'RECEIVABLE' ? 'Receivable' : 'Payable', p.direction === 'RECEIVABLE' ? n : -n);
        if (p.move_money) {
          if (pay(p.direction === 'RECEIVABLE' ? -1 : 1) !== n) throw Error('Payment must equal balance');
        } else j('Opening equity', p.direction === 'RECEIVABLE' ? -n : n);
        break;
      }
    case 'settle_batch': {
      if(!p.allocations?.length||new Set(p.allocations.map(a=>a.balance_id)).size!==p.allocations.length||sum(p.allocations,a=>a.amount)!==n)throw Error('Invalid allocations');
      for(const a of p.allocations){const o=s.obligations.find(o=>o.id===a.balance_id);if(!o||o.party.toLowerCase()!==p.party.toLowerCase()||o.direction!==(p.direction==='IN'?'RECEIVABLE':'PAYABLE')||a.amount<=0||a.amount>o.amount-o.settled)throw Error('Payment exceeds outstanding amount or mismatched person');o.settled+=a.amount;}
      if(pay(p.direction==='IN'?1:-1)!==n)throw Error('Payment amount mismatch');j(p.direction==='IN'?'Receivable':'Payable',p.direction==='IN'?-n:n);break;
    }
    case 'settle':
      {
        const o = s.obligations.find(o => o.id === p.balance_id);
        if (!o) throw Error('Balance not found');
        const paid = pay(o.direction === 'RECEIVABLE' ? 1 : -1);
        if (paid <= 0 || paid > o.amount - o.settled) throw Error('Payment exceeds outstanding amount');
        o.settled += paid;
        j(o.direction === 'RECEIVABLE' ? 'Receivable' : 'Payable', o.direction === 'RECEIVABLE' ? -paid : paid);
        break;
      }
    case 'money': {
      if(n<=0||!['IN','OUT'].includes(p.direction)||!p.party?.trim())throw Error('Choose direction, person and a positive amount');
      const sign=p.direction==='IN'?1:-1;if(pay(sign)!==n)throw Error('Actual payment must equal the entry amount');j('Owner equity / other non-trading movements',-sign*n);break;
    }
    case 'opening':
      {
        if (pay(1) !== n || n <= 0) throw Error('Opening amount mismatch');
        j('Opening equity', -n);
        break;
      }
    case 'transfer':
      {
        if (n <= 0 || p.from_account === p.to_account || ![p.from_account, p.to_account].every(a => ACCOUNTS.includes(a))) throw Error('Choose two different payment accounts');
        for (const [a, v] of [[p.from_account, -n], [p.to_account, n]]) {
          s.movements.push({
            id: s.movements.length + 1,
            event_id: id,
            account: a,
            amount: v,
            title: p.title || 'Account transfer'
          });
          j('Wallet:' + a, v);
        }
        break;
      }
    case 'reverse':
      {
        const prev = s.events.find(x => x.id === p.event_id);
        if (!prev || prev.reversed_by || ['reverse', 'pending', 'restock'].includes(prev.kind) || p.reason?.trim().length < 5) throw Error('Cannot reverse this transaction or reason is missing');
        const o = s.obligations.find(o => o.id === prev.id);
        if (o?.settled > 0) throw Error('Reverse linked payments first');
        if (prev.kind === 'stock') {
          const x = s.handsets.find(x => x.acquired_event === prev.id);
          if (x.status !== 'AVAILABLE') throw Error('Reverse sale / restock first');
          x.status = 'REVERSED';
        }
        if (prev.kind === 'sale') {
          const x = s.handsets.find(x => x.sold_event === prev.id);
          x.status = 'AVAILABLE';
          x.sold_event = null;
        }
        if (prev.kind === 'settle') {
          const x = s.obligations.find(o => o.id === prev.payload.balance_id);
          x.settled -= sum(s.movements.filter(m => m.event_id === prev.id), m => Math.abs(m.amount));
        }
        if (o) o.settled = o.amount;
        for (const x of s.journal.filter(x => x.event_id === prev.id)) j(x.account, -x.amount);
        for (const x of s.movements.filter(x => x.event_id === prev.id)) s.movements.push({
          ...x,
          id: s.movements.length + 1,
          event_id: id,
          amount: -x.amount,
          title: 'Reversal: ' + x.title
        });
        prev.reversed_by = id;
        break;
      }
    default:
      throw Error('Unsupported transaction');
  }
  if (sum(s.journal.filter(x => x.event_id === id), x => x.amount) !== 0) throw Error('Unbalanced journal');
  s.events.push(e);
  return s;
}
// Net a correction's undo/replacement by account; original audit rows stay intact.
export function effectiveMovements(s){
 const events=new Map(s.events.map(e=>[e.id,e])),groups=new Map();
 const root=e=>{const seen=new Set();while(e?.payload.correction_group&&!seen.has(e.id)){seen.add(e.id);const parent=events.get(e.payload.correction_group),original=events.get(parent?.payload.event_id);if(!original)break;e=original;}return e;};
 for(const m of s.movements){const e=events.get(m.event_id);if(!e)continue;const r=root(e),parent=events.get(e.payload.correction_group),id=parent?(r.business_date===e.business_date?r.id:parent.id):e.id,key=id+'|'+m.account;
  let group=groups.get(key);if(!group){group={...m,id:key,event_id:id,amount:0,opening:true};groups.set(key,group);}
  if(e.payload.correction_group&&!['reverse','restock'].includes(e.kind)){group.source_event=e.id;group.party=e.payload.party||m.party;group.title=e.payload.title||m.title;}
  group.amount=Math.round((group.amount+Number(m.amount))*100)/100;group.opening=group.opening&&!!m.opening;
 }
 return [...groups.values()].filter(m=>m.amount!==0);
}
// Signed net sales always include audited reversals; expose their components clearly.
export function salesActivity(s,from='',to='9999-12-31'){
 const events=new Map(s.events.map(e=>[e.id,e])),groups=new Map();
 for(const j of s.journal){if(j.account!=='Revenue')continue;const e=events.get(j.event_id);if(!e||e.business_date<from||e.business_date>to)continue;
  let root=e;const seen=new Set();while(root.payload.correction_group&&!seen.has(root.id)){seen.add(root.id);const parent=events.get(root.payload.correction_group),previous=events.get(parent?.payload.event_id);if(!previous)break;root=previous;}
  const key=root.id+'|'+e.business_date;groups.set(key,(groups.get(key)||0)+Number(j.amount));
 }
 const revenue=[...groups.values()],grossSales=-sum(revenue.filter(n=>n<0))||0,returns=sum(revenue.filter(n=>n>0));
 return {grossSales,returns,netSales:Math.round((grossSales-returns)*100)/100};
}
export function getMetrics(s, from = '', to = '9999-12-31') {
  const ids = new Set(s.events.filter(e => e.business_date >= from && e.business_date <= to).map(e => e.id));
  const ledger = a => sum(s.journal.filter(j => ids.has(j.event_id) && j.account === a), j => j.amount);
  const movement = effectiveMovements(s).filter(m => ids.has(m.event_id) && m.account === 'Cash' && !m.opening);
  const sales = -ledger('Revenue') || 0,
    cost = ledger('Cost of goods sold'),
    expenses = ledger('Operating expenses');
  const opening = sum(s.movements.filter(m => m.account === 'Cash' && (s.events.find(e => e.id === m.event_id)?.business_date < from || (m.opening && s.events.find(e => e.id === m.event_id)?.business_date <= to))), m => m.amount);
  const cashIn = sum(movement.filter(m => m.amount > 0), m => m.amount),
    cashOut = -sum(movement.filter(m => m.amount < 0), m => m.amount) || 0;
  return {
    sales,
    cost,
    expenses,
    gross: sales - cost,
    net: sales - cost - expenses,
    opening,
    cashIn,
    cashOut,
    closing: opening + cashIn - cashOut,
    available: s.handsets.filter(h => h.status === 'AVAILABLE').length,
    pending: s.handsets.filter(h => h.status === 'PENDING').length,
    inventory: sum(s.handsets.filter(h => ['AVAILABLE', 'PENDING'].includes(h.status)), h => h.cost)+sum(s.journal.filter(j=>j.account==='Other resale inventory'),j=>j.amount),
    receivable: sum(s.obligations.filter(o => o.direction === 'RECEIVABLE'), o => o.amount - o.settled),
    payable: sum(s.obligations.filter(o => o.direction === 'PAYABLE'), o => o.amount - o.settled)
  };
}
export function seedDemo() {
  let s = emptyState(),
    n = 1;
  const d = businessDate();
  const add = (p, time = '12:10', date = d) => {
    s = applyDemo(s, {
      ...p,
      business_date: date,
      date_confirmed: true
    }, crypto.randomUUID(), `${date}T${time}:00+05:00`);
    return s.events.at(-1).id;
  };
  const sold = [];
  for (const [brand, model, storage, cost, stock_type] of [['Samsung', 'Galaxy A07', '64GB', 56000, 'BOX PACK'], ['OPPO', 'A5', '128GB', 85000, 'BOX PACK'], ['Vivo', 'Y29', '128GB', 32000, 'USED']]) {
    const imei = makeIMEI(n++);
    add({
      kind: 'stock',
      imei,
      brand,
      model,
      storage,
      cost,
      stock_type,
      party: 'Opening inventory'
    }, '12:00', shiftDate(d, -1));
    sold.push(imei);
  }
  for (const [i, amount, time] of [[0, 65000, '12:30'], [1, 95000, '13:45'], [2, 40000, '15:10']]) add({
    kind: 'sale',
    imei: sold[i],
    amount,
    party: 'Walk-in customer',
    title: ['Samsung A07 — BP sale', 'OPPO A5 — BP sale', 'Vivo Y29 — Used sale'][i],
    payments: [{
      account: 'Cash',
      amount
    }]
  }, time);
  add({
    kind: 'balance',
    direction: 'RECEIVABLE',
    party: 'Saim',
    title: 'Advance given',
    amount: 50000,
    due_date: shiftDate(d, 6),
    move_money: true,
    payments: [{
      account: 'Cash',
      amount: 50000
    }]
  }, '16:30');
  add({
    kind: 'stock',
    imei: makeIMEI(n++),
    brand: 'Samsung',
    model: 'S7',
    storage: '32GB',
    cost: 20000,
    stock_type: 'USED',
    party: 'Local customer',
    title: 'Samsung S7 — Used purchase',
    condition: 'Good',
    payments: [{
      account: 'Cash',
      amount: 20000
    }]
  }, '17:20');
  for (const [title, amount, time, category] of [['Chai', 500, '19:00', 'Refreshments'], ['Shop rent', 20000, '21:00', 'Rent'], ['Generator', 10000, '22:00', 'Utilities']]) add({
    kind: 'expense',
    title,
    amount,
    category,
    party: 'Shop expenses',
    payments: [{
      account: 'Cash',
      amount
    }]
  }, time);
  const models = [['Samsung', 'Galaxy A07', '64GB', 37000, 7], ['Samsung', 'Galaxy A07', '128GB', 41000, 3], ['OPPO', 'A5', '128GB', 85000, 5], ['Vivo', 'Y29', '128GB', 32000, 4], ['Vivo', 'Y29', '256GB', 38000, 2], ['Infinix', 'Hot 60i', '128GB', 33500, 3]];
  for (const [brand, model, storage, cost, qty] of models) for (let i = 0; i < qty; i++) add({
    kind: 'stock',
    imei: makeIMEI(n++),
    brand,
    model,
    storage,
    cost,
    stock_type: 'BOX PACK',
    party: 'Opening / sample inventory'
  }, '12:15');
  add({
    kind: 'pending',
    imei: s.handsets.at(-1).imei,
    party: 'Anees Mobile',
    notes: 'On approval'
  }, '18:15');
  return s;
}

const balanceIndexes=new WeakMap();
export function activeBalanceId(state,id){
 let index=balanceIndexes.get(state);if(!index){index={events:new Map(state.events.map(e=>[e.id,e])),children:new Map(state.events.filter(e=>e.payload.correction_group&&!['reverse','restock'].includes(e.kind)).map(e=>[e.payload.correction_group,e.id])),resolved:new Map()};balanceIndexes.set(state,index);}
 if(index.resolved.has(id))return index.resolved.get(id);const original=id,seen=new Set();
 while(!seen.has(id)){seen.add(id);const undo=index.events.get(index.events.get(id)?.reversed_by),parent=index.events.get(undo?.payload.correction_group);if(parent?.kind!=='amend')break;const next=index.children.get(parent.id);if(!next)break;id=next;}
 index.resolved.set(original,id);return id;
}
export function allocatedAmount(state,event,id){if(event.reversed_by)return 0;const allocations=event.kind==='settle_batch'?event.payload.allocations:event.kind==='settle'?[{balance_id:event.payload.balance_id,amount:sum(event.payload.payments||[],p=>p.amount)}]:[];return sum(allocations||[],a=>activeBalanceId(state,a.balance_id)===id?a.amount:0);}
