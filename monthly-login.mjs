const marker='modern:monthly-login-return';
const expires=20*60*1000;
export const MONTHLY_PATH='/match/';
export function rememberMonthlyReturn(storage,now=Date.now()){
 try{storage.setItem(marker,String(now+expires));return true;}catch{return false;}
}
export function popMonthlyReturn(storage,now=Date.now()){
 try{
  const until=Number(storage.getItem(marker));storage.removeItem(marker);
  return until>now&&until<=now+expires?MONTHLY_PATH:'';
 }catch{return '';}
}
export function monthlyAccountLabel(role,signedIn,revoked=false){
 if(!signedIn)return '미로그인 · 공개 결과';
 if(revoked)return '권한 차단 · 공개 결과';
 if(role==='owner')return '관리자 · 대회 편집';
 if(role==='director')return '경기이사 · 대회 편집';
 return '로그인됨 · 열람 전용';
}
