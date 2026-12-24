"use server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {requireRole} from "@/lib/auth";
import {emailSchema} from "@/lib/schemas";
import type {ActionState} from "@/components/action-form";
import {
 nextAutomationDate,
 type AutomationFrequency,
 type AutomationSchedule,
} from "@/lib/automations";
import {todayCR} from "@/lib/format";
import {runAutomationNow,runDueAutomations} from "@/lib/automation-run";

function failure(error:unknown):ActionState{
 if(error instanceof z.ZodError)return {error:error.issues[0]?.message||"Revisa los campos del formulario."};
 return {error:error instanceof Error?error.message:"No se pudo guardar."};
}
function dbError(error:{message:string;code?:string}|null){
 if(error)throw new Error(error.code==="P0001"?error.message:"No se pudo guardar. Revisá los datos.");
}

const frequencySchema=z.enum(["once","monthly","quarterly","semiannual","yearly"]);
const monthSchema=z.coerce.number().int().min(1).max(12);
const daySchema=z.coerce.number().int().min(1).max(31);

function refresh(){
 revalidatePath("/admin/automatizacion");
}

function readSchedule(form:FormData):AutomationSchedule{
 const frequency=frequencySchema.parse(form.get("frequency")) as AutomationFrequency;
 const runOn=String(form.get("run_on")||"")||null;
 const month=form.get("schedule_month")?monthSchema.parse(form.get("schedule_month")):null;
 const day=form.get("schedule_day")?daySchema.parse(form.get("schedule_day")):null;
 const monthB=form.get("schedule_month_b")?monthSchema.parse(form.get("schedule_month_b")):null;
 const dayB=form.get("schedule_day_b")?daySchema.parse(form.get("schedule_day_b")):null;
 if(frequency==="once"||frequency==="quarterly"){
  if(!runOn||!/^\d{4}-\d{2}-\d{2}$/.test(runOn))throw new Error("Indicá la fecha de envío.");
 }
 if(frequency==="monthly"&&!day)throw new Error("Indicá el día del mes.");
 if((frequency==="yearly"||frequency==="semiannual")&&(!month||!day))throw new Error("Indicá el día y el mes.");
 if(frequency==="semiannual"&&(!monthB||!dayB))throw new Error("Indicá la segunda fecha del año.");
 if(frequency==="semiannual"&&month===monthB&&day===dayB)throw new Error("Las dos fechas del año deben ser distintas.");
 return {frequency,runOn,month,day,monthB,dayB};
}

export async function saveAutomation(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const idRaw=String(form.get("id")||"");
  const id=idRaw&&z.uuid().safeParse(idRaw).success?idRaw:null;
  const name=z.string().trim().min(3,"El nombre debe tener al menos 3 caracteres.").max(120).parse(form.get("name"));
  const documentId=z.uuid("Elegí un documento.").parse(form.get("document_file_id"));
  const email=emailSchema.parse(form.get("recipient_email"));
  const recipient=z.string().trim().max(120).parse(form.get("recipient_name")??"");
  const subject=z.string().trim().min(3,"El asunto debe tener al menos 3 caracteres.").max(160).parse(form.get("subject"));
  const message=z.string().trim().max(2000).parse(form.get("message")??"");
  const enabled=String(form.get("enabled")||"1")!=="0";
  const schedule=readSchedule(form);
  const today=todayCR();
  if(schedule.frequency==="once"&&schedule.runOn&&schedule.runOn<today){
   throw new Error("La fecha de envío no puede ser anterior a hoy.");
  }
  const next=enabled?nextAutomationDate(schedule,today,false):null;
  if(enabled&&!next)throw new Error("No hay una próxima fecha válida para esa frecuencia.");
  const {error}=await client.rpc("upsert_automation",{
   p_id:id,
   p_name:name,
   p_document_file_id:documentId,
   p_recipient_email:email,
   p_recipient_name:recipient,
   p_subject:subject,
   p_message:message,
   p_frequency:schedule.frequency,
   p_run_on:schedule.runOn,
   p_schedule_month:schedule.month,
   p_schedule_day:schedule.frequency==="monthly"?schedule.day:schedule.day,
   p_schedule_month_b:schedule.monthB,
   p_schedule_day_b:schedule.dayB,
   p_next_run_on:next,
   p_enabled:enabled,
  });
  dbError(error);
  refresh();
  return {success:id?"Automatización actualizada.":"Automatización creada. El envío queda programado."};
 }catch(e){return failure(e)}
}

export async function toggleAutomation(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const enabled=String(form.get("enabled"))==="1";
  const {data,error:readError}=await client.from("automations")
   .select("frequency,run_on,schedule_month,schedule_day,schedule_month_b,schedule_day_b")
   .eq("id",id)
   .maybeSingle();
  dbError(readError);
  if(!data)throw new Error("Automatización no encontrada.");
  const next=enabled?nextAutomationDate({
   frequency:data.frequency,
   runOn:data.run_on,
   month:data.schedule_month,
   day:data.schedule_day,
   monthB:data.schedule_month_b,
   dayB:data.schedule_day_b,
  },todayCR(),false):null;
  if(enabled&&!next)throw new Error("Esa automatización ya no tiene una fecha futura.");
  const {error}=await client.rpc("set_automation_enabled",{p_id:id,p_enabled:enabled,p_next_run_on:next});
  dbError(error);
  refresh();
  return {success:enabled?"Automatización activada.":"Automatización pausada."};
 }catch(e){return failure(e)}
}

export async function deleteAutomation(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const {error}=await client.rpc("delete_automation",{p_id:id});
  dbError(error);
  refresh();
  return {success:"Automatización eliminada."};
 }catch(e){return failure(e)}
}

export async function sendAutomationNow(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const result=await runAutomationNow(client,id);
  refresh();
  if(!result.ok)return {error:result.detail};
  return {success:result.detail};
 }catch(e){return failure(e)}
}

export async function runPendingAutomations(_:ActionState,_formData:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const result=await runDueAutomations(client);
  refresh();
  if(!result.claimed)return {success:"No hay envíos pendientes para hoy."};
  if(result.failed)return {error:`Se enviaron ${result.sent} y fallaron ${result.failed}.`};
  return {success:`Se enviaron ${result.sent} automatización(es).`};
 }catch(e){return failure(e)}
}
