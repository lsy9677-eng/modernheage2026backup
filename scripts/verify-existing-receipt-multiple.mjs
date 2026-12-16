import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const {chromium} = createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const source = readFileSync('index.html','utf8');
const take = (start,end) => {
    const from = source.indexOf(start), to = source.indexOf(end,from+start.length);
    assert.ok(from>=0 && to>from);
    return source.slice(from,to);
};
const tags = take('<div class="modal-wrap" id="imgModal">','<div class="modal-wrap" id="batchReceiptModal"') +
    take('<div class="modal-wrap" id="linkedReceiptModal">','<div class="modal-wrap" id="receiptEditModal">');
const browser = await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM || undefined,headless:true,args:['--no-sandbox']});
try {
    const page = await browser.newPage({viewport:{width:360,height:800}});
    const changes = [];
    page.on('dialog',dialog=>{changes.push(dialog.message());return dialog.accept();});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.setContent('<meta charset=utf-8><style>.modal-wrap{display:none}</style>'+
        '<div id="monthEndCheckModal"></div><div id="monthEndReceiptStatus"></div>'+tags);
    await page.addScriptTag({content: `
        window.isAdmin=true;
        window.trans=[{id:100,date:'2026-12-16',amt:5000,type:'expense',cat:'코트비',desc:'테스트'}];
        const pixel='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
        window.receipts=[
            {id:101,date:'2026-12-16',img:pixel,desc:'카드 영수증'},
            {id:102,date:'2026-12-15',img:pixel,desc:'상세 영수증'}
        ];
        window.writes=[];
        window.appendAccountingChangeHistory=()=>{};
        window.ensureAccountingMonthEditable=async(date)=>date!==window.lockDate;
        const CLUB_ROOT='clubData',SAFETY_ROOT='accountingSafety',db={};
        const ref=(db,path)=>path;
        const get=async path=>({val:()=>null});
        const update=async(_,data)=>{
            if(window.failWrite) throw new Error('테스트 저장 오류');
            window.writes.push(data)
        };
        const getKoreaTimestampISO=()=>new Date().toISOString(),safetyStamp=()=>Date.now();
        const compactReceiptForHistory=x=>x,cacheCurrentData=()=>{},scheduleAutoRestorePoint=()=>{},renderLedger=()=>{},renderReceipts=()=>{},updateAdminUI=()=>{};
        const formatStandard=String;
        const closeMonthEndCheck=()=>{document.getElementById('monthEndCheckModal').style.display='none'};
        window.runMonthEndCheck=()=>{};
        const deleteReceiptItem=async()=>{},persistTransItem=async()=>{};
        `+take('function getReceiptForTransaction','window.autoLinkMonthEndReceipts =')+
        take('function receiptPhotos(receipt)','const confirmedFormReceiptPhotos')+
        take('window.openLinkedReceiptModal =','window.saveLinkedReceipt =')+
        take('window.viewLinkedReceipt =','// 2026-09-23 13단계')+
        take('window.deleteReceipt = async','window.captureElement = async')});
    await page.evaluate(()=>window.openLinkedReceiptModal(100,true));
    await page.getByText('기존 영수증 연결',{exact:true}).click();
    await page.locator('#existingReceiptChoice').selectOption('101');
    assert.equal(await page.locator('#existingReceiptChoice2 option[value="101"]').count(),0);
    await page.locator('#existingReceiptSearch').fill('상세');
    assert.equal(await page.locator('#existingReceiptChoice').inputValue(),'101');
    await page.locator('#existingReceiptChoice2').selectOption('102');
    assert.equal(await page.locator('.existing-receipt-preview:visible').count(),2);
    assert.equal(await page.locator('#existingReceiptSave').innerText(),'선택한 영수증 2장 연결');
    await page.evaluate(()=>window.lockDate='2026-12-15');
    await page.locator('#existingReceiptSave').click();
    await page.getByText('연결하지 않았습니다.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.writes.length),0);
    await page.evaluate(()=>{window.lockDate='';window.failWrite=true;});
    await page.locator('#existingReceiptSave').click();
    await page.getByText('연결하지 못했습니다.',{exact:false}).waitFor();
    assert.equal(await page.evaluate(()=>window.writes.length),0);
    assert.equal(await page.locator('#existingReceiptChoice2').inputValue(),'102');
    await page.evaluate(()=>window.failWrite=false);
    await page.locator('#existingReceiptSave').click();
    await page.getByText('기존 영수증 2장을 연결했어요.',{exact:true}).waitFor();
    const writes=await page.evaluate(()=>window.writes);
    assert.equal(writes.length,1);
    assert.equal(writes[0]['clubData/transItems/100'].receiptId,101);
    assert.equal(writes[0]['clubData/transItems/100'].amt,5000);
    for (const id of [101,102]) assert.equal(writes[0]['clubData/receiptItems/'+id].transactionId,100);
    await page.evaluate(()=>window.viewLinkedReceipt(100));
    assert.equal(await page.locator('#receiptViewPage').innerText(),'1 / 2');
    await page.getByRole('button',{name:'다음',exact:true}).click();
    assert.equal(await page.locator('#receiptViewPage').innerText(),'2 / 2');
    assert.equal(await page.evaluate(()=>window.curReceiptId),102);
    await page.getByRole('button',{name:'이전',exact:true}).click();
    await page.getByRole('button',{name:'삭제',exact:false}).click();
    await page.waitForFunction(()=>window.trans[0].receiptId===102);
    await page.evaluate(()=>window.viewLinkedReceipt(100));
    assert.equal(await page.evaluate(()=>window.curReceiptId),102);
    assert.deepEqual(errors,[]);
    console.log('Two-choice mobile picker, distinct selections across searches, locks, failed write, atomic link, month-end return, two-page viewer and primary deletion passed.');
} finally {
    await browser.close();
}
