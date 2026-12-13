import {PDFDocument,StandardFonts,rgb,type PDFFont} from 'pdf-lib';
import {ItemError,itemUuid} from '../domain/job-items';
import type {CustomerDocument} from './job-documents';
export type PdfFile={name:'recepcion.pdf'|'presupuesto.pdf'|'entrega.pdf'|'reporte.pdf';mime:'application/pdf';bytes:Uint8Array};
export type DocumentScope={actorId:string;businessId:string;jobId:string};
export function wrapPdfLines(text:string,font:Pick<PDFFont,'widthOfTextAtSize'>,size:number,available:number):string[]{
 if(!text)return [''];const lines:string[]=[];let line='';
 for(const char of Array.from(text)){
  if(font.widthOfTextAtSize(line+char,size)>available&&line){
   const boundary=line.lastIndexOf(' ');
   if(boundary>0){lines.push(line.slice(0,boundary).trimEnd());line=line.slice(boundary+1);}
   else{lines.push(line.trimEnd());line='';}
   // A long identifier still wraps by character; ordinary words stay together.
   if(font.widthOfTextAtSize(line+char,size)>available&&line){lines.push(line.trimEnd());line='';}
  }
  if(char!==' '||line)line+=char;
 }
 lines.push(line);return lines;
}
export function validatePdf(scope:DocumentScope,file:PdfFile){
 if(![scope.actorId,scope.businessId,scope.jobId].every(itemUuid))throw new ItemError('ACCESS_DENIED');
 if(!['recepcion.pdf','presupuesto.pdf','entrega.pdf','reporte.pdf'].includes(file.name)||file.mime!=='application/pdf'||!(file.bytes instanceof Uint8Array)||file.bytes.length<8||file.bytes.length>10000000||String.fromCharCode(...file.bytes.subarray(0,5))!=='%PDF-')throw new ItemError('INVALID_FILE');
}
// Built-in Helvetica covers Spanish without loading external fonts or leaking document data.
// Unsupported glyphs fail explicitly; never silently replace or drop a customer's text.
export async function documentPdf(input:CustomerDocument):Promise<PdfFile>{
 if(!input||!['recepcion','presupuesto','entrega','reporte'].includes(input.kind)||typeof input.title!=='string'||input.title.length>200||!input.title.trim()||typeof input.text!=='string'||!input.text.trim()||input.text.length>400000)throw new ItemError('INVALID_DATA');
 const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const title=input.title.normalize('NFC'),body=input.text.normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,'    ');
 try{bold.encodeText(title);font.encodeText(body.replace(/\n/g,''));}catch{throw new ItemError('PDF_TEXT_UNSUPPORTED');}
 const width=595.28,height=841.89,margin=44,size=10,lineHeight=15,available=width-2*margin;
 const titleLines=wrapPdfLines(title,bold,14,available);
 let page=doc.addPage([width,height]),y=height-margin;
 const header=()=>{for(const line of titleLines){page.drawText(line,{x:margin,y,font:bold,size:14});y-=19;}y-=7;page.drawLine({start:{x:margin,y},end:{x:width-margin,y},thickness:0.5,color:rgb(.7,.7,.7)});y-=22;};header();
 for(const paragraph of body.split('\n'))for(const line of wrapPdfLines(paragraph,font,size,available)){
  if(y<margin+30){if(doc.getPageCount()>=250)throw new ItemError('LIMIT_REACHED');page=doc.addPage([width,height]);y=height-margin;header();}
  if(line)page.drawText(line,{x:margin,y,font,size});y-=lineHeight;
 }
 const pages=doc.getPages();pages.forEach((p,i)=>p.drawText(`${i+1} / ${pages.length}`,{x:width-margin-45,y:margin-14,font,size:8,color:rgb(.4,.4,.4)}));
 doc.setTitle(title);doc.setProducer('Gestión de trabajos');doc.setCreator('Gestión de trabajos');
 const bytes=await doc.save();if(bytes.length>10000000)throw new ItemError('LIMIT_REACHED');return {name:`${input.kind}.pdf`,mime:'application/pdf',bytes};
}
