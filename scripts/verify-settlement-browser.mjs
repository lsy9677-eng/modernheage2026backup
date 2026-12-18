import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT||'playwright');
const app=fs.readFileSync('index.html','utf8');
const style=app.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1];
const markup=app.slice(app.indexOf('<div id="page-report"'),app.indexOf('<div id="auditReportPage"'));
const js= app.slice(app.indexOf('function initReportYears() {'),app.indexOf('    let auditSession ='));
const script=`
import {reportExportName,showReportExportName,resetReportExportName} from './report-export-name.mjs';
import {saveAuditReportPng} from './audit-image-export.mjs';
import {saveSettlementBandZip} from './settlement-band-export.mjs';
const CATS={income:['전년도 이월금','월회비','가입비','찬조금','기타수입'],expense:['월례대회 관련','볼구입','간식','식대','코트비','기타지출','창립기념대회','단체전 관련','비품']};
const formatKoreaDateText=()=> '2026년 12월 18일';
const getKoreaParts=()=>({year:2026});
const formatStandard=n=>n.toLocaleString('en-US')+'원';
window.trans=Array.from({length:12},(_,i)=>{
 const date='2026-'+String(i+1).padStart(2,'0')+'-05';
 return [...CATS.income.map((cat,j)=>({date,type:'income',cat,amt:301004+i*501+j})),
 ...CATS.expense.map((cat,j)=>({date,type:'expense',cat,amt:102001+i*402+j}))];
}).flat();
window.closeAuditReport=()=>{document.getElementById('auditReportPage').style.display='none';};
window.print=()=>{window.printCalls=(window.printCalls||0)+1;window.printName=document.title;};
`+js+`
initReportYears();window.updateReport();
// Distinct colors can only come from the existing SVG and PNG, not a redrawn pie.
const income=document.querySelector('#piechart_income'),expense=document.querySelector('#piechart_expense');
income.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="324" height="220"><defs><clipPath id="graph-ink"><rect width="324" height="220"/></clipPath></defs><g clip-path="url(#graph-ink)"><ellipse cx="162" cy="114" rx="91" ry="57" fill="#6a12ae"/><ellipse cx="162" cy="96" rx="91" ry="57" fill="#f00d90"/><path d="M162,96 L162,39 A91,57 0 0,1 253,96 Z" fill="#1384ef"/><text x="138" y="110" fill="#fff" font-size="16">27.5%</text></g></svg>';
const original=document.createElement('canvas');original.width=324;original.height=220;
const ec=original.getContext('2d');ec.fillStyle='#fff';ec.fillRect(0,0,324,220);
ec.fillStyle='#00807b';ec.beginPath();ec.ellipse(162,112,88,55,0,0,Math.PI*2);ec.fill();
ec.fillStyle='#19d658';ec.beginPath();ec.ellipse(162,95,88,55,0,0,Math.PI*2);ec.fill();
ec.font='16px sans-serif';ec.fillStyle='#fff';ec.fillText('12.1%',147,104);
expense.dataset.chartUri=original.toDataURL('image/png');

// Reproduce a second overlay being activated by print CSS or leftover viewer state.
document.getElementById('auditReportPage').style.display='block';
`;
const html='<meta charset=utf-8><title>모던테니스 | 회계 관리</title><meta name=viewport content="width=device-width,initial-scale=1"><style>'+style+'</style><div class="app-container">'+markup+
 '<div id="auditReportPage" class="full-page-viewer"><div class="a4-paper">감사 보고서 PRIVATEAUDIT</div></div><select id="eventListYear"></select></div><script type=module>'+script+'</script>';
const server=http.createServer((req,res)=>{
 const requestFile=new URL(req.url,'http://localhost').pathname;
 if(/^\/(audit-image-export|report-export-name|settlement-band-export|report-png-zip)\.mjs$/.test(requestFile)){
  res.setHeader('Content-Type','application/javascript');return res.end(fs.readFileSync(requestFile.slice(1)));
 }
 res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'modern-settlement-'));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM||undefined,headless:true,args:['--disable-background-networking']});
 const page=await browser.newPage({viewport:{width:390,height:790},isMobile:true,hasTouch:true,acceptDownloads:true});
 page.on('pageerror',e=>console.error(e));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#settlementReportPaper .a4-title').waitFor({state:'attached'});
 assert.equal(await page.locator('#reportYear').inputValue(),'2026');
 assert.match(await page.locator('#settlementReportPaper .a4-title').textContent(),/2026년도/);
 assert.equal(await page.evaluate(()=>document.querySelector('#settlementReportPaper').getBoundingClientRect().width<=innerWidth),true);
 await page.evaluate(()=>window.printSettlementReport());
 assert.equal(await page.evaluate(()=>window.printCalls),1);
 assert.equal(await page.evaluate(()=>window.printName),'2026년도_결산통계보고서');
 const pdf=path.join(tmp,'settlement.pdf');
 await page.emulateMedia({media:'print'});
 assert.equal(await page.locator('#auditReportPage').isVisible(),false);
 await page.pdf({path:pdf,preferCSSPageSize:true});
 const meta=execFileSync('pdfinfo',[pdf],{encoding:'utf8'});
 assert.match(meta,/Title:\s+2026년도_결산통계보고서/);
 const txt=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});
 assert.doesNotMatch(txt,/감사 보고서|PRIVATEAUDIT|결산통계 보고서 조회|PDF 저장/);
 assert.match(txt,/2026\s*년도 결산 통계 보고서/);
 for(let mo=1;mo<=12;mo++)assert.ok(txt.includes(String(mo).padStart(2,'0')+'월 누적 잔액'));
 assert.match(txt,/누적 잔액/);
 await page.emulateMedia({media:'screen'});
 // Close the stale test overlay used above before simulating an actual click.
 await page.evaluate(()=>window.closeAuditReport());
 await page.locator('#settlementReportPage').evaluate(e=>e.scrollTop=530);
 const imagePromise=page.waitForEvent('download');
 await page.locator('#settlementImageExport').click();
 const imageDownload=await imagePromise;
 assert.equal(imageDownload.suggestedFilename(),'2026년도_결산통계보고서.png');
 const imageFile=path.join(tmp,'settlement.png');await imageDownload.saveAs(imageFile);
 const quality=JSON.parse(execFileSync('python',['-c',
  "from PIL import Image; import sys,json; im=Image.open(sys.argv[1]).convert('RGB'); s=im.resize((350,1500)); p=list(s.getdata()); print(json.dumps(dict(width=im.width,height=im.height,white=sum(min(t)>245 for t in p)/len(p),ink=sum(max(t)<120 for t in p),color=sum(max(t)-min(t)>55 for t in p))))",imageFile],{encoding:'utf8'}));
 assert.ok(quality.width>=1500&&quality.height<=8190&&quality.white>.53&&quality.ink>1000&&quality.color>1000,JSON.stringify(quality));
 function readExactColors(file,zip=false){
  return JSON.parse(execFileSync('python',['-c',
   "import io,sys,json,zipfile; from PIL import Image; p=sys.argv[1]; z=zipfile.ZipFile(p) if p.endswith('.zip') else None; a=Image.open(io.BytesIO(z.read(z.namelist()[0])) if z else p).convert('RGB'); d=a.crop((0,0,a.width,min(1700,a.height))).getcolors(2**24) or []; by={rgb:n for n,rgb in d}; print(json.dumps([by.get(c,0) for c in [(240,13,144),(106,18,174),(25,214,88),(0,128,123)]]))",file],{encoding:'utf8'}));
 }
 assert.ok(readExactColors(imageFile).every(n=>n>150),'Full PNG preserves the original SVG and PNG fills');
 console.log('12-month settlement PNG:',JSON.stringify(quality));
 const zipPromise=page.waitForEvent('download');
 await page.locator('#settlementBandExport').click();
 const zip=await zipPromise;
 assert.equal(zip.suggestedFilename(),'2026년도_결산통계보고서_밴드용_이미지.zip');
 const zipped=path.join(tmp,'band.zip');await zip.saveAs(zipped);
 const pieces=JSON.parse(execFileSync('python',['-c',
  "import io,sys,zipfile,json; from PIL import Image; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps([[n,*Image.open(io.BytesIO(z.read(n))).size] for n in z.namelist()]))",zipped],{encoding:'utf8'}));
 assert.equal(pieces.length,7);
 assert.ok(readExactColors(zipped,true).every(n=>n>150),'BAND cover preserves the original SVG and PNG fills');
 assert.ok(pieces[0][0].endsWith('_요약.png'));
 for(let i=1;i<7;i++)assert.ok(pieces[i][0].endsWith(String(i*2-1).padStart(2,'0')+'월-'+String(i*2).padStart(2,'0')+'월.png'));
 assert.ok(pieces.every(([,w,h])=>w>=1500&&w<=1800&&h<2801),JSON.stringify(pieces));
 console.log('BAND summary and all monthly pages:',JSON.stringify(pieces));
 await page.evaluate(()=>{document.getElementById('reportMonth').value='12';window.updateReport();});
 assert.equal(await page.title(),'2026년도_12월_결산통계보고서');
 await page.evaluate(()=>{document.getElementById('reportYear').value='2025';window.updateReport();});
 assert.match(await page.locator('#settlementReportPaper .a4-title').textContent(),/2025년도/);
 await page.evaluate(()=>window.closeSettlementReport());
 assert.equal(await page.title(),'모던테니스 | 회계 관리');
 console.log('Mobile current-year and explicit past year, print-only selected report and all 12 months verified.');
}finally{
 await browser?.close();server.close();
 if(process.env.KEEP_SETTLEMENT_TEST_FILES)console.log(tmp);else fs.rmSync(tmp,{recursive:true,force:true});
}
