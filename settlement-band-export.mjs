import {drawAuditReportImage,prepareOriginalReportCharts} from './audit-image-export.mjs?v=20261218_chart_original';
import {reportPngZip} from './report-png-zip.mjs?v=20261218';

export function bandSettlementPages(paper){
 const sections=[...paper.querySelectorAll('.audit-section')];
 const months=sections.filter(s=>s.querySelector('.report-month-table'));
 const summary=sections.filter(s=>!months.includes(s));
 const pages=[{sections:summary,label:'결산 요약·차트',suffix:'요약'}];
 for(let i=0;i<months.length;i+=2){
  const group=months.slice(i,i+2), first=group[0].dataset.reportMonth,last=group.at(-1).dataset.reportMonth;
  if(!/^(0[1-9]|1[0-2])$/.test(first)||!/^(0[1-9]|1[0-2])$/.test(last))
   throw new Error('월별 내역을 확인할 수 없어요. 보고서를 다시 열어 주세요.');
  pages.push({sections:group,label:first===last?`${first}월 상세`:`${first}월·${last}월 상세`,suffix:first===last?`${first}월`:`${first}월-${last}월`});
 }
 return pages;
}
export async function saveSettlementBandZip({paper,filename,stem,isCurrent=()=>true,onProgress=()=>{}}){
 const doc=paper.ownerDocument;
 if(doc.fonts)await Promise.race([doc.fonts.ready,new Promise(r=>setTimeout(r,1500))]);
 if(!isCurrent())return false;
 const chartImages=await prepareOriginalReportCharts(paper,isCurrent);
 if(!isCurrent())return false;
 const pages=bandSettlementPages(paper), files=[];
 for(const [i,page] of pages.entries()){
  if(!isCurrent())return false;
  onProgress(i+1,pages.length);
  const canvas=drawAuditReportImage({paper,settlement:true,chartImages,bandPage:{...page,index:i+1,count:pages.length}});
  try{
   const png=await new Promise(r=>canvas.toBlob(r,'image/png'));
   if(!png?.size)throw new Error('이미지를 만들지 못했습니다.');
   files.push({name:`${String(i+1).padStart(2,'0')}_${stem}_${page.suffix}.png`,bytes:new Uint8Array(await png.arrayBuffer())});
  }finally{canvas.width=canvas.height=1;}
 }
 if(!isCurrent())return false;
 const url=URL.createObjectURL(reportPngZip(files)),link=doc.createElement('a');
 link.href=url;link.download=filename;doc.body.append(link);
 try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30_000);}
 return true;
}
