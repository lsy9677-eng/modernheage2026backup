import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const source = fs.readFileSync('index.html','utf8');
const actual = source.match(/<select id="tType"[\s\S]+?<\/select>/)[0];
const ui = source.match(/<div id="newReceiptBox"[\s\S]*?(?=\s*<div class="autocomplete-wrap">)/)[0];
const flow = source.slice(source.indexOf("    const receiptDraftFields ="), source.indexOf("    // --- 장부 ---"));
const categories = source.slice(source.indexOf('    window.setCategories ='), source.indexOf('    // =========================', source.indexOf('    window.setCategories =')));
const receiptLookup = source.slice(source.indexOf('function getReceiptForTransaction('), source.indexOf('async function readReceiptFileAsDataURL'));
const read = source.slice(source.indexOf("async function readReceiptFileAsDataURL"), source.indexOf("window.pendingLinkedReceiptFile = null;"));
const mainSave = source.slice(source.indexOf('window.addTrans ='), source.indexOf('    function createFilterChips'));
const html = '<meta charset=utf-8>'+actual+'<input id=tDate type=date><select id=tCat><option>식대</option><option>간식</option><option>비품</option></select><input id=tAmt type=number><input id=tDesc><div id=acList></div><div id=quickMonthArea></div><button id=btnAdd onclick=addTrans()>Save</button>'+ui+
'<script type=module>import {parseReceiptText} from "./receipt-draft.mjs"; '+
'window.isAdmin=true; window.trans=[]; window.receipts=[]; window.writes=[]; window.alerts=[]; window.alert=s=>window.alerts.push(s); window.ensureAccountingMonthEditable=async ()=>!window.locked; window.appendAccountingChangeHistory=async()=>{}; '+
'const CATS={income:["월회비"],expense:["식대","간식","비품"]}; window.members=[]; const resetSelectedDuesMonths=()=>{}; const CLUB_ROOT="clubData", SAFETY_ROOT="accountingSafety", db={}; const ref=obj=>obj, update=async (_,data)=>{if(window.rejectNext){window.rejectNext=false;throw new Error("mock");} window.writes.push(data)};'+
'const formatKoreaISODate=()=>"2026-12-08", getKoreaTimestampISO=()=>new Date().toISOString(), compactTransForHistory=x=>x,compactReceiptForHistory=x=>x,scheduleAutoRestorePoint=()=>{},cacheCurrentData=()=>{},renderLedger=()=>{},renderReceipts=()=>{},confirmPossibleDuplicate=()=>true,confirmAmountAnomaly=()=>true;'+flow+categories+receiptLookup+read+mainSave+
'window.viewLinkedReceipt=id=>{window.lastViewedReceipt=getReceiptForTransaction(id)?.id||null;}; formEl("tDate").value=formatKoreaISODate();window.setCategories();</script>';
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
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']});
    const url='http://127.0.0.1:'+server.address().port;
    const page=await browser.newPage({viewport:{width:390,height:820}});
    const external=[];
    await page.route('**/*',route=>{if(!route.request().url().startsWith(url)){external.push(route.request().url()); return route.abort();} return route.continue();});
    await page.goto(url);
    assert.equal(await page.locator('#tType').inputValue(),'income');
    assert.equal(await page.locator('#newReceiptBox').isVisible(),true);
    assert.equal(await page.locator('#newReceiptPick').isVisible(),true);
    assert.equal(await page.locator('#newReceiptTake').isVisible(),true);
    await page.locator('#newReceiptGallery').setInputFiles([]);
    assert.equal(await page.locator('#tType').inputValue(),'income');
    await page.locator('#newReceiptGallery').setInputFiles({name:'not-a-receipt.txt',mimeType:'text/plain',buffer:Buffer.from('test')});
    assert.equal(await page.locator('#tType').inputValue(),'income');
    const png=await page.evaluate(()=>{
        const c=document.createElement("canvas"); c.width=1050;c.height=560;
        const x=c.getContext("2d");x.fillStyle="white";x.fillRect(0,0,c.width,c.height);x.fillStyle="black";x.font='48px "Malgun Gothic", sans-serif';
        ["품목: 테니스 간식용 비빔면","결제일자: 2026-12-07","상품 합계 금액 128,000원","상품 할인 108,200원","총 결제 금액 19,800원"].forEach((t,i)=>x.fillText(t,45,85+i*92));
        return c.toDataURL().split(",")[1];
    });
    const attach=()=>page.locator('#newReceiptGallery').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await page.locator('#tAmt').fill('72000');
    await page.locator('#tDesc').fill('회비');
    page.once('dialog', dialog => dialog.dismiss());
    await attach();
    assert.equal(await page.locator('#tType').inputValue(),'income');
    assert.equal(await page.locator('#tAmt').inputValue(),'72000');
    assert.equal(await page.locator('#tDesc').inputValue(),'회비');
    await page.locator('#tAmt').fill('');
    await page.locator('#tDesc').fill('');
    await attach();
    assert.equal(await page.locator('#tType').inputValue(),'expense');
    await page.waitForFunction(()=>!document.querySelector('#btnAdd').disabled, null, {timeout:85000});
    const loaded=await page.locator('#newReceiptStatus').innerText();
    assert.match(loaded,/초안/);
    assert.equal(await page.locator('#tAmt').inputValue(),'19800');
    assert.match(await page.locator('#tDesc').inputValue(),/비빔면/);
    assert.equal(await page.locator('#tCat').inputValue(),'간식');
    assert.equal(await page.locator('#tDate').inputValue(),'2026-12-07');
    assert.equal(await page.locator('#tType').isDisabled(),true);
    assert.equal(await page.locator('#btnAdd').innerText(),'지출과 영수증 함께 저장');
    await page.evaluate(()=>{window.setCategories();});
    assert.equal(await page.locator('#tCat').inputValue(),'간식');
    await page.evaluate(()=>{document.querySelector('#tType').value='income';window.setCategories();});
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
    assert.equal(await page.locator('#btnAdd').innerText(),'사진 없이 지출 저장');
    await page.locator('#tType').selectOption('income');
    assert.equal(await page.locator('#newReceiptBox').isVisible(),true);
    assert.equal(await page.locator('#newReceiptRemove').isVisible(),false);
    assert.equal(await page.evaluate(()=>window.writes.length),1);
    console.log('Photo-first expense switching, cancellation, income draft protection, OCR, edited atomic save, and no external requests passed.');
} finally {
    if(browser) await browser.close();
    server.close();
}