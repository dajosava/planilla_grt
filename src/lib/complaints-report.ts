import {readFile} from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import {
 PDFArray,
 PDFDocument,
 PDFName,
 PDFRawStream,
 decodePDFRawStream,
 rgb,
 type PDFFont,
 type PDFPage,
} from "pdf-lib";

const MONTHS=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const LETTER_RIGHT=527;
const LETTER_SIZE=11;
const COVER_SIZE=11;

let sansFontBytes:Promise<Buffer>|null=null;

function sansFont(){
 sansFontBytes??=readFile(path.join(process.cwd(),"src","lib","fonts","LiberationSans-Regular.ttf"));
 return sansFontBytes;
}

function parts(sendOn:string){
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(sendOn);
 if(!match)throw new Error("La fecha de envío no es válida.");
 const year=Number(match[1]);
 const month=Number(match[2]);
 const day=Number(match[3]);
 if(month<1||month>12||day<1||day>31)throw new Error("La fecha de envío no es válida.");
 return {year,month,day,dayText:match[3],monthText:match[2]};
}

export function complaintsLetterDate(sendOn:string){
 const {year,month,dayText}=parts(sendOn);
 return `${dayText} de ${MONTHS[month-1]} de ${year}`;
}

export function complaintsCoverDate(sendOn:string){
 const {year,dayText,monthText}=parts(sendOn);
 return `${dayText}/${monthText}/${year}`;
}

export function isComplaintsReport(fileName:string,mime=""){
 const name=fileName.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
 const pdf=name.endsWith(".pdf")||mime.toLowerCase().includes("pdf");
 return pdf&&name.includes("queja");
}

export function complaintsReportFileName(fileName:string,sendOn:string){
 const {year,month,dayText}=parts(sendOn);
 const stamped=`${dayText} ${MONTHS[month-1]} ${year}`;
 const months=MONTHS.join("|");
 const replaced=fileName.replace(new RegExp(`\\b\\d{1,2}\\s+(?:de\\s+)?(?:${months})\\s+(?:de\\s+)?\\d{4}\\b`,"i"),stamped);
 if(replaced!==fileName)return replaced;
 return fileName.replace(/\.pdf$/i,` ${stamped}.pdf`);
}

function cover(page:PDFPage,x:number,y:number,width:number,height:number){
 page.drawRectangle({x,y,width,height,color:rgb(1,1,1),borderWidth:0});
}

function pageStreams(pdf:PDFDocument,page:PDFPage){
 const contents=page.node.Contents();
 if(!contents)return [] as PDFRawStream[];
 if(contents instanceof PDFArray){
  const streams:PDFRawStream[]=[];
  for(let i=0;i<contents.size();i++)streams.push(contents.lookup(i,PDFRawStream));
  return streams;
 }
 if(contents instanceof PDFRawStream)return [contents];
 throw new Error("El reporte de quejas no tiene el formato esperado.");
}

function readPageContent(pdf:PDFDocument,page:PDFPage){
 const chunks=pageStreams(pdf,page).map(stream=>Buffer.from(decodePDFRawStream(stream).decode()));
 return Buffer.concat(chunks).toString("latin1");
}

function writePageContent(pdf:PDFDocument,page:PDFPage,content:string){
 const stream=pdf.context.flateStream(Buffer.from(content,"latin1"));
 page.node.set(PDFName.of("Contents"),pdf.context.register(stream));
}

function blankDateText(content:string,y:number,minX:number){
 let removed=0;
 const next=content.replace(/BT[\s\S]*?ET/g,block=>{
  const match=/1 0 0 1 ([0-9.]+) ([0-9.]+) Tm/.exec(block);
  if(!match)return block;
  const x=Number(match[1]);
  const baseline=Number(match[2]);
  if(Math.abs(baseline-y)>0.05||x<minX)return block;
  removed+=1;
  return block.replace(/\[[^\]]*\]\s*TJ/g,"[()] TJ").replace(/\((?:\\.|[^\\)])*\)\s*Tj/g,"() Tj");
 });
 if(!removed)throw new Error("El reporte de quejas no tiene el formato esperado.");
 return next;
}

function drawLetterDate(page:PDFPage,font:PDFFont,sendOn:string){
 const line=`Nicoya, ${complaintsLetterDate(sendOn)}`;
 const width=font.widthOfTextAtSize(line,LETTER_SIZE);
 const x=LETTER_RIGHT-width;
 cover(page,Math.min(378,x-3),574,Math.max(152,LETTER_RIGHT-Math.min(378,x-3)+3),16);
 page.drawText(line,{x,y:578.35,size:LETTER_SIZE,font,color:rgb(0,0,0)});
}

function drawCoverDate(page:PDFPage,font:PDFFont,sendOn:string){
 cover(page,376,621.5,88,17);
 page.drawText(complaintsCoverDate(sendOn),{x:379.72,y:628.15,size:COVER_SIZE,font,color:rgb(0,0,0)});
}

export async function stampComplaintsReportDate(bytes:Uint8Array,sendOn:string){
 parts(sendOn);
 const pdf=await PDFDocument.load(bytes,{ignoreEncryption:true});
 if(pdf.getPageCount()!==6)throw new Error("El reporte de quejas no tiene el formato esperado.");
 const letter=pdf.getPage(0);
 const coverPage=pdf.getPage(1);
 const letterSize=letter.getSize();
 const coverSize=coverPage.getSize();
 if(Math.round(letterSize.width)!==612||Math.round(letterSize.height)!==792||Math.round(coverSize.width)!==612||Math.round(coverSize.height)!==792){
  throw new Error("El reporte de quejas no tiene el formato esperado.");
 }

 writePageContent(pdf,letter,blankDateText(readPageContent(pdf,letter),578.35,379));
 writePageContent(pdf,coverPage,blankDateText(readPageContent(pdf,coverPage),628.15,379));

 pdf.registerFontkit(fontkit);
 const sans=await pdf.embedFont(await sansFont(),{subset:true});
 drawLetterDate(letter,sans,sendOn);
 drawCoverDate(coverPage,sans,sendOn);
 return Buffer.from(await pdf.save());
}

export async function prepareAutomationDocument(bytes:Buffer,fileName:string,mime:string,sendOn:string){
 if(!isComplaintsReport(fileName,mime))return {bytes,fileName};
 try{
  return {
   bytes:await stampComplaintsReportDate(bytes,sendOn),
   fileName:complaintsReportFileName(fileName,sendOn),
  };
 }catch(error){
  const detail=error instanceof Error?error.message:"No se pudo actualizar la fecha del reporte de quejas.";
  throw new Error(detail.startsWith("El reporte")||detail.startsWith("La fecha")?detail:"No se pudo actualizar la fecha del reporte de quejas.");
 }
}
