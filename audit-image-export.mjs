// Render report data directly. A screenshot of a fixed/scrolled overlay can be
// blank and long high-DPI DOM captures may hit browser canvas limits.
const W=900, LEFT=46, INNER=W-2*LEFT;
const FONT='Pretendard Variable, Malgun Gothic, Noto Sans CJK KR, Apple SD Gothic Neo, sans-serif';
const INK='#172232', LINE='#4b5563';
const text=el=>(el?.textContent||'').trim();
const setFont=(ctx,size,bold)=>{ctx.font=`${bold?700:400} ${size}px ${FONT}`;};
function wrap(ctx,value,max) {
 return String(value).split('\n').flatMap(line=>{
  let current='', out=[];
  for(const ch of line){
   if(current&&ctx.measureText(current+ch).width>max){out.push(current.trimEnd());current=ch.trimStart();}
   else current+=ch;
  }
  return [...out,current];
 });
}
// Reuse the rendered chart artwork. Scaling the SVG viewport (not its viewBox)
// retains the existing paths, percentage labels, slice depth, and colors.
export async function prepareOriginalReportCharts(paper,isCurrent=()=>true) {
 const doc=paper.ownerDocument, win=doc.defaultView;
 const targets=Array.from(paper.querySelectorAll('.report-chart-card')).flatMap(card=>{
  if(!card.querySelector('.report-legend-table')) return [];
  const area=card.querySelector('.report-pie-chart');
  return area?[area]:[];
 });
 const getSvg=area=>area.querySelector('svg');
 const getPng=area=>{
  const uri=area.dataset.chartUri;
  return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(uri||'')?uri:'';
 };
 for(let i=0;i<32 && targets.some(area=>!getSvg(area)&&!getPng(area));i++){
  if(!isCurrent())return new Map();
  await new Promise(r=>setTimeout(r,100));
 }
 if(!isCurrent())return new Map();
 const decode=async uri=>{
  const img=new win.Image();
  img.src=uri;
  await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw new Error('Invalid chart');
  return img;
 };
 const entries=await Promise.all(targets.map(async area=>{
  const svg=getSvg(area);
  if(svg)try {
   const copy=svg.cloneNode(true), rect=svg.getBoundingClientRect();
   const w=Number(svg.getAttribute('width'))||rect.width,h=Number(svg.getAttribute('height'))||rect.height;
   if(!(w>0&&h>0))throw new Error('Invalid chart size');
   if(!copy.hasAttribute('viewBox')) copy.setAttribute('viewBox',`0 0 ${w} ${h}`);
   copy.setAttribute('width',String(Math.ceil(w*3)));
   copy.setAttribute('height',String(Math.ceil(h*3)));
   copy.style.removeProperty('width');copy.style.removeProperty('height');
   const raw=new win.XMLSerializer().serializeToString(copy);
   return [area.id,await decode('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(raw))];
  }catch{}
  const png=getPng(area);
  if(png)try{return [area.id,await decode(png)];}catch{}
  throw new Error('원본 그래프가 아직 준비되지 않았어요. 수입·지출 그래프가 화면에 보이면 다시 저장해 주세요.');
 }));
 return new Map(entries);
}
export function drawAuditReportImage({paper, appendix, settlement=false, bandPage=null, chartImages=new Map(), canvas=paper.ownerDocument.createElement('canvas')}){
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw new Error('이미지 도구를 준비하지 못했습니다.');
 let y=42;
 const ops=[];
 const background=(x,y,w,h,color)=>ops.push(()=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);});
 function line(value,{size=16,bold=false,align='left',fill=INK,gap=8,startX=LEFT,available=INNER}={}){
  if(!value)return;
  setFont(ctx,size,bold);
  const lines=wrap(ctx,value,available), step=Math.ceil(size*1.45), base=y;
  ops.push(()=>{
   setFont(ctx,size,bold);ctx.textAlign=align;ctx.textBaseline='top';ctx.fillStyle=fill;
   lines.forEach((l,i)=>ctx.fillText(l,align==='center'?startX+available/2:align==='right'?startX+available:startX,base+i*step));
  });
  y+=lines.length*step+gap;
 }
 function title(title,subtitle){
  line(title,{size:33,bold:true,align:'center',gap:4});
  line(subtitle,{size:16,align:'center',fill:'#44536a',gap:15});
  background(LEFT,y,INNER,2,LINE);y+=21;
 }
 function table(el,{startX=LEFT,available=INNER,legend=false}={}){
  const rows=[...el.rows], cols=Math.max(1,...rows.map(r=>[...r.cells].reduce((n,c)=>n+c.colSpan,0)));
  const widths=legend?[.52,.30,.18]:settlement&&el.classList.contains('report-month-table')?[.42,.30,.28]:cols===5?[.12,.22,.22,.22,.22]:cols===4?[.25,.25,.25,.25]:cols===3?[.29,.35,.36]:cols===2?[.66,.34]:[1];
  if(el.caption)line(text(el.caption),{size:17,bold:true,gap:5});
  const start=y;
  for(const row of rows){
   let col=0,left=startX;
   const head=row.parentElement.tagName==='THEAD', summary=row.parentElement.tagName==='TFOOT'||row.classList.contains('audit-category-total')||!!row.querySelector('#auditTotalBal');
   const cells=[...row.cells].map(c=>{
    const first=col;
    const width=available*widths.slice(col,col+c.colSpan).reduce((sum,v)=>sum+v,0);
    col+=c.colSpan;
    const size=legend?14:15;
    const bold=head||summary||legend||c.classList.contains('money');
    const money=(legend&&first>0)||c.classList.contains('money');
    const pct=c.classList.contains('ratio-cell')?Number(text(c).replace(/[%\s]/g,'')):NaN;
    const ratio=Number.isFinite(pct)&&pct>0?Math.min(pct,100):0;
    const leftAlign=legend&&first===0;
    setFont(ctx,size,bold);
    const value=text(c), color=legend&&c.style.color?c.style.color:
      c.style.color==='red'?'#b91c32':c.style.color==='blue'?'#1758b0':INK;
    const cell={left,width,bold,money,size,lines:wrap(ctx,value,width-16),color,ratio,leftAlign};left+=width;return cell;
   });
   const top=y, step=settlement?18:21, height=Math.max(settlement?26:32,...cells.map(c=>c.lines.length*step+(settlement?7:10)));
   background(startX,top,available,height,head?'#edf1f5':summary?'#eaf3fd':'#fff');
   background(startX,top,available,1,LINE);
   for(const c of cells){
    background(c.left,top,1,height,LINE);
    if(c.ratio)background(c.left+9,top+height/2-3,(c.width-65)*c.ratio/100,6,'#a4b7d0');
    ops.push(()=>{
     setFont(ctx,c.size,c.bold);ctx.fillStyle=c.color;ctx.textBaseline='middle';ctx.textAlign=(c.money||c.ratio)?'right':c.leftAlign?'left':'center';
     const ty=top+(height-(c.lines.length-1)*step)/2;
     c.lines.forEach((l,i)=>ctx.fillText(l,(c.money||c.ratio)?c.left+c.width-9:c.leftAlign?c.left+8:c.left+c.width/2,ty+i*step));
    });
   }
   y+=height;
  }
  if(rows.length){background(startX+available,start,1,y-start,LINE);background(startX,y,available+1,1,LINE);}
  y+=16;
 }
 function charts(cards){
  const top=y, span=(INNER-14)/2;
  let bottom=y;
  for(const [i,card] of cards.entries()){
   const x=LEFT+i*(span+14), cx=x+span/2;
   const headingEl=card.querySelector('h4'), heading=text(headingEl);
   const headingInk=headingEl?paper.ownerDocument.defaultView.getComputedStyle(headingEl).color:INK;
   const legend=card.querySelector('table'), area=card.querySelector('.report-pie-chart'), chart=chartImages.get(area?.id);
   const chartW=span-16, chartH=236;
   ops.push(()=>{
    setFont(ctx,18,true);ctx.textBaseline='top';ctx.textAlign='center';ctx.fillStyle=headingInk;
    ctx.fillText(heading,cx,top);
    if(!chart){setFont(ctx,15,false);ctx.fillStyle=INK;ctx.fillText('내역 없음',cx,top+95);return;}
    const factor=Math.min(chartW/chart.naturalWidth,chartH/chart.naturalHeight);
    const w=chart.naturalWidth*factor,h=chart.naturalHeight*factor;
    ctx.drawImage(chart,cx-w/2,top+25+(chartH-h)/2,w,h);
    setFont(ctx,14,false);ctx.fillStyle='#5b616a';
    ctx.fillText('항목 · 금액 · 비중',cx,top+25+chartH+4);
   });
   y=top+25+chartH+26;
   if(legend)table(legend,{startX:x,available:span,legend:true});
   bottom=Math.max(bottom,y);
  }
  y=bottom;
 }
 const q=(id)=>paper.querySelector('#'+id);
 const reportSubtitle=text(paper.querySelector('.a4-subtitle'));
 title(text(settlement?paper.querySelector('.a4-title'):q('auditTitle')),bandPage?
  `${bandPage.label}  ·  ${bandPage.index}/${bandPage.count}`:reportSubtitle);
 if(bandPage)line(reportSubtitle,{align:'right',size:14,fill:'#44536a',gap:12});
 const sections=bandPage?.sections || [...paper.querySelectorAll('.audit-section')];
 const months=settlement?sections.filter(s=>s.querySelector('.report-month-table')):[];
 function drawSection(section,{startX=LEFT,available=INNER}={}){
  line(text(section.querySelector('.audit-h3')),{size:21,bold:true,startX,available});
  const cards=[...section.querySelectorAll('.report-chart-card')];
  if(settlement&&cards.length)charts(cards);
  else {const grid=section.querySelector('table');if(grid)table(grid,{startX,available});}
 }
 for(const section of sections)if(!months.includes(section))drawSection(section);
 if(bandPage)months.forEach(section=>drawSection(section));
 else if(months.length===1)drawSection(months[0]);
 // Pair months rather than shrinking one extremely tall annual image.
 if(!bandPage&&months.length>1){
  const space=18, span=(INNER-space)/2;
  for(let i=0;i<months.length;i+=2){
   const top=y;
   drawSection(months[i],{available:span});
   if(months[i+1]){
    const leftBottom=y;y=top;
    drawSection(months[i+1],{startX:LEFT+span+space,available:span});
    y=Math.max(leftBottom,y);
   }
  }
 }
 if(settlement&&!months.length&&(!bandPage||bandPage.count===1))line('조회 조건에 해당하는 상세 내역이 없습니다.');
 if(!settlement){
 y+=8;
 line(text(paper.querySelector('.signature-area > p')),{align:'right'});
 if(q('auditCheckReceipt')?.checked)line('증빙서류 일치 확인',{align:'right'});
 line(text(q('auditApprovalStatus')),{align:'right'});
 line(text(q('auditDateLine')),{align:'right'});
 const pad=q('sigCanvas'),name=q('auditNameInput')?.value||'';
 if(pad?.dataset.storedSignature==='true'){
  line(`감사: ${name}`,{align:'right',bold:true,size:18});
  const top=y, h=80;
  ops.push(()=>ctx.drawImage(pad,W-LEFT-160,top,160,h));
  y+=h+8;
 }
 if(appendix&&!appendix.hidden){
  y+=24;
  background(LEFT,y,INNER,2,LINE);y+=24;
  title(text(appendix.querySelector('.a4-title')),text(appendix.querySelector('.a4-subtitle')));
  const summary=appendix.querySelector('#committeeSummaryText');
  if(summary&&!summary.hidden)line(text(summary));
  const result=appendix.querySelector('#auditElectronicResult');
  if(result&&!result.hidden){
   line(text(result.querySelector('#auditElectronicTitle')),{size:22,bold:true});
   const rendered=result.querySelector('.committee-result-detail');
   for(const item of rendered?.children||[]){
    if(item.tagName==='TABLE')table(item);
    else line(text(item),{bold:item.tagName==='H4'});
   }
  }
 }
 }
 const H=y+42, scale=Math.min((bandPage?1800:2480)/W,(bandPage?2800:8190)/H,Math.sqrt(13_000_000/(W*H)));
 canvas.width=Math.floor(W*scale);canvas.height=Math.floor(H*scale);
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.scale(scale,scale);
 for(const draw of ops)draw();
 return canvas;
}
export async function saveAuditReportPng({paper,appendix,settlement=false,filename,isCurrent=()=>true}){
 const doc=paper.ownerDocument;
 if(doc.fonts)await Promise.race([doc.fonts.ready,new Promise(r=>setTimeout(r,1500))]);
 if(!isCurrent())return false;
 const chartImages=settlement?await prepareOriginalReportCharts(paper,isCurrent):undefined;
 if(!isCurrent())return false;
 const canvas=drawAuditReportImage({paper,appendix,settlement,chartImages});
 try{
  const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
  if(!blob||!blob.size)throw new Error('PNG 파일을 만들지 못했습니다.');
  if(!isCurrent())return false;
  const url=URL.createObjectURL(blob), link=doc.createElement('a');
  link.href=url;link.download=filename;doc.body.append(link);
  try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30_000);}
  return true;
 }finally{canvas.width=canvas.height=1;}
}
