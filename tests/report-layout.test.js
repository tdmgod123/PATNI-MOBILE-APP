import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {excelBuffer,pdfBuffer} from '../src/exports.js';
import {reportData} from '../src/reports.js';
import {seedDemo,businessDate} from '../src/engine.js';
import {reportLayoutFixture} from './report-layout-fixture.mjs';
test('daily Excel keeps six sections and full cashbook, wraps long entries and preserves numeric totals',async()=>{
 const state=seedDemo(),r=reportData(state,'Daily Report',businessDate(),businessDate());
 const long='A long seller reference '.repeat(6);r.sections[0].rows[0]={...r.sections[0].rows[0],model:long};
 const {default:ExcelJS}=await import('exceljs');const book=new ExcelJS.Workbook();await book.xlsx.load(await excelBuffer(r,'Layout verification'));
 const sheet=book.getWorksheet('Stock Report');const modelColumn=r.sections[0].columns.findIndex(c=>c.key==='model')+1;
 assert.equal(sheet.getCell(6,modelColumn).value,long);assert.equal(sheet.getCell(6,modelColumn).alignment.wrapText,true);assert.ok(sheet.getRow(6).height>30);assert.equal(sheet.pageSetup.printTitlesRow,'1:5');
 const combined=book.getWorksheet('Combined Daily Worksheet');let column=1;
 for(const section of r.sections){assert.equal(combined.getCell(4,column).value,section.title);assert.equal(combined.getCell(5,column+section.columns.length-1).value,section.columns.at(-1).label);column+=section.columns.length+2;}
 const cash=book.getWorksheet('Cashbook Report'),runningColumn=r.cashbook.columns.findIndex(c=>c.key==='running')+1;
 assert.equal(cash.getCell(6+r.cashbook.rows.length,runningColumn).value,99500);
 const values=[];combined.eachRow(row=>row.eachCell(cell=>values.push(cell.value)));assert.ok(values.includes('Daily reconciliation'));assert.ok(values.includes(99500));assert.ok(values.includes(-3500));assert.ok(!book.getWorksheet('Daily reconciliation').getColumn(1).values.includes('TOTAL'));
});
test('500-row report exports include the final handset and every column',async()=>{
 const fixture=reportLayoutFixture();
 const r=reportData(fixture,'Daily Report','','9999-12-31');assert.ok(r.sections[0].rows.length>=500);
 const xlsx=await excelBuffer(r,'All time layout verification'),pdf=await pdfBuffer(r,'All time layout verification');
 const {default:ExcelJS}=await import('exceljs');const book=new ExcelJS.Workbook();await book.xlsx.load(xlsx);const sheet=book.getWorksheet('Stock Report');assert.equal(sheet.rowCount,r.sections[0].rows.length+6);
 const last=r.sections[0].rows.at(-1),imeiCol=r.sections[0].columns.findIndex(c=>c.key==='imei')+1;
 assert.equal(sheet.getCell(r.sections[0].rows.length+5,imeiCol).value,last.imei);assert.equal(sheet.getCell(5,r.sections[0].columns.length).value,r.sections[0].columns.at(-1).label);
 await mkdir('/tmp/patni-report-layout',{recursive:true});await writeFile('/tmp/patni-report-layout/full-report.xlsx',Buffer.from(xlsx));await writeFile('/tmp/patni-report-layout/full-report.pdf',Buffer.from(pdf));
});
