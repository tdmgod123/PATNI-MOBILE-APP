import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { makeIMEI, validIMEI, businessDate, emptyState, seedDemo, getMetrics, applyDemo, sum } from '../src/engine.js';
import { reportData, groupPhones } from '../src/reports.js';
import { excelBuffer, pdfBuffer } from '../src/exports.js';
const owner = '11111111-1111-4111-8111-111111111111';
async function database() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;insert into auth.users values('${owner}','owner@example.com',now(),'{"provider":"google"}');select set_config('request.jwt.claim.sub','${owner}',false);`);
  await db.exec(await readFile(new URL('../supabase/migrations/001_core.sql', import.meta.url), 'utf8'));
  await db.exec("update owner_config set email='owner@example.com'");
  return db;
}
async function post(db, p, id = crypto.randomUUID(), date = '2026-10-01') {
  await db.query('select post_event($1::jsonb,$2::uuid)', [JSON.stringify({
    ...p,
    business_date: date,
    date_confirmed: true
  }), id]);
  return id;
}
const stock = (n, extra = {}) => ({
  kind: 'stock',
  imei: makeIMEI(n),
  brand: 'Samsung',
  model: 'Galaxy A07',
  storage: '64GB',
  cost: 37000,
  stock_type: 'BOX PACK',
  ...extra
});
const snapshot = async db => (await db.query('select snapshot() as s')).rows[0].s;
let receipt = {};
test('PostgreSQL atomic accounting and required business scenarios', async t => {
  const db = await database();
  t.after(() => db.close());
  await t.test('10 unique repeat-model handsets; seven 64GB and three 128GB; no automatic payment', async () => {
    for (let i = 1; i <= 10; i++) await post(db, stock(i, {
      storage: i <= 7 ? '64GB' : '128GB'
    }));
    const s = await snapshot(db);
    assert.equal(s.handsets.length, 10);
    assert.equal(new Set(s.handsets.map(h => h.imei)).size, 10);
    assert.deepEqual(groupPhones(s.handsets)[0].variants, {
      '64 GB': 7,
      '128 GB': 3
    });
    assert.equal(s.movements.length, 0);
    assert.equal(sum(s.journal.filter(j => j.account === 'Inventory'), j => j.amount), 370000);
  });
  await t.test('duplicate IMEI and malformed IMEI both roll back the whole transaction', async () => {
    await assert.rejects(post(db, stock(1)));
    await assert.rejects(post(db, stock(11, {
      imei: '123456789012345'
    })));
    assert.equal((await snapshot(db)).events.length, 10);
  });
  await t.test('idempotency keys prevent repeated postings and reject changed payload', async () => {
    const id = crypto.randomUUID(),
      p = stock(12, {
        on_credit: true,
        party: 'Anees Bhai',
        payments: [{
          account: 'Cash',
          amount: 20000
        }]
      });
    await post(db, p, id);
    await post(db, p, id);
    const s = await snapshot(db);
    assert.equal(s.movements.length, 1);
    assert.equal(s.obligations.find(o => o.id === id).amount, 17000);
    await assert.rejects(post(db, {
      ...p,
      cost: 38000
    }, id));
  });
  await t.test('sell two box-pack phones and one used phone; prohibit a second sale of same IMEI', async () => {
    for (const i of [1, 2]) await post(db, {
      kind: 'sale',
      imei: makeIMEI(i),
      amount: 40000,
      payments: [{
        account: 'Cash',
        amount: 40000
      }]
    });
    await post(db, stock(13, {
      stock_type: 'USED',
      cost: 32000
    }));
    await post(db, {
      kind: 'sale',
      imei: makeIMEI(13),
      amount: 40000,
      payments: [{
        account: 'Cash',
        amount: 40000
      }]
    });
    await assert.rejects(post(db, {
      kind: 'sale',
      imei: makeIMEI(1),
      amount: 40000
    }));
    const s = await snapshot(db);
    assert.equal(s.handsets.filter(h => h.status === 'SOLD').length, 3);
    assert.equal(reportData(s, 'Sale Report', '', '9999-12-31', {
      type: 'USED'
    }).rows.length, 1);
    assert.equal(reportData(s, 'Sale Report', '', '9999-12-31', {
      type: 'BOX PACK'
    }).rows.length, 2);
  });
  await t.test('used phone purchase has separate acquisition and actual payment', async () => {
    await post(db, stock(14, {
      stock_type: 'USED',
      cost: 20000,
      party: 'Seller',
      on_credit: true,
      payments: [{
        account: 'Cash',
        amount: 10000
      }]
    }));
    const s = await snapshot(db);
    assert.equal(s.obligations.at(-1).amount, 10000);
    assert.equal(s.handsets.find(h => h.imei === makeIMEI(14)).cost, 20000);
  });
  await t.test('Saim advance creates receivable, cash out, and no operating expense', async () => {
    const id = await post(db, {
      kind: 'balance',
      direction: 'RECEIVABLE',
      party: 'Saim',
      title: 'Advance',
      amount: 50000,
      move_money: true,
      payments: [{
        account: 'Cash',
        amount: 50000
      }]
    });
    const s = await snapshot(db);
    assert.equal(s.obligations.find(o => o.id === id).amount, 50000);
    assert.equal(s.journal.filter(j => j.event_id === id && j.account === 'Operating expenses').length, 0);
  });
  await t.test('rent, chai, generator: paid expenses post once', async () => {
    for (const [title, amount] of [['Rent', 20000], ['Chai', 500], ['Generator', 10000]]) await post(db, {
      kind: 'expense',
      title,
      amount,
      payments: [{
        account: 'Cash',
        amount
      }]
    });
    const s = await snapshot(db);
    assert.equal(getMetrics(s).expenses, 30500);
  });
  await t.test('pending and restock do not duplicate inventory or cash; pending can sell', async () => {
    await post(db, {
      kind: 'pending',
      imei: makeIMEI(3),
      party: 'Shop A'
    });
    await post(db, {
      kind: 'restock',
      imei: makeIMEI(3)
    });
    await post(db, {
      kind: 'pending',
      imei: makeIMEI(4),
      party: 'Shop A'
    });
    await post(db, {
      kind: 'sale',
      imei: makeIMEI(4),
      party: 'Shop A',
      amount: 41000,
      payments: [{
        account: 'Cash',
        amount: 41000
      }]
    });
    const s = await snapshot(db);
    assert.equal(s.handsets.find(h => h.imei === makeIMEI(3)).status, 'AVAILABLE');
    assert.equal(s.handsets.find(h => h.imei === makeIMEI(4)).status, 'SOLD');
    assert.equal(reportData(s, 'Pending Report').rows[0].status, 'RESTOCKED');
  });
  await t.test('partial credit sale; split payment and subsequent balance recovery', async () => {
    const id = await post(db, {
      kind: 'sale',
      imei: makeIMEI(5),
      amount: 40000,
      party: 'Ali',
      payments: [{
        account: 'Cash',
        amount: 10000
      }, {
        account: 'JazzCash',
        amount: 5000
      }]
    });
    let s = await snapshot(db);
    assert.equal(s.obligations.find(o => o.id === id).amount, 25000);
    await post(db, {
      kind: 'settle',
      balance_id: id,
      party: 'Ali',
      payments: [{
        account: 'Bank',
        amount: 20000
      }]
    });
    s = await snapshot(db);
    assert.equal(s.obligations.find(o => o.id === id).settled, 20000);
    await assert.rejects(post(db, {
      kind: 'settle',
      balance_id: id,
      payments: [{
        account: 'Cash',
        amount: 6000
      }]
    }));
    assert.equal(getMetrics(s).sales, 201000);
  });
  await t.test('supplier payment reduces debt without another acquisition or expense', async () => {
    let s = await snapshot(db);
    const o = s.obligations.find(o => o.party === 'Anees Bhai'),
      before = s.events.filter(e => e.kind === 'stock').length,
      expenses = getMetrics(s).expenses;
    await post(db, {
      kind: 'settle',
      balance_id: o.id,
      party: o.party,
      payments: [{
        account: 'Cash',
        amount: 7000
      }]
    });
    s = await snapshot(db);
    assert.equal(s.obligations.find(x => x.id === o.id).amount - s.obligations.find(x => x.id === o.id).settled, 10000);
    assert.equal(s.events.filter(e => e.kind === 'stock').length, before);
    assert.equal(getMetrics(s).expenses, expenses);
  });
  await t.test('account transfer produces two linked movements and no profit', async () => {
    const before = getMetrics(await snapshot(db));
    const id = await post(db, {
      kind: 'transfer',
      amount: 1000,
      from_account: 'Cash',
      to_account: 'Bank',
      title: 'Deposit'
    });
    const s = await snapshot(db);
    assert.equal(sum(s.movements.filter(m => m.event_id === id), m => m.amount), 0);
    assert.equal(getMetrics(s).net, before.net);
  });
  await t.test('sale reversal restores handset and reverses money, revenue, COGS', async () => {
    const id = await post(db, {
      kind: 'sale',
      imei: makeIMEI(6),
      amount: 40000,
      payments: [{
        account: 'Cash',
        amount: 40000
      }]
    });
    const before = getMetrics(await snapshot(db));
    await post(db, {
      kind: 'reverse',
      event_id: id,
      reason: 'Customer returned handset'
    });
    const s = await snapshot(db);
    assert.equal(s.handsets.find(h => h.imei === makeIMEI(6)).status, 'AVAILABLE');
    assert.equal(getMetrics(s).sales, before.sales - 40000);
    assert.equal(getMetrics(s).gross, before.gross - 3000);
    await assert.rejects(post(db, {
      kind: 'reverse',
      event_id: id,
      reason: 'Try again'
    }));
  });
  await t.test('historical status and month-end totals use reporting cutoff', async () => {
    await post(db, stock(15), undefined, '2026-09-30');
    await post(db, {
      kind: 'sale',
      imei: makeIMEI(15),
      amount: 41000,
      payments: [{
        account: 'Cash',
        amount: 41000
      }]
    }, undefined, '2026-10-01');
    const s = await snapshot(db);
    assert.equal(reportData(s, 'Stock Report', '2026-09-01', '2026-09-30').rows.find(r => r.imei === makeIMEI(15)).status, 'AVAILABLE');
    assert.equal(reportData(s, 'Stock Report', '2026-09-01', '2026-10-01').rows.find(r => r.imei === makeIMEI(15)).status, 'SOLD');
    assert.equal(getMetrics(s, '2026-09-01', '2026-09-30').sales, 0);
  });
  await t.test('business date across midnight and explicit closed-period confirmation', async () => {
    for (const [time, date] of [['2026-10-02T00:59:00+05:00', '2026-10-01'], ['2026-10-02T01:00:00+05:00', '2026-10-02']]) {
      assert.equal((await db.query('select business_date_at($1) as d', [time])).rows[0].d.toISOString().slice(0, 10), date);
      assert.equal(businessDate(time), date);
    }
    await assert.rejects(db.query('select _post($1,$2,$3,false)', [JSON.stringify(stock(16)), crypto.randomUUID(), '2026-10-02T10:00:00+05:00']), /Confirm the business date/);
  });
  await t.test('daily closing is idempotent; closed-day writes rejected; audited reopening', async () => {
    await db.query("select close_day('2026-09-30',null)");
    await db.query("select close_day('2026-09-30',null)");
    assert.equal((await db.query('select count(*)::int as n from daily_closings')).rows[0].n, 1);
    await assert.rejects(post(db, stock(16), undefined, '2026-09-30'), /closed/);
    await db.query("select reopen_day('2026-09-30','Review supplier invoice')");
    assert.equal((await db.query('select count(*)::int as n from closing_audit')).rows[0].n, 1);
  });
  await t.test('owner server check and direct table mutations denied', async () => {
    await db.exec("select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false)");
    await assert.rejects(snapshot(db), /authorized Google owner/);
    await db.exec(`select set_config('request.jwt.claim.sub','${owner}',false);set role authenticated;`);
    await assert.rejects(db.exec("update handsets set cost=1"), /permission denied/);
    await assert.rejects(db.exec("select _post('{}',gen_random_uuid(),now(),false)"), /permission denied/);
    await db.exec('reset role');
  });
  await t.test('backup restores atomically to empty database; refuses overwrite and bad backup', async () => {
    const backup = await snapshot(db),
      other = await database();
    try {
      await other.query('select restore_backup($1)', [JSON.stringify(backup)]);
      const restored = await snapshot(other);
      assert.deepEqual(getMetrics(restored), getMetrics(backup));
      assert.equal(restored.handsets.length, backup.handsets.length);
      await assert.rejects(other.query('select restore_backup($1)', [JSON.stringify(backup)]), /empty database/);
    } finally {
      await other.close();
    }
    const clean = await database();
    try {
      await assert.rejects(clean.query('select restore_backup($1)', [JSON.stringify({})]), /Invalid backup/);
      const broken = structuredClone(backup);
      broken.events[1].payload.imei = broken.events[0].payload.imei;
      await assert.rejects(clean.query('select restore_backup($1)', [JSON.stringify(broken)]));
      assert.equal((await snapshot(clean)).events.length, 0);
    } finally {
      await clean.close();
    }
  });
  await t.test('500 handset records and untruncated reports', async () => {
    const begin = performance.now();
    await db.exec('begin');
    for (let i = 100; i < 600; i++) await post(db, stock(i, {
      storage: i < 350 ? '64GB' : '128GB'
    }));
    await db.exec('commit');
    const s = await snapshot(db),
      r = reportData(s, 'Stock Report', '2026-10-01', '2026-10-01');
    assert.ok(r.rows.length >= 500);
    const buffer = await excelBuffer(r, '500+ handset report');
    const {
      default: ExcelJS
    } = await import('exceljs');
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(buffer);
    assert.equal(book.worksheets[0].rowCount, r.rows.length + 6);
    await writeFile('artifacts/500-Handset-Stock.xlsx', Buffer.from(buffer));
    receipt = {
      handsets: s.handsets.length,
      reportRows: r.rows.length,
      writeAndReportMs: Math.round(performance.now() - begin)
    };
    await mkdir('artifacts', {
      recursive: true
    });
    await writeFile('artifacts/test-results.json', JSON.stringify(receipt, null, 2));
  });
  await t.test('non-finite financial values and silent payment omissions are rejected', async () => {
    for (const amount of ['NaN', 'Infinity', '-Infinity']) await assert.rejects(post(db, {
      kind: 'expense',
      title: 'Invalid',
      amount,
      payments: []
    }));
    await assert.rejects(post(db, {
      kind: 'balance',
      direction: 'RECEIVABLE',
      party: 'Wrong',
      title: 'Opening',
      amount: 100,
      move_money: false,
      payments: [{
        account: 'Cash',
        amount: 100
      }]
    }));
  });
  await t.test('two competing sales commit exactly once', async () => {
    const results = await Promise.allSettled([post(db, {
      kind: 'sale',
      imei: makeIMEI(9),
      amount: 40000,
      payments: [{
        account: 'Cash',
        amount: 40000
      }]
    }), post(db, {
      kind: 'sale',
      imei: makeIMEI(9),
      amount: 40000,
      payments: [{
        account: 'Cash',
        amount: 40000
      }]
    })]);
    assert.equal(results.filter(x => x.status === 'fulfilled').length, 1);
    assert.equal(results.filter(x => x.status === 'rejected').length, 1);
  });
  await t.test('refund-period sale report reconciles with journal revenue and cost', async () => {
    const id = await post(db, {
      kind: 'sale',
      imei: makeIMEI(8),
      amount: 40000,
      payments: [{
        account: 'Cash',
        amount: 40000
      }]
    });
    await post(db, {
      kind: 'reverse',
      event_id: id,
      reason: 'Return on following day'
    }, undefined, '2026-10-02');
    const s = await snapshot(db),
      r = reportData(s, 'Sale Report', '2026-10-02', '2026-10-02'),
      m = getMetrics(s, '2026-10-02', '2026-10-02');
    assert.equal(sum(r.rows, x => x.sale), m.sales);
    assert.equal(sum(r.rows, x => x.cost), m.cost);
    assert.equal(r.rows[0].qty, -1);
  });
  await t.test('TAC cache bypasses provider budget and repeated reservations are limited', async () => {
    await db.query("insert into tac_cache(tac,brand,model,provider) values('12345678','Samsung','Galaxy A07','verified fixture')");
    assert.equal((await db.query("select reserve_lookup('12345678',0) as r")).rows[0].r, null);
    assert.ok((await db.query("select reserve_lookup('22345678',1) as r")).rows[0].r);
    await assert.rejects(db.query("select reserve_lookup('32345678',1)"), /daily lookup limit/);
    await assert.rejects(db.query("select reserve_lookup('22345678',10)"), /already being checked/);
  });
  await t.test('all journal transactions balance individually', async () => {
    const s = await snapshot(db);
    for (const e of s.events) assert.equal(sum(s.journal.filter(j => j.event_id === e.id), j => j.amount), 0, e.id);
  });
});
test('required sample day: 200000 sales, 173000 cost, 99500 cash and 3500 loss', () => {
  const s = seedDemo(),
    m = getMetrics(s, businessDate(), businessDate());
  assert.deepEqual({
    sales: m.sales,
    cost: m.cost,
    gross: m.gross,
    expenses: m.expenses,
    net: m.net,
    closing: m.closing,
    cashOut: m.cashOut
  }, {
    sales: 200000,
    cost: 173000,
    gross: 27000,
    expenses: 30500,
    net: -3500,
    closing: 99500,
    cashOut: 100500
  });
  assert.equal(reportData(s, 'Cashbook Report', businessDate(), businessDate(), {
    account: 'Cash'
  }).rows.length, 8);
});
test('Excel and PDF contain full detailed report and real file signatures', async () => {
  const s = seedDemo(),
    r = reportData(s, 'Daily Report', businessDate(), businessDate()),
    xlsx = await excelBuffer(r, 'Sample business day'),
    pdf = await pdfBuffer(r, 'Sample business day');
  assert.equal(Buffer.from(xlsx).subarray(0, 2).toString(), 'PK');
  assert.equal(Buffer.from(pdf).subarray(0, 4).toString(), '%PDF');
  const {
    default: ExcelJS
  } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(xlsx);
  assert.ok(book.getWorksheet('Combined Daily Worksheet'));
  assert.equal(book.getWorksheet('Cashbook Report').getCell('I6').value, 65000);
  await mkdir('artifacts', {
    recursive: true
  });
  await writeFile('artifacts/Sample-Daily-Report.xlsx', Buffer.from(xlsx));
  await writeFile('artifacts/Sample-Daily-Report.pdf', Buffer.from(pdf));
});
test('training engine rejects duplicate scans and preserves source state on failure', () => {
  let s = emptyState();
  s = applyDemo(s, stock(1));
  assert.throws(() => applyDemo(s, stock(1)), /Duplicate IMEI/);
  assert.equal(s.handsets.length, 1);
  assert.ok(validIMEI(makeIMEI(1)));
});
test('required sample day is also reproduced by PostgreSQL replay, not only the sample engine', async () => {
  const db = await database();
  try {
    const sample = seedDemo();
    await db.query('select restore_backup($1)', [JSON.stringify(sample)]);
    const s = await snapshot(db),
      m = getMetrics(s, businessDate(), businessDate());
    assert.equal(m.closing, 99500);
    assert.equal(m.net, -3500);
    assert.equal(m.sales, 200000);
    assert.equal(m.cost, 173000);
    assert.equal(m.expenses, 30500);
  } finally {
    await db.close();
  }
});
