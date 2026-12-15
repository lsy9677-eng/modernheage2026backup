const key='modern:committee-return:v1';
const routePattern={motion:/^[a-f0-9]{32}$/,invite:/^[a-f0-9]{48}$/};
export function committeeRoute(kind,id){
 return Object.hasOwn(routePattern,kind)&&routePattern[kind].test(id??'')?'/committee-sign#'+new URLSearchParams({[kind]:id}):'';
}
export function rememberCommitteeReturn(storage,kind,id,now=Date.now()){
 const path=committeeRoute(kind,id);
 if(!path)return false;
 try{storage.setItem(key,JSON.stringify({kind,id,until:now+20*60*1000}));return true;}
 catch{return false;}
}
export function popCommitteeReturn(storage,now=Date.now()){
 try{
  const data=JSON.parse(storage.getItem(key));
  storage.removeItem(key);
  return data?.until>now ? committeeRoute(data.kind,data.id):'';
 }catch{return '';}
}
