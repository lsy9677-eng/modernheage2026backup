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
export function drawAuditReportImage({paper, appendix, canvas=paper.ownerDocument.createElement('canvas')}){
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw new Error('이미지 도구를 준비하지 못했습니다.');
 let y=42;
 const ops=[];
 const background=(x,y,w,h,color)=>ops.push(()=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);});
 function line(value,{size=16,bold=false,align='left',fill=INK,gap=8}={}){
  if(!value)return;
  setFont(ctx,size,bold);
  const lines=wrap(ctx,value,INNER), step=Math.ceil(size*1.45), base=y;
  ops.push(()=>{
   setFont(ctx,size,bold);ctx.textAlign=align;ctx.textBaseline='top';ctx.fillStyle=fill;
   lines.forEach((l,i)=>ctx.fillText(l,align==='center'?W/2:align==='right'?W-LEFT:LEFT,base+i*step));
  });
  y+=lines.length*step+gap;
 }
 function title(title,subtitle){
  line(title,{size:33,bold:true,align:'center',gap:4});
  line(subtitle,{size:16,align:'center',fill:'#44536a',gap:15});
  background(LEFT,y,INNER,2,LINE);y+=21;
 }
 function table(el){
  const rows=[...el.rows], cols=Math.max(1,...rows.map(r=>[...r.cells].reduce((n,c)=>n+c.colSpan,0)));
  const widths=cols===5?[.12,.22,.22,.22,.22]:cols===4?[.25,.25,.25,.25]:cols===3?[.29,.35,.36]:cols===2?[.66,.34]:[1];
  if(el.caption)line(text(el.caption),{size:17,bold:true,gap:5});
  const start=y;
  for(const row of rows){
   let col=0,left=LEFT;
   const head=row.parentElement.tagName==='THEAD', summary=row.classList.contains('audit-category-total')||!!row.querySelector('#auditTotalBal');
   const cells=[...row.cells].map(c=>{
    const width=INNER*widths.slice(col,col+c.colSpan).reduce((sum,v)=>sum+v,0);
    col+=c.colSpan;
    const size=15, bold=head||summary||c.classList.contains('money'), money=c.classList.contains('money');
    setFont(ctx,size,bold);
    const value=text(c), color=c.style.color==='red'?'#b91c32':c.style.color==='blue'?'#1758b0':INK;
    const cell={left,width,bold,money,size,lines:wrap(ctx,value,width-16),color};left+=width;return cell;
   });
   const top=y, step=21, height=Math.max(32,...cells.map(c=>c.lines.length*step+10));
   background(LEFT,top,INNER,height,head?'#edf1f5':summary?'#eaf3fd':'#fff');
   background(LEFT,top,INNER,1,LINE);
   for(const c of cells){
    background(c.left,top,1,height,LINE);
    ops.push(()=>{
     setFont(ctx,c.size,c.bold);ctx.fillStyle=c.color;ctx.textBaseline='middle';ctx.textAlign=c.money?'right':'center';
     const ty=top+(height-(c.lines.length-1)*step)/2;
     c.lines.forEach((l,i)=>ctx.fillText(l,c.money?c.left+c.width-9:c.left+c.width/2,ty+i*step));
    });
   }
   y+=height;
  }
  if(rows.length){background(LEFT+INNER,start,1,y-start,LINE);background(LEFT,y,INNER+1,1,LINE);}
  y+=16;
 }
 const q=(id)=>paper.querySelector('#'+id);
 title(text(q('auditTitle')),text(paper.querySelector('.a4-subtitle')));
 for(const section of paper.querySelectorAll('.audit-section')){
  line(text(section.querySelector('.audit-h3')),{size:21,bold:true});
  const grid=section.querySelector('table');if(grid)table(grid);
 }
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
 const H=y+42, scale=Math.min(2480/W,8190/H,Math.sqrt(13_000_000/(W*H)));
 canvas.width=Math.floor(W*scale);canvas.height=Math.floor(H*scale);
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.scale(scale,scale);
 for(const draw of ops)draw();
 return canvas;
}
export async function saveAuditReportPng({paper,appendix,filename,isCurrent=()=>true}){
 const doc=paper.ownerDocument;
 if(doc.fonts)await Promise.race([doc.fonts.ready,new Promise(r=>setTimeout(r,1500))]);
 if(!isCurrent())return false;
 const canvas=drawAuditReportImage({paper,appendix});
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
