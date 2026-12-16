// Only current officers may record scores; competition management is a separate grant.
export const MATCH_SCORE_OFFICES = Object.freeze([
    '회장', '부회장', '(부)회장', '총무', '부총무', '(부)총무',
    '재무이사', '경기이사', '부경기이사', '(부)경기이사',
    '시설이사', '여성이사', '홍보이사', '대외홍보이사'
]);
const ACTIVE = new Set(['남성','여성','부부(남)','부부(여)']);
export function mayRecordMatchScores(verified, roster, proof, status) {
    if (!verified || proof?.id == null || !ACTIVE.has(status)) return false;
    const matches = Object.values(roster || {}).filter(row => row && String(row.id) === String(proof.id) && row.name === proof.name);
    return matches.length === 1 && matches[0].status === status && MATCH_SCORE_OFFICES.includes(matches[0].role);
}

// A score writer cannot replace the match, roster, order, or handicaps.
export function scorePatch(game, {team, value, played}={}) {
    if (!game) return null;
    if (team === undefined) return typeof played === 'boolean' ? {played, scoreEdited:true} : null;
    if ((team !== 1 && team !== 2) || !/^[0-6]$/.test(String(value))) return null;
    const score = Number(value);
    if (score < Number(game['h'+team] || 0)) return null;
    return {['s'+team]:score, played:game.played === true || score > Number(game['h'+team] || 0), scoreEdited:true};
}
export function projectGameStatistics(match) {
    if (!Array.isArray(match?.players) || !Array.isArray(match?.matches)) return false;
    const byId = new Map(match.players.filter(Boolean).map(player => [String(player.id), player]));
    byId.forEach(p => {p.pts=0;p.diff=0;p.scored=0;p.conceded=0;p.wins=0;p.losses=0;p.draws=0;});
    let allPlayed = match.matches.length > 0;
    const apply = (team, scored, conceded) => (team || []).forEach(entry => {
        const player = byId.get(String(entry?.id));
        if (!player) return;
        player.scored+=scored; player.conceded+=conceded; player.diff+=scored-conceded;
        if (scored > conceded) {player.pts+=2;player.wins++;}
        else if (scored === conceded) {player.pts++;player.draws++;}
        else player.losses++;
    });
    match.matches.forEach(game => {
        if(!game?.played) {allPlayed=false;return;}
        const a=Number(game.s1)||0,b=Number(game.s2)||0;
        apply(game.t1,a,b); apply(game.t2,b,a);
    });
    return allPlayed;
}
