const offices = [
    '회장', '부회장', '(부)회장', '총무', '부총무', '(부)총무',
    '재무이사', '경기이사', '부경기이사', '(부)경기이사',
    '시설이사', '여성이사', '홍보이사', '대외홍보이사'
];
module.exports = (autoReader, rosterRow) => {
    const officer = '(' + offices.map(role => `${rosterRow}.child('role').val() == '${role}'`).join(' || ') + ')';
    const exists = "data.parent().hasChildren(['id','t1','t2'])";
    const guard = `(${autoReader}) && ${officer} && $matchId.matches(/^[0-9]{1,18}$/) && $game.matches(/^[0-9]{1,4}$/) && ${exists}`;
    const score = team => `${guard} && newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0 && newData.val() <= 6 && (!data.parent().child('h${team}').isNumber() || newData.val() >= data.parent().child('h${team}').val())`;
    const validate=x=>({'.validate':x});
    const text=n=>validate(`newData.isString() && newData.val().length > 0 && newData.val().length <= ${n}`);
    const memberId="/^m_[A-Za-z0-9_-]{1,70}$/";
    const integer=(low,high)=>validate(`newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= ${low} && newData.val() <= ${high}`);
    const gameId="$game.matches(/^g([1-9]|[1-9][0-9]|1[01][0-9]|120)$/)";
    const teamSide=side=> ({
        ...validate("newData.hasChildren(['0','1']) && newData.child('0').val() != newData.child('1').val()"),
        '$slot':validate(`$slot.matches(/^[01]$/) && newData.isString() && newData.val().matches(${memberId}) && newData.parent().parent().parent().parent().child('roster').child(newData.val()).child('side').val() == '${side}'`)
    });
    return {
        teamEvents:{
            '$eventId':{
                ...validate("$eventId.matches(/^[A-Za-z0-9_-]{20}$/) && newData.hasChildren(['title','date','teamA','teamB','rule','roster','games','createdAt']) && newData.child('teamA').val() != newData.child('teamB').val()"),
                title:text(100),date:validate("newData.isString() && newData.val().matches(/^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/)"),
                teamA:text(24),teamB:text(24),rule:validate("newData.val() == 'winsGames' || newData.val() == 'games'"),
                createdAt:validate('newData.isNumber() && newData.val() > 0 && newData.val() <= now'),
                roster:{'$memberId':{
                    ...validate(`$memberId.matches(${memberId}) && newData.hasChildren(['name','side'])`),
                    name:text(60),side:validate("newData.val() == 'a' || newData.val() == 'b'"),'$other':validate(false)
                }},
                games:{'$game':{
                    ...validate(`${gameId} && newData.hasChildren(['round','court','a','b'])`),
                    round:integer(1,12),court:integer(1,10),a:teamSide('a'),b:teamSide('b'),'$other':validate(false)
                }},
                scores:{'$game':{
                    '.write':`(${autoReader}) && ${officer} && $eventId.matches(/^[A-Za-z0-9_-]{20}$/) && ${gameId} && newData.exists() && root.child('matchData/teamEvents').child($eventId).child('games').child($game).exists()`,
                    ...validate(`${gameId} && newData.hasChildren(['a','b']) && newData.parent().parent().child('games').child($game).exists()`),
                    a:integer(0,99),b:integer(0,99),'$other':validate(false)
                }},
                '$other':validate(false)
            }
        },
        tennisHistory: {
            '$matchId': {
                matches: {
                    '$game': {
                        s1: {'.write': score(1)},
                        s2: {'.write': score(2)},
                        played: {'.write': `${guard} && newData.isBoolean()`},
                        scoreEdited: {'.write': `${guard} && newData.val() == true`}
                    }
                }
            }
        }
    };
};
module.exports.offices = offices;
