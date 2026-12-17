const MONTH=/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/;
const two=n=>String(n).padStart(2,'0');

export function ledgerMonth(month,offset=0){
    if(!MONTH.test(month))return null;
    const [year,m]=month.split('-').map(Number);
    const date=new Date(Date.UTC(year,m-1+offset,1));
    const key=date.getUTCFullYear()+'-'+two(date.getUTCMonth()+1);
    return MONTH.test(key)?key:null;
}

export function summarizeLedgerMonth(month,rows,schedules=[]){
    if(!MONTH.test(month))return null;
    const [year,m]=month.split('-').map(Number);
    const first=new Date(Date.UTC(year,m-1,1)).getUTCDay();
    const length=new Date(Date.UTC(year,m,0)).getUTCDate();
    const days=Array.from({length},(_,i)=>({date:month+'-'+two(i+1),day:i+1,income:0,expense:0,count:0,categories:[],schedules:[]}));
    for(const row of rows){
        const date=String(row.date||'');
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.slice(0,7)!==month)continue;
        const day=days[Number(date.slice(8))-1];
        if(!day)continue;
        day.count++;
        const cat=String(row.cat||'').trim();
        if(cat&&!day.categories.includes(cat))day.categories.push(cat);
        const amount=Number(row.amt);
        if(Number.isFinite(amount)&&['income','expense'].includes(row.type))day[row.type]+=amount;
    }
    for(const item of schedules){
        if(typeof item?.title!=='string'||!item.title.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(item.date||'')||item.date.slice(0,7)!==month)continue;
        days[Number(item.date.slice(8))-1]?.schedules.push(item.title.trim());
    }
    return {first,days};
}

const integer=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0});
const short=new Intl.NumberFormat('ko-KR',{notation:'compact',maximumFractionDigits:1});
function node(tag,text='',attrs={}){
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
    return el;
}
export function renderLedgerCalendar(root,{month,rows,schedules,today,selected,onMonth,onDay}){
    const model=summarizeLedgerMonth(month,rows,schedules);
    if(!model)return;
    const focused=root.contains(document.activeElement)?document.activeElement.dataset.calKey:null;
    const nav=node('div','',{class:'lc-nav'});
    const makeButton=(text,label,key,handler)=>{
        const b=node('button',text,{type:'button','aria-label':label,'data-cal-key':key});
        b.onclick=handler;return b;
    };
    const prev=makeButton('‹','이전 달','prev',()=>onMonth(ledgerMonth(month,-1)));
    const next=makeButton('›','다음 달','next',()=>onMonth(ledgerMonth(month,1)));
    prev.disabled=!ledgerMonth(month,-1);next.disabled=!ledgerMonth(month,1);
    const picker=node('input','',{type:'month','aria-label':'조회할 연월','data-cal-key':'month',min:'1900-01',max:'2199-12'});
    picker.value=month;
    picker.onchange=()=>{if(ledgerMonth(picker.value))onMonth(picker.value);else picker.value=month;};
    const [y,m]=month.split('-').map(Number);
    const heading=node('div','',{class:'lc-month'});
    heading.append(node('strong',y+'년 '+m+'월'),picker);
    nav.append(prev,heading,next,makeButton('오늘','오늘로 이동','today',()=>onMonth(today.slice(0,7),today)));
    const grid=node('div','',{class:'lc-grid',role:'group','aria-label':y+'년 '+m+'월 거래 달력'});
    for(const v of '일월화수목금토')grid.append(node('span',v,{class:'lc-weekday'+(v==='일'||v==='토'?' lc-weekend':''),'aria-hidden':'true'}));
    for(let i=0;i<model.first;i++)grid.append(node('span','',{'aria-hidden':'true'}));
    for(const d of model.days){
        const future=d.date>today&&d.count>0;
        const label=d.date+' 거래 '+d.count+'건, 수입 '+integer.format(d.income)+'원, 지출 '+integer.format(d.expense)+'원'+(future?', 미래 날짜':'')+(d.schedules.length?', 일정 '+d.schedules.length+'건: '+d.schedules.join(', '):'');
        const b=makeButton('',label,d.date,()=>onDay(d));
        b.className='lc-day'+(d.count||d.schedules.length?' lc-active-day':'');
        b.setAttribute('aria-haspopup','dialog');
        b.setAttribute('aria-pressed',String(d.date===selected));
        if(d.date===today)b.setAttribute('aria-current','date');
        const top=node('span','',{class:'lc-date'});
        top.append(node('strong',String(d.day)));
        if(future)top.append(node('span','예정',{class:'lc-future','aria-hidden':'true'}));
        b.append(top);
        for(const type of ['income','expense']){
            if(!d[type])continue;
            const amount=node('span','',{class:'lc-'+type,'aria-hidden':'true'});
            const sign=type==='income'?'+':'−';
            amount.append(node('span',sign+integer.format(d[type]),{class:'lc-full'}),node('span',sign+short.format(d[type]),{class:'lc-short'}));
            b.append(amount);
        }
        if(d.categories.length){
            const cats=node('span','',{class:'lc-categories','aria-hidden':'true'});
            for(const cat of d.categories.slice(0,2))cats.append(node('span',abbrev(cat),{title:cat}));
            if(d.categories.length>2)cats.append(node('span','+'+(d.categories.length-2),{class:'lc-more'}));
            b.append(cats);
        }
        if(d.schedules.length)b.append(node('span','◆ '+abbrev(d.schedules[0])+(d.schedules.length>1?' +'+(d.schedules.length-1):''),
            {class:'lc-event','aria-hidden':'true',title:d.schedules.join(' · ')}));
        if(d.count&&!d.income&&!d.expense)b.append(node('span',d.count+'건',{class:'lc-empty-amount','aria-hidden':'true'}));
        grid.append(b);
    }
    root.replaceChildren(nav,node('p','+ 수입　− 지출　◆ 일정　·　날짜를 눌러 상세 보기',{class:'lc-guide'}),grid);
    if(focused)Array.from(root.querySelectorAll('[data-cal-key]')).find(el=>el.dataset.calKey===focused)?.focus({preventScroll:true});
}


const abbrev=text=>Array.from(text.replace(/\s+/g,'')).slice(0,3).join('');
const won=amount=>integer.format(Math.abs(amount))+'원';
const modalReady=new WeakSet();

export function openLedgerDay(dialog,{day,rows,balances,readPhotos}){
    const title=dialog.querySelector('#ledgerDayTitle'), body=dialog.querySelector('#ledgerDayContent');
    const [y,m,d]=day.date.split('-').map(Number);
    const dayTitle=m+'월 '+d+'일 ('+'일월화수목금토'[new Date(Date.UTC(y,m-1,d)).getUTCDay()]+')';
    const closeButton=dialog.querySelector('header button');
    const origin=document.activeElement;
    if(!modalReady.has(dialog)){
        modalReady.add(dialog);
        dialog.addEventListener('close',()=>{if(!dialog.open)dialog.querySelector('#ledgerDayContent').replaceChildren();});
        dialog.addEventListener('click',e=>{
            if(e.target!==dialog)return;
            const box=dialog.getBoundingClientRect();
            if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();
        });
    }
    const action=(text,fn,cls='')=>{
        const btn=node('button',text,{type:'button',class:cls});
        btn.onclick=fn;return btn;
    };
    function showDetails(focusId=null){
        title.textContent=dayTitle+' 거래·일정';
        body.replaceChildren();
        if(day.schedules.length){
            const eventList=node('ul','',{class:'lc-dialog-events'});
            for(const t of day.schedules)eventList.append(node('li',t));
            body.append(node('h4','◆ 일정'),eventList);
        }
        body.append(node('h4','거래 '+rows.length+'건'));
        const totals=node('p','',{class:'lc-dialog-totals'});
        totals.append(node('strong','+ 수입 '+won(day.income),{class:'lc-income'}),node('strong','− 지출 '+won(day.expense),{class:'lc-expense'}));
        body.append(totals);
        if(!rows.length)body.append(node('p','이 날짜의 거래가 없습니다.',{class:'lc-guide'}));
        for(const t of rows){
            const expense=t.type==='expense';
            const card=node('article','',{class:'lc-transaction'});
            const meta=node('div','',{class:'lc-transaction-meta'});
            meta.append(node('span',(expense?'− 지출':'+ 수입'),{class:expense?'lc-expense':'lc-income'}),node('small',String(t.cat||'미분류')));
            card.append(meta,node('strong',String(t.desc||t.cat||'거래 내역')),node('p',(expense?'−':'+')+won(Number(t.amt)||0),{class:expense?'lc-expense':'lc-income'}));
            const balance=balances?.get(t);
            if(balance!==undefined)card.append(node('p','거래 후 잔액 '+(balance<0?'−':'')+won(balance),{class:'lc-guide'}));
            if(expense){
                const photos=readPhotos(t.id);
                const receipt=photos.length?action('영수증 보기'+(photos.length>1?' ('+photos.length+'장)':''),()=>showPhotos(t,photos),'lc-receipt-button'):
                    node('small',t.receiptOmitted?'영수증 첨부 생략':'영수증 미등록');
                receipt.dataset.receiptId=String(t.id);
                card.append(receipt);
            }
            body.append(card);
        }
        if(focusId!==null){
            body.scrollTop=0;
            [...body.querySelectorAll('button[data-receipt-id]')].find(b=>b.dataset.receiptId===String(focusId))?.focus();
        }
    }
    function showPhotos(row,photos){
        title.textContent=dayTitle+' 영수증';
        const back=action('‹ 날짜 내역으로',()=>showDetails(row.id),'lc-receipt-button');
        const image=node('img','',{class:'lc-receipt-image'});
        const counter=node('span','',{'aria-live':'polite'});
        const controls=node('div','',{class:'lc-photo-nav'});
        let cursor=0;
        const prev=action('이전',()=>{cursor--;paint();}), next=action('다음',()=>{cursor++;paint();});
        function paint(){
            cursor=Math.max(0,Math.min(photos.length-1,cursor));
            image.src=photos[cursor];image.alt='영수증 사진 '+(cursor+1);
            counter.textContent=(cursor+1)+' / '+photos.length;
            prev.disabled=cursor===0;next.disabled=cursor===photos.length-1;
        }
        controls.append(prev,counter,next);
        body.replaceChildren(back,node('p',String(row.desc||row.cat||'거래 내역')),image);
        if(photos.length>1)body.append(controls);
        paint();dialog.scrollTop=0;back.focus();
    }
    showDetails();
    if(!dialog.open){
        dialog.addEventListener('close',()=>{if(origin?.isConnected)origin.focus({preventScroll:true});},{once:true});
        dialog.showModal();
    }
    closeButton?.focus({preventScroll:true});
}
