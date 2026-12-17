import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.MODERN_TEST_PLAYWRIGHT || 'playwright');
const read=f=>readFileSync(f,'utf8');
const source=read('index.html');
const inline=source.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1];
const header=source.slice(source.indexOf('<thead>',source.indexOf('<table id="memTable"')),source.indexOf('</thead>',source.indexOf('<table id="memTable"')))+ '</thead>';
const months=`<div class="mem-months">${Array.from({length:12},(_,i)=>`<span class="mem-month mem-month--outside"><span>${i+1}</span><b>–</b></span>`).join('')}</div>`;
const cases=[['가나다', '일반 탈회', '', '', true],['라마바','제명','','',false],['테스트회원','휴회','홍보이사','✓ 완납',true],['아주긴테스트이름길이확인','회비 면제','여성이사','',true]];
const rows=cases.map(([name,status,role,badge,check],i)=>`
<tr><td class="mem-person"><div class="m-cell">
    ${check ? '<input type="checkbox" class="mem-chk">' : ''}
    <span class="m-idx">${i+1}</span><div class="m-name-box"><div class="mem-name-line">
        <button class="m-name" title="${name}">${name}</button>${badge ? '<span class="full-paid-badge">'+badge+'</span>' : ''}
    </div>${role ? '<span class="m-role">'+role+'</span>' : ''}</div>
    <span class="m-status" style="background:#607488">${status}</span></div>
    <span class="mem-lifecycle-line">탈회일 2026-04-01</span></td>
    <td class="mem-month-column"><div class="mem-progress">${months}</div></td>
    ${['납부','미납','찬조','최종 납부'].map((label,j)=>`<td class="mem-value"><span class="mem-mobile-only mem-value-label">${label}</span><span>${j===3?'12월':'13만'}</span></td>`).join('')}
</tr>`).join('');
const html=`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width">
<style>${inline}\n${read('finance.css')}\n${read('ui-polish.css')}\n${read('member-roster.css')}</style>
<div class="app-container"><div class="page active" id="page-members"><div class="member-table-wrap" id="memTableArea"><table id="memTable">${header}<tbody>${rows}</tbody></table></div></div></div>`;
const browser=await chromium.launch({executablePath:process.env.MODERN_TEST_CHROMIUM || undefined,headless:true,args:['--no-sandbox']});
try {
    const page=await browser.newPage();
    await page.setContent(html);
    for (const width of [1457,1024,760,621,620,480,320]) for (const level of ['', 'largest']) {
        await page.setViewportSize({width,height:800});
        await page.evaluate(level=>{document.documentElement.dataset.textSize=level},level);
        const layout=await page.evaluate(()=>{
            const rows=[...document.querySelectorAll('#memTable tbody tr')];
            const table=document.getElementById('memTableArea');
            const rect=e=>e.getBoundingClientRect();
            return {overflow:table.scrollWidth-table.clientWidth, pageOverflow:document.documentElement.scrollWidth-window.innerWidth,
                rows:rows.map(row=>{
                    const name=row.querySelector('.m-name'), status=row.querySelector('.m-status'), first=row.querySelector('.mem-person');
                    const range=document.createRange();range.selectNodeContents(name);
                    return {
                        lines:new Set([...range.getClientRects()].map(r=>Math.round(r.top))).size,elided:name.scrollWidth>name.clientWidth+1,
                        mode:getComputedStyle(row.querySelector('.m-cell')).display,
                        nameWithin:rect(name).right<=rect(first).right+1, statusWithin:rect(status).right<=rect(first).right+1,
                        title:name.title, monthCount:row.querySelector('.mem-months').children.length
                    };
                })};
        });
        assert.ok(layout.overflow<=1,JSON.stringify({width,level,layout}));
        assert.ok(layout.pageOverflow<=1,JSON.stringify({width,level,layout}));
        assert.equal(layout.rows[0].mode,width>620?'grid':'flex');
        for(const [i,row] of layout.rows.entries()) {
            assert.ok(row.nameWithin && row.statusWithin);
            assert.equal(row.monthCount,12);
            if (width<=620) continue;
            assert.equal(row.lines,1,JSON.stringify({width,level,i,row}));
            assert.equal(row.title,cases[i][0]);
            if(i<3) assert.equal(row.elided,false,JSON.stringify({width,level,i,row}));
        }
    }
    console.log('Desktop names stay horizontal with long status badges; mobile cards and twelve columns fit across viewport and text sizes.');
} finally { await browser.close(); }
