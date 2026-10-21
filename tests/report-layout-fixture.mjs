// Fictional display/export fixtures only; never posted to a production database.
import {seedDemo,applyDemo,makeIMEI,businessDate} from '../src/engine.js';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export function reportLayoutFixture(){
let state=seedDemo();
const add=p=>state=applyDemo(state,{business_date:businessDate(),date_confirmed:true,...p});
for(let i=0;i<500;i++)add({kind:'stock',imei:makeIMEI(22000+i),brand:'OPPO',model:i===0?'A6 Premium storage and long model description for report layout verification':'A6',storage:i%2?'128GB':'64GB',stock_type:'BOX PACK',cost:37000,party:i===0?'Long supplier name with a reference that must remain fully readable in the report and in downloaded exports':'Anees fixture',on_credit:true,purchase_ref:'SUPPLIER-INVOICE-2026-500-HANDSET-LAYOUT-TEST-'+i});
add({kind:'pending',imei:makeIMEI(22001),party:'Pending shop fixture with a longer business name'});
state.launch={environment:'STAGING',ledger_epoch:null,stock_edit_available:true,purchase_payment_available:true,opening_complete:true};state.opening_runs=[];state.settings={business_name:'PATNI MOBILE ZONE'};
return state;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
const state=reportLayoutFixture();
await mkdir('/tmp/patni-report-layout',{recursive:true});
await writeFile('/tmp/patni-report-layout/snapshot.json',JSON.stringify(state));
console.log('Fictional 500-handset report fixture prepared; no live data changed.');

}
