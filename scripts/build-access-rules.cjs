const fs = require('node:fs');
const path = require('node:path');
const owner = "auth != null && auth.uid == 'KiGSLePv2NXMuQqBponbsOv88u13'";
const hasRole = role => `(auth != null && root.child('accountAccess/roles').child(auth.uid).child('role').val() == '${role}' && root.child('accountAccess/roles').child(auth.uid).child('email').val() == (auth.token.email == null ? '' : auth.token.email))`;
const manager = `auth != null && ((${owner}) || ${hasRole('treasurer')})`;
const auditor = `(${hasRole('auditor')})`;
const matchManager = `auth != null && ((${owner}) || ${hasRole('director')})`;
const verifier = "(auth != null && auth.uid == 'modern_member_verify_service_v1' && auth.token.modernMemberVerifier == true)";
const autoGrant = "root.child('accountAccess/memberAutoRoles').child(auth.uid)";
const ownerAuto = "auth != null && root.child('accountAccess/roles').child(auth.uid).child('role').val() != 'revoked'";
const rowPath = proof => `root.child('clubData/members_acc').child(${proof}.child('slot').val())`;
const active = row => '(' + ['남성','여성','부부(남)','부부(여)'].map(status=>`${row}.child('status').val() == '${status}'`).join(' || ') + ')';
const bind = (row, proof) => [ 'id','phone','name' ].map(k=>`${row}.child('${k}').val() == ${proof}.child('${k}').val()`).join(' && ');
const autoReader = `(${ownerAuto} && ${autoGrant}.child('slot').isString() && ${bind(rowPath(autoGrant),autoGrant)} && ${active(rowPath(autoGrant))})`;
const reader = '(' + [owner, ...['treasurer','director','auditor','viewer','ledgerEditor'].map(hasRole), autoReader].map(x => '('+x+')').join(' || ') + ')';
const self = 'auth != null && auth.uid == $uid';
const publicItems = () => ({ '.read': reader, '$id': { '.write': manager } });
const ledgerEditor = hasRole('ledgerEditor');
const pathId = "$id.matches(/^[0-9]{13}$/)";
const oldTrans = "root.child('clubData/transItems').child($id)";
const oldMirror = "root.child('accountingSafety/liveMirror/transItems').child($id)";
const sameValue = (a,b,field) => `${a}.child('${field}').val() == ${b}.child('${field}').val()`;
const guarded = ['receiptId','receiptLinkedAt','receiptOmitted'];
const ledgerValues = ['id','date','type','cat','amt','desc','memberId','memberNameSnapshot','ledgerMonth','ledgerPreviousMonth',...guarded];
const sameLedger = (a,b) => ledgerValues.map(k=>sameValue(a,b,k)).join(' && ');
const monthPattern = "/^20[0-9]{2}-(0[1-9]|1[0-2])$/";
const datePattern = "/^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/";
const openMonth = field => `newData.child('${field}').isString() && newData.child('${field}').val().matches(${monthPattern}) && !root.child('accountingSafety/meta/monthLocks').child(newData.child('${field}').val()).exists()`;
const editorLedgerFields = [
    ledgerEditor, pathId, 'newData.exists()', "newData.child('id').isNumber()", "newData.child('id').val() + '' == $id",
    "!root.child('clubData/deletedTrans').child($id).exists()",
    "newData.child('date').isString()", `newData.child('date').val().matches(${datePattern})`,
    `newData.child('date').val().beginsWith(newData.child('ledgerMonth').val() + '-')`,
    openMonth('ledgerMonth'), openMonth('ledgerPreviousMonth'),
    "(newData.child('type').val() == 'income' || newData.child('type').val() == 'expense')",
    "newData.child('cat').isString() && newData.child('cat').val().length > 0 && newData.child('cat').val().length <= 100 && !newData.child('cat').val().matches(/.*[<>].*/)",
    "newData.child('amt').isNumber() && newData.child('amt').val() > 0 && newData.child('amt').val() <= 100000000000 && newData.child('amt').val() % 1 == 0",
    "newData.child('desc').isString() && newData.child('desc').val().length <= 500 && !newData.child('desc').val().matches(/.*[<>].*/)",
    ...['memberId','memberNameSnapshot'].map(k=>`(!newData.child('${k}').exists() || (newData.child('${k}').isString() && newData.child('${k}').val().length <= 100 && !newData.child('${k}').val().matches(/.*[<>].*/)))`),
    ...[oldTrans,oldMirror].map(prior=>`(!${prior}.exists() || (${prior}.child('date').isString() && ${prior}.child('date').val().beginsWith(newData.child('ledgerPreviousMonth').val() + '-')))`),
    `(${oldTrans}.exists() ? (${guarded.map(k=>sameValue('newData',oldTrans,k)).join(' && ')}) : (${oldMirror}.exists() ? (${guarded.map(k=>sameValue('newData',oldMirror,k)).join(' && ')}) : (!newData.hasChild('receiptId') && !newData.hasChild('receiptLinkedAt') && !newData.hasChild('receiptOmitted') && newData.child('id').val() >= now - 300000 && newData.child('id').val() <= now + 300000)))`
].join(' && ');
const mainAfter = "newData.parent().parent().parent().parent().child('clubData/transItems').child($id)";
const mirrorAfter = "newData.parent().parent().parent().child('accountingSafety/liveMirror/transItems').child($id)";
const ledgerRecord = companion => ({
    '.write': `(${manager}) || (${editorLedgerFields} && ${companion}.exists() && ${sameLedger('newData',companion)})`,
    ...Object.fromEntries(ledgerValues.map(k=>[k,{'.validate':true}])),
    '$unsupported': {'.validate':`(${manager}) || (data.isString() && newData.val() == data.val()) || (data.isNumber() && newData.val() == data.val()) || (data.isBoolean() && newData.val() == data.val())`}
});
const internalId = "newData.isString() && newData.val().beginsWith('m')";
const rules = {
    '.read': false, '.write': false,
    clubData: {
        trans: { '.read': reader, '.write': false },
        receipts: { '.read': reader, '.write': false },
        members: { '.read': manager, '.write': false },
        transItems: { '.read': reader, '$id': ledgerRecord(mirrorAfter) }, receiptItems: publicItems(), deletedTrans: publicItems(), deletedReceipts: publicItems(),
        members_acc: {
            '.read': `(${manager}) || (${verifier} && query.orderByChild == 'phone' && query.equalTo != null && query.limitToFirst == 4)`,
            '.write': manager, '.indexOn': ['phone'],
            '$slot': {
                status: {'.read': `(${ownerAuto} && ${autoGrant}.child('slot').val() == $slot && ${bind(rowPath(autoGrant),autoGrant)})`}
            }
        },
        duesExemptions: require("./dues-exemption-rules.cjs")(owner,reader),
        membersPublic: { '.read': reader, '.write': manager },
        events: { '.read': reader, '.write': manager },
        settings: { '.read': reader, '.write': manager, '.validate': "!newData.hasChild('adminPwd')" },
        auditState: { '.read': reader, '.write': manager }
    },
    accountingSafety: {
        liveMirror: { '.read': reader, transItems: { '$id': ledgerRecord(mainAfter) }, receiptItems: { '$id': { '.write': manager } } },
        archive: {
            '.read': reader,
            transItems: { '$id': { '$version': { '.write': `(${manager}) || (${ledgerEditor} && ${pathId} && !data.exists() && newData.exists() && ${oldTrans}.exists() && ${sameLedger('newData',oldTrans)})` } } },
            receiptItems: { '$id': { '$version': { '.write': manager } } }
        },
        restorePoints: { '.read': manager, '$pointId': { '.write': manager } },
        meta: { '$key': {
            '.read': `($key != 'changeHistory' && ${reader}) || (${manager})`,
            '.write': `(${manager}) && (($key != 'lastRestore' && $key != 'lastImport') || (${owner}))`
        }, changeHistory: { '.read': manager, '.write': manager, '$entry': {
            '.write': `(${ledgerEditor}) && !data.exists() && newData.exists() && newData.child('id').val() == $entry && newData.child('target').val() == 'trans' && newData.child('user').val() == ((auth.token.email == null || auth.token.email == '') ? auth.uid : auth.token.email) && (newData.child('action').val() == '장부 수정' || newData.child('action').val() == '장부 입력')`
        } } }
    },
    matchData: {
        '.read': true, '.write': matchManager,
        ...require("./match-score-rules.cjs")(autoReader,rowPath(autoGrant)),
        clubData: {
            members: { '$index': { phone: { '.validate': internalId } } },
            attendanceData: { phones: { '$index': { '.validate': internalId } } }
        },
        rankingData: { tiers: { '$memberId': { '.validate': "$memberId.beginsWith('m')" } } }
    },
    matchPrivate: { '.read': matchManager, '.write': matchManager },
    auditReports: {
        '$year': {
            '.read': `$year.matches(/^[0-9]{4}$/) && ((${manager}) || (${auditor}))`,
            '$uid': {
                '.write': `$year.matches(/^[0-9]{4}$/) && (${self}) && (${auditor}) && newData.exists()`,
                '.validate': "newData.hasChildren(['checked','name','sig','signedAt','reportHash'])",
                checked: { '.validate': 'newData.val() == true' },
                name: { '.validate': "newData.isString() && newData.val() == root.child('accountAccess/roles').child(auth.uid).child('name').val()" },
                sig: { '.validate': "newData.isString() && newData.val().beginsWith('data:image/png;base64,') && newData.val().length > 30 && newData.val().length <= 200000" },
                signedAt: { '.validate': 'newData.isNumber() && newData.val() == now' },
                reportHash: { '.validate': "newData.isString() && newData.val().matches(/^[0-9a-f]{64}$/)" },
                '$other': { '.validate': false }
            }
        }
    },
    committeeStandingMembers: {
        '.read': manager,
        '.write': owner,
        '$member': {
            '.validate': "$member.matches(/^[A-Za-z0-9_-]{1,60}$/) && newData.val() == true"
        }
    },
    ...require('./committee-sign-rules.cjs')(manager, autoReader, autoGrant),
    auditCommittee: {
        '$year': {
            '$hash': {
                '.read': `$year.matches(/^[0-9]{4}$/) && $hash.matches(/^[0-9a-f]{64}$/) && (${manager})`,
                '$id': {
                    '.write': `$year.matches(/^[0-9]{4}$/) && $hash.matches(/^[0-9a-f]{64}$/) && (${manager}) && !data.exists() && newData.exists()`,
                    '.validate': "newData.hasChildren(['auditUid','auditSignedAt','date','yes','no','abstain','recordedBy','recordedAt','sheets']) && newData.child('yes').val() + newData.child('no').val() + newData.child('abstain').val() <= 999",
                    auditUid: { '.validate': "newData.isString() && newData.val().length > 0 && newData.val().length <= 128 && root.child('auditReports').child($year).child(newData.val()).child('reportHash').val() == $hash && root.child('auditReports').child($year).child(newData.val()).child('checked').val() == true" },
                    auditSignedAt: { '.validate': "newData.isNumber() && newData.val() == root.child('auditReports').child($year).child(newData.parent().child('auditUid').val()).child('signedAt').val()" },
                    date: { '.validate': "newData.isString() && newData.val().matches(/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/)" },
                    yes: { '.validate': "newData.isNumber() && newData.val() > 0 && newData.val() <= 999 && newData.val() % 1 == 0" },
                    no: { '.validate': "newData.isNumber() && newData.val() >= 0 && newData.val() <= 999 && newData.val() % 1 == 0" },
                    abstain: { '.validate': "newData.isNumber() && newData.val() >= 0 && newData.val() <= 999 && newData.val() % 1 == 0" },
                    memo: { '.validate': "newData.isString() && newData.val().length <= 500" },
                    recordedBy: { '.validate': "newData.val() == auth.uid" },
                    recordedAt: { '.validate': "newData.isNumber() && newData.val() == now" },
                    sheets: {
                        '.validate': "newData.hasChild('0')",
                        '$n': { '.validate': "$n.matches(/^[012]$/) && newData.isString() && newData.val().beginsWith('data:image/jpeg;base64,') && newData.val().length > 32 && newData.val().length <= 750000" }
                    },
                    '$other': { '.validate': false }
                }
            }
        }
    },
    memberVerifyRate: {
        '$key': {
            '.read': `${verifier} && $key.matches(/^[upt]_[A-Za-z0-9_-]{4,128}$/)`,
            '.write': `${verifier} && $key.matches(/^[upt]_[A-Za-z0-9_-]{4,128}$/) && newData.exists()`,
            '.validate': "newData.hasChildren(['since','n'])",
            since: {'.validate': "newData.isNumber() && newData.val() > 0 && newData.val() <= now + 30000"},
            n: {'.validate': "newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 1 && newData.val() <= 20"},
            '$other': {'.validate': false}
        }
    },
    accountAccess: {
        loginDirectory: {
            '.read': owner,
            '$uid': {
                '$method': {
                    '.write': `(${self}) && newData.exists() && root.child('accountAccess/roles').child($uid).child('role').val() != 'revoked'`,
                    '.validate': "newData.hasChildren(['at','email']) && (($method == 'google' && auth.token.firebase.sign_in_provider == 'google.com') || ($method == 'email' && auth.token.firebase.sign_in_provider == 'password') || (($method == 'kakao' || $method == 'naver') && auth.token.firebase.sign_in_provider == 'custom' && auth.token.modernProvider == $method))",
                    at: {'.validate': "newData.isNumber() && newData.val() > 0 && newData.val() <= now + 30000 && newData.val() == auth.token.auth_time * 1000 && (!data.exists() || newData.val() >= data.val())"},
                    email: {'.validate': "newData.isString() && newData.val().length <= 254 && newData.val() == (auth.token.email == null ? '' : auth.token.email)"},
                    '$other': {'.validate': false}
                }
            }
        },
        memberAutoRoles: {
            '.read': `(${owner}) && query.orderByKey && query.limitToFirst != null && query.limitToFirst <= 100`,
            '$uid': {
                '.read': `(${self}) || (${owner})`,
                '.write': `${verifier} && newData.exists() && $uid != 'modern_member_verify_service_v1' && root.child('accountAccess/roles').child($uid).child('role').val() != 'revoked'`,
                '.validate': `newData.hasChildren(['slot','id','name','phone','checkedAt']) && newData.child('slot').isString() && newData.child('slot').val().matches(/^[0-9]{1,12}$/) && ${bind(rowPath('newData'),'newData')} && ${active(rowPath('newData'))}`,
                slot: {'.validate': "newData.isString()"},
                id: {'.validate': "newData.isNumber() || (newData.isString() && newData.val().length <= 60)"},
                name: {'.validate': "newData.isString() && newData.val().length > 0 && newData.val().length <= 80"},
                phone: {'.validate': "newData.isString() && newData.val().length > 0 && newData.val().length <= 30"},
                checkedAt: {'.validate': "newData.isNumber() && newData.val() == now"},
                '$other': {'.validate': false}
            }
        },
        roles: {
            '.read': owner,
            '$uid': {
                '.read': self, '.write': owner,
                '.validate': "newData.hasChildren(['role','email','name','grantedAt','grantedBy'])",
                role: { '.validate': "newData.val() == 'treasurer' || newData.val() == 'director' || newData.val() == 'auditor' || newData.val() == 'viewer' || newData.val() == 'ledgerEditor' || newData.val() == 'revoked'" },
                email: { '.validate': 'newData.isString() && newData.val().length <= 254' },
                name: { '.validate': 'newData.isString() && newData.val().length > 0 && newData.val().length <= 80' },
                grantedAt: { '.validate': 'newData.isNumber() && newData.val() <= now' },
                grantedBy: { '.validate': 'newData.val() == auth.uid' },
                '$other': { '.validate': false }
            }
        },
        requests: {
            '.read': owner,
            '$uid': {
                '.read': self,
                '.write': `(${owner}) || ((${self}) && (!data.exists() || data.child('status').val() == 'pending' || data.child('status').val() == 'rejected' || data.child('status').val() == 'revoked') && newData.child('status').val() == 'pending' && newData.child('email').val() == (auth.token.email == null ? '' : auth.token.email) && !newData.hasChild('reviewedAt') && !newData.hasChild('reviewedBy'))`,
                '.validate': "newData.hasChildren(['uid','email','name','status','requestedAt']) && newData.child('uid').val() == $uid",
                uid: { '.validate': 'newData.val() == $uid' },
                email: { '.validate': 'newData.isString() && newData.val().length <= 254' },
                name: { '.validate': 'newData.isString() && newData.val().length > 0 && newData.val().length <= 80' },
                status: { '.validate': "newData.val() == 'pending' || newData.val() == 'approved' || newData.val() == 'rejected' || newData.val() == 'revoked'" },
                requestedRole: { '.validate': "newData.val() == 'treasurer' || newData.val() == 'director' || newData.val() == 'auditor' || newData.val() == 'viewer'" },
                requestedAt: { '.validate': 'newData.isNumber() && newData.val() > 0 && newData.val() <= now' },
                reviewedAt: { '.validate': `(${owner}) && newData.isNumber() && newData.val() <= now` },
                reviewedBy: { '.validate': `(${owner}) && newData.val() == auth.uid` },
                '$other': { '.validate': false }
            }
        }
    }
};
fs.writeFileSync(path.join(__dirname, '..', 'database.rules.json'), JSON.stringify({ rules }, null, 2) + '\n');
console.log('Generated role-based database.rules.json');
