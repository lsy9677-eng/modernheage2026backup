import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const code = html.slice(html.indexOf('function reviewReceiptPhotos('), html.indexOf('async function compressReceiptFile('));
function fixture() {
    const els = {};
    for (const key of ['', 'Close','Image','Stage','Page','Prev','Next','Toggle','Apply','Zoom','Help','Retry']) {
        els['receiptReview' + key] = {style:{}, setAttribute(){}, removeAttribute(){}, clientWidth:350, naturalWidth:1200};
    }
    const dialog = els.receiptReview;
    let closed;
    dialog.showModal = () => { dialog.open = true; };
    dialog.addEventListener = (name, handler) => { assert.equal(name,'close'); closed=handler; };
    dialog.close = () => { dialog.open=false; closed(); };
    const reads=[], alerts=[], ctx={document:{getElementById:id=>els[id]},window:{isAdmin:true},
        compressReceiptFile:async file=>{ reads.push(file.name); if (file.invalid) throw Error('decode failure'); return 'data:image/jpeg;base64,'+file.name; }, alert:m=>alerts.push(m)};
    vm.runInNewContext(code,ctx);
    return {ctx,els,dialog,reads,alerts};
}
const file = n => ({name:n+'.png',type:'image/png',size:100});
test('no file is attached on open; only explicitly picked pages survive confirm', async () => {
    const {ctx,els,dialog,reads}=fixture();
    const input={files:[file('a'),file('b'),file('c')],value:'set'};
    const result=ctx.reviewReceiptPhotos(input);
    assert.equal(input.value,'set');
    assert.equal(dialog.open,true);
    assert.equal(els.receiptReviewApply.disabled,true);
    assert.equal(els.receiptReviewToggle.disabled,true);
    await new Promise(setImmediate);
    assert.equal(input.value,'');
    assert.deepEqual(reads,['a.png','b.png','c.png']);
    els.receiptReviewImage.onload();
    els.receiptReviewToggle.onclick();
    els.receiptReviewNext.onclick();
    els.receiptReviewImage.onload();
    els.receiptReviewZoom.onclick();
    assert.equal(els.receiptReviewImage.style.maxWidth,'none');
    els.receiptReviewNext.onclick();
    els.receiptReviewImage.onload();
    els.receiptReviewToggle.onclick();
    els.receiptReviewApply.onclick();
    assert.equal(dialog.open,false);
    assert.deepEqual(Array.from(await result),['data:image/jpeg;base64,a.png','data:image/jpeg;base64,c.png']);
});
test('cancel, unreadable, oversize and lost admin do not attach photos', async () => {
    const {ctx,els,alerts}=fixture();
    const result=ctx.reviewReceiptPhotos({files:[{...file('a'),invalid:true}]});
    await new Promise(setImmediate);
    assert.equal(els.receiptReviewHelp.hidden,false);
    assert.equal(els.receiptReviewToggle.disabled,true);
    els.receiptReviewClose.onclick();
    assert.equal((await result).length,0);
    assert.equal((await ctx.reviewReceiptPhotos({files:Array(9).fill(file('a'))})).length,0);
    assert.equal(alerts.length,1);
    const pending=ctx.reviewReceiptPhotos({files:[file('b')]});
    await new Promise(setImmediate);
    els.receiptReviewImage.onload();
    els.receiptReviewToggle.onclick();
    ctx.window.isAdmin=false;
    els.receiptReviewApply.onclick();
    assert.equal((await pending).length,0);
});
test('old receipts still open and selected pages use one compatible receipt record', () => {
    const {ctx}=fixture();
    const old={img:'data:image/png;base64,old'};
    assert.deepEqual(Array.from(ctx.receiptPhotos(old)),[old.img]);
    assert.equal('extraPhotos' in ctx.receiptPhotoData([old.img]),false);
    const images=['data:image/jpeg;base64,a','data:image/jpeg;base64,b','data:image/jpeg;base64,c'];
    assert.deepEqual(Array.from(ctx.receiptPhotos(ctx.receiptPhotoData(images))),images);
});


test('file bytes, not a misleading MIME, choose the image decoder', async () => {
    const pre = html.slice(html.indexOf('function receiptImportError('), html.indexOf('// Preview keeps'));
    const jpeg = Uint8Array.from([255,216,255,224,0,0]).buffer;
    const png = Uint8Array.from([137,80,78,71,13,10,26,10]).buffer;
    const heic = Uint8Array.from(Buffer.from('0000ftypheic0000mif1')).buffer;
    let fallback=0;
    class Reader {
        readAsArrayBuffer() { this.result=png; fallback++; this.onload(); }
    }
    const c={Blob,FileReader:Reader,setTimeout,clearTimeout};
    vm.runInNewContext(pre,c);
    assert.equal((await c.receiptReadStableBlob({type:'application/octet-stream',arrayBuffer:async()=>jpeg})).type,'image/jpeg');
    assert.equal((await c.receiptReadStableBlob({type:'image/jpeg',arrayBuffer:async()=>heic})).type,'image/heic');
    assert.equal((await c.receiptReadStableBlob({arrayBuffer:async()=>{throw Error('URI read failure');}})).type,'image/png');
    assert.equal(fallback,1);
    await assert.rejects(c.receiptReadStableBlob({arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer}),e=>e.receiptCode==='F1');
});

test('each receipt flow uses one visible photo button opening the generic multi-file picker', () => {
    for(const id of ['newReceiptLocal','linkedReceiptLocal','batchReceiptLocal','editReceiptLocal','standaloneReceiptLocal']){
        const input=html.match(new RegExp('<input[^>]*id="'+id+'"[^>]*>'))?.[0];
        assert.ok(input, id);
        assert.match(input,/multiple hidden/);
        assert.doesNotMatch(input,/accept=|capture=/);
        const pick=html.split('\n').filter(line=>line.includes("getElementById('"+id+"').click()"));
        assert.equal(pick.length,1,id);
        assert.match(pick[0],/영수증 사진 선택<\/button>/);
    }
    assert.doesNotMatch(html,/newReceiptGallery|linkedReceiptGallery|batchReceiptGallery|newReceiptLocalPick|editReceiptFile|id="rFile"/);
    assert.match(html,/id="newReceiptCamera"[^>]*capture="environment"/);
});
