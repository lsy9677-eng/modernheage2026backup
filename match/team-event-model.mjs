export const TEAM_EVENT_RULES = Object.freeze({
    games:'전체 득실차 (총 득점 − 실점)',
    winsGames:'경기 승수 우선 · 동률이면 득실차'
});
const ACTIVE_STATUS=new Set(['남성','여성','부부(남)','부부(여)']);
const MEMBER_PATTERN=/^m_[A-Za-z0-9_-]{1,70}$/;
export function availableTeamPlayers(rows,attendance=new Set()){
    const result=new Map();
    for(const row of rows||[]){
        const id=String(row?.phone||''),name=String(row?.name||'').trim();
        if(!MEMBER_PATTERN.test(id)||!name||name.length>60||!ACTIVE_STATUS.has(row.status))continue;
        result.set(id,{id,name,attending:attendance.has(id),category:row.status});
    }
    return [...result.values()].sort((a,b)=>Number(b.attending)-Number(a.attending)||a.name.localeCompare(b.name,'ko'));
}
export function splitTeamPlayers(ids,random=Math.random){
    const order=[...ids];
    for(let i=order.length-1;i>0;i--){
        const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));
        [order[i],order[j]]=[order[j],order[i]];
    }
    return new Map(order.map((id,i)=>[id,i%2?'b':'a']));
}
function teamFixtureLayout(a,b,{rounds,courts}){
    if(!Number.isInteger(rounds)||rounds<1||rounds>12||!Number.isInteger(courts)||courts<1||courts>10)
        throw Error('라운드는 1~12, 코트는 1~10개로 설정해 주세요.');
    const sequential=courts===4&&Math.min(a.length,b.length)>=6&&Math.max(a.length,b.length)<=8&&Math.min(a.length,b.length)<8;
    if(sequential&&rounds>6)throw Error('4경기 순차 방식은 1~6라운드로 설정해 주세요.');
    if(!sequential&&courts>Math.min(Math.floor(a.length/2),Math.floor(b.length/2)))
        throw Error('두 팀에서 각 코트에 2명씩 배정할 수 있도록 코트 수를 줄이거나 선수를 추가해 주세요.');
    return {rounds,courts,sequential};
}
export function blankTeamFixtures(a,b,options){
    const {rounds,courts,sequential}=teamFixtureLayout(a,b,options);
    return Array.from({length:rounds*courts},(_,i)=>{
        const round=Math.floor(i/courts)+1,court=i%courts+1;
        return {round:sequential?round*2-(court===4?0:1):round,court,a:['',''],b:['','']};
    });
}
export function buildTeamFixtures(a,b,options){
    const {rounds,courts,sequential}=teamFixtureLayout(a,b,options);
    const stats=[a,b].map(list=>({count:new Map(list.map(id=>[id,0])),pairs:new Map()}));
    const result=[];
    const next=(available,stat)=>{
        const ordered=[...available].sort((x,y)=>stat.count.get(x)-stat.count.get(y));
        const left=ordered[0],leftCount=stat.count.get(left);
        let right=null,best=Infinity;
        for(const p of ordered.slice(1)){
            const pair=[left,p].sort().join('|');
            const rank=(stat.count.get(p)-leftCount)*100+(stat.pairs.get(pair)||0);
            if(rank<best){best=rank;right=p;}
        }
        for(const p of [left,right]){available.delete(p);stat.count.set(p,stat.count.get(p)+1);}
        const key=[left,right].sort().join('|');stat.pairs.set(key,(stat.pairs.get(key)||0)+1);
        return [left,right];
    };
    for(let round=1;round<=rounds;round++){
        const pools=[new Set(a),new Set(b)];
        const firstSlot=sequential?round*2-1:round;
        for(let court=1;court<=(sequential?3:courts);court++)
            result.push({round:firstSlot,court,a:next(pools[0],stats[0]),b:next(pools[1],stats[1])});
        if(sequential){
            const followup=(list,pool,stat)=>{
                const pair=[...pool];
                while(pair.length<2){
                    const repeat=list.filter(id=>!pair.includes(id)).sort((x,y)=>stat.count.get(x)-stat.count.get(y)
                        ||(pair.length?(stat.pairs.get([pair[0],x].sort().join('|'))||0)-(stat.pairs.get([pair[0],y].sort().join('|'))||0):0))[0];
                    pair.push(repeat);
                }
                return next(new Set(pair),stat);
            };
            result.push({round:firstSlot+1,court:4,a:followup(a,pools[0],stats[0]),b:followup(b,pools[1],stats[1])});
        }
    }
    return result;
}
// Preserve the stored schema: round is a time slot. The three parallel courts
// followed by court 4 identify this arrangement without changing existing records.
export function sequentialTeamSlots(games){
    if(!Array.isArray(games)||!games.length||games.length%4)return false;
    const byRound=new Map();
    for(const game of games) {
        if(!byRound.has(game.round))byRound.set(game.round,[]);
        byRound.get(game.round).push(game.court);
    }
    if(byRound.size!==games.length/2)return false;
    for(let i=1;i<=byRound.size;i++){
        const expected=i%2?'1,2,3':'4';
        if(byRound.get(i)?.sort((a,b)=>a-b).join(',')!==expected)return false;
    }
    return true;
}
export function teamSlotLabel(slot,sequential){
    return sequential
        ? Math.ceil(slot/2)+'라운드 · '+(slot%2?'동시 3경기':'순차 4번째 경기 (앞 경기 종료 후)')
        : slot+'라운드';
}
export const isTeamGameReady=g=>['a','b'].every(side=>Array.isArray(g?.[side])&&g[side].length===2
    &&g[side].every(id=>typeof id==='string'&&MEMBER_PATTERN.test(id))&&g[side][0]!==g[side][1]);
export function validateTeamFixtures(games,roster,{allowPending=false,requireFullRound=true}={}){

    if(!Array.isArray(games)||!games.length||games.length>120)return false;
    const used=new Map(),courts=new Set();
    for(const g of games){
        if(!Number.isInteger(g.round)||g.round<1||g.round>12||!Number.isInteger(g.court)||g.court<1||g.court>10)return false;
        const key=g.round+':'+g.court;
        if(courts.has(key))return false;
        courts.add(key);
        if(!used.has(g.round))used.set(g.round,new Set());
        const round=used.get(g.round);
        for(const side of ['a','b']){
            if(!Array.isArray(g[side])||g[side].length!==2)return false;
            for(const id of g[side]){
                if(allowPending&&id==='')continue;
                if(!MEMBER_PATTERN.test(id)||!Object.hasOwn(roster,id)||roster[id]?.side!==side||round.has(id))return false;
                round.add(id);
            }
        }
    }
    if(requireFullRound&&sequentialTeamSlots(games)){
        for(const side of ['a','b']){
            const size=Object.values(roster).filter(p=>p?.side===side).length;
            if(size<6||size>8)return false;
            for(let slot=1;slot<used.size;slot+=2){
                const players=games.filter(g=>g.round===slot||g.round===slot+1).flatMap(g=>g[side]);
                if(allowPending&&games.some(g=>(g.round===slot||g.round===slot+1)&&(!isTeamGameReady(g)||g.practice)))continue;
                if(new Set(players).size!==size)return false;
            }
        }
    }
    return true;
}
export function validTeamScore(value){
    return value && ['a','b'].every(key=>Number.isInteger(value[key])&&value[key]>=0&&value[key]<=99);
}
export function calculateTeamEvent(event){
    const scores=event?.scores||{}, games=Object.entries(event?.games||{}).filter(([,g])=>!g.practice), result={a:{wins:0,games:0},b:{wins:0,games:0},draws:0,played:0,total:games.length,complete:false,winner:null};
    for(const [id] of games){
        const score=scores[id];
        if(!validTeamScore(score))continue;
        result.played++;result.a.games+=score.a;result.b.games+=score.b;
        if(score.a>score.b)result.a.wins++;else if(score.b>score.a)result.b.wins++;else result.draws++;
    }
    result.complete=result.total>0&&result.played===result.total;
    if(result.complete){
        const byGames=result.a.games-result.b.games;
        const byWins=result.a.wins-result.b.wins;
        const comparison=event.rule==='winsGames'?(byWins||byGames):byGames;
        result.winner=comparison>0?'a':comparison<0?'b':'draw';
    }
    return result;
}

// Sequential courts are two time slots in one logical round; scores stay keyed by game ID.
// Keep the ID of unchanged pairings. Changed playable fixtures get unused IDs,
 // invalidating stale score forms without discarding previously recorded games.
export function mapTeamEventGames(games,previous={}){
    const prior=Object.entries(previous);
    const unused=Array.from({length:120},(_,i)=>'g'+(i+1)).filter(id=>!Object.hasOwn(previous,id));
    return Object.fromEntries(games.map(g=>{
        const [id,old]=prior.find(([,x])=>x.round===g.round&&x.court===g.court)||[];
        const same=old&&['a','b'].every(side=>[0,1].every(i=>old[side]?.[i]===g[side][i]));
        const key=old&&(same||!isTeamGameReady(old))?id:unused.shift();
        if(!key)throw Error('변경할 경기 칸이 너무 많습니다. 한 번에 바꾸는 경기 수를 줄여 주세요.');
        const {round,court,a,b}=g;
        return [key,{round,court,a,b,...(g.practice?{practice:true}:{})}];
    }));
}
export function preserveScoredTeamEvent(old,next){
    for(const [id,score] of Object.entries(old.scores||{})){
        const prior=old.games?.[id], game=next.games?.[id];
        if(!validTeamScore(score)||!isTeamGameReady(game)||!prior||prior.round!==game.round||prior.court!==game.court||
           ['a','b'].some(side=>[0,1].some(i=>prior[side][i]!==game[side][i])))return false;
    }
    return true;
}

export function calculateTeamEventRounds(event){
    const entries=Object.entries(event?.games||{}), grouped=new Map();
    const sequential=sequentialTeamSlots(entries.map(([,game])=>game));
    for(const [id,game] of entries){
        const round=sequential?Math.ceil(game.round/2):game.round;
        if(!grouped.has(round))grouped.set(round,[]);
        grouped.get(round).push([id,game]);
    }
    return [...grouped].sort(([a],[b])=>a-b).map(([round,games])=>({
        round,...calculateTeamEvent({...event,games:Object.fromEntries(games)})
    }));
}
