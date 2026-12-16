import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const source = fs.readFileSync('index.html','utf8');
const composer=source.slice(source.indexOf('<div class="card ledger-editor-only" id="ledgerEntryCard">'),source.indexOf('<div class="filter-container">',source.indexOf('id="ledgerEntryCard"')));
const flow = source.slice(source.indexOf("    const receiptDraftFields ="), source.indexOf("    // --- 장부 ---"));
const categories = source.slice(source.indexOf('    window.setCategories ='), source.indexOf('    // =========================', source.indexOf('    window.setCategories =')));
const receiptLookup = source.slice(source.indexOf('function getReceiptForTransaction('), source.indexOf('function receiptImportError'));
const review = source.slice(source.indexOf('<dialog id="receiptReview"'), source.indexOf('<div class="modal-wrap" id="imgModal">'));
const read = source.slice(source.indexOf("function receiptImportError"), source.indexOf("window.pendingLinkedReceiptImage = null;"));
const mainSave = source.slice(source.indexOf('window.addTrans ='), source.indexOf('    function createFilterChips'));
const html = '<meta charset=utf-8><button id=entryFab onclick=showLedgerEntryChoices()>+</button>'+composer+review+
'<script type=module>import {parseReceiptText} from "./receipt-draft.mjs"; '+
'window.isAdmin=true; window.canEditLedger=true; window.goTab=()=>{}; window.showRecentLedgerHistory=()=>{}; window.onDescInput=()=>{}; window.applyExactLedgerCategory=()=>{}; window.onDescKeydown=()=>{}; window.trans=[]; window.receipts=[]; window.writes=[]; window.alerts=[]; window.alert=s=>window.alerts.push(s); window.ensureAccountingMonthEditable=async ()=>!window.locked; window.appendAccountingChangeHistory=async()=>{}; '+
'const CATS={income:["월회비"],expense:["식대","간식","비품"]}; window.members=[]; const resetSelectedDuesMonths=()=>{}; const CLUB_ROOT="clubData", SAFETY_ROOT="accountingSafety", db={}; const ref=obj=>obj, update=async (_,data)=>{if(window.rejectNext){window.rejectNext=false;throw new Error("mock");} window.writes.push(data)};'+
'const formatKoreaISODate=()=>"2026-12-08", getKoreaTimestampISO=()=>new Date().toISOString(), compactTransForHistory=x=>x,compactReceiptForHistory=x=>x,scheduleAutoRestorePoint=()=>{},cacheCurrentData=()=>{},renderLedger=()=>{},renderReceipts=()=>{},confirmPossibleDuplicate=()=>true,confirmAmountAnomaly=()=>true;'+[flow,categories,receiptLookup,read,mainSave].join('\n')+'\n'+
'window.goTab=()=>{};window.viewLinkedReceipt=id=>{window.lastViewedReceipt=getReceiptForTransaction(id)?.id||null;}; formEl("tDate").value=formatKoreaISODate();window.setCategories();</script>';
const mime={'.mjs':'application/javascript','.js':'application/javascript','.wasm':'application/wasm','.gz':'application/gzip'};
const server=http.createServer((req,res)=>{
    const p=new URL(req.url,'http://127.0.0.1').pathname;
    if(p==='/') {res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html);}
    if(!/^\/(?:receipt-[a-z.-]+\.mjs|vendor\/receipt-ocr-v1\/[a-z0-9./-]+)$/.test(p)) {res.writeHead(404);return res.end();}
    const f=path.resolve('.'+p); if(!f.startsWith(process.cwd()+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end();}
    res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
    browser=await chromium.launch({...(process.env.MODERN_TEST_CHROMIUM ? {executablePath:process.env.MODERN_TEST_CHROMIUM} : {channel:'chrome'}),headless:true,args:['--disable-background-networking']});
    const url='http://127.0.0.1:'+server.address().port;
    const page=await browser.newPage({viewport:{width:390,height:820}});
    page.on('pageerror', error=>console.error(error));
    const external=[];
    const ocrRequests=[];
    page.on('request', req=>{if(req.url().includes('receipt-image-ocr.mjs')) ocrRequests.push(req.url());});
    await page.route('**/*',route=>{if(!route.request().url().startsWith(url)){external.push(route.request().url()); return route.abort();} return route.continue();});
    await page.goto(url);
    assert.equal(await page.locator('#tType').inputValue(),'income');
    assert.equal(await page.locator('#ledgerEntryForm').isVisible(),false);
    await page.locator('#ledgerIncomeEntry').click();
    assert.equal(await page.locator('#newReceiptBox').isVisible(),false);
    assert.equal(await page.locator('#tType').isVisible(),false);
    const png=await page.evaluate(()=>{
        const c=document.createElement("canvas"); c.width=1050;c.height=560;
        const x=c.getContext("2d");x.fillStyle="white";x.fillRect(0,0,c.width,c.height);x.fillStyle="black";x.font='48px "Malgun Gothic", sans-serif';
        ["품목: 테니스 간식용 비빔면","결제일자: 2026-12-07","상품 합계 금액 128,000원","상품 할인 108,200원","총 결제 금액 19,800원"].forEach((t,i)=>x.fillText(t,45,85+i*92));
        return c.toDataURL().split(",")[1];
    });
    const pickFiles=(count=1)=>page.locator('#newReceiptLocal').setInputFiles(
        Array.from({length:count},(_,i)=>({name:'synthetic-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})));
    const attach=async (count=1)=>{
        await pickFiles(count);
        assert.equal(await page.locator('#receiptReviewApply').isEnabled(),false);
        for(let i=0;i<count;i++) {
            await page.locator('#receiptReviewToggle').click();
            if(i+1<count) await page.locator('#receiptReviewNext').click();
        }
        await page.locator('#receiptReviewApply').click();
    };
    await page.locator('#tAmt').fill('72000');
    await page.locator('#tDesc').fill('회비');
    page.once('dialog', dialog => dialog.dismiss());
    await page.locator('#ledgerExpenseEntry').click();
    assert.equal(await page.locator('#tType').inputValue(),'income');
    assert.equal(await page.locator('#tAmt').inputValue(),'72000');
    assert.equal(await page.locator('#tDesc').inputValue(),'회비');
    await page.locator('#tAmt').fill('');
    await page.locator('#tDesc').fill('');
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#ledgerExpenseEntry').click();
    assert.equal(await page.locator('#newReceiptBox').isVisible(),true);
    await pickFiles();
    await page.locator('#receiptReviewClose').click();
    assert.equal(await page.locator('#newReceiptRemove').isVisible(),false);
    assert.equal(await page.getByRole('radio',{name:'바로 첨부'}).isChecked(),true);
    await page.locator('#tAmt').fill('17500');
    await page.locator('#tDesc').fill('직접 입력');
    await attach();
    await page.waitForFunction(()=>document.querySelector('#newReceiptStatus').textContent.includes('금액을 읽지 않았어요'));
    assert.equal(await page.locator('#tAmt').inputValue(),'17500');
    assert.equal(await page.locator('#tDesc').inputValue(),'직접 입력');
    assert.equal(ocrRequests.length,0);
    await page.locator('#newReceiptRemove').click();
    await page.reload();
    await page.locator('#ledgerExpenseEntry').click();
    await page.getByRole('radio',{name:'AI로 금액 읽기'}).check();
    await attach(2);
    assert.equal(await page.locator('#tType').inputValue(),'expense');
    await page.waitForFunction(()=>!document.querySelector('#btnAdd').disabled, null, {timeout:85000});
    const loaded=await page.locator('#newReceiptStatus').innerText();
    assert.match(loaded,/초안/);
    assert.equal(ocrRequests.length,1);
    assert.equal(await page.locator('#tAmt').inputValue(),'19800');
    assert.match(await page.locator('#tDesc').inputValue(),/비빔면/);
    assert.equal(await page.locator('#tCat').inputValue(),'간식');
    assert.equal(await page.locator('#tDate').inputValue(),'2026-12-07');
    assert.equal(await page.locator('#tType').isDisabled(),true);
    assert.equal(await page.locator('#btnAdd').innerText(),'지출과 영수증 함께 저장');
    await page.evaluate(()=>{window.setCategories();});
    assert.equal(await page.locator('#tCat').inputValue(),'간식');
    await page.locator('#ledgerIncomeEntry').click();
    assert.equal(await page.locator('#tType').inputValue(),'expense');
    assert.equal(await page.locator('#newReceiptRemove').isVisible(),true);
    assert.equal(await page.evaluate(()=>window.writes.length),0);
    await page.locator('#tAmt').fill('20000');
    await page.evaluate(()=>{window.locked=true});
    await page.locator('#btnAdd').click();
    assert.equal(await page.evaluate(()=>window.writes.length),0);
    await page.evaluate(()=>{window.locked=false;window.rejectNext=true;});
    await page.locator('#btnAdd').click();
    assert.equal(await page.locator('#tAmt').inputValue(),'20000');
    assert.equal(await page.locator('#newReceiptRemove').isVisible(),true);
    await page.locator('#btnAdd').click();
    assert.match(await page.locator('#newReceiptStatus').innerText(),/함께 저장/);
    assert.equal(await page.locator('#tType').isEnabled(),true);
    await page.locator('#newReceiptView').click();
    assert.ok(await page.evaluate(()=>window.lastViewedReceipt));
    const writes=await page.evaluate(()=>window.writes);
    assert.equal(writes.length,1);
    const payload=writes[0];
    const photoRecord=Object.entries(payload).find(([key])=>key.startsWith('clubData/receiptItems/'))?.[1];
    assert.equal(photoRecord.extraPhotos.length,1);
    const tid=Object.keys(payload).find(k=>k.startsWith('clubData/transItems/'));
    const rid=Object.keys(payload).find(k=>k.startsWith('clubData/receiptItems/'));
    assert.equal(payload[tid].amt,20000);
    assert.equal(payload[tid].receiptId,payload[rid].id);
    assert.equal(payload[rid].transactionId,payload[tid].id);
    assert.match(payload[rid].img,/^data:image\/jpeg/);
    assert.deepEqual(external,[]);
    await attach();
    await page.waitForFunction(()=>!document.querySelector('#newReceiptManual').hidden);
    await page.locator('#newReceiptManual').click();
    assert.equal(await page.locator('#btnAdd').isEnabled(),true);
    await page.locator('#newReceiptRemove').click();
    assert.equal(await page.locator('#newReceiptRemove').isVisible(),false);
    await attach();
    await page.waitForFunction(()=>!document.querySelector('#newReceiptManual').hidden);
    await page.locator('#newReceiptRemove').click();
    assert.equal(await page.locator('#btnAdd').innerText(),'지출 저장');
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#ledgerIncomeEntry').click();
    assert.equal(await page.locator('#newReceiptBox').isVisible(),false);
    assert.equal(await page.locator('#newReceiptRemove').isVisible(),false);
    assert.equal(await page.evaluate(()=>window.writes.length),1);
    console.log('Direct attachment leaves the amount untouched and never loads OCR; opt-in OCR reads the final amount; edited atomic save and cancellation passed.');
} finally {
    if(browser) await browser.close();
    server.close();
}