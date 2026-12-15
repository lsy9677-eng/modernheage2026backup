module.exports = (manager, autoReader, autoGrant) => {
  const val = x => ({'.validate':x});
  const required = (...keys) => 'newData.hasChildren('+JSON.stringify(keys)+')';
  const max = n => val(`newData.isString() && newData.val().length > 0 && newData.val().length <= ${n}`);
  const id = '$id.matches(/^[0-9a-f]{32}$/)', token = '$token.matches(/^[0-9a-f]{48}$/)';
  const admin = '('+manager+')', create = admin+' && !data.exists() && newData.exists()';
  const expiry=val('newData.isNumber() && newData.val() > now && newData.val() <= now + 1209600000');
  const mode=val("newData.val() == 'vote' || newData.val() == 'sign'");
  const m = "root.child('committeeMotions').child($id)";
  const l = "root.child('committeeLinks').child($token)";
  const lm = "root.child('committeeMotions').child(data.child('motionId').val())";
  const recipientName=`${autoGrant}.child('name').val()`;
  const recipientId=`(${autoGrant}.child('id').val() + '')`;
  const audience=motion=>`root.child('committeeAudience').child(${motion}).child(${recipientId}).val()`;
  const matching=(motion,link)=>`(${autoReader}) && ${audience(motion)} == $token && ${link}.child('name').val() == ${recipientName}`;
  const nextRoot='newData.parent().parent()';
  const purging=(motion)=>`${admin} && !newData.exists() && root.child('committeeMotions').child(${motion}).exists() && !${nextRoot}.child('committeeMotions').child(${motion}).exists()`;
  const same = (a,b,fields) => fields.map(f=>`${a}.child('${f}').val() == ${b}.child('${f}').val()`).join(' && ');
  return {
    committeeMotions:{
      '.read':admin,
      '$id':{
        '.write':`${id} && ((${create}) || (${admin} && data.exists() && !newData.exists() && !${nextRoot}.child('committeeResponses').child($id).exists() && !${nextRoot}.child('committeeAudience').child($id).exists()))`,
        ...val(required('title','body','mode','expiresAt','people','createdAt','createdBy')),
        title:max(100),body:max(4000),mode,expiresAt:expiry,
        auditYear:val("newData.isString() && newData.val().matches(/^20[0-9]{2}$/)"),
        createdAt:val('newData.val() == now'),createdBy:val('newData.val() == auth.uid'),
        closedAt:{'.write':id+' && '+admin+' && !data.exists() && newData.exists() && data.parent().exists()',...val('newData.val() == now')},
        archivedAt:{'.write':id+' && '+admin+' && !data.exists() && newData.exists() && data.parent().exists()',...val("newData.val() == now && newData.parent().child('closedAt').exists()")},
        people:{'$token':{...val(token+' && '+required('name','role')),name:max(60),role:max(40),'$other':val(false)}},'$other':val(false)
      }
    },
    committeeAudience:{
      '$id':{
        '.read':id+' && '+admin,
        '.write':`${id} && (${purging('$id')})`,
        '$member':{
          '.read':`${id} && (${autoReader}) && $member == ${recipientId}`,
          '.write':`${id} && $member.matches(/^[A-Za-z0-9_-]{1,60}$/) && ${create}`,
          ...val("newData.isString() && newData.val().matches(/^[0-9a-f]{48}$/)")
        }
      }
    },
    committeeLinks:{
      '$token':{
        '.read':`${token} && (${admin} || (${matching("data.child('motionId').val()", 'data')} && data.exists() && ${lm}.exists() && !${lm}.child('closedAt').exists() && data.child('expiresAt').val() > now && !root.child('committeeResponses').child(data.child('motionId').val()).child($token).exists()))`,
        '.write':`${token} && ((${create}) || (data.exists() && ${purging("data.child('motionId').val()")}))`,
        ...val(required('motionId','title','body','mode','expiresAt','name','role')),
        motionId:val("newData.isString() && newData.val().matches(/^[0-9a-f]{32}$/)"),title:max(100),body:max(4000),mode,expiresAt:expiry,
        name:max(60),role:max(40),'$other':val(false)
      }
    },
    committeeResponses:{
      '$id':{
        '.read':id+' && '+admin,
        '.write':`${id} && (${purging('$id')})`,
        '$token':{
          '.read':`${id} && ${token} && ${matching('$id',l)}`,
          '.write':`${id} && ${token} && ${matching('$id',l)} && !data.exists() && newData.exists() && ${l}.child('motionId').val() == $id && ${m}.exists() && !${m}.child('closedAt').exists() && ${m}.child('expiresAt').val() > now && ${l}.child('expiresAt').val() > now && ${m}.child('people').child($token).exists() && ${same(l,m,['title','body','mode','expiresAt'])}`,
          ...val(required('name','role','choice','share','at')),
          name:val(`newData.val() == ${m}.child('people').child($token).child('name').val()`),
          role:val(`newData.val() == ${m}.child('people').child($token).child('role').val()`),
          choice:val(`(${m}.child('mode').val() == 'sign' && newData.val() == 'signed') || (${m}.child('mode').val() == 'vote' && (newData.val() == 'yes' || newData.val() == 'no' || newData.val() == 'abstain'))`),
          memo:val('newData.isString() && newData.val().length <= 500'),share:val('newData.isBoolean()'),at:val('newData.val() == now'),'$other':val(false)
        }
      }
    }
  };
};
