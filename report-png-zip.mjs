const crcTable=Uint32Array.from({length:256},(_,value)=>{
 let c=value;
 for(let bit=0;bit<8;bit++)c=c&1?0xedb88320^(c>>>1):c>>>1;
 return c>>>0;
});
function crc32(bytes){
 let c=0xffffffff;
 for(const byte of bytes)c=crcTable[(c^byte)&255]^(c>>>8);
 return (c^0xffffffff)>>>0;
}
// PNGs are compressed already. ZIP's store method avoids another codec and
// provides one download instead of multiple popups blocked by some browsers.
export function reportPngZip(files){
 if(!files.length||files.length>32)throw new Error('저장할 이미지가 없습니다.');
 const enc=new TextEncoder(), local=[], central=[];
 let offset=0, centralSize=0;
 for(const item of files){
  if(!/^[\p{L}\p{N}_ .-]+\.png$/u.test(item.name)||!(item.bytes instanceof Uint8Array)||item.bytes.length<8)
   throw new Error('이미지 파일을 확인해 주세요.');
  const name=enc.encode(item.name), n=item.bytes.length, crc=crc32(item.bytes);
  const a=new Uint8Array(30+name.length), av=new DataView(a.buffer);
  av.setUint32(0,0x04034b50,true);av.setUint16(4,20,true);av.setUint16(6,0x800,true);av.setUint16(12,33,true);
  av.setUint32(14,crc,true);av.setUint32(18,n,true);av.setUint32(22,n,true);av.setUint16(26,name.length,true);
  a.set(name,30);local.push(a,item.bytes);
  const b=new Uint8Array(46+name.length), bv=new DataView(b.buffer);
  bv.setUint32(0,0x02014b50,true);bv.setUint16(4,20,true);bv.setUint16(6,20,true);bv.setUint16(8,0x800,true);bv.setUint16(14,33,true);
  bv.setUint32(16,crc,true);bv.setUint32(20,n,true);bv.setUint32(24,n,true);bv.setUint16(28,name.length,true);bv.setUint32(42,offset,true);
  b.set(name,46);central.push(b);centralSize+=b.length;offset+=a.length+n;
 }
 const end=new Uint8Array(22), ev=new DataView(end.buffer);
 ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
 ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);
 return new Blob([...local,...central,end],{type:'application/zip'});
}
