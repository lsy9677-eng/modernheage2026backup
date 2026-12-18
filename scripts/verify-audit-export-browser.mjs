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
const markup = source.slice(source.indexOf('<div id="auditReportPage"'), source.indexOf('<div id="memberReportPage"'));
const flow = source.slice(source.indexOf('    let auditSession ='), source.indexOf('    function updateCommitteeSave'));
const show = source.slice(source.indexOf('    const drawStoredAudit ='), source.indexOf('    window.openAuditReport ='));
const capture = source.slice(source.indexOf('    window.captureElement ='), source.indexOf('    window.exportTableToExcel'));
const id = 'a'.repeat(32);
const script = `
import {auditMotionChoices} from './audit-electronic-export.mjs';
import {disclosureFor} from './committee-disclosure.mjs';
import {disclosureDetails} from './committee-disclosure-view.mjs';
const auth={currentUser:{uid:'owner'}}, db={}, ref=(_,key)=>key, canManage=role=>role==='owner';
window.accountRole='owner'; window.trans=[];
window.print=()=>window.printRequested=true;
const formatKoreaFileDate=()=> '20261216';
const auditReportInput=()=> 'fixed';
const get=async key=>({val:()=>key==='committeeMotions'?{[id]:motion}:key.startsWith('committeeMotions')?motion:answers});
const id=${JSON.stringify(id)}, submitted=Date.now()-3000,
 motion={title:'2026년 결산 승인 테스트',body:'공개 가능한 안건 상세',mode:'vote',auditYear:'2026',
 expiresAt:Date.now()+1000,closedAt:Date.now()-1000,
 people:{one:{name:'공개동의테스트',role:'총무'},two:{name:'PERSONALDETAIL',role:'임원'},three:{},four:{}}};
const answers={one:{name:'공개동의테스트',role:'총무',choice:'yes',share:true,at:submitted,memo:'PRIVATEMEMO'},
 two:{name:'PERSONALDETAIL',role:'임원',choice:'yes',share:false,at:submitted},three:{choice:'no'},four:{choice:'abstain'}};
` + flow + show + capture + `
window.fixtureOpen=async()=>{
 clearCommittee();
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
 cv.getContext('2d').fillRect(10,10,50,20);
 drawStoredAudit('테스트 감사',cv.toDataURL(),true,0);
 return loadAuditMotionChoices(auditSession);
};
window.fixtureOpen();
`;
const html = '<meta charset=utf-8><style>'+css+'</style><div><section id=app>UNRELATED</section>'+markup+'<div class="full-page-viewer">OTHERREPORT</div></div><script src="/html2canvas.js"></script><script type="module">'+script+'</script>';
const server=http.createServer((req,res)=>{
    if (req.url==='/') {res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);}
    if (/^\/(audit-electronic-export|committee-disclosure|committee-disclosure-view)\.mjs$/.test(req.url)) {res.setHeader('Content-Type','application/javascript');return res.end(fs.readFileSync(req.url.slice(1)));}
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
    await page.locator('#auditElectronicMotion').selectOption(id);
    await page.waitForFunction(()=>!document.querySelector('#auditElectronicResult').hidden);
    assert.equal(await page.locator('#auditElectronicDetails table').count(),2);
    assert.equal(await page.locator('#auditElectronicDetails table').first().locator('tbody tr').count(),6);
    assert.match(await page.locator('#auditElectronicDetails').innerText(),/공개동의테스트/);
    await page.reload();
    await page.waitForFunction(()=>!document.querySelector('#auditElectronicResult').hidden);
    assert.equal(await page.locator('#auditElectronicMotion').inputValue(),id);
    await page.locator('#auditPrintExport').click();
    assert.equal(await page.evaluate(()=>window.printRequested),true);
    const pdf=path.join(tmp,'report.pdf');
    await page.pdf({path:pdf,preferCSSPageSize:true});
    const txt=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});
    const pages=txt.split('\f');
    const report=pages.findIndex(x=>/2026\s*년도 감사 보고서/.test(x));
    const appendix=pages.findIndex(x=>x.includes('2026년 결산 승인 테스트'));
    assert.ok(report>=0&&appendix>report,txt);
    assert.match(txt,/찬성\s+2명/g);
    assert.doesNotMatch(txt,/PERSONALDETAIL|PRIVATEMEMO|PRIVATECONTROL|OTHERREPORT|PAPERRECORDABSENT/);
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('#sigCanvas').isVisible(),true);
    await page.emulateMedia({media:'screen'});
    await page.evaluate(()=>{
        const draw=window.html2canvas;
        window.html2canvas=async (el,options)=>{
            window.exportText=el.querySelector('#auditElectronicResult').innerText;
            return draw(el,{...options,scale:1,onclone:doc=>{
                window.imageControlsAbsent=!doc.querySelector('#committeeAuditPrivate');
            }});
        };
    });
    const getDownload=page.waitForEvent('download');
    await page.locator('#auditImageExport').click();
    const png=path.join(tmp,'report.png');
    const download=await getDownload; await download.saveAs(png);
    assert.match(await page.evaluate(()=>window.exportText),/찬성\s+2명/g);
    assert.equal(await page.evaluate(()=>window.imageControlsAbsent),true);
    assert.equal(fs.readFileSync(png).subarray(1,4).toString(),'PNG');
    assert.ok(fs.statSync(png).size>2000);
    await page.locator('#auditElectronicMotion').selectOption('');
    assert.equal(await page.locator('#auditElectronicResult').isVisible(),false);
    console.log('Closed vote, same-version restore, PDF second page, stored auditor signature, PNG, and private-detail exclusion verified.');
} finally {
    await browser?.close();
    server.close();
    if (!process.env.KEEP_AUDIT_TEST_FILES) fs.rmSync(tmp,{recursive:true,force:true});
    else console.log(tmp);
}
