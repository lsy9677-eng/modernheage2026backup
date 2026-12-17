const MONTH=/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/;
const two=n=>String(n).padStart(2,'0');
const fixedDates={'01-01':'신정','03-01':'삼일절','05-05':'어린이날','06-06':'현충일','08-15':'광복절',
    '10-03':'개천절','10-09':'한글날','12-25':'성탄절'};
// KASA 2026/2027 almanacs, with the MPM April 2026 Labor Day/Constitution Day amendment.
const namedDates={
    2026:{'02-16':'설 연휴','02-17':'설날','02-18':'설 연휴','03-02':'삼일절 대체공휴일','05-24':'부처님오신날',
        '05-25':'부처님오신날 대체공휴일','06-03':'전국동시지방선거','08-17':'광복절 대체공휴일','09-24':'추석 연휴',
        '09-25':'추석','09-26':'추석 연휴','10-05':'개천절 대체공휴일'},
    2027:{'02-06':'설 연휴','02-07':'설날','02-08':'설 연휴','02-09':'설날 대체공휴일','05-03':'노동절 대체공휴일',
        '05-13':'부처님오신날','07-19':'제헌절 대체공휴일','08-16':'광복절 대체공휴일',
        '09-14':'추석 연휴','09-15':'추석','09-16':'추석 연휴','10-04':'개천절 대체공휴일',
        '10-11':'한글날 대체공휴일','12-27':'성탄절 대체공휴일'}
};
export function koreaLedgerHoliday(date){
    const y=date.slice(0,4), md=date.slice(5);
    return namedDates[y]?.[md]||fixedDates[md]||(Number(y)>=2026?({'05-01':'노동절','07-17':'제헌절'})[md]:'')||'';
}

export function calendarBirthdays(month,members){
    if(!ledgerMonth(month))return [];
    return (members||[]).flatMap(member=>{
        if(!member?.name||!/^\d{4}-\d{2}-\d{2}$/.test(member.birthday||'')||member.birthday.slice(5,7)!==month.slice(5))return [];
        return [{date:month+'-'+member.birthday.slice(8),title:String(member.name)}];
    });
}

export function ledgerMonth(month,offset=0){
    if(!MONTH.test(month))return null;
    const [year,m]=month.split('-').map(Number);
    const date=new Date(Date.UTC(year,m-1+offset,1));
    const key=date.getUTCFullYear()+'-'+two(date.getUTCMonth()+1);
    return MONTH.test(key)?key:null;
}

export function summarizeLedgerMonth(month,rows,schedules=[],birthdays=[]){
    if(!MONTH.test(month))return null;
    const [year,m]=month.split('-').map(Number);
    const first=new Date(Date.UTC(year,m-1,1)).getUTCDay();
    const length=new Date(Date.UTC(year,m,0)).getUTCDate();
    const days=Array.from({length},(_,i)=>({date:month+'-'+two(i+1),day:i+1,income:0,expense:0,count:0,categories:[],schedules:[],birthdays:[]}));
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
    for(const item of birthdays){
        if(item.date.slice(0,7)===month)days[Number(item.date.slice(8))-1]?.birthdays.push(item.title);
    }
    return {first,days};
}

export function ledgerTotals(rows){
    let income=0,expense=0;
    for(const row of rows){
        const amount=Number(row.amt);
        if(!Number.isFinite(amount))continue;
        if(row.type==='income')income+=amount;
        if(row.type==='expense')expense+=amount;
    }
    return {income,expense,net:income-expense};
}
export function ledgerPeriodLabel(months){
    if(!months.length)return '전체 기간';
    const dates=[...new Set(months)].sort();
    const sameYear=dates.every(month=>month.slice(0,4)===dates[0].slice(0,4));
    if(!sameYear)return dates.map(month=>month.replace('-', '년 ')+ '월').join(' · ');
    const nums=dates.map(month=>Number(month.slice(5)));
    const contiguous=nums.every((num,i)=>num===nums[0]+i);
    const range=nums.length>1&&contiguous?nums[0]+'~'+nums.at(-1):nums.join('·');
    return dates[0].slice(0,4)+'년 '+range+'월';
}

const integer=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0});
const short=new Intl.NumberFormat('ko-KR',{notation:'compact',maximumFractionDigits:1});
function node(tag,text='',attrs={}){
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
    return el;
}
export function renderLedgerCalendar(root,{month,rows,schedules,birthdays,today,selected,onMonth,onDay,showBirthdays,onBirthdays,scopeMonths=[]}){
    const model=summarizeLedgerMonth(month,rows,schedules,birthdays);
    if(!model)return;
    const focused=root.contains(document.activeElement)?document.activeElement.dataset.calKey:null;
    const nav=node('div','',{class:'lc-nav'});
    const makeButton=(text,label,key,handler)=>{
        const b=node('button',text,{type:'button','aria-label':label,'data-cal-key':key});
        b.onclick=handler;return b;
    };
    const limited=scopeMonths.length>1;
    const index=scopeMonths.indexOf(month);
    const previous=limited?scopeMonths[index-1]:ledgerMonth(month,-1);
    const following=limited?scopeMonths[index+1]:ledgerMonth(month,1);
    const prev=makeButton('‹','이전 달','prev',()=>onMonth(previous));
    const next=makeButton('›','다음 달','next',()=>onMonth(following));
    prev.disabled=!previous;next.disabled=!following;
    const picker=limited?node('select','',{'aria-label':'선택한 달 중 달력에 표시할 달','data-cal-key':'month'}):
        node('input','',{type:'month','aria-label':'조회할 연월','data-cal-key':'month',min:'1900-01',max:'2199-12'});
    if(limited)picker.replaceChildren(...scopeMonths.map(m=>new Option(Number(m.slice(5))+'월',m)));
    picker.value=month;
    picker.onchange=()=>{if(ledgerMonth(picker.value))onMonth(picker.value);else picker.value=month;};
    const [y,m]=month.split('-').map(Number);
    const heading=node('div','',{class:'lc-month'});
    heading.append(node('strong',y+'년 '+m+'월'),picker);
    const todayBtn=makeButton('오늘','오늘로 이동','today',()=>onMonth(today.slice(0,7),today));
    if(limited&&!scopeMonths.includes(today.slice(0,7))){
        todayBtn.disabled=true;
        todayBtn.title='선택할 달에 이번 달이 포함되어 있지 않습니다.';
    }
    nav.append(prev,heading,next,todayBtn);
    const totals=ledgerTotals(rows);
    const monthSummary=node('section','',{class:'lc-month-summary','aria-label':m+'월 달력 합계'});
    monthSummary.append(node('strong','달력 · '+m+'월 합계'));
    const metrics=node('div','',{class:'lc-month-metrics'});
    for(const [label,amount,cls] of [['+ 수입',totals.income,'lc-income'],['− 지출',totals.expense,'lc-expense'],['합계',totals.net,'']]){
        const cell=node('div','',{class:cls});
        cell.append(node('span',label),node('b',integer.format(amount)+'원'));
        metrics.append(cell);
    }
    monthSummary.append(metrics);
    const legend=node('div','',{class:'lc-legend'});
    legend.append(node('span','+ 수입　− 지출　◆ 일정', {class:'lc-guide'}));
    if(onBirthdays){
        const toggle=node('input','',{type:'checkbox','data-cal-key':'birthdays'});
        toggle.checked=!!showBirthdays;
        toggle.onchange=()=>onBirthdays(toggle.checked);
        const label=node('label','',{class:'lc-birthday-toggle'});
        label.append(toggle,node('span','생일 표시'));
        legend.append(label);
    }
    const grid=node('div','',{class:'lc-grid',role:'group','aria-label':y+'년 '+m+'월 거래 달력'});
    for(const v of '일월화수목금토')grid.append(node('span',v,{class:'lc-weekday'+(v==='일'||v==='토'?' lc-weekend':''),'aria-hidden':'true'}));
    for(let i=0;i<model.first;i++)grid.append(node('span','',{'aria-hidden':'true'}));
    for(const d of model.days){
        const dow=(model.first+d.day-1)%7;
        const holiday=koreaLedgerHoliday(d.date);
        const future=d.date>today&&d.count>0;
        const label=d.date+' 거래 '+d.count+'건, 수입 '+integer.format(d.income)+'원, 지출 '+integer.format(d.expense)+'원'+(future?', 미래 날짜':'')+(d.schedules.length?', 일정 '+d.schedules.length+'건: '+d.schedules.join(', '):'')+
            (dow===0?', 일요일':dow===6?', 토요일':'')+(holiday?', 공휴일 '+holiday:'')+(d.birthdays.length?', 생일 '+d.birthdays.length+'명':'');
        const b=makeButton('',label,d.date,()=>onDay({...d,holiday}));
        b.className='lc-day'+(d.count||d.schedules.length||d.birthdays.length?' lc-active-day':'')+
            (dow===0?' lc-sun':dow===6?' lc-sat':'')+(holiday?' lc-holiday':'');
        b.setAttribute('aria-haspopup','dialog');
        b.setAttribute('aria-pressed',String(d.date===selected));
        if(d.date===today)b.setAttribute('aria-current','date');
        const top=node('span','',{class:'lc-date'});
        top.append(node('strong',String(d.day)));
        if(future)top.append(node('span','예정',{class:'lc-future','aria-hidden':'true'}));
        else if(dow===0||dow===6)top.append(node('span',dow===0?'일':'토',{class:'lc-future','aria-hidden':'true'}));
        b.append(top);
        if(holiday)b.append(node('span',holiday.includes('대체공휴일')?'대체휴일':holiday.length>4?'공휴일':holiday,
            {class:'lc-holiday-name',title:holiday,'aria-hidden':'true'}));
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
        if(d.birthdays.length)b.append(node('span','🎂 '+d.birthdays.length+'명',{class:'lc-birthday','aria-hidden':'true'}));
        if(d.count&&!d.income&&!d.expense)b.append(node('span',d.count+'건',{class:'lc-empty-amount','aria-hidden':'true'}));
        grid.append(b);
    }
    root.replaceChildren(nav,monthSummary,legend,grid);
    if(focused)Array.from(root.querySelectorAll('[data-cal-key]')).find(el=>el.dataset.calKey===focused)?.focus({preventScroll:true});
}


const abbrev=text=>Array.from(text.replace(/\s+/g,'')).slice(0,3).join('');
const won=amount=>integer.format(Math.abs(amount))+'원';
const modalReady=new WeakSet();

export function openLedgerDay(dialog,{day,rows,balances,readPhotos,saveSchedule,readSchedules,manage}){
    const title=dialog.querySelector('#ledgerDayTitle'), body=dialog.querySelector('#ledgerDayContent');
    const [y,m,d]=day.date.split('-').map(Number);
    const dayTitle=m+'월 '+d+'일 ('+'일월화수목금토'[new Date(Date.UTC(y,m-1,d)).getUTCDay()]+')';
    const closeButton=dialog.querySelector('header button');
    const origin=document.activeElement;
    let saveNotice='', scheduleBusy=false;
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
        if(day.holiday)body.append(node('p','공휴일 · '+day.holiday,{class:'lc-dialog-holiday'}));
        if(day.birthdays?.length){
            const people=node('ul','',{class:'lc-dialog-events'});
            for(const name of day.birthdays)people.append(node('li',name+' 님'));
            body.append(node('h4','🎂 생일'),people);
        }
        const events=readSchedules?.()??day.schedules.map(title=>({title,date:day.date}));
        if(events.length){
            const eventList=node('ul','',{class:'lc-dialog-events'});
            for(const item of events){
                const row=node('li');
                const summary=node('div','',{class:'lc-event-row'});
                summary.append(node('span',item.title));
                if(saveSchedule&&readSchedules){
                    const edit=action('일정 수정',()=>openScheduleEditor(row,item,edit),'lc-event-edit-button');
                    edit.setAttribute('aria-label',item.title+' 일정 수정');
                    summary.append(edit);
                }
                row.append(summary);
                eventList.append(row);
            }
            body.append(node('h4','◆ 일정'),eventList);
        }
        if(saveNotice)body.append(node('p',saveNotice,{class:'lc-schedule-notice',role:'status',tabindex:'-1'}));
        if(saveSchedule){
            const editor=node('details','',{class:'lc-event-editor'});
            const form=node('form');
            const text=node('input','',{type:'text',required:'',maxlength:'100',placeholder:'예: 12월 정기총회','aria-label':'일정 이름'});
            const submit=node('button','저장',{type:'submit'});
            const feedback=node('p','',{class:'lc-guide',role:'status'});
            form.append(text,submit);
            editor.append(node('summary','＋ 일정 추가'),form,feedback);
            body.append(editor);
            form.onsubmit=async e=>{
                e.preventDefault();
                const value=text.value.trim();
                if(!value){feedback.textContent='일정 이름을 입력해 주세요.';text.focus();return;}
                if(scheduleBusy)return;
                scheduleBusy=true;submit.disabled=true;text.readOnly=true;feedback.textContent='일정을 저장하는 중…';
                try{
                    await saveSchedule(day.date,value);
                    if(!form.isConnected||!dialog.open)return;
                    day.schedules.push(value);saveNotice='일정을 저장했습니다.';
                    showDetails();
                    const newEditor=body.querySelector('.lc-event-editor');newEditor.open=true;
                    newEditor.querySelector('summary').focus();
                }catch(e){if(form.isConnected)feedback.textContent=e?.message||'저장하지 못했습니다. 다시 시도해 주세요.';}
                finally{scheduleBusy=false;submit.disabled=false;text.readOnly=false;}
            };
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
            if(manage){
                const actions=node('div','',{class:'lc-transaction-actions',role:'group','aria-label':'거래 관리'});
                actions.append(action('거래 수정',()=>manage.edit(t)),
                    action('거래 삭제',()=>manage.remove(t),'lc-danger'));
                if(expense){
                    const receipts=manage.receipts(t);
                    receipts.forEach((r,i)=>{
                        const btn=action('영수증 수정'+(receipts.length>1?' '+(i+1):''),()=>manage.editReceipt(t,r.id));
                        if(receipts.length>1&&r.desc)btn.title=String(r.desc);
                        actions.append(btn);
                    });
                    if(!receipts.length&&!t.receiptOmitted)actions.append(action('영수증 등록',()=>manage.addReceipt(t)));
                }
                card.append(actions);
            }
            body.append(card);
        }
        if(focusId!==null){
            body.scrollTop=0;
            [...body.querySelectorAll('button[data-receipt-id]')].find(b=>b.dataset.receiptId===String(focusId))?.focus();
        }
    }
    function openScheduleEditor(row,item,trigger){
        if(scheduleBusy)return;
        body.querySelector('.lc-event-edit-form')?.remove();
        const form=node('form','',{class:'lc-event-edit-form','aria-label':'일정 수정'});
        const date=node('input','',{type:'date',required:'',min:'1900-01-01',max:'2199-12-31','aria-label':'일정 날짜'});
        const name=node('input','',{type:'text',required:'',maxlength:'100','aria-label':'수정할 일정 이름'});
        date.value=item.date;name.value=item.title;
        const fields=[['날짜',date],['일정 이름',name]];
        for(const [label,input] of fields){
            const field=node('label',label);field.append(input);form.append(field);
        }
        const buttons=node('div','',{class:'lc-event-edit-actions'});
        const submit=node('button','수정 저장',{type:'submit'});
        const cancel=action('취소',()=>{form.remove();trigger.focus();});
        const feedback=node('p','',{class:'lc-guide',role:'status'});
        buttons.append(submit,cancel);
        form.append(buttons,feedback);
        row.append(form);
        name.focus();
        form.onsubmit=async event=>{
            event.preventDefault();
            if(scheduleBusy)return;
            const value=name.value.trim(), nextDate=date.value;
            if(!value){feedback.textContent='일정 이름을 입력해 주세요.';name.focus();return;}
            scheduleBusy=true;
            submit.disabled=cancel.disabled=date.disabled=name.disabled=true;
            feedback.textContent='일정을 수정하는 중…';
            try{
                await saveSchedule(nextDate,value,item);
                if(!form.isConnected||!dialog.open)return;
                saveNotice=nextDate===day.date?'일정을 수정했습니다.':nextDate+'로 일정을 옮겼습니다.';
                showDetails();
                body.querySelector('.lc-schedule-notice')?.focus();
            }catch(e){
                if(form.isConnected)feedback.textContent=e?.message||'일정을 수정하지 못했습니다. 다시 시도해 주세요.';
            }finally{
                scheduleBusy=false;
                submit.disabled=cancel.disabled=date.disabled=name.disabled=false;
            }
        };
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
