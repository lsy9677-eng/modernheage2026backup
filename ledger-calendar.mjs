const MONTH=/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/;
const two=n=>String(n).padStart(2,'0');

export function ledgerMonth(month,offset=0){
    if(!MONTH.test(month))return null;
    const [year,m]=month.split('-').map(Number);
    const date=new Date(Date.UTC(year,m-1+offset,1));
    const key=date.getUTCFullYear()+'-'+two(date.getUTCMonth()+1);
    return MONTH.test(key)?key:null;
}

export function summarizeLedgerMonth(month,rows){
    if(!MONTH.test(month))return null;
    const [year,m]=month.split('-').map(Number);
    const first=new Date(Date.UTC(year,m-1,1)).getUTCDay();
    const length=new Date(Date.UTC(year,m,0)).getUTCDate();
    const days=Array.from({length},(_,i)=>({date:month+'-'+two(i+1),day:i+1,income:0,expense:0,count:0}));
    for(const row of rows){
        const date=String(row.date||'');
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.slice(0,7)!==month)continue;
        const day=days[Number(date.slice(8))-1];
        if(!day)continue;
        day.count++;
        const amount=Number(row.amt);
        if(Number.isFinite(amount)&&['income','expense'].includes(row.type))day[row.type]+=amount;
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
export function renderLedgerCalendar(root,{month,rows,today,selected,onMonth,onDay}){
    const model=summarizeLedgerMonth(month,rows);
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
    for(const v of '일월화수목금토')grid.append(node('span',v,{class:'lc-weekday','aria-hidden':'true'}));
    for(let i=0;i<model.first;i++)grid.append(node('span','',{'aria-hidden':'true'}));
    for(const d of model.days){
        const future=d.date>today&&d.count>0;
        const label=d.date+' 거래 '+d.count+'건, 수입 '+integer.format(d.income)+'원, 지출 '+integer.format(d.expense)+'원'+(future?', 미래 날짜':'');
        const b=makeButton('',label,d.date,()=>onDay(d.date));
        b.className='lc-day';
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
        if(d.count&&!d.income&&!d.expense)b.append(node('span',d.count+'건',{class:'lc-empty-amount','aria-hidden':'true'}));
        grid.append(b);
    }
    root.replaceChildren(nav,node('p','+ 수입 · − 지출 (원)  |  날짜를 누르면 아래에 거래 상세가 나옵니다.',{class:'lc-guide'}),grid);
    if(focused)Array.from(root.querySelectorAll('[data-cal-key]')).find(el=>el.dataset.calKey===focused)?.focus({preventScroll:true});
}
