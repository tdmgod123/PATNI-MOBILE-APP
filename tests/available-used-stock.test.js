import test from 'node:test';import assert from 'node:assert/strict';
import {emptyState,applyDemo,makeIMEI,sum} from '../src/engine.js';import {reportData,groupPhones} from '../src/reports.js';
test('31 used acquisitions: sold/pending leave available folders and value; daily/acquisition/sales/pending history stays intact',()=>{
 let s=emptyState();let n=0;const add=p=>{s=applyDemo(s,{business_date:'2026-10-01',date_confirmed:true,...p},'used-fixture-'+(++n),'2026-10-01T15:00:00+05:00')};
 for(let i=0;i<31;i++)add({kind:'stock',imei:makeIMEI(52000+i),brand:'OPPO',model:'A6',storage:i%2?'64GB':'128GB',stock_type:'USED',cost:i===30?87500:40000,payments:[]});
 assert.equal(sum(reportData(s,'Used Stock Report','','2026-10-01',{current:true}).rows,r=>r.cost),1287500);
 for(let i=0;i<3;i++)add({kind:'sale',imei:makeIMEI(52000+i),amount:45000,payments:[{account:'Cash',amount:45000}]});
 add({kind:'pending',imei:makeIMEI(52003),party:'Other shop'});
 add({kind:'stock',imei:makeIMEI(53000),brand:'Samsung',model:'A07',storage:'64GB',stock_type:'BOX PACK',cost:37000,payments:[]});
 const available=reportData(s,'Used Stock Report','','2026-10-01',{current:true}),history=reportData(s,'Used Stock Report','','2026-10-01');
 assert.equal(available.rows.length,27);assert(available.rows.every(h=>h.status==='AVAILABLE'&&h.stock_type==='USED'));assert.equal(sum(available.rows,r=>r.cost),1127500);assert.equal(groupPhones(available.rows)[0].rows.length,27);
 assert.equal(history.rows.length,31);assert.equal(history.rows.filter(h=>h.status==='SOLD').length,3);assert.equal(history.rows.filter(h=>h.status==='PENDING').length,1);
 assert.equal(reportData(s,'Stock Report','','2026-10-01',{current:true}).rows.length,1);assert.equal(reportData(s,'Sale Report','','2026-10-01').rows.length,3);assert.equal(reportData(s,'Pending Report','','2026-10-01').rows.length,1);assert.equal(reportData(s,'Daily Report','2026-10-01','2026-10-01').sections[1].rows.length,31);
 const cashbook=reportData(s,'Cashbook Report','','2026-10-01');assert.equal(cashbook.columns.find(c=>c.key==='qty').total,false);
 add({kind:'restock',imei:makeIMEI(52003)});assert.equal(reportData(s,'Used Stock Report','','2026-10-01',{current:true}).rows.length,28);
});
