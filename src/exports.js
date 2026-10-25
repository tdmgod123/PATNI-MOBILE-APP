import {sum,money} from './engine.js';
export function download(blob,name){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)}
function flatten(r){if(r.moneyTables)return r.moneyTables;return r.sections?[...r.sections,r.cashbook,{title:'Daily reconciliation',totals:false,columns:[{key:'label',label:'Measure'},{key:'value',label:'PKR',type:'money',total:false}],rows:Object.entries(r.metrics).filter(([k])=>['opening','cashIn','cashOut','closing','sales','cost','gross','expenses','net','actual_cash','cash_difference'].includes(k)).map(([label,value])=>({label,value}))}]:[r]}
const totalValue=(t,c)=>c.key==='running'?t.rows.at(-1)?.running:!['money','number'].includes(c.type)||c.total===false?null:sum(t.rows,r=>r[c.key]);
const cellText=(value,c)=>value==null||value===''?'—':c.type==='money'?money(value):String(value);
export async function excelBuffer(report,period){
 const {default:ExcelJS}=await import('exceljs');const book=new ExcelJS.Workbook();book.creator='PATNI MOBILE ZONE';
 const formatTable=(ws,t,startRow=4,startCol=1)=>{
  if(t.columns.length>1)ws.mergeCells(startRow,startCol,startRow,startCol+t.columns.length-1);
  const title=ws.getCell(startRow,startCol);title.value=t.title;title.font={bold:true,size:13};
  const fit=(row,value,width)=>{row.height=Math.max(row.height||18,Math.max(...String(value??'').split('\n').map(line=>Math.ceil(line.length/Math.max(8,width-3))))*15+6)};
  const head=ws.getRow(startRow+1);
  t.columns.forEach((c,i)=>{
   const cell=head.getCell(startCol+i);cell.value=c.label;cell.font={bold:true,color:{argb:'FFFFFFFF'},size:11};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF172840'}};cell.alignment={wrapText:true,vertical:'middle'};
   const column=ws.getColumn(startCol+i);column.width=c.key==='imei'||c.key==='id'?25:c.type==='money'?21:23;fit(head,c.label,column.width);
  });
  t.rows.forEach((r,ri)=>t.columns.forEach((c,ci)=>{
   const row=ws.getRow(startRow+2+ri),cell=row.getCell(startCol+ci);cell.value=r[c.key]??'';cell.font={size:11};cell.alignment={wrapText:true,vertical:'top'};fit(row,cell.value,ws.getColumn(startCol+ci).width);
   if(c.type==='money')cell.numFmt='"Rs." #,##0.00;[Red](#,##0.00)';
   if(c.type==='status')cell.font={bold:true,size:11,color:{argb:['AVAILABLE','PAID','SETTLED'].includes(r[c.key])?'FF0B8D66':['SOLD','OVERDUE','UNPAID'].includes(r[c.key])?'FFCF4457':'FF3971CA'}};
  }));
  const end=startRow+2+t.rows.length;
  if(t.totals===false)return end-1;
  t.columns.forEach((c,i)=>{const cell=ws.getCell(end,startCol+i);cell.font={bold:true,size:11};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEBF0F7'}};cell.value=i===0?'TOTAL':totalValue(t,c)??'';if(c.type==='money')cell.numFmt='"Rs." #,##0.00;[Red](#,##0.00)'});
  return end;
 };
 for(const t of flatten(report)){
  const ws=book.addWorksheet(t.title.replace(/[\/*?:\[\]]/g,'').slice(0,31),{views:[{state:'frozen',ySplit:5}]});ws.getCell('A1').value='PATNI MOBILE ZONE';ws.getCell('A1').font={bold:true,size:19};ws.getCell('A2').value=period;formatTable(ws,t);ws.pageSetup={orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:5'};
 }
 if(report.sections){
  const ws=book.addWorksheet('Combined Daily Worksheet',{views:[{state:'frozen',ySplit:5}]});ws.getCell('A1').value='PATNI MOBILE ZONE · DAILY REPORT';ws.getCell('A1').font={bold:true,size:19};ws.getCell('A2').value=period;let col=1,maxRow=0;for(const t of report.sections){maxRow=Math.max(maxRow,formatTable(ws,t,4,col));col+=t.columns.length+2;}const cashEnd=formatTable(ws,report.cashbook,maxRow+4,1);formatTable(ws,flatten(report).at(-1),cashEnd+4,1);
 }
 return book.xlsx.writeBuffer();
}
export async function pdfBuffer(report,period){
 const [{jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a3'});
 flatten(report).forEach((t,i)=>{
  if(i)doc.addPage();
  const widths={date:26,time:18,brand:26,model:45,storage:22,imei:36,qty:14,status:27,pending_party:40,entry_origin:28,purchase_ref:48,title:55,party:45,id:60,method:50,stock_type:28,category:35,due_date:26,direction:28,resolution:26,account:24};
  const columnStyles=Object.fromEntries(t.columns.map((c,i)=>[i,{cellWidth:widths[c.key]||(c.type==='money'?30:45)}]));
  const repeated=t.columns.findIndex(c=>c.key==='imei');
  autoTable(doc,{startY:32,head:[t.columns.map(c=>c.label)],body:t.rows.map(r=>t.columns.map(c=>cellText(r[c.key],c))),foot:t.totals===false?[]:[t.columns.map((c,i)=>i===0?'GRAND TOTAL':cellText(totalValue(t,c),c))],styles:{fontSize:10,cellPadding:2.4,overflow:'linebreak'},headStyles:{fillColor:[23,40,64]},footStyles:{fillColor:[235,240,247],textColor:[23,40,64]},columnStyles,showFoot:'lastPage',rowPageBreak:'avoid',horizontalPageBreak:true,horizontalPageBreakRepeat:repeated>=0?repeated:0,margin:{top:32,left:14,right:14,bottom:14},didDrawPage:()=>{doc.setFontSize(19);doc.text('PATNI MOBILE ZONE',14,17);doc.setFontSize(11);doc.text(`${t.title} | ${period}`,14,25);doc.setFontSize(9);doc.text('Page '+doc.getNumberOfPages(),doc.internal.pageSize.getWidth()-30,doc.internal.pageSize.getHeight()-6)}});
 });return doc.output('arraybuffer');
}
export async function exportReport(report,period,type){if(type==='xlsx')download(new Blob([await excelBuffer(report,period)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`${report.title}.xlsx`);else download(new Blob([await pdfBuffer(report,period)],{type:'application/pdf'}),`${report.title}.pdf`)}
