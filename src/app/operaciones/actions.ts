"use server";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {OPS_COOKIE} from "@/lib/ops";
import {BITACORA_KINDS,type BitacoraKind,type BitacoraPayload,missingFields,mergePayload,emptyPayload} from "@/lib/bitacoras";
import {supabaseAnon} from "@/lib/supabase/anon";
import type {ActionState} from "@/components/action-form";

const SESSION_GONE="Tu sesión expiró. Salí y volvé a entrar con tu código y PIN.";

function cleanPhoto(photo:string|null|undefined){
 if(typeof photo!=="string"||!photo.length)return null;
 return photo.replace(/^data:image\/\w+;base64,/,"");
}

async function resolveOpsToken(clientToken?:string|null){
 const jar=await cookies();
 const fromCookie=jar.get(OPS_COOKIE)?.value??"";
 const fromClient=typeof clientToken==="string"?clientToken.trim():"";
 return fromCookie||fromClient||"";
}

function mapSessionError(msg:string){
 if(/sesi[oó]n inválida/i.test(msg)||/expirada/i.test(msg))return SESSION_GONE;
 return msg;
}

export async function startOpsSession(_:ActionState,form:FormData):Promise<ActionState>{
 const client=supabaseAnon();
 const code=String(form.get("code")??"").trim().toUpperCase();
 const pin=String(form.get("pin")??"");
 if(!code||!pin)return {error:"Ingresa código y PIN."};
 const {data,error}=await client.rpc("ops_start_session",{p_code:code,p_pin:pin});
 if(error)return {error:"No se pudo iniciar la sesión de operaciones."};
 if(!data?.ok)return {error:data?.error??"Código o PIN incorrecto."};
 const jar=await cookies();
 jar.set(OPS_COOKIE,String(data.token),{
  httpOnly:true,
  sameSite:"lax",
  secure:process.env.NODE_ENV==="production",
  path:"/",
  maxAge:8*60*60,
 });
 redirect("/operaciones");
}

/** Hidrata un respaldo del token en el cliente (para envíos grandes con foto). */
export async function syncOpsClientToken(){
 const token=(await cookies()).get(OPS_COOKIE)?.value??"";
 if(!token)return {token:null as string|null};
 return {token};
}

export async function endOpsSession(){
 const client=supabaseAnon();
 const jar=await cookies();
 const token=jar.get(OPS_COOKIE)?.value;
 if(token)await client.rpc("ops_end_session",{p_token:token});
 jar.delete({name:OPS_COOKIE,path:"/"});
 redirect("/acceso-tareas");
}

export async function toggleChecklist(input:{id:string;done:boolean;clientToken?:string|null}){
 const client=supabaseAnon();
 const token=await resolveOpsToken(input.clientToken);
 if(!token)return {error:SESSION_GONE};
 const id=z.uuid().safeParse(input.id);
 if(!id.success)return {error:"Ítem inválido."};
 const {data,error}=await client.rpc("ops_toggle_checklist",{p_token:token,p_item_id:id.data,p_done:input.done});
 if(error)return {error:"No se pudo actualizar el checklist."};
 if(data?.error)return {error:mapSessionError(String(data.error))};
 revalidatePath("/operaciones");
 return {ok:true as const};
}

export async function completeTask(input:{taskId:string;comment:string;photo:string|null;clientToken?:string|null}){
 const client=supabaseAnon();
 const token=await resolveOpsToken(input.clientToken);
 if(!token)return {error:SESSION_GONE};
 const photo=cleanPhoto(input.photo);
 if(photo&&photo.length>270000)return {error:"La foto es demasiado grande. Volvé a tomarla."};
 const {data,error}=await client.rpc("ops_complete_task",{
  p_token:token,
  p_task_id:input.taskId,
  p_comment:input.comment,
  p_photo:photo,
 });
 if(error){
  console.error("[completeTask] rpc",error.message);
  return {error:"No se pudo completar la tarea."};
 }
 if(data?.error)return {error:mapSessionError(String(data.error))};
 revalidatePath("/operaciones");
 return {ok:true as const};
}

export async function reportIncident(input:{category:string;severity:string;title:string;description:string;photo:string|null;clientToken?:string|null}){
 const client=supabaseAnon();
 const token=await resolveOpsToken(input.clientToken);
 if(!token)return {error:SESSION_GONE};
 const parsed=z.object({
  category:z.enum(["Dispensador","Derrame","Seguridad","Caja","Tienda","Mantenimiento","Otro"]),
  severity:z.enum(["low","medium","high","critical"]),
  title:z.string().trim().min(3).max(160),
  description:z.string().max(1000),
  photo:z.string().max(280000).nullish()
 }).safeParse({
  ...input,
  photo:cleanPhoto(input.photo),
 });
 if(!parsed.success)return {error:"Revisa los datos del incidente."};
 const {data,error}=await client.rpc("ops_report_incident",{
  p_token:token,p_category:parsed.data.category,p_severity:parsed.data.severity,
  p_title:parsed.data.title,p_description:parsed.data.description,p_photo:parsed.data.photo??null
 });
 if(error)return {error:"No se pudo registrar el incidente."};
 if(data?.error)return {error:mapSessionError(String(data.error))};
 revalidatePath("/operaciones");
 revalidatePath("/admin/incidentes");
 return {ok:true as const,id:String(data.id)};
}

export async function loadBitacora(input:{id:string;clientToken?:string|null}){
 const client=supabaseAnon();
 const token=await resolveOpsToken(input.clientToken);
 if(!token)return {error:SESSION_GONE};
 const id=z.uuid().safeParse(input.id);
 if(!id.success)return {error:"Bitácora inválida."};
 const {data,error}=await client.rpc("ops_get_bitacora",{p_token:token,p_id:id.data});
 if(error)return {error:"No se pudo abrir la bitácora. Aplicá la migración SQL si aún no está en el servidor."};
 if(data?.error)return {error:mapSessionError(String(data.error))};
 return {ok:true as const,entry:data.entry,photos:(data.photos??{}) as Record<string,string>};
}

export async function saveBitacora(input:{
 id:string;
 kind:string;
 payload:BitacoraPayload;
 signature:string|null;
 complete:boolean;
 clientToken?:string|null;
}){
 const client=supabaseAnon();
 const token=await resolveOpsToken(input.clientToken);
 if(!token)return {error:SESSION_GONE};
 const id=z.uuid().safeParse(input.id);
 if(!id.success)return {error:"Bitácora inválida."};
 if(!BITACORA_KINDS.includes(input.kind as BitacoraKind))return {error:"Tipo de bitácora inválido."};
 const kind=input.kind as BitacoraKind;
 const payload=mergePayload(emptyPayload(input.payload.responsable||"",input.payload.fecha||""),input.payload);
 if(input.complete){
  const missing=missingFields(kind,payload,Boolean(input.signature));
  if(missing.length)return {error:`Faltan ${missing.length} campos obligatorios.`};
 }
 const signature=typeof input.signature==="string"?input.signature:null;
 if(signature&&signature.length>120000)return {error:"La firma es demasiado grande."};
 const {data,error}=await client.rpc("ops_save_bitacora",{
  p_token:token,
  p_id:id.data,
  p_payload:payload,
  p_signature:signature,
  p_complete:input.complete,
 });
 if(error)return {error:"No se pudo guardar la bitácora."};
 if(data?.error)return {error:mapSessionError(String(data.error))};
 revalidatePath("/operaciones");
 revalidatePath("/admin/operaciones/bitacoras");
 return {ok:true as const,status:String(data.status??"in_progress")};
}

export async function saveBitacoraPhoto(input:{id:string;slot:string;photo:string;clientToken?:string|null}){
 const client=supabaseAnon();
 const token=await resolveOpsToken(input.clientToken);
 if(!token)return {error:SESSION_GONE};
 const id=z.uuid().safeParse(input.id);
 const slot=z.string().trim().min(2).max(80).safeParse(input.slot);
 const photo=cleanPhoto(input.photo);
 if(!id.success||!slot.success||!photo)return {error:"Foto inválida."};
 if(photo.length>270000)return {error:"La foto es demasiado grande. Volvé a tomarla."};
 const {data,error}=await client.rpc("ops_save_bitacora_photo",{
  p_token:token,p_id:id.data,p_slot:slot.data,p_photo:photo,
 });
 if(error)return {error:"No se pudo guardar la foto."};
 if(data?.error)return {error:mapSessionError(String(data.error))};
 return {ok:true as const};
}
