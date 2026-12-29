"use server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {requireRole} from "@/lib/auth";
import {BITACORA_FILTERS,BITACORA_KINDS,BITACORA_RECURRENCES} from "@/lib/bitacoras";
import type {ActionState} from "@/components/action-form";

function failure(error:unknown):ActionState{
 if(error instanceof z.ZodError)return {error:"Revisa los campos del formulario."};
 return {error:error instanceof Error?error.message:"No se pudo guardar."};
}

function dbError(error:{message:string;code?:string}|null){
 if(!error)return;
 if(error.code==="P0001"||/Bitácora|No autorizado|Empleado|estación|Vencimiento|Seguimiento|Firma|Plantilla|Recurrencia|confirmación|nombre|Agregá|Categoría|frecuencia|descripción|fuera de uso/i.test(error.message)){
  throw new Error(error.message);
 }
 throw new Error("No se pudo guardar. Revisa los datos o aplicá la migración de bitácoras.");
}

export async function assignBitacora(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const kind=z.enum(BITACORA_KINDS).parse(form.get("kind"));
  const employee=z.uuid().parse(form.get("employee"));
  const runDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(form.get("run_date"));
  const due=z.coerce.number().int().min(5).max(44640).parse(form.get("due_offset_minutes")||1080);
  const {error}=await client.rpc("ops_assign_bitacora",{
   p_kind:kind,
   p_employee_id:employee,
   p_run_date:runDate,
   p_due_offset_minutes:due,
  });
  dbError(error);
  revalidatePath("/admin/operaciones/bitacoras");
  revalidatePath("/operaciones");
  return {success:"Bitácora asignada. El empleado la verá en Mis tareas del turno."};
 }catch(e){return failure(e)}
}

export async function deleteBitacora(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const {error}=await client.rpc("ops_delete_bitacora",{p_id:id});
  dbError(error);
  revalidatePath("/admin/operaciones/bitacoras");
  revalidatePath("/operaciones");
  return {success:"Bitácora eliminada."};
 }catch(e){return failure(e)}
}

export async function saveBitacoraCatalog(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const kind=z.enum(BITACORA_KINDS).parse(form.get("kind"));
  const title=z.string().trim().min(3).max(120).parse(form.get("title"));
  const category=z.enum(BITACORA_FILTERS.filter(item=>item!=="Todas") as [string,...string[]]).parse(form.get("category"));
  const frequency=z.string().trim().min(2).max(40).parse(form.get("frequency"));
  const description=z.string().trim().min(3).max(280).parse(form.get("description"));
  const active=form.get("active")==="on"||form.get("active")==="true";
  const {error}=await client.rpc("ops_save_bitacora_catalog",{
   p_kind:kind,
   p_title:title,
   p_category:category,
   p_frequency:frequency,
   p_description:description,
   p_active:active,
  });
  dbError(error);
  revalidateBitacoras();
  return {success:active?"Bitácora actualizada.":"Bitácora quitada de uso. El historial se conserva."};
 }catch(e){return failure(e)}
}

export async function saveBitacoraOffice(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const office={
   acciones:z.string().max(2000).parse(String(form.get("acciones")??"")),
   estado:z.string().max(80).parse(String(form.get("estado")??"En revisión")),
   resultado:z.string().max(2000).parse(String(form.get("resultado")??"")),
  };
  const {error}=await client.rpc("ops_save_bitacora_office",{
   p_id:id,
   p_office:office,
   p_signature:null,
  });
  dbError(error);
  revalidatePath("/admin/operaciones/bitacoras");
  revalidatePath(`/admin/operaciones/bitacoras/${id}`);
  return {success:"Seguimiento de oficina guardado."};
 }catch(e){return failure(e)}
}

function revalidateBitacoras(){
 revalidatePath("/admin/operaciones");
 revalidatePath("/admin/operaciones/plantillas");
 revalidatePath("/admin/operaciones/bitacoras");
 revalidatePath("/operaciones");
}

export async function saveBitacoraTemplate(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=String(form.get("id")||"");
  const title=z.string().trim().min(3).max(120).parse(form.get("title"));
  const kinds=z.array(z.enum(BITACORA_KINDS)).min(1,"Marcá al menos una bitácora.").parse(form.getAll("kinds").map(String));
  const recurrence=z.enum(BITACORA_RECURRENCES).parse(form.get("recurrence"));
  const due=z.coerce.number().int().min(5).max(44640).parse(form.get("due_offset_minutes"));
  const active=form.get("active")==="on"||form.get("active")==="true";
  const assigneeRaw=String(form.get("assignee")||"");
  const assignee=assigneeRaw&&z.uuid().safeParse(assigneeRaw).success?assigneeRaw:null;
  const {error}=await client.rpc("ops_upsert_bitacora_template",{
   p_id:id&&z.uuid().safeParse(id).success?id:null,
   p_title:title,
   p_recurrence:recurrence,
   p_due_offset:due,
   p_active:active,
   p_assignee:assignee,
   p_kinds:kinds,
  });
  dbError(error);
  revalidateBitacoras();
  return {success:assignee
   ?"Plantilla guardada. El período actual (según la recurrencia) quedó asignado a ese empleado."
   :"Plantilla guardada. Asigná un empleado, o usala desde Bitácoras cuando la necesites."};
 }catch(e){return failure(e)}
}

export async function deleteBitacoraTemplate(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const confirmTitle=z.string().trim().min(1).parse(form.get("confirm_title"));
  const {error}=await client.rpc("ops_delete_bitacora_template",{p_id:id,p_confirm_title:confirmTitle});
  dbError(error);
  revalidateBitacoras();
  return {success:"Plantilla de bitácora eliminada."};
 }catch(e){return failure(e)}
}

export async function assignBitacoraTemplate(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const template=z.uuid().parse(form.get("template"));
  const employee=z.uuid().parse(form.get("employee"));
  const runDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(form.get("run_date"));
  const {data,error}=await client.rpc("ops_assign_bitacora_template",{
   p_template_id:template,
   p_employee_id:employee,
   p_run_date:runDate,
  });
  dbError(error);
  revalidateBitacoras();
  const n=typeof data==="number"?data:0;
  return {success:n===0
   ?"Esas bitácoras ya estaban cerradas o no se pudieron asignar."
   :`Se asignaron ${n} bitácora(s) de la plantilla. El empleado las verá en Mis tareas.`};
 }catch(e){return failure(e)}
}

export async function generateTodayBitacoras():Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const {data,error}=await client.rpc("ops_generate_bitacoras_for_date",{p_date:null});
  dbError(error);
  revalidateBitacoras();
  const n=typeof data==="number"?data:0;
  return {success:n===0
   ?"No había plantillas de bitácora nuevas para hoy. Se sincronizaron las asignaciones abiertas."
   :`Se generaron ${n} bitácora(s) para hoy desde las plantillas activas.`};
 }catch(e){return failure(e)}
}
