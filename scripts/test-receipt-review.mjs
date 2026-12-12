import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const code = html.slice(html.indexOf('function reviewReceiptPhotos('), html.indexOf('async function compressReceiptFile('));
function fixture() {
    const els = {};
    for (const key of ['', 'Close','Image','Stage','Page','Prev','Next','Toggle','Apply','Zoom']) {
        els['receiptReview' + key] = {style:{}, setAttribute(){}, removeAttribute(){}, clientWidth:350, naturalWidth:1200};
    }
    const dialog = els.receiptReview;
    let closed;
    dialog.showModal = () => { dialog.open = true; };
    dialog.addEventListener = (name, handler) => { assert.equal(name,'close'); closed=handler; };
    dialog.close = () => { dialog.open=false; closed(); };
    const freed=[], alerts=[], ctx={document:{getElementById:id=>els[id]},window:{isAdmin:true},
        URL:{createObjectURL:file=>'blob:'+file.name,revokeObjectURL:id=>freed.push(id)},alert:m=>alerts.push(m)};
    vm.runInNewContext(code,ctx);
    return {ctx,els,dialog,freed,alerts};
}
const file = n => ({name:n+'.png',type:'image/png',size:100});
test('no file is attached on open; only explicitly picked pages survive confirm', async () => {
    const {ctx,els,dialog,freed}=fixture();
    const input={files:[file('a'),file('b'),file('c')],value:'set'};
    const result=ctx.reviewReceiptPhotos(input);
    assert.equal(input.value,'');
    assert.equal(dialog.open,true);
    assert.equal(els.receiptReviewApply.disabled,true);
    assert.equal(els.receiptReviewToggle.disabled,true);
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
    assert.equal(Array.from(await result,x=>x.name).join(','),'a.png,c.png');
    assert.deepEqual(freed,['blob:a.png','blob:b.png','blob:c.png']);
});
test('cancel, unreadable, oversize and lost admin do not attach photos', async () => {
    const {ctx,els,alerts}=fixture();
    const result=ctx.reviewReceiptPhotos({files:[file('a')]});
    els.receiptReviewImage.onerror();
    assert.equal(els.receiptReviewToggle.disabled,true);
    els.receiptReviewClose.onclick();
    assert.equal((await result).length,0);
    assert.equal((await ctx.reviewReceiptPhotos({files:Array(9).fill(file('a'))})).length,0);
    assert.equal(alerts.length,1);
    const pending=ctx.reviewReceiptPhotos({files:[file('b')]});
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
    for(const id of ['newReceiptGallery','linkedReceiptGallery','batchReceiptGallery','editReceiptFile','rFile']){
        assert.match(html,new RegExp('id="'+id+'" multiple'));
    }
});
