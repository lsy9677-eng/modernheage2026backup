import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const {chromium} = createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const source = fs.readFileSync('index.html','utf8');
const css = source.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1] + fs.readFileSync('committee-disclosure.css','utf8');
const markup = source.slice(source.indexOf('<div id="auditReportPage"'), source.indexOf('<section id="memberReportPage"'));
const flow = source.slice(source.indexOf('    let auditSession ='), source.indexOf('    function updateCommitteeSave'));
const show = source.slice(source.indexOf('    const drawStoredAudit ='), source.indexOf('    window.openAuditReport ='));
const viewerLifecycle=source.slice(source.indexOf('    window.openAuditReport ='),source.indexOf('    window.unlockAuditMode ='));
const tablesStart=source.indexOf('        const filtered = window.trans.filter(t => t.date.startsWith(year));',source.indexOf('    window.openAuditReport ='));
const tablesEnd=source.indexOf('        const user = auth.currentUser;',tablesStart);
const tableLogic=source.slice(tablesStart,tablesEnd);
const capture = source.slice(source.indexOf('    window.captureElement ='), source.indexOf('    window.exportTableToExcel'));
const id = 'a'.repeat(32);
const script = `
import {auditMotionChoices,initialAuditMotion,AUDIT_MOTION_EXCLUDED} from './audit-electronic-export.mjs';
import {disclosureFor} from './committee-disclosure.mjs';
import {disclosureDetails} from './committee-disclosure-view.mjs';
import {saveAuditReportPng} from './audit-image-export.mjs';
import {reportExportName,showReportExportName,resetReportExportName} from './report-export-name.mjs';
const auth={currentUser:{uid:'owner'}}, db={}, ref=(_,key)=>key, canManage=role=>role==='owner';
window.accountRole='owner';
const inc=['찬조금','월회비','가입비','기타수입','전년도 이월금'];
const exp=['볼구입','월례대회 관련','단체전 관련','기타지출','창립기념대회','코트비','간식','비품','식대'];
window.trans=Array.from({length:12},(_,i)=>{
 const date='2026-'+String(i+1).padStart(2,'0')+'-01';
 return [{date,cat:inc[i%inc.length],type:'income',amt:3250000+i*16500},
  {date,cat:exp[i%exp.length],type:'expense',amt:2400000+i*20500}];
}).flat();
const formatStandard=n=>n.toLocaleString('en-US')+'원';
function fixtureTables(){const year='2026';
` + tableLogic + `
}
window.print=()=>{window.printRequested=true;window.printName=document.title;};
const selectedReportYear=()=> '2026', getKoreaParts=()=>({year:2026,month:12,day:18});
const canViewSignedAudits=()=>false;
const canvas=document.getElementById('sigCanvas'), ctx=canvas.getContext('2d');
const disableAuditInputs=()=>{};
const formatKoreaFileDate=()=> '20261216';
const auditReportInput=()=> 'fixed';
const get=async key=>({val:()=>key==='committeeMotions'?{[id]:motion}:key.startsWith('committeeMotions')?motion:answers});
const id=${JSON.stringify(id)}, submitted=Date.now()-3000,
 motion={title:'2026년 결산 승인 테스트',body:'공개 가능한 안건 상세',mode:'vote',auditYear:'2026',
 expiresAt:Date.now()+1000,closedAt:Date.now()-1000,
 people:{one:{name:'공개동의테스트',role:'총무'},two:{name:'PERSONALDETAIL',role:'임원'},three:{},four:{}}};
const answers={one:{name:'공개동의테스트',role:'총무',choice:'yes',share:true,at:submitted,memo:'PRIVATEMEMO'},
 two:{name:'PERSONALDETAIL',role:'임원',choice:'yes',share:false,at:submitted},three:{choice:'no'},four:{choice:'abstain'}};
` + flow + show + viewerLifecycle + capture + `
window.fixtureOpen=async()=>{
 clearCommittee();
 fixtureTables();
 auditSession={uid:'owner',hash:'digest',year:'2026',signedAudit:{uid:'audit',signedAt:4},input:'fixed'};
 auditEl('auditReportPage').style.display='block';
 auditEl('auditReportPage').parentElement.classList.add('audit-print-root');
 document.body.classList.add('audit-report-open');
 auditEl('committeeAuditPage').hidden=false;
 auditEl('committeeAuditPrivate').hidden=false;
 auditEl('committeeSummaryText').textContent='PAPERRECORDABSENT';
 auditEl('committeeSavedSheets').textContent='PRIVATECONTROL';
 auditEl('auditTitle').textContent='2026년도 감사 보고서';
 const cv=document.createElement('canvas');
 const ink=cv.getContext('2d');ink.fillStyle='#891ed3';ink.fillRect(10,10,50,20);
 auditSession.signatureReady=drawStoredAudit('테스트 감사',cv.toDataURL(),true,0);
 return loadAuditMotionChoices(auditSession);
};
if (!location.search) window.fixtureOpen();
`;
const html = '<meta charset=utf-8><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=3"><style>'+css+'</style><div><section id=app>UNRELATED <button onclick="openAuditReport()">감사보고서 열기</button></section>'+markup+'<div class="full-page-viewer">OTHERREPORT</div></div><script type="module">'+script+'</script>';
const server=http.createServer((req,res)=>{
    if (req.url==='/' || req.url==='/?mobile') {res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);}
    if (/^\/(audit-electronic-export|committee-disclosure|committee-disclosure-view|audit-image-export|report-export-name)\.mjs$/.test(req.url)) {res.setHeader('Content-Type','application/javascript');return res.end(fs.readFileSync(req.url.slice(1)));}
    if (req.url==='/html2canvas.js') {res.setHeader('Content-Type','application/javascript');return res.end(fs.readFileSync(process.env.MODERN_TEST_HTML2CANVAS || '../booking/node_modules/html2canvas/dist/html2canvas.min.js'));}
    res.statusCode=404;res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'modern-audit-export-'));
let browser;
try {
    browser=await chromium.launch({...(process.env.MODERN_TEST_CHROMIUM?{executablePath:process.env.MODERN_TEST_CHROMIUM}:{}),headless:true,args:['--disable-background-networking']});
    const page=await browser.newPage({viewport:{width:1024,height:820},acceptDownloads:true});
    page.on('pageerror', e=>console.error(e));
    await page.goto('http://127.0.0.1:'+server.address().port);
    // Fresh browser: the unique explicitly linked closed vote is included without local storage.
    await page.waitForFunction(()=>document.querySelector('#auditElectronicMotion').value === 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await page.waitForFunction(()=>!document.querySelector('#auditElectronicResult').hidden);
    assert.equal(await page.locator('#auditElectronicDetails table').count(),2);
    assert.equal(await page.locator('#auditElectronicDetails table').first().locator('tbody tr').count(),6);
    assert.match(await page.locator('#auditElectronicDetails').innerText(),/공개동의테스트/);
    await page.reload();
    await page.waitForFunction(()=>!document.querySelector('#auditElectronicResult').hidden);
    assert.equal(await page.locator('#auditElectronicMotion').inputValue(),id);
    await page.locator('#auditPrintExport').click();
    assert.equal(await page.evaluate(()=>window.printRequested),true);
    assert.equal(await page.evaluate(()=>window.printName),'2026년도_감사승인보고서');
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('#auditMonthlyBody tr').count(),12);
    assert.equal(await page.locator('#auditCatMergedBody tr').count(),10);
    const grids=await page.locator('#auditReportPaper .audit-table').evaluateAll(tables=>tables.map(t=>({
      collapse:getComputedStyle(t).borderCollapse,
      body:[...t.tBodies[0].rows].map(row=>[...row.cells].map(cell=>{
        const c=getComputedStyle(cell);return [c.position,c.borderTopWidth,c.borderLeftWidth,c.borderRightWidth,c.borderBottomWidth];
      }))
    })));
    for (const grid of grids) {
      assert.equal(grid.collapse,'separate');
      for (const [row,cells] of grid.body.entries()) for(const [col,cell] of cells.entries()){
        assert.equal(cell[0],'static');
        assert.ok(parseFloat(cell[1])>=1 && parseFloat(cell[2])>=1);
        if(col===cells.length-1)assert.ok(parseFloat(cell[3])>=1);
        if(row===grid.body.length-1)assert.ok(parseFloat(cell[4])>=1);
      }
    }

    const pdf=path.join(tmp,'report.pdf');
    await page.pdf({path:pdf,preferCSSPageSize:true});
    const meta=execFileSync('pdfinfo',[pdf],{encoding:'utf8'});
    assert.match(meta,/Title:\s+2026년도_감사승인보고서/);
    const txt=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});
    const pages=txt.split('\f');
    const report=pages.findIndex(x=>/2026\s*년도 감사 보고서/.test(x));
    const appendix=pages.findIndex(x=>x.includes('2026년 결산 승인 테스트'));
    assert.ok(report>=0&&appendix>report,txt);
    assert.match(txt,/찬성\s+2명/g);
    assert.match(txt,/12월/);assert.match(txt,/수입 합계/);assert.match(txt,/지출 합계/);
    assert.match(txt,/테스트 감사/);
    assert.doesNotMatch(txt,/PERSONALDETAIL|PRIVATEMEMO|PRIVATECONTROL|OTHERREPORT|PAPERRECORDABSENT/);
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('#sigCanvas').isVisible(),true);
    await page.emulateMedia({media:'screen'});
    await page.setViewportSize({width:390,height:760});
    await page.locator('#auditReportPage').evaluate(el=>{el.scrollTop=760;});
    // Image export must work even if the old DOM screenshot library is absent.
    await page.evaluate(()=>{delete window.html2canvas;});
    const getDownload=page.waitForEvent('download');
    await page.locator('#auditImageExport').click();
    const png=path.join(tmp,'report.png');
    const download=await getDownload; await download.saveAs(png);
    assert.equal(download.suggestedFilename(),'2026년도_감사승인보고서.png');
    assert.equal(fs.readFileSync(png).subarray(1,4).toString(),'PNG');
    const stats=JSON.parse(execFileSync('python',['-c',
      "from PIL import Image; import sys,json; im=Image.open(sys.argv[1]).convert('RGB'); sample=im.resize((450, max(1,round(im.height*450/im.width)))); p=list(sample.getdata()); print(json.dumps(dict(width=im.width,height=im.height,white=sum(min(t)>245 for t in p)/len(p),ink=sum(max(t)<115 for t in p),signature=sum(r>110 and g<75 and b>165 for r,g,b in p))))",png],{encoding:'utf8'}));
    assert.ok(stats.width>=1800 && stats.height<=8190,JSON.stringify(stats));
    assert.ok(stats.white>.65 && stats.ink>1500 && stats.signature>25,JSON.stringify(stats));
    await page.locator('#auditElectronicMotion').selectOption('');
    assert.equal(await page.locator('#auditElectronicResult').isVisible(),false);
    // Compare decoded PNG heights, proving the automatically chosen appendix
    // was physically included in the mobile download rather than just the UI.
    const bareDownload=page.waitForEvent('download');
    await page.locator('#auditImageExport').click();
    const bare=path.join(tmp,'report-without-appendix.png');
    await (await bareDownload).saveAs(bare);
    const bareHeight=fs.readFileSync(bare).readUInt32BE(20);
    assert.ok(stats.height>bareHeight+150,JSON.stringify({withAppendix:stats.height,bareHeight}));
    await page.reload();
    await page.waitForFunction(()=>!document.querySelector('#auditElectronicMotion').disabled);
    assert.equal(await page.locator('#auditElectronicResult').isVisible(),false);
    for (const width of [320,390]) {
        const mobile=await browser.newPage({viewport:{width,height:760},isMobile:true,hasTouch:true});
        await mobile.goto('http://127.0.0.1:'+server.address().port+'/?mobile');
        await mobile.waitForFunction(()=>typeof window.openAuditReport==='function');
        const viewport=()=>mobile.evaluate(()=>[
            document.querySelector('meta[name="viewport"]').content,
            window.innerWidth, window.visualViewport.scale,
        ]);
        const baseline=await viewport();
        assert.deepEqual(baseline.slice(1),[width,1]);
        for(let i=0;i<2;i++){
            await mobile.getByRole('button',{name:'감사보고서 열기'}).click();
            await mobile.locator('#auditReportPaper').waitFor({state:'visible'});
            assert.deepEqual(await viewport(),baseline);
            assert.ok(await mobile.locator('#auditReportPaper').evaluate((el,w)=>el.getBoundingClientRect().width<=w, width));
            assert.ok(await mobile.locator('#auditReportPage').evaluate(el=>el.scrollWidth<=el.clientWidth));
            await mobile.getByRole('button',{name:'닫기',exact:true}).click();
            await mobile.locator('#auditReportPage').waitFor({state:'hidden'});
            assert.deepEqual(await viewport(),baseline);
        }
        await mobile.close();
    }
    console.log('Mobile audit open/close preserves width and zoom at 320px/390px.');
    console.log('Closed vote, same-version restore, PDF second page, stored auditor signature, PNG, and private-detail exclusion verified.');
} finally {
    await browser?.close();
    server.close();
    if (!process.env.KEEP_AUDIT_TEST_FILES) fs.rmSync(tmp,{recursive:true,force:true});
    else console.log(tmp);
}
