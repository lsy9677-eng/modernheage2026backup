import {closedAt, publicAuditMotion} from './audit-electronic-export.mjs';

export const NOTICE_ROOT = 'clubData/settings/committeeNotices';
const motionId = id => typeof id==='string' && /^[0-9a-f]{32}$/.test(id);
const validTime = x => Number.isSafeInteger(x) && x > 0 && x < 4102444800000;
const clean = (s,n) => typeof s==='string' ? s.trim().slice(0,n) : '';
const yearText = s => /^20\d{2}$/.test(String(s ?? '')) ? String(s) : '';
const count = x => Number.isInteger(x) && x>=0 && x<=50;
const allowedModes = new Set(['vote','sign']);

export function disclosureFor(id, motion, replies, now=Date.now()) {
 const year = yearText(motion?.auditYear);
 const totals = motionId(id) ? publicAuditMotion(id,{[id]:motion},replies,year,now) : null;
 if(!totals || !clean(totals.title,100) || !validTime(motion.expiresAt)) return null;
 const agreed = [];
 const options = motion.mode==='vote' ? ['yes','no','abstain'] : ['signed'];
 for(const [key,p] of Object.entries(motion.people||{})){
  const v=replies?.[key];
  if(v?.share!==true || !options.includes(v.choice) || !validTime(v.at) || v.at>closedAt(motion,now)) continue;
  const name=clean(p?.name,60), role=clean(p?.role,40);
  if(name && role && name===v.name && role===v.role) agreed.push({name,role,at:v.at});
 }
 agreed.sort((a,b)=>a.at-b.at||a.name.localeCompare(b.name,'ko'));
 return readDisclosure({
  ...totals, title:clean(totals.title,100), year, description:clean(motion.body,4000),
  deadline:motion.expiresAt, agreed
 });
}

export function readDisclosure(input) {
 if(!input||!allowedModes.has(input.mode) || !validTime(input.at) || !validTime(input.deadline) ||
    input.at>input.deadline || !clean(input.title,100)) return null;
 const {mode,at,deadline,invited,total,yes,no,abstain,signed}=input;
 if(![invited,total,yes,no,abstain,signed].every(count) || total<1 || total>invited ||
    (mode==='vote' ? yes+no+abstain!==total || signed!==0 : signed!==total || yes+no+abstain!==0)) return null;
 const agreed=Array.isArray(input.agreed)?input.agreed.slice(0,total).flatMap(r=>{
  const name=clean(r?.name,60),role=clean(r?.role,40);
  return name&&role&&validTime(r.at)&&r.at<=at?[{name,role,at:r.at}]:[];
 }):[];
 return {title:clean(input.title,100),description:clean(input.description,4000),year:yearText(input.year),
  mode,at,deadline,invited,total,yes,no,abstain,signed,agreed};
}

export function memberDisclosures(records) {
 return Object.entries(records||{}).flatMap(([key,value])=>{
  const item=motionId(key)?readDisclosure(value):null;
  return item?[[key,item]]:[];
 }).sort((a,b)=>b[1].at-a[1].at||a[0].localeCompare(b[0]));
}

// Member notices have a separate lifecycle. Ledger saves and restores never rewrite
// the reserved subtree (including old user backups that happen to contain it).
export function preserveNoticeSettings(patch, root, input, keys=null) {
 const reserved=new Set(['adminPwd','committeeNotices','__proto__','prototype','constructor']);
 for (const [key,value] of Object.entries(input||{})) {
  if(!reserved.has(key) && /^[A-Za-z0-9_]{1,80}$/.test(key) && (!keys||keys.includes(key))) patch[root+'/'+key]=value;
 }
 return patch;
}
