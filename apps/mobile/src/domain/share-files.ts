import {ItemError} from './job-items';
import {mediaLimits,type MediaEntry} from './job-media';
export type ShareFile={bytes:Uint8Array;mime:'image/jpeg'|'video/mp4'|'image/png';name:'avance.jpg'|'avance.mp4'|'resumen.png'};
export function validateShareFile(file:ShareFile){
 const expected={'image/jpeg':'avance.jpg','video/mp4':'avance.mp4','image/png':'resumen.png'};
 if(!file||!(file.bytes instanceof Uint8Array)||expected[file.mime]!==file.name||file.bytes.length<(file.mime==='video/mp4'?12:8)||file.bytes.length>(file.mime==='video/mp4'?mediaLimits.videoBytes:mediaLimits.photoBytes))throw new ItemError('INVALID_FILE');
 if(file.mime==='image/png')checkedSummaryFile(file.bytes);
 else if(file.mime==='image/jpeg'?file.bytes[0]!==255||file.bytes[1]!==216||file.bytes[2]!==255:String.fromCharCode(...file.bytes.slice(4,8))!=='ftyp')throw new ItemError('INVALID_FILE');
}
export function checkedMediaFile(entry:MediaEntry,bytes:ArrayBuffer,mime:string,hash:string):ShareFile{
 const data=new Uint8Array(bytes);
 const signature=entry.kind==='photo'?data[0]===255&&data[1]===216&&data[2]===255:data.length>=12&&String.fromCharCode(...data.slice(4,8))==='ftyp';
 if(entry.state!=='ready'||mime.split(';')[0]!==entry.mime||data.byteLength!==entry.size_bytes||hash!==entry.content_hash||!signature||data.byteLength>(entry.kind==='photo'?mediaLimits.photoBytes:mediaLimits.videoBytes))throw new ItemError('INVALID_FILE');
 const file:ShareFile={bytes:data,mime:entry.mime,name:entry.kind==='photo'?'avance.jpg':'avance.mp4'};
 validateShareFile(file);return file;
}
export function summaryPages(text:string,columns=32,rows=32):string[][]{
 if(!text.trim()||text.length>400000||!Number.isInteger(columns)||columns<16||columns>64||!Number.isInteger(rows)||rows<16||rows>64)throw new ItemError('VALIDATION_ERROR');
 const lines:string[]=[];
 for(const paragraph of text.replace(/\r\n?/g,'\n').split('\n')){
  const chars=Array.from(paragraph);if(!chars.length){lines.push('');continue;}
  while(chars.length){let n=Math.min(columns,chars.length);if(chars.length>columns){const space=chars.slice(0,columns+1).lastIndexOf(' ');if(space>columns/2)n=space+1;}lines.push(chars.splice(0,n).join('').trimEnd());}
 }
 const pages:string[][]=[];for(let start=0;start<lines.length;start+=rows)pages.push(lines.slice(start,start+rows));return pages;
}
export function checkedSummaryFile(bytes:Uint8Array):ShareFile{
 if(bytes.length<8||bytes.length>5*1024*1024||[137,80,78,71,13,10,26,10].some((v,i)=>bytes[i]!==v))throw new ItemError('INVALID_FILE');return{bytes,mime:'image/png',name:'resumen.png'};
}
