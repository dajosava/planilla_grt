import "server-only";
import type {SupabaseClient} from "@supabase/supabase-js";
import {nextAutomationDate,type AutomationFrequency,type AutomationSchedule} from "@/lib/automations";
import {prepareAutomationDocument} from "@/lib/complaints-report";
import {todayCR} from "@/lib/format";
import {mailConfigured,sendWithEmailJs} from "@/lib/mail/emailjs";

export type AutomationRow={
 id:string;
 name:string;
 enabled:boolean;
 document_file_id:string|null;
 recipient_email:string;
 recipient_name:string;
 subject:string;
 message:string;
 frequency:AutomationFrequency;
 run_on:string|null;
 schedule_month:number|null;
 schedule_day:number|null;
 schedule_month_b:number|null;
 schedule_day_b:number|null;
 next_run_on:string|null;
};

function scheduleOf(row:AutomationRow):AutomationSchedule{
 return {
  frequency:row.frequency,
  runOn:row.run_on,
  month:row.schedule_month,
  day:row.schedule_day,
  monthB:row.schedule_month_b,
  dayB:row.schedule_day_b,
 };
}

function esc(value:string){
 return value
  .replace(/&/g,"&amp;")
  .replace(/</g,"&lt;")
  .replace(/>/g,"&gt;")
  .replace(/"/g,"&quot;");
}

function bytesFromPg(content:unknown){
 if(typeof content!=="string"||!content.startsWith("\\x"))return null;
 return Buffer.from(content.slice(2),"hex");
}

function automationEmail(row:AutomationRow,documentName:string){
 const greeting=row.recipient_name.trim()?`Hola ${row.recipient_name.trim()},`:"Hola,";
 const note=row.message.trim()||`Te compartimos el documento ${documentName}.`;
 const html=`<div style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.5">
  <p style="margin:0 0 12px">${esc(greeting)}</p>
  <p style="margin:0 0 12px;white-space:pre-wrap">${esc(note)}</p>
  <p style="margin:0 0 12px"><strong>Documento:</strong> ${esc(documentName)}</p>
  <p style="margin:18px 0 0;font-size:12px;color:#64748b">Gasolinera Río Tempisque · Pueblo Viejo, Nicoya. Este correo se envió de forma automática.</p>
 </div>`;
 const text=`${greeting}\n\n${note}\n\nDocumento: ${documentName}\n\nGasolinera Río Tempisque`;
 return {html,text};
}

function mailFailure(error:unknown){
 const detail=error instanceof Error?error.message:"No se pudo enviar el correo.";
 if(/50\s*Kb|variables size limit/i.test(detail)){
  return "EmailJS rechazó el correo porque el archivo supera el límite de 50 Kb de sus variables.";
 }
 return detail.slice(0,500);
}

async function finish(
 client:SupabaseClient,
 row:AutomationRow,
 ok:boolean,
 detail:string,
 documentName:string,
 advance:boolean,
){
 const today=todayCR();
 const due=Boolean(row.next_run_on&&row.next_run_on<=today);
 const shouldAdvance=ok&&(advance||due);
 const next=shouldAdvance?nextAutomationDate(scheduleOf(row),today,true):row.next_run_on;
 const disable=shouldAdvance&&row.frequency==="once";
 const {error}=await client.rpc("finish_automation_run",{
  p_id:row.id,
  p_ok:ok,
  p_detail:detail,
  p_next_run_on:disable?null:next,
  p_disable:disable,
  p_document_name:documentName,
  p_recipient_email:row.recipient_email,
 });
 if(error)throw new Error(error.message);
}

async function deliver(client:SupabaseClient,row:AutomationRow,advance:boolean){
 if(!mailConfigured()){
  await finish(client,row,false,"Falta configurar EmailJS para enviar correos.","",false);
  return {ok:false,detail:"Falta configurar EmailJS para enviar correos."};
 }
 if(!row.document_file_id){
  await finish(client,row,false,"El documento ya no está en Documentación.","",false);
  return {ok:false,detail:"El documento ya no está en Documentación."};
 }

 const {data:file,error}=await client.from("document_files")
  .select("file_name,mime_type,content")
  .eq("id",row.document_file_id)
  .maybeSingle();
 if(error||!file){
  await finish(client,row,false,"No se pudo leer el documento.","",false);
  return {ok:false,detail:"No se pudo leer el documento."};
 }

 const bytes=bytesFromPg(file.content);
 const storedName=String(file.file_name||"documento");
 if(!bytes){
  await finish(client,row,false,"El documento no se pudo preparar para el correo.",storedName,false);
  return {ok:false,detail:"El documento no se pudo preparar para el correo."};
 }

 let documentName=storedName;
 let attachment:Buffer=bytes;
 try{
  const prepared=await prepareAutomationDocument(bytes,storedName,String(file.mime_type||""),todayCR());
  documentName=prepared.fileName;
  attachment=prepared.bytes;
 }catch(err){
  const detail=err instanceof Error?err.message:"No se pudo actualizar la fecha del reporte de quejas.";
  await finish(client,row,false,detail,storedName,false);
  return {ok:false,detail};
 }

 const mail=automationEmail(row,documentName);
 try{
  await sendWithEmailJs({
   toEmail:row.recipient_email,
   toName:row.recipient_name.trim()||row.recipient_email,
   subject:row.subject,
   period:row.name,
   netPay:documentName,
   html:mail.html,
   text:mail.text,
   templateId:process.env.EMAILJS_AUTOMATION_TEMPLATE_ID?.trim()||undefined,
   attachment:{
    name:documentName,
    mime:String(file.mime_type||"application/octet-stream"),
    base64:attachment.toString("base64"),
   },
  });
  await finish(client,row,true,`Enviado a ${row.recipient_email}`,documentName,advance);
  return {ok:true,detail:`Enviado a ${row.recipient_email}`};
 }catch(err){
  const detail=mailFailure(err);
  await finish(client,row,false,detail,documentName,false);
  return {ok:false,detail};
 }
}

function wait(ms:number){
 return new Promise(resolve=>setTimeout(resolve,ms));
}

export async function runDueAutomations(client:SupabaseClient){
 const today=todayCR();
 const {data,error}=await client.rpc("claim_due_automations",{p_today:today});
 if(error)throw new Error(error.code==="P0001"?error.message:"No se pudieron revisar las automatizaciones.");
 const rows=(data??[]) as AutomationRow[];
 let sent=0;
 let failed=0;
 for(const [index,row] of rows.entries()){
  if(index>0)await wait(1100);
  const result=await deliver(client,row,false);
  if(result.ok)sent+=1;
  else failed+=1;
 }
 return {claimed:rows.length,sent,failed};
}

export async function runAutomationNow(client:SupabaseClient,id:string){
 const {data,error}=await client.rpc("claim_automation",{p_id:id});
 if(error)throw new Error(error.code==="P0001"?error.message:"No se pudo iniciar el envío.");
 const row=(Array.isArray(data)?data[0]:data) as AutomationRow|null;
 if(!row?.id)throw new Error("Automatización no encontrada.");
 return deliver(client,row,false);
}
