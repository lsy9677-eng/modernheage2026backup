import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const read=f=>readFileSync(f,'utf8');
const source=read('index.html');
const take=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)+start.length));
const inline=source.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1];
const markup=take('<div id="page-members"','<div id="page-analysis"');
const render=take('    window.renderMembers =','    // Export the current roster');
const sortControls=take('    const MEMBER_SORT_KEYS =','    function escapeHtmlText');
const sort=take('    function sortMemberView(','    function memberPaymentMeter(');
const labels=take('    function memberStatusBadge(','    function memberReadSummary(');
const bulk=take('    window.toggleAllMemCheck =','    window.sendBulkSMS =');
const html=`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width">
<style>${inline}\n${read('finance.css')}\n${read('ui-polish.css')}\n${read(process.env.MODERN_ROSTER_BASELINE_CSS || 'member-roster.css')}</style>
<div class="app-container">${markup}<button id="btnBulkSMS"></button></div>`;
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM || undefined,headless:true,args:['--no-sandbox']});
try {
    const page=await browser.newPage();
    await page.setContent(html);
    await page.addScriptTag({content:`
        const EXCLUDED_STATUSES=['휴회','탈회'];
        const withdrawalHistory=m=>m.history||[];
        const withdrawalKindLabel=k=> k==='expelled'?'제명':'일반 탈회';
        const escapeHtmlText=x=>String(x ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
        const syncWithdrawalYears=()=>{},archivedWithdrawalYear=()=>null,updateChipCounts=()=>{};
        const getKoreaParts=()=>({year:2026,month:12,day:30}); const formatShort=x=>x>=10000?Math.floor(x/10000)+'만':x.toLocaleString();
        window.isAdmin=true;
        window.memFilters={onlyRole:false,statuses:new Set(['all'])};
        window.selectedRoleGroups=new Set();
        window.sortState={key:'name',order:'asc'};
        const members=[
          {id:1,name:'가나다',status:'남성',role:'수석부회장',phone:'01000000001',row:{dues:480000,unpaid:{amount:0},donation:10000000,lastPaid:11,fullPaid:true}},
          {id:2,name:'라마바',status:'휴회',phone:'01000000002',row:{dues:180000,unpaid:{amount:0},donation:50000,lastPaid:5,fullPaid:false}},
          {id:3,name:'다라라',status:'탈회',history:[{kind:'ordinary',reason:'비공개 사유'}],row:{dues:280000,unpaid:{amount:0},donation:50000,lastPaid:6,fullPaid:false}},
          {id:4,name:'아주긴테스트이름길이확인',status:'탈회',history:[{kind:'expelled',reason:'비공개 제명사유'}],row:{dues:0,unpaid:{amount:0},donation:0,lastPaid:-1,fullPaid:false}},
          {id:5,name:'다다다',status:'여성',role:'총무',row:{dues:0,unpaid:{amount:0},donation:0,lastPaid:-1,waived:'role'}}
        ];
        const buildMemberViewMetrics=()=>new Map(members.map(m=>[m,m.row]));
        const getFilteredMembersForDisplay=()=>[...members];
        window.openModal=(id,name)=>{window.clicked=[id,name];};
        ${labels}${sortControls}${sort}${render}${bulk}
        document.getElementById('page-members').classList.add('active');
        renderMembers();
    `});
    assert.equal(await page.locator('#memBody .mem-months').count(),0);
    for (const status of ['완납','휴회','일반 탈회','제명','회비 면제']) assert.ok((await page.locator('#memBody').innerText()).includes(status));
    assert.doesNotMatch(await page.locator('#memBody').innerText(),/비공개/);
    await page.setViewportSize({width:390,height:800});
    await page.getByRole('checkbox',{name:'가나다 문자 선택'}).check();
    await page.locator('#memSortKey').selectOption('don');
    assert.ok(await page.getByRole('checkbox',{name:'가나다 문자 선택'}).isChecked());
    assert.match(await page.locator('#memBody tr').first().innerText(),/가나다/);
    await page.getByRole('button',{name:'가나다 개인 현황'}).click();
    assert.deepEqual(await page.evaluate(()=>window.clicked),['1','가나다']);
    for(const width of [1457,1024,760,621,620,480,430,390,360,320]) for(const level of ['', 'largest']) {
        await page.setViewportSize({width,height:800});
        const layout=await page.evaluate(level=>{
            document.documentElement.dataset.textSize=level;
            const table=document.getElementById('memTableArea');
            const rect=e=>e.getBoundingClientRect();
            return {
                overflow:table.scrollWidth-table.clientWidth,
                pageOverflow:document.documentElement.scrollWidth-window.innerWidth,
                mobile:window.innerWidth<=620,
                headers:[...table.querySelectorAll('thead th')].slice(1).map(e=>({shown:rect(e).width>0,within:e.scrollWidth<=e.clientWidth+1,left:rect(e).left})),
                sticky:getComputedStyle(table.querySelector('thead')).position,
                rows:[...document.querySelectorAll('#memBody tr')].map(row=>{
                    const name=row.querySelector('.m-name'),cell=row.querySelector('.mem-person');
                    return {
                        nameWithin:rect(name).right<=rect(cell).right+1,
                        noIntersect:[...row.querySelectorAll('.mem-value')].every(value=>value.scrollWidth<=value.clientWidth+1),
                        values:[...row.querySelectorAll('.mem-value')].length,
                        height:rect(row).height,
                        labelsHidden:[...row.querySelectorAll('.mem-value-label')].every(e=>rect(e).width<=1),
                        valueTops:[...row.querySelectorAll('.mem-value-amount')].map(e=>rect(e).top),
                        valueLefts:[...row.querySelectorAll('.mem-value')].map(e=>rect(e).left)
                    };
                })
            };
        },level);
        assert.ok(layout.overflow<=1&&layout.pageOverflow<=1,JSON.stringify({width,level,layout}));
        assert.ok(layout.rows.every(r=>r.nameWithin&&r.noIntersect&&r.values===4),JSON.stringify({width,level,layout}));
        if(layout.mobile && !process.env.MODERN_ROSTER_BASELINE_CSS){
            assert.equal(layout.sticky,'sticky');
            assert.ok(layout.headers.every(h=>h.shown&&h.within),JSON.stringify({width,level,layout}));
            assert.ok(layout.rows.every(r=>r.labelsHidden&&Math.max(...r.valueTops)-Math.min(...r.valueTops)<1&&r.valueLefts.every((x,i)=>Math.abs(x-layout.headers[i].left)<=1)),JSON.stringify({width,level,layout}));
        }
        if(width===390&&level==='largest') {
            console.log('390px enlarged text row height '+Math.round(layout.rows[0].height)+'px');
            if(process.env.MODERN_ROSTER_SCREENSHOT) await page.screenshot({path:process.env.MODERN_ROSTER_SCREENSHOT,fullPage:true});
        }
    }
    if(!process.env.MODERN_ROSTER_BASELINE_CSS){
    await page.setViewportSize({width:390,height:280});
    await page.evaluate(()=>{
        document.documentElement.dataset.textSize='largest';
        const body=document.getElementById('memBody');
        const row=body.firstElementChild;
        for(let i=0;i<20;i++)body.append(row.cloneNode(true));
        window.scrollTo(0,600);
    });
    await page.waitForFunction(()=>document.querySelector('#memTable thead').getBoundingClientRect().top<=1);
    assert.ok(await page.locator('#memTable thead').evaluate(e=>e.getBoundingClientRect().top>=-1));
    }
    await page.evaluate(()=>{window.isAdmin=false;renderMembers();});
    assert.doesNotMatch(await page.locator('#memBody').innerText(),/제명|일반 탈회|비공개/);
    assert.equal(await page.locator('#memBody .mem-chk').count(),0);
    assert.equal(await page.locator('.mem-sms-all').isVisible(),false);
    console.log('Compact roster fits desktop and phones; status badges, sorting, details and SMS selection work.');
} finally { await browser.close(); }
