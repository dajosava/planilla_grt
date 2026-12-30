"use server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {requireRole} from "@/lib/auth";
import {dateSchema} from "@/lib/schemas";
import {crcToCents} from "@/lib/payroll";
import {DOCUMENT_MIMES,INCAPACITY_MIGRATION,MAX_DOCUMENT_BYTES} from "@/lib/incapacities";
import {isMissingMigration} from "@/lib/incapacities-data";
import type {ActionState} from "@/components/action-form";

function failure(error:unknown):ActionState{
 if(error instanceof z.ZodError)return {error:"Revisá los campos del formulario."};
 return {error:error instanceof Error?error.message:"No se pudo guardar."};
}
function dbError(error:{message:string;code?:string}|null){
 if(!error)return;
 if(error.code==="P0001")throw new Error(error.message);
 if(isMissingMigration(error))throw new Error(`Falta aplicar en Supabase la migración ${INCAPACITY_MIGRATION}.`);
 if(error.code==="23505")throw new Error("Esa boleta ya está registrada.");
 throw new Error("No se pudo guardar. Revisá los datos.");
}
function refresh(){
 for(const p of ["/admin/incapacidades","/admin/planilla","/admin/asistencia","/admin/ausencias"])revalidatePath(p);
}
const text=(f:FormData,k:string)=>String(f.get(k)??"").trim();
const optionalCents=(v:string)=>v?crcToCents(v)||null:null;

const EXT:Record<string,string>={pdf:"application/pdf",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp"};
async function readDocument(f:FormData){
 const file=f.get("document");
 if(!(file instanceof File)||file.size===0)return null;
 if(file.size>MAX_DOCUMENT_BYTES)throw new Error("El comprobante supera 4 MB.");
 const mime=(DOCUMENT_MIMES as readonly string[]).includes(file.type)?file.type:EXT[file.name.split(".").pop()?.toLowerCase()??""];
 if(!mime)throw new Error("El comprobante debe ser PDF, JPG, PNG o WEBP.");
 return {p_file_name:file.name.slice(-180)||"comprobante",p_mime:mime,p_content_b64:Buffer.from(await file.arrayBuffer()).toString("base64")};
}

export async function createIncapacity(_:ActionState,f:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const continuity=z.enum(["","new","extension"]).parse(text(f,"continuity"));
  const parent=text(f,"parent_id");
  const params={
   p_employee:z.uuid().parse(text(f,"employee_id")),
   p_type:z.enum(["CCSS","INS"]).parse(text(f,"incapacity_type")),
   p_certificate:z.string().min(1).max(60).parse(text(f,"certificate_number")),
   p_start:dateSchema.parse(text(f,"start_date")),
   p_end:dateSchema.parse(text(f,"end_date")),
   p_continuity:continuity||null,
   p_parent:continuity==="extension"&&parent?z.uuid().parse(parent):null,
   p_prior_days:continuity==="extension"&&!parent?z.coerce.number().int().min(1).max(3650).parse(text(f,"prior_days")):0,
   p_daily_reference:optionalCents(text(f,"daily_reference")),
   p_ins_minimum:optionalCents(text(f,"ins_minimum")),
   p_skip_closed:f.get("skip_closed")==="on",
   p_note:z.string().max(1000).parse(text(f,"note")),
   ...(await readDocument(f)),
  };
  const {error}=await client.rpc("create_incapacity",params);
  dbError(error);
  refresh();
  return {success:"Incapacidad registrada. Aprobala en el historial para aplicarla a la planilla."};
 }catch(e){return failure(e)}
}

export async function approveIncapacity(_:ActionState,f:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const {error}=await client.rpc("approve_incapacity",{p_id:z.uuid().parse(f.get("id"))});
  dbError(error);refresh();
  return {success:"Incapacidad aprobada."};
 }catch(e){return failure(e)}
}

export async function cancelIncapacity(_:ActionState,f:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const {error}=await client.rpc("cancel_incapacity",{p_id:z.uuid().parse(f.get("id"))});
  dbError(error);refresh();
  return {success:"Incapacidad anulada."};
 }catch(e){return failure(e)}
}

export async function uploadIncapacityDocument(_:ActionState,f:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(f.get("id"));
  const doc=await readDocument(f);
  if(!doc)throw new Error("Seleccioná un archivo.");
  const {error}=await client.rpc("upload_incapacity_document",{p_id:id,...doc});
  dbError(error);refresh();
  return {success:"Comprobante guardado."};
 }catch(e){return failure(e)}
}
