import {
    TEAM_EVENT_RULES,availableTeamPlayers,splitTeamPlayers,buildTeamFixtures,blankTeamFixtures,
    validateTeamFixtures,validTeamScore,calculateTeamEvent,calculateTeamEventRounds,sequentialTeamSlots,teamSlotLabel,isTeamGameReady,mapTeamEventGames
} from './team-event-model.mjs?v=20261219-pair-shortcut';

const element=(tag,text='',attrs={})=>{
    const node=document.createElement(tag);
    if(text)node.textContent=text;
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    return node;
};
function btn(text,fn,primary=false){
    const b=element('button',text,{type:'button',class:primary?'te-primary':''});
    if(fn)b.addEventListener('click',fn);
    return b;
}
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function pairText(pair,roster){ return pair.map(id=>roster[id]?.name||'미지정').join(' / '); }

export function installTeamEvents({isManager,canRecord,roster,attendance,readEvents,readDrafts,readDraftList,saveDraft,createEvent,updateEvent,setPractice,writeScore,openKdk}) {
    const $=id=>document.getElementById(id);
    const dialog=$('teamEventDialog'), content=$('teamEventContent'), status=$('teamEventStatus');
    let records={}, savedDrafts={}, selected=null, draft=null, ticket=0, busy=false, slug='';
    let publicDrafts={}, upcomingDrafts=null, upcomingEvents=null;
    const displayModes=new Map();
    const displayKey=id=>'modern.teamEvent.results.'+id;
    const getDisplay=id=>{
        if(displayModes.has(id))return displayModes.get(id);
        try{return localStorage.getItem(displayKey(id))==='rounds'?'rounds':'overall';}
        catch{return 'overall';}
    };
    const saveDisplay=(id,mode)=>{
        displayModes.set(id,mode);
        try{localStorage.setItem(displayKey(id),mode);}catch{}
    };
    let formStatus=null;
    const say=text=>{
        status.textContent=slug==='create'&&formStatus?'':text;
        if(formStatus)formStatus.textContent=slug==='create'?text:'';
    };
    function show(){
        if(!dialog.open)dialog.showModal();
    }
    $('teamEventClose').onclick=()=>{if(!busy)dialog.close();};
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    dialog.addEventListener('close',()=>{ticket++;selected=null;draft=null;slug='';say('');content.replaceChildren();});

    function renderUpcoming(){
        if(!upcomingDrafts||!upcomingEvents)return;
        const entries=Object.entries(upcomingDrafts).filter(([id])=>!Object.hasOwn(upcomingEvents,id))
            .sort(([,a],[,b])=>Number(b.updatedAt)-Number(a.updatedAt));
        document.querySelectorAll('[data-team-drafts]').forEach(section=>{
            section.hidden=!entries.length;
            section.replaceChildren();
            if(!entries.length)return;
            section.append(element('h3','준비 중인 팀 이벤트'));
            for(const [id,event] of entries){
                const row=element('article','',{class:'te-upcoming-row'}), info=element('div');
                info.append(element('strong',event.title),element('p',`준비 중 · ${event.date||'날짜 미정'} · 참가 ${event.count||0}명`));
                row.append(info);
                if(isManager())row.append(btn('수정·확정',()=>openHistory(id,true),true));
                section.append(row);
            }
        });
    }

    function list(){
        selected=null;draft=null;slug='list';
        $('teamEventTitle').textContent='팀 이벤트 대회';
        const tools=element('div','',{class:'te-actions'});
        tools.append(btn('기록 새로고침',()=>openHistory()));
        if(isManager())tools.append(btn('＋ 팀 이벤트 만들기',()=>create(),true));
        content.replaceChildren(tools,element('p','청백전 등 고정 팀 대회 기록입니다. KDK 개인 순위와 월례대회 MVP에는 합산되지 않습니다.',{class:'te-muted'}));
        const previewDrafts={...publicDrafts};
        if(isManager())for(const [id,event] of Object.entries(savedDrafts))
            previewDrafts[id]={title:event.title,date:event.date,count:Object.keys(event.assign||{}).length,updatedAt:event.updatedAt};
        const drafts=Object.entries(previewDrafts).filter(([id])=>!Object.hasOwn(records,id))
            .sort(([,a],[,b])=>Number(b.updatedAt)-Number(a.updatedAt));
        if(drafts.length)content.append(element('h3','임시저장한 대회'));
        for(const [id,event] of drafts){
            const card=element('article','',{class:'te-card te-draft'});
            card.append(element('h3',event.title),element('p',`임시저장 · ${event.date||'날짜 미정'} · 참가 ${event.count||0}명`));
            if(isManager()&&Object.hasOwn(savedDrafts,id))card.append(btn('이어서 수정',()=>create(id),true));
            content.append(card);
        }
        const entries=Object.entries(records).sort((a,b)=>String(b[1]?.date).localeCompare(String(a[1]?.date))||Number(b[1]?.createdAt)-Number(a[1]?.createdAt));
        if(!entries.length)content.append(element('p','확정된 팀 이벤트가 없습니다.'));
        for(const [id,event] of entries){
            const summary=calculateTeamEvent(event), card=element('article','',{class:'te-card'});
            card.append(element('h3',event.title),element('p',`${event.date} · ${event.teamA} vs ${event.teamB} · ${summary.complete?'결과 완료':`${summary.played}/${summary.total}경기 기록`}`));
            card.append(btn('대진표 · 결과 보기',()=>detail(id)));content.append(card);
        }
    }
    async function openHistory(id=null,edit=false,committedDraft=null){
        if(busy)return;
        show();slug='loading';selected=null;draft=null;
        const idLoad=++ticket;
        content.replaceChildren();$('teamEventTitle').textContent='팀 이벤트 대회';say('기록을 불러오는 중…');
        try{
            const manage=isManager();
            const [fresh,privateDrafts,visibleDrafts]=await Promise.all([readEvents(),
                manage?readDrafts().then(value=>({value}),()=>({failed:true})):null,
                readDraftList().catch(()=>upcomingDrafts||{})]);
            if(ticket!==idLoad||!dialog.open)return;
            records=fresh||{};publicDrafts=visibleDrafts||{};savedDrafts=isManager()?privateDrafts?.value||{}:{};
            if(isManager()&&committedDraft&&!Object.hasOwn(records,committedDraft.id)&&
                (savedDrafts[committedDraft.id]?.revision||0)<committedDraft.entry.revision)
                savedDrafts={...savedDrafts,[committedDraft.id]:committedDraft.entry};
            say(isManager()&&privateDrafts?.failed?'임시저장 목록을 불러오지 못했습니다. 기록 새로고침을 눌러 주세요.':'');
            if(id&&records[id])detail(id);else if(edit&&isManager()&&savedDrafts[id])create(id);else list();
        }catch{
            if(ticket!==idLoad||!dialog.open)return;
            list();say('기록을 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.');
        }
    }
    function choose(folder){
        if(!isManager()||busy)return;
        show();slug='choose';say('');selected=null;draft=null;
        $('teamEventTitle').textContent='대회 형식 선택';
        content.replaceChildren(
            btn('KDK 개인전',()=>{dialog.close();openKdk(folder);},true),
            btn('팀 이벤트 · 청백전 등',()=>create()),
            element('p','고정 팀을 나누고 팀 스코어를 합산하려면 팀 이벤트를 선택하세요.',{class:'te-muted'})
        );
    }
    function create(id=null,mode='draft',focusGame=null){
        if(!isManager()||busy)return;
        const source=mode!=='draft'?records[id]:null;
        const editing=mode==='edit', copying=mode==='copy';
        if(mode!=='draft'&&!source)return;
        const scored=editing&&Object.keys(source.scores||{}).length>0;
        const lockedSlots=new Set(Object.entries(source?.games||{}).filter(([k])=>scored&&validTeamScore(source.scores[k])).map(([,g])=>g.round+':'+g.court));
        const old=Object.values(source?.games||{});
        const sequential=sequentialTeamSlots(old);
        const previous=source?{...source,
            title:copying?source.title.slice(0,95)+' (새 대회)':source.title,
            rounds:Math.max(1,...old.map(g=>sequential?Math.ceil(g.round/2):g.round)),
            courts:Math.max(1,...old.map(g=>g.court)),
            assign:Object.fromEntries(Object.entries(source.roster||{}).map(([key,p])=>[key,p.side])),
            manual:true
        }:id?savedDrafts[id]:null;
        if(mode==='draft'&&id&&(!previous||Object.hasOwn(records,id)))return;
        const draftId=mode==='draft'?id:null;
        show();selected=null;slug='create';say('');
        $('teamEventTitle').textContent=editing?'확정 대회 수정':copying?'팀 이벤트 새 대회로 복사':previous?'임시저장 대회 수정':'팀 이벤트 만들기';
        const players=availableTeamPlayers(roster(),attendance());
        if(!players.length){
            content.replaceChildren(element('p','활동 회원 명부를 불러오고 있어요.'),btn('명부 다시 불러오기',()=>create(id,mode)),btn('기록 보기',()=>openHistory()));return;
        }
        const stored=previous?.assign||{};
        const assign=previous?new Map(players.filter(p=>Object.hasOwn(stored,p.id)).map(p=>[p.id,['a','b'].includes(stored[p.id])?stored[p.id]:''])):
            new Map(players.filter(p=>p.attending).map(p=>[p.id,'']));
        const removed=previous?Object.keys(stored).length-assign.size:0;
        draft={players,assign,games:null,manual:false};
        const form=element('form','',{class:'te-form'});
        const add=(wrap,label,name,attrs)=>{
            const l=element('label',label), i=element('input','',{name,...attrs});
            l.append(i);wrap.append(l);return i;
        };
        const basic=element('div','',{class:'te-grid two'});
        const title=add(basic,'이벤트 이름','title',{required:'',maxlength:'100',placeholder:'예: 창립기념 청백전'});
        const date=add(basic,'대회 날짜','date',{required:'',type:'date',value:today()});
        const aName=add(basic,'A팀 이름','teamA',{required:'',maxlength:'24',value:'청팀'});
        const bName=add(basic,'B팀 이름','teamB',{required:'',maxlength:'24',value:'백팀'});
        const ruleLabel=element('label','팀 승패 판정 기준'), rule=element('select','',{name:'rule'});
        for(const [value,text] of Object.entries(TEAM_EVENT_RULES))rule.append(new Option(text,value));
        rule.value='winsGames';ruleLabel.append(rule);basic.append(ruleLabel);
        const displayLabel=element('label','결과 보기 (이 기기)'),displayMode=element('select','',{name:'displayMode'});
        displayMode.append(new Option('전체 합산','overall'),new Option('라운드별 · 개별 경기','rounds'));
        displayMode.value=source?getDisplay(id):previous?.displayMode==='rounds'?'rounds':'overall';
        displayLabel.append(displayMode);basic.append(displayLabel);
        basic.append(element('p','전체 승패는 모든 라운드의 정식 경기 점수를 합쳐 판정합니다. 라운드별로도 같은 기준의 승패를 볼 수 있어요.',{class:'te-muted'}));
        const rounds=add(basic,'라운드 수','rounds',{required:'',type:'number',min:'1',max:'12',value:'3'});
        const courts=add(basic,'동시 코트 수','courts',{required:'',type:'number',min:'1',max:'10',value:'2'});
        basic.append(element('p','팀별 6~8명이면 코트 4개를 설정할 수 있어요. 한 팀이라도 8명 미만이면 3경기 후 4번째 경기를 이어서 합니다.',{class:'te-muted'}));
        if(previous){
            for(const [input,key] of [[title,'title'],[date,'date'],[aName,'teamA'],[bName,'teamB'],[rounds,'rounds'],[courts,'courts']])
                input.value=previous[key]??'';
            rule.value=TEAM_EVENT_RULES[previous.rule]?previous.rule:'winsGames';
        }
        const controls=element('div','',{class:'te-actions'}), memberList=element('div','',{class:'te-roster'});
        const attendanceHint=element('p','',{class:'te-muted'});
        formStatus=element('p','',{class:'te-action-status',role:'status','aria-live':'polite'});
        const counts=element('p','',{class:'te-muted',role:'status'}), preview=element('section','',{class:'te-preview'});
        const names=()=>[aName.value.trim()||'A팀',bName.value.trim()||'B팀'];
        const rosterData=()=>Object.fromEntries(players.filter(p=>['a','b'].includes(draft.assign.get(p.id))).map(p=>[p.id,{name:p.name,side:draft.assign.get(p.id)}]));
        function drawCounts(){
            const vals=[...draft.assign.values()];
            const currentAttendance=attendance();
            const activeChecked=players.filter(p=>currentAttendance.has(p.id));
            attendanceHint.textContent=activeChecked.length&&
                (activeChecked.length!==draft.assign.size||activeChecked.some(p=>!draft.assign.has(p.id)))
                ? '전체 참석 체크와 이 대회 명단이 달라요. 반영하려면 ‘참석 체크 불러오기’를 누른 뒤 임시저장하세요.' : '';
            counts.textContent=`전체 참가 ${vals.length}명 · ${names()[0]} ${vals.filter(x=>x==='a').length}명 / ${names()[1]} ${vals.filter(x=>x==='b').length}명${vals.includes('')?' · 팀 미지정 '+vals.filter(x=>!x).length+'명':''}`;
        }
        function invalidate(){
            if(draft.games){draft.games=null;preview.replaceChildren();say('참가자·팀 또는 경기 수가 바뀌었습니다. 대진표를 다시 만들어 주세요.');}
        }
        function drawDraftRoster(){
            memberList.replaceChildren();
            const [nA,nB]=names();
            for(const p of players){
                const box=element('div','',{class:'te-member'});
                const label=element('label'), check=element('input','',{type:'checkbox','aria-label':p.name+' 참가'});
                check.checked=draft.assign.has(p.id);
                const name=element('span',p.name+' · '+p.category+(p.attending?' · 참석 체크':''));
                label.append(check,name);box.append(label);
                const team=element('select','',{'aria-label':p.name+' 팀'});
                team.append(new Option('팀 선택',''),new Option(nA,'a'),new Option(nB,'b'));
                team.disabled=!check.checked;team.value=draft.assign.get(p.id)||'';
                check.onchange=()=>{
                    if(check.checked)draft.assign.set(p.id,'');else draft.assign.delete(p.id);
                    team.disabled=!check.checked;team.value='';invalidate();drawCounts();
                };
                team.onchange=()=>{if(check.checked)draft.assign.set(p.id,team.value);invalidate();drawCounts();};
                box.append(team);memberList.append(box);
            }
            if(scored)for(const input of memberList.querySelectorAll('input,select'))input.disabled=true;
            drawCounts();
        }
        function applyAttendance(){
            const checked=attendance();
            if(!players.some(p=>checked.has(p.id))){say('미리 체크한 참석자가 없습니다. 아래에서 직접 선택해 주세요.');return;}
            draft.assign=new Map(players.filter(p=>checked.has(p.id)).map(p=>[p.id,draft.assign.get(p.id)||'']));
            invalidate();drawDraftRoster();
        }
        controls.append(btn('참석 체크 불러오기',applyAttendance),btn('선택 해제',()=>{draft.assign.clear();invalidate();drawDraftRoster();}),
            btn('두 팀 무작위 균등 배정',()=>{
                if(!draft.assign.size){say('참가자를 먼저 선택해 주세요.');return;}
                draft.assign=splitTeamPlayers([...draft.assign.keys()]);invalidate();drawDraftRoster();say('두 팀에 배정했습니다. 필요하면 회원별 팀을 바꿔 주세요.');
            }),btn('남성 A팀 · 여성 B팀 배정',()=>{
                if(!draft.assign.size){say('참가자를 먼저 선택해 주세요.');return;}
                for(const p of players)if(draft.assign.has(p.id))draft.assign.set(p.id,['남성','부부(남)'].includes(p.category)?'a':'b');
                invalidate();drawDraftRoster();say('명부 구분에 따라 팀을 배정했습니다. 팀명과 코트 수를 확인해 주세요.');
            }));
        for(const i of [aName,bName])i.addEventListener('change',()=>{drawDraftRoster();if(draft.games)drawPreview();});
        if(scored){
            for(const input of [title,date,aName,bName,rounds,courts,rule])input.disabled=true;
            for(const button of controls.querySelectorAll('button'))button.disabled=true;
        }
        for(const i of [rounds,courts])i.addEventListener('input',invalidate);
        function drawPreview(){
            const games=draft.games, group=rosterData();
            const boardRules={allowPending:true,requireFullRound:!draft.manual};
            if(!games)return;
            const [nA,nB]=names();
            const sequential=sequentialTeamSlots(games);
            preview.replaceChildren(element('h3',draft.manual?`수동 대진표 · 총 ${games.length}경기`:`대진표 확인 · 총 ${games.length}경기`),
                element('p',sequential?'동시 3경기가 끝난 뒤 4번째 경기를 진행하세요. 라운드마다 전원이 출전하고, 인원이 부족한 팀만 일부 선수가 한 경기 더 뜁니다.':'경기별 복식 조합을 직접 바꿀 수 있어요. 같은 라운드에 한 선수를 두 번 배정할 수는 없습니다.',{class:'te-muted'}));
            if(draft.manual)preview.append(element('p','아직 정하지 않은 선수는 비워 두고 저장할 수 있어요. 점수가 있는 경기의 선수는 바뀌지 않습니다.',{class:'te-muted'}));
            const byeRows=new Map();
            const refreshByes=()=>{
                for(const [round,node] of byeRows){
                    const used=new Set(games.filter(g=>g.round===round).flatMap(g=>[...g.a,...g.b]).filter(Boolean));
                    if(draft.manual&&games.some(g=>g.round===round&&[...g.a,...g.b].some(id=>!id))){
                        node.textContent='복식 조합을 선택해 주세요.';
                    }else if(sequential&&round%2===0){
                        const first=new Set(games.filter(g=>g.round===round-1).flatMap(g=>[...g.a,...g.b]).filter(Boolean));
                        node.textContent='추가 출전: '+[...used].filter(id=>first.has(id)).map(id=>group[id]?.name||'미지정').join(', ');
                    }else{
                        const resting=Object.entries(group).filter(([id])=>!used.has(id)).map(([,m])=>m.name);
                        node.textContent=resting.length?(sequential?'4번째 경기부터 출전: ':'휴식: ')+resting.join(', '):'휴식 없음';
                    }
                }
            };
            for(const [index,g] of games.entries()){
                if(!byeRows.has(g.round)){
                    const bye=element('p','',{class:'te-muted'});
                    byeRows.set(g.round,bye);preview.append(element('h4',teamSlotLabel(g.round,sequential)),bye);
                }
                const section=element('div','',{class:'te-card','data-pair-slot':g.round+':'+g.court});
                section.append(element('strong',`코트 ${g.court}`));
                const grid=element('div','',{class:'te-grid two'});
                for(const [side,teamName] of [['a',nA],['b',nB]]){
                    const pair=element('div');pair.append(element('b',teamName));
                    for(let pos=0;pos<2;pos++){
                        const select=element('select','',{'aria-label':`${index+1}경기 ${teamName} 선수 ${pos+1}`});
                        if(draft.manual)select.append(new Option('선수 선택',''));
                        for(const [id, p] of Object.entries(group))if(p.side===side)select.append(new Option(p.name,id));
                        select.value=g[side][pos];
                        select.disabled=lockedSlots.has(g.round+':'+g.court);
                        select.onchange=()=>{g[side][pos]=select.value;refreshByes();say(validateTeamFixtures(games,group,boardRules)?'':'같은 시간대에 중복 배정된 선수가 있습니다.');};
                        pair.append(select);
                    }
                    grid.append(pair);
                }
                const practice=element('input','',{type:'checkbox','aria-label':`${index+1}경기 번외경기`}), practiceLabel=element('label');
                practice.checked=!!g.practice;
                practice.onchange=()=>{g.practice=practice.checked;say('');};
                practiceLabel.append(practice,document.createTextNode(' 번외경기 · 팀 집계 제외'));
                section.append(grid,practiceLabel);
                if(editing&&focusGame?.round===g.round&&focusGame?.court===g.court)
                    section.append(btn('페어 저장',()=>form.requestSubmit(save),true));
                preview.append(section);
            }
            refreshByes();
        }
        function generatePreview(manual=false){
            if(busy||!isManager()||!draft||scored)return;
            if(!rounds.reportValidity()||!courts.reportValidity()){say('라운드 수와 코트 수를 확인해 주세요.');return;}
            if(draft.assign.size>64||[...draft.assign.values()].includes('')){say('참가자는 최대 64명이며, 전원의 팀을 지정해야 합니다.');return;}
            const group=rosterData(), team=side=>Object.entries(group).filter(([,p])=>p.side===side).map(([id])=>id);
            try{
                if(draft.manual&&draft.games&& !manual){say('수동 대진을 바꾸려면 참가자나 경기 설정을 변경한 뒤 다시 만들어 주세요.');return;}
                if(!(manual&&draft.manual&&draft.games)){
                    const build=manual?blankTeamFixtures:buildTeamFixtures;
                    draft.games=build(team('a'),team('b'),{rounds:Number(rounds.value),courts:Number(courts.value)});
                    draft.manual=manual;
                }
                drawPreview();say('');preview.scrollIntoView({block:'start',behavior:'smooth'});
            }
            catch(e){say(e.message);}
        }
        const previewBtn=btn('복식 대진표 만들기',()=>generatePreview());
        const manualBtn=btn('수동 대진표 입력',()=>generatePreview(true),true);
        const previews=element('div','',{class:'te-actions'});if(!scored)previews.append(manualBtn,previewBtn);
        const save=element('button',editing?'대회 수정 저장':'대회와 대진표 확정',{type:'submit',class:'te-primary'});
        const draftBtn=btn(draftId?'임시저장 업데이트':'임시저장',async()=>{
            if(!isManager()||busy||!draft)return;
            const caption=title.value.trim();
            if(!caption){say('나중에 찾을 수 있도록 대회 이름만 입력해 주세요.');title.focus();return;}
            if(draft.assign.size>64){say('참가자는 최대 64명까지 저장할 수 있습니다.');return;}
            const group=rosterData();
            const data={title:caption,date:date.value,teamA:aName.value.trim(),teamB:bName.value.trim(),rule:rule.value,
                rounds:rounds.value,courts:courts.value,assign:Object.fromEntries(draft.assign),
                manual:draft.manual,displayMode:displayMode.value,
                games:(draft.manual&&Array.isArray(draft.games))||validateTeamFixtures(draft.games,group)
                    ?Object.fromEntries(draft.games.map((g,i)=>['g'+(i+1),g])):null};
            busy=draftBtn.disabled=save.disabled=true;say('임시저장 중…');
            try{
                const saved=await saveDraft(draftId,data,previous?.revision||0);
                if(!saved){say('다른 기기에서 임시저장 내용이 바뀌었습니다. 기록을 다시 열어 주세요.');return;}
                busy=false;await openHistory(null,false,saved);
                if(slug==='list')say(saved.privateOnly?'참석자와 팀 배정을 저장했습니다. 공개 목록은 새로고침 후 확인해 주세요.':
                    `참석자 ${Object.keys(data.assign).length}명과 팀 배정을 저장했습니다.`);
            }catch{say('임시저장하지 못했습니다. 권한과 연결을 확인해 주세요.');}
            finally{busy=draftBtn.disabled=save.disabled=false;}
        });
        const saveActions=element('div','',{class:'te-actions'});
        if(!editing)saveActions.append(draftBtn);
        saveActions.append(save);
        form.append(basic,element('h3','참석자 선택 · 팀 배정'),controls,counts,attendanceHint,memberList,previews,preview,saveActions,formStatus);
        content.replaceChildren(btn('기록 보기',()=>openHistory()),element('p',editing?(scored?'점수가 등록된 경기는 그대로 두고, 나머지 페어를 입력할 수 있어요.':'2라운드 등 미정 페어는 비워 두고 저장해도 됩니다. 번외경기 점수는 팀 집계에서 제외됩니다.'):'대회 이름만 적고 임시저장할 수 있어요. 팀과 복식 페어는 나중에 정하고 대진표를 확정하세요.',{class:'te-muted'}),form);
        drawDraftRoster();
        const oldGames=Object.values(previous?.games||{}).sort((x,y)=>x.round-y.round||x.court-y.court);
        draft.manual=previous?.manual===true;
        if(!removed&&draft.manual&&oldGames.length){
            try{
                const group=rosterData(),team=side=>Object.keys(group).filter(id=>group[id].side===side);
                const layout=blankTeamFixtures(team('a'),team('b'),{rounds:Number(rounds.value),courts:Number(courts.value)});
                if(layout.length===oldGames.length&&layout.every((g,i)=>g.round===oldGames[i].round&&g.court===oldGames[i].court)){
                    for(const [i,g] of layout.entries()){
                        if(oldGames[i].practice)g.practice=true;
                        for(const side of ['a','b'])
                            g[side]=[0,1].map(j=>{const id=oldGames[i][side]?.[j];return group[id]?.side===side?id:'';});
                    }
                    draft.games=layout;drawPreview();
                }
            }catch{/* The roster or settings changed; leave the saved draft untouched. */}
        }else if(!removed&&validateTeamFixtures(oldGames,rosterData())){draft.games=oldGames;drawPreview();}
        if(focusGame&&draft.games){
            const target=preview.querySelector('[data-pair-slot="'+focusGame.round+':'+focusGame.court+'"]');
            if(target)requestAnimationFrame(()=>{
                target.style.scrollMarginTop='65px';
                target.scrollIntoView({block:'start'});
            });
        }
        if(removed)say('현재 활동 명부에 없는 '+removed+'명은 선택에서 제외됐습니다. 참가자와 대진표를 다시 확인해 주세요.');
        form.noValidate=true;
        form.onsubmit=async e=>{
            e.preventDefault();
            if(!isManager()||busy||!draft)return;
            if(!form.reportValidity()){say('대회 이름·날짜·팀 이름과 경기 설정을 확인해 주세요.');return;}
            const caption=title.value.trim(), [teamA,teamB]=[aName.value.trim(),bName.value.trim()];
            const group=rosterData();
            const current=new Set(availableTeamPlayers(roster()).map(x=>x.id));
            if(!caption||!teamA||!teamB||teamA===teamB){say('대회 이름을 입력하고 서로 다른 팀 이름을 지정해 주세요.');return;}
            if(draft.assign.size!==Object.keys(group).length||Object.keys(group).length>64||Object.keys(group).some(id=>!current.has(id))){
                say('미지정 팀 또는 상태가 바뀐 회원이 있습니다. 참가자와 팀을 다시 확인해 주세요.');return;
            }
            if(!draft.games){generatePreview(draft.manual);if(draft.games)say('대진표를 입력·확인한 뒤 저장 버튼을 다시 눌러 주세요.');return;}
            if(!validateTeamFixtures(draft.games,group,{allowPending:true,requireFullRound:!draft.manual})){say('복식 대진표를 만들고 같은 시간대의 중복 배정이나 누락된 선수가 없는지 확인해 주세요.');return;}
            busy=draftBtn.disabled=save.disabled=true;say('대진 저장 중…');
            try{
                const data={title:caption,date:date.value,teamA,teamB,rule:rule.value,roster:scored?source.roster:group,
                    games:mapTeamEventGames(draft.games,editing?source.games:{})};
                const confirmed=editing?(await updateEvent(id,data,source)?id:null):await createEvent(data,draftId,previous?.revision||0);
                if(!confirmed){say(editing?'다른 기기에서 대진을 수정했거나 점수를 입력했습니다. 기록을 다시 열어 주세요.':'임시저장 내용이 바뀌었거나 이미 확정됐습니다. 기록을 다시 확인해 주세요.');return;}
                saveDisplay(confirmed,displayMode.value);
                busy=false;await openHistory(confirmed);
                if(slug==='detail')say(Object.values(data.games).some(g=>!isTeamGameReady(g))?'저장했습니다. 페어가 정해진 경기부터 점수를 입력하세요.':editing?'팀과 대진을 변경했습니다.':'대진표를 저장했습니다.');
            }catch(e){say(e.message?.startsWith('변경할 경기')?e.message:'저장하지 못했습니다. 권한과 연결을 확인하고 다시 시도해 주세요.');}
            finally{busy=draftBtn.disabled=save.disabled=false;}
        };
    }
    function detail(id){
        const event=records[id];if(!event)return list();
        selected=id;draft=null;slug='detail';
        $('teamEventTitle').textContent=event.title;
        const stat=calculateTeamEvent(event), names={a:event.teamA,b:event.teamB};
        const headline=stat.complete?(stat.winner==='draw'?'최종 결과 · 무승부':'최종 결과 · '+names[stat.winner]+' 승리'):stat.total?'진행 중 · 정식 경기 기록 후 결과 확정':'집계할 정식 경기가 없습니다.';
        const tools=element('div','',{class:'te-actions'});
        tools.append(btn('← 팀 이벤트 기록',()=>openHistory()),btn('결과 새로고침',()=>openHistory(id)));
        if(isManager()){
            tools.append(btn('팀·대진 수정',()=>create(id,'edit'),true));
            if(Object.keys(event.scores||{}).length)tools.append(btn('새 대회로 복사',()=>create(id,'copy')));
        }
        const modes=element('div','',{class:'te-actions','aria-label':'결과 보기 방식'});
        const summaries=element('div');
        const override=mode=>{
            if(busy)return;
            saveDisplay(id,mode);
            showSummaries();
        };
        const overallButton=btn('전체 합산',()=>override('overall'));
        const roundsButton=btn('라운드별 · 개별 경기',()=>override('rounds'));
        modes.append(overallButton,roundsButton);
        const summary=(data,heading,title)=>{
            const result=element('section','',{class:'te-result'});
            result.append(element('strong',heading),element('p',`${title} · ${data.played}/${data.total}경기 기록`));
            const totals=element('div','',{class:'te-grid two'});
            for(const side of ['a','b']){
                const other=side==='a'?'b':'a',team=element('div'),diff=data[side].games-data[other].games;
                team.append(element('h3',names[side]),element('p',`${data[side].wins}승 ${data[other].wins}패${data.draws?' '+data.draws+'무':''}`),
                    element('p',`득점 ${data[side].games} · 실점 ${data[other].games} · 득실차 ${diff>0?'+':''}${diff}`));
                if(data===stat)team.append(element('p',Object.values(event.roster||{}).filter(x=>x.side===side).map(x=>x.name).join(', '),{class:'te-muted'}));
                totals.append(team);
            }
            result.append(totals);return result;
        };
        function showSummaries(){
            const mode=getDisplay(id);
            const pairs=[[overallButton,'overall'],[roundsButton,'rounds']];
            for(const [button,value] of pairs){button.classList.toggle('te-primary',mode===value);button.setAttribute('aria-pressed',String(mode===value));}
            if(mode==='overall'){
                summaries.replaceChildren(summary(stat,headline,`${event.date} · 전체 합산 · ${TEAM_EVENT_RULES[event.rule]}`));
            }else{
                summaries.replaceChildren(element('p',TEAM_EVENT_RULES[event.rule],{class:'te-muted'}));
                for(const data of calculateTeamEventRounds(event)){
                    const outcome=!data.total?'정식 경기 없음':!data.complete?'진행 중':data.winner==='draw'?'무승부':names[data.winner]+' 승리';
                    summaries.append(summary(data,`${data.round}라운드 결과 · ${outcome}`,'라운드 집계'));
                }
            }
        }
        content.replaceChildren(tools,modes,summaries);
        showSummaries();
        const entries=Object.entries(event.games||{}).sort(([,x],[,y])=>x.round-y.round||x.court-y.court);
        const sequential=sequentialTeamSlots(entries.map(([,g])=>g));
        let currentRound=0;
        for(const [gameId,g] of entries){
            if(g.round!==currentRound){currentRound=g.round;content.append(element('h3',teamSlotLabel(g.round,sequential)));}
            const card=element('article','',{class:'te-card'});
            const previous=event.scores?.[gameId]||null;
            card.append(element('strong',`코트 ${g.court}`),element('p',`${names.a}: ${pairText(g.a,event.roster)}`),
                element('p',`${names.b}: ${pairText(g.b,event.roster)}`));
            if(validTeamScore(previous)){
                const winner=previous.a===previous.b?'무승부':names[previous.a>previous.b?'a':'b']+' 승리';
                card.append(element('p',`경기 결과 · ${winner} (${previous.a} : ${previous.b})`));
            }
            if(g.practice)card.append(element('p','번외경기 · 팀 집계 제외',{class:'te-muted'}));
            if(isManager()){
                const label=element('label'), flag=element('input','',{type:'checkbox','aria-label':`${teamSlotLabel(g.round,sequential)} 코트 ${g.court} 번외경기`});
                const msg=element('p','',{class:'te-muted',role:'status'});
                flag.checked=!!g.practice;
                label.append(flag,document.createTextNode(' 번외경기 (집계 제외)'));card.append(label,msg);
                flag.onchange=async()=>{
                    if(busy||!isManager()){flag.checked=!!g.practice;return;}
                    const next=flag.checked;
                    busy=flag.disabled=true;msg.textContent='저장 중…';
                    try{
                        const saved=await setPractice(id,gameId,g,next);
                        if(!saved){flag.checked=!!g.practice;msg.textContent='다른 기기에서 대진이 바뀌었습니다. 결과를 새로고침해 주세요.';return;}
                        const top=dialog.scrollTop;
                        records[id]=saved;detail(id);dialog.scrollTop=top;say(next?'번외경기로 저장했습니다. 점수는 남고 팀 집계에서는 제외됩니다.':'정식 경기로 변경했습니다.');
                    }catch{flag.checked=!!g.practice;msg.textContent='저장하지 못했습니다. 다시 시도해 주세요.';}
                    finally{busy=flag.disabled=false;}
                };
            }
            if(!isTeamGameReady(g)){
                card.append(element('p','페어 미정 · 선수 4명 배정 후 점수 입력'));
                if(isManager())card.append(btn(`${sequential?Math.ceil(g.round/2):g.round}라운드 코트 ${g.court} 페어 입력`,()=>create(id,'edit',g),true));
            }
            else if(canRecord()){
                const form=element('form','',{class:'te-score'});
                const scores=['a','b'].map(side=>{
                    const label=element('label',names[side]);
                    const input=element('input','',{required:'',type:'number',min:'0',max:'99',step:'1',inputmode:'numeric','aria-label':`${sequential?Math.ceil(g.round/2)+'라운드'+(g.round%2?'':' 순차'):g.round+'라운드'} 코트 ${g.court} ${names[side]} 점수`});
                    input.value=previous?.[side]??'';label.append(input);form.append(label);return input;
                });
                const b=element('button',previous?'점수 수정':'점수 저장',{type:'submit',class:'te-primary'});
                const feedback=element('p','',{role:'status',class:'te-muted'});
                form.append(b,feedback);card.append(form);
                form.onsubmit=async e=>{
                    e.preventDefault();
                    if(!canRecord()||busy||!form.reportValidity()||scores.some(input=>input.value.trim()===''))return;
                    const score={a:Number(scores[0].value),b:Number(scores[1].value)};
                    if(!validTeamScore(score))return;
                    if(previous&&previous.a===score.a&&previous.b===score.b){feedback.textContent='점수가 동일합니다.';return;}
                    busy=b.disabled=true;feedback.textContent='저장 중…';
                    try{
                        const ok=await writeScore(id,gameId,score,previous,g);
                        busy=false;
                        if(!ok){feedback.textContent='다른 기기에서 대진이나 점수가 바뀌었습니다. 결과를 새로고침해 주세요.';return;}
                        const top=dialog.scrollTop;
                        event.scores={...(event.scores||{}),[gameId]:score};detail(id);dialog.scrollTop=top;say('점수를 저장했습니다.');
                    }catch{feedback.textContent='저장하지 못했습니다. 권한과 연결을 확인해 주세요.';}
                    finally{busy=b.disabled=false;}
                };
            }else if(!validTeamScore(previous))card.append(element('p','점수 미입력'));
            content.append(card);
        }
    }
    return {openHistory,choose,updateUpcoming(kind,value){
        if(kind==='drafts')upcomingDrafts=value||{};else upcomingEvents=value||{};
        renderUpcoming();
    },refreshPermissions(){
        if(!isManager())savedDrafts={};
        renderUpcoming();
        if(!dialog.open||busy)return;
        if(slug==='detail'&&selected)detail(selected);
        else if(!isManager()&&['choose','create'].includes(slug))list();
        else if(slug==='list')list();
    }};
}
