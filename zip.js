/* Minimal ZIP32, stored entries with CRC32. No third-party runtime. */
(function(root){
 "use strict";const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
 function crc32(data){let c=0xffffffff;for(const x of data)c=table[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0}
 function zip(entries){
  if(!Array.isArray(entries)||entries.length>50)throw Error("Too many ZIP entries.");const local=[],central=[],seen=new Set(),enc=new TextEncoder();let off=0,cd=0;
  for(const e of entries){
   if(typeof e.name!=="string"||e.name.startsWith("/")||e.name.includes("..")||!/^[-A-Za-z0-9_./]+$/.test(e.name)||seen.has(e.name)||typeof e.text!=="string")throw Error("Invalid ZIP entry.");
   seen.add(e.name);const name=enc.encode(e.name),data=enc.encode(e.text),crc=crc32(data);if(off+data.length>1024*1024)throw Error("Export too large.");
   const l=new Uint8Array(30),lv=new DataView(l.buffer),c=new Uint8Array(46),cv=new DataView(c.buffer);
   lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(12,33,true);lv.setUint32(14,crc,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,name.length,true);
   cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(14,33,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint32(42,off,true);
   local.push(l,name,data);central.push(c,name);off+=l.length+name.length+data.length;cd+=c.length+name.length;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,cd,true);v.setUint32(16,off,true);return new Blob([...local,...central,end],{type:"application/zip"})
 }
 root.AidenDevZip={zip,crc32};if(typeof module!=="undefined")module.exports=root.AidenDevZip;
})(globalThis);
