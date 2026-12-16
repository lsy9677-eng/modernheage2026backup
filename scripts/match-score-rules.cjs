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
    return {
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
