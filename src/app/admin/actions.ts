"use server";
import {revalidatePath} from "next/cache";import {z} from "zod";import {requireRole} from "@/lib/auth";import {employeeSchema,dateSchema,cedulaSchema,emailSchema,companySchema} from "@/lib/schemas";import {crcToCents,crcToCentsSigned,fortnightEndOf} from "@/lib/payroll";import type {ActionState} from "@/components/action-form";
function fields(form:FormData){return Object.fromEntries(form.entries())}
function failure(error:unknown):ActionState{if(error instanceof z.ZodError)return {error:"Revisa los campos del formulario."};return {error:error instanceof Error?error.message:"No se pudo guardar el registro."};}
function dbError(error:{message:string;code?:string;details?:string}|null){
 if(!error)return;
 const text=`${error.message??""} ${error.details??""}`;
 if(error.code==="23505")throw new Error("Ya existe un registro con esos datos (código, cédula o quincena duplicada).");
 if(error.code==="23514"){
  if(/payroll_ot_days|worked_hours|ot_hours/i.test(text))
   throw new Error("Hay jornadas de asistencia con más de 24 h en un día. Corregí esas marcaciones en Asistencia e intentá de nuevo.");
  if(/date_trunc|1 mon|payroll_runs_check/i.test(text))
   throw new Error("La base todavía tiene un check de planilla mensual. Ejecutá la migración 202610190011 y volvé a intentar.");
  throw new Error(error.message||"Los valores no cumplen las condiciones o el saldo disponible.");
 }
 if(error.code==="P0001"||error.code==="42883")throw new Error(error.message);
 throw new Error(error.message||"No se pudo guardar. Revisa los datos y los permisos.");
}

type DbClient=Awaited<ReturnType<typeof requireRole>>["client"];

/** Marca estado de correo; si falta la RPC, intenta UPDATE directo. */
async function markPayrollItemEmail(
 client:DbClient,
 itemId:string,
 status:"pending"|"sent"|"failed"|"skipped",
 errMsg="",
):Promise<{ok:boolean;missingRpc:boolean}>{
 const {error}=await client.rpc("mark_payroll_item_email",{
  p_id:itemId,p_status:status,p_error:errMsg,
 });
 if(!error)return {ok:true,missingRpc:false};
 const missing=/mark_payroll_item_email|schema cache|Could not find the function/i.test(error.message??"");
 if(missing){
  const patch:Record<string,unknown>={
   email_status:status,
   email_error:errMsg,
  };
  if(status==="sent")patch.email_sent_at=new Date().toISOString();
  const {error:updErr}=await client.from("payroll_items").update(patch).eq("id",itemId);
  if(!updErr)return {ok:true,missingRpc:true};
  return {ok:false,missingRpc:true};
 }
 return {ok:false,missingRpc:false};
}
export async function createEmployee(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const v=employeeSchema.parse({
   ...fields(form),
   exempt_from_ccss:form.get("exempt_from_ccss")==="on",
   pay_by_hours:form.get("pay_by_hours")==="on",
   night_shift:form.get("night_shift")==="on",
  });
  const {error}=await client.rpc("create_employee",{
   p_code:v.code,
   p_name:v.full_name,
   p_department:v.department,
   p_position:v.position,
   p_salary:v.pay_by_hours?0:crcToCents(v.salary||"0"),
   p_pin:v.pin,
   p_vacation:v.vacation_balance,
   p_hired_on:v.hired_on,
   p_cedula:v.cedula,
   p_email:v.email,
   p_hours_month:v.hours_month,
   p_exempt_ccss:v.pay_by_hours?true:v.exempt_from_ccss,
   p_pay_by_hours:v.pay_by_hours,
   p_hourly_rate:v.pay_by_hours?crcToCents(v.hourly_rate||"0"):0,
   p_night_shift:v.night_shift,
  });
  dbError(error);
  revalidatePath("/admin");
  revalidatePath("/admin/empleados");
  return {success:v.pay_by_hours
   ?"Empleado por horas registrado. Puede marcar en tablet; se le paga por horas trabajadas."
   :"Empleado registrado. Entrega el código y PIN de forma privada."};
 }catch(e){return failure(e)}
}
export async function resetPin(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const v=z.object({employee_id:z.uuid(),pin:z.string().regex(/^\d{4}$/)}).parse(fields(form));const {error}=await client.rpc("set_employee_pin",{p_employee:v.employee_id,p_pin:v.pin});dbError(error);return {success:"PIN actualizado."}}catch(e){return failure(e)}}
export async function deleteEmployee(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const v=z.object({id:z.uuid(),confirm_code:z.string().trim().min(1)}).parse(fields(form));const {error}=await client.rpc("delete_employee",{p_id:v.id,p_confirm_code:v.confirm_code});dbError(error);revalidatePath("/admin",'layout');return {success:"Empleado eliminado."}}catch(e){return failure(e)}}
export async function toggleEmployee(form:FormData){const {client}=await requireRole("admin");const id=z.uuid().parse(form.get("id"));const {error}=await client.rpc("set_employee_active",{p_employee:id,p_active:form.get("active")==="true"});dbError(error);revalidatePath("/admin/empleados")}
export async function vacationBalance(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const v=z.object({employee_id:z.uuid(),days:z.coerce.number().min(-365).max(365).refine(n=>n!==0),reason:z.string().trim().min(5).max(500)}).parse(fields(form));const {error}=await client.rpc("add_vacation_balance",{p_employee:v.employee_id,p_days:v.days,p_reason:v.reason});dbError(error);revalidatePath("/admin/empleados");return {success:"Saldo ajustado y movimiento registrado."}}catch(e){return failure(e)}}

export async function upsertHoliday(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const v=z.object({
   date:dateSchema,
   name:z.string().trim().min(2).max(80),
  }).parse({
   date:form.get("date"),
   name:String(form.get("name")||"Feriado").trim()||"Feriado",
  });
  const {data,error}=await client.rpc("upsert_holiday",{p_date:v.date,p_name:v.name});
  dbError(error);
  if(data&&typeof data==="object"&&(data as {ok?:boolean}).ok===false){
   throw new Error(String((data as {error?:string}).error??"No se pudo guardar el feriado"));
  }
  revalidatePath("/admin/empleados");
  return {success:`Feriado guardado: ${v.date}`};
 }catch(e){return failure(e)}
}

export async function deleteHoliday(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const date=dateSchema.parse(form.get("date"));
  const {data,error}=await client.rpc("delete_holiday",{p_date:date});
  dbError(error);
  if(data&&typeof data==="object"&&(data as {ok?:boolean}).ok===false){
   throw new Error(String((data as {error?:string}).error??"No se pudo eliminar el feriado"));
  }
  revalidatePath("/admin/empleados");
  return {success:`Feriado eliminado: ${date}`};
 }catch(e){return failure(e)}
}
export async function createAbsence(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const {unpaid_days,...v}=z.object({employee_id:z.uuid(),kind:z.enum(["vacation","permission","unjustified"]),starts_on:dateSchema,ends_on:dateSchema,vacation_days:z.coerce.number().min(0).max(365),unpaid_days:z.coerce.number().min(0).max(31).default(0),note:z.string().max(1000)}).parse(fields(form));if(v.ends_on<v.starts_on)throw new Error("Revisa las fechas.");if(v.kind==="vacation"&&v.vacation_days<=0)throw new Error("Indica los días laborables de vacaciones que corresponden.");
 const unjustified=v.kind==="unjustified";
 if(unjustified){
  const span=Math.round((Date.parse(v.ends_on)-Date.parse(v.starts_on))/86400000)+1;
  if(v.ends_on>fortnightEndOf(v.starts_on))throw new Error("La ausencia cruza dos quincenas. Registrá una ausencia por quincena.");
  if(unpaid_days<=0||unpaid_days>span)throw new Error(`Indicá entre 0.01 y ${span} días a rebajar.`);
 }
 // Solo se envía unpaid_days en este tipo para no depender de la migración en los demás.
 const {error}=await client.from("absences").insert({...v,vacation_days:v.kind==="vacation"?v.vacation_days:0,...(unjustified?{unpaid_days}:{})});
 if(unjustified&&error&&(error.code==="PGRST204"||error.code==="42703"||/absences_kind_check/.test(error.message)))throw new Error("Falta aplicar en Supabase la migración 202612290001_unjustified_absences.sql.");
 dbError(error);revalidatePath("/admin/ausencias");return {success:unjustified?"Ausencia registrada. El rebajo se aplica al aprobarla.":"Ausencia registrada, pendiente de revisión."}}catch(e){return failure(e)}}
export async function reviewAbsence(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const id=z.uuid().parse(form.get("id"));const status=z.enum(["approved","rejected"]).parse(form.get("status"));const {error}=await client.rpc("review_absence",{p_id:id,p_status:status});dbError(error);revalidatePath("/admin/ausencias");revalidatePath("/admin/empleados");revalidatePath("/admin/planilla");return {success:"Revisión guardada."}}catch(e){return failure(e)}}
export async function cancelUnjustifiedAbsence(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const id=z.uuid().parse(form.get("id"));const {error}=await client.rpc("cancel_unjustified_absence",{p_id:id});dbError(error);revalidatePath("/admin/ausencias");revalidatePath("/admin/planilla");return {success:"Ausencia anulada."}}catch(e){return failure(e)}}
export async function cancelVacationAbsence(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const id=z.uuid().parse(form.get("id"));const {error}=await client.rpc("cancel_vacation_absence",{p_id:id});dbError(error);revalidatePath("/admin/ausencias");revalidatePath("/admin/empleados");return {success:"Vacaciones anuladas y saldo restaurado."}}catch(e){return failure(e)}}
export async function correctSession(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const v=z.object({session_id:z.uuid(),started_at:z.string().min(16),ended_at:z.string().min(16),break_minutes:z.coerce.number().int().min(0).max(1440),reason:z.string().trim().min(5).max(500)}).parse(fields(form));const start=new Date(v.started_at+":00-06:00");const end=new Date(v.ended_at+":00-06:00");if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end.getTime()-start.getTime()<v.break_minutes*60000)throw new Error("Revisa las fechas y el descanso.");const {error}=await client.rpc("correct_session",{p_session:v.session_id,p_start:start.toISOString(),p_end:end.toISOString(),p_break:v.break_minutes,p_reason:v.reason});dbError(error);revalidatePath("/admin/asistencia");return {success:"Ajuste guardado. Podés corregir de nuevo si hace falta; las marcaciones originales se conservan."}}catch(e){return failure(e)}}
export async function createManualSession(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const v=z.object({
   employee_id:z.uuid(),
   started_at:z.string().min(16),
   ended_at:z.string().min(16),
   break_minutes:z.coerce.number().int().min(0).max(1440),
   reason:z.string().trim().min(5).max(500),
  }).parse(fields(form));
  const start=new Date(v.started_at+":00-06:00");
  const end=new Date(v.ended_at+":00-06:00");
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end.getTime()-start.getTime()<v.break_minutes*60000){
   throw new Error("Revisa las fechas y el descanso.");
  }
  const {error}=await client.rpc("create_manual_session",{
   p_employee:v.employee_id,
   p_start:start.toISOString(),
   p_end:end.toISOString(),
   p_break:v.break_minutes,
   p_reason:v.reason,
  });
  dbError(error);
  revalidatePath("/admin/asistencia");
  revalidatePath("/admin");
  return {success:"Jornada faltante registrada. Queda marcada como ajustada (sin fotos de tablet)."};
 }catch(e){return failure(e)}
}
export async function deleteAttendanceSession(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const v=z.object({
   session_id:z.uuid(),
   scope:z.enum(["session","exit"]),
   reason:z.string().trim().min(5).max(500),
  }).parse(fields(form));
  const {error}=await client.rpc("delete_attendance_session",{
   p_session:v.session_id,
   p_reason:v.reason,
   p_scope:v.scope,
  });
  dbError(error);
  revalidatePath("/admin/asistencia");
  revalidatePath("/admin","layout");
  return {success:v.scope==="exit"?"Marca de salida eliminada. La jornada quedó abierta.":"Jornada y marcas eliminadas. Quedó registro en Auditoría."};
 }catch(e){return failure(e)}
}
export async function ackAttendanceAlert(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const kind=z.enum(["missing_photo","missing_exit","ot_day"]).parse(form.get("kind"));
  const refId=z.string().trim().min(1).max(120).parse(form.get("ref_id"));
  const {error}=await client.rpc("ack_attendance_alert",{p_kind:kind,p_ref_id:refId,p_note:""});
  dbError(error);
  revalidatePath("/admin/asistencia");
  revalidatePath("/admin","layout");
  return {success:"Aviso marcado como revisado."};
 }catch(e){return failure(e)}
}

export async function ackAttendanceAlertBulk(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const kind=z.enum(["missing_photo","missing_exit","ot_day"]).parse(form.get("kind")||"ot_day");
  const raw=form.getAll("ref_ids").flatMap(v=>String(v).split("\n")).map(s=>s.trim()).filter(Boolean);
  const refs=[...new Set(raw.map(r=>z.string().trim().min(1).max(120).parse(r)))];
  if(!refs.length)throw new Error("Seleccioná al menos un aviso.");
  let ok=0;
  for(const refId of refs){
   const {error}=await client.rpc("ack_attendance_alert",{p_kind:kind,p_ref_id:refId,p_note:""});
   dbError(error);
   ok++;
  }
  revalidatePath("/admin/asistencia");
  revalidatePath("/admin","layout");
  return {success:ok===1
   ?"Aviso marcado como revisado."
   :`${ok} avisos marcados como revisados.`};
 }catch(e){return failure(e)}
}
export async function createPayroll(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const month=z.string().regex(/^\d{4}-\d{2}$/).parse(form.get("month"));const half=z.coerce.number().int().refine((n):n is 1|2=>n===1||n===2).parse(form.get("half"));const company=companySchema.parse(form.get("company"));dateSchema.parse(month+"-01");const {error}=await client.rpc("create_payroll_fortnight",{p_month:month+"-01",p_half:half,p_company:company});dbError(error);revalidatePath("/admin/planilla");return {success:half===1?`1ª quincena de ${company} creada (último día del mes anterior → 14). Revisá marcas del turno nocturno del 14 antes de cerrar el 15.`:`2ª quincena de ${company} creada (15 → penúltimo día del mes). El último día del mes entra en la 1ª siguiente.`}}catch(e){return failure(e)}}
export async function updatePayroll(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{
 const id=z.uuid().parse(form.get("id"));
 const otHours=z.coerce.number().min(0).max(400).parse(form.get("ot_hours")||"0");
 const otDoubleHours=z.coerce.number().min(0).max(400).parse(form.get("ot_double_hours")||"0");
 const otTripleHours=z.coerce.number().min(0).max(400).parse(form.get("ot_triple_hours")||"0");
 const restDayOtHours=z.coerce.number().min(0).max(400).parse(form.get("rest_day_ot_hours")||"0");
 const doubleHours=z.coerce.number().min(0).max(400).parse(form.get("double_hours")||"0");
 const otherPay=crcToCents(String(form.get("other_pay")||"0"));
 const shortage=crcToCents(String(form.get("shortage")||"0"));
 const receipt=crcToCents(String(form.get("receipt")||"0"));
 const otherDeduction=crcToCents(String(form.get("other_deduction")||"0"));
 const note=z.string().max(2000).parse(form.get("note")??"");
 const {error}=await client.rpc("update_payroll_item",{
  p_id:id,p_ot_hours:otHours,p_double_hours:doubleHours,p_other_pay:otherPay,
  p_shortage:shortage,p_receipt:receipt,p_other_deduction:otherDeduction,
  p_note:note,p_reviewed:form.get("reviewed")==="on",
  p_ot_double_hours:otDoubleHours,p_ot_triple_hours:otTripleHours,
  p_rest_day_ot_hours:restDayOtHours,
 });
 dbError(error);revalidatePath("/admin/planilla");return {success:"Conceptos guardados (CCSS recalculada sobre el total de ingresos)."}
}catch(e){return failure(e)}}
export async function closePayroll(_:ActionState,form:FormData):Promise<ActionState>{const {client}=await requireRole("admin");try{const id=z.uuid().parse(form.get("id"));const {error}=await client.rpc("close_payroll",{p_id:id});dbError(error);revalidatePath("/admin/planilla");return {success:"Planilla cerrada. Ya puedes descargar el reporte o enviar las colillas."}}catch(e){return failure(e)}}

export async function sendPayrollPayslips(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const {mailConfigured,sendWithEmailJs}=await import("@/lib/mail/emailjs");
  const {buildPayslipEmailHtml}=await import("@/lib/mail/payslip-html");
  const {formatSlipPeriod,linesFromPayrollItem}=await import("@/components/comprobante-pago");

  if(!mailConfigured()){
   return {error:"Falta configurar EmailJS (SERVICE_ID, TEMPLATE_ID, PUBLIC_KEY y PRIVATE_KEY)."};
  }

  const id=z.uuid().parse(form.get("id"));
  const mode=z.enum(["pending","all"]).parse(form.get("mode")||"pending");

  const {data:run,error:runErr}=await client.from("payroll_runs").select("*").eq("id",id).single();
  dbError(runErr);
  if(!run||run.status!=="closed"){
   return {error:"Solo se pueden enviar colillas de una quincena cerrada."};
  }

  const {data:items,error:itemErr}=await client
   .from("payroll_items")
   .select("*,employees:employee_id(position,department,email)")
   .eq("run_id",id)
   .order("employee_name");
  dbError(itemErr);

  const list=items??[];
  const emailOk=(v:string|null|undefined)=>!!v&&/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(v.trim());

  const targets=list.filter(i=>{
   if(mode==="all")return true;
   return i.email_status!=="sent"&&i.email_status!=="skipped";
  });

  if(!targets.length){
   return {success:"No hay colillas pendientes de enviar."};
  }

  const company=String(run.company??"Gasolinera");
  const companyTitle=`GASOLINERA RÍO TEMPISQUE · ${company.toUpperCase()}`;
  const periodo=formatSlipPeriod(run.period_start,run.period_end);

  let sent=0,failed=0,skipped=0;

  for(const item of targets){
   const emp=Array.isArray(item.employees)?item.employees[0]:item.employees;
   const to=(String(item.employee_email||"").trim()||String((emp as {email?:string}|null)?.email||"").trim()).toLowerCase();

   if(!emailOk(to)){
    const {error}=await client.rpc("mark_payroll_item_email",{
     p_id:item.id,p_status:"skipped",p_error:"Sin correo válido en el empleado",
    });
    dbError(error);
    skipped++;
    continue;
   }

   const position=String((emp as {position?:string}|null)?.position??"");
   const department=String((emp as {department?:string}|null)?.department??company);
   const {income,deductions,info}=linesFromPayrollItem(item);
   const mail=buildPayslipEmailHtml({
    companyName:companyTitle,
    employeeName:item.employee_name,
    employeeCode:item.employee_code,
    department,
    position,
    section:company,
    periodLabel:periodo,
    income,
    deductions,info,
    note:item.note,
   });

   try{
    await sendWithEmailJs({
     toEmail:to,
     toName:item.employee_name,
     subject:mail.subject,
     period:periodo,
     netPay:mail.netPay,
     html:mail.html,
     text:mail.text,
    });
    const {error}=await client.rpc("mark_payroll_item_email",{
     p_id:item.id,p_status:"sent",p_error:"",
    });
    dbError(error);
    sent++;
   }catch(e){
    const msg=e instanceof Error?e.message:"No se pudo enviar";
    const {error}=await client.rpc("mark_payroll_item_email",{
     p_id:item.id,p_status:"failed",p_error:msg.slice(0,500),
    });
    dbError(error);
    failed++;
   }
  }

  revalidatePath("/admin/planilla");
  const parts=[
   sent?`${sent} enviada(s)`:null,
   failed?`${failed} fallida(s)`:null,
   skipped?`${skipped} sin correo`:null,
  ].filter(Boolean);
  if(failed&&!sent)return {error:`No se pudo enviar. ${parts.join(" · ")}`};
  return {success:`Colillas procesadas: ${parts.join(" · ")||"sin cambios"}.`};
 }catch(e){return failure(e)}
}

/** Envía una sola colilla desde la vista previa (borrador o cerrada). Destino editable. */
export async function sendOnePayslip(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const {mailConfigured,sendWithEmailJs}=await import("@/lib/mail/emailjs");
  const {buildPayslipEmailHtml}=await import("@/lib/mail/payslip-html");
  const {formatSlipPeriod,linesFromPayrollItem}=await import("@/components/comprobante-pago");
  const {emailSchema}=await import("@/lib/schemas");

  if(!mailConfigured()){
   return {error:"Falta configurar EmailJS (SERVICE_ID, TEMPLATE_ID, PUBLIC_KEY y PRIVATE_KEY)."};
  }

  const itemId=z.uuid().parse(form.get("item_id"));
  const toOverride=String(form.get("to_email")??"").trim();

  const {data:item,error:itemErr}=await client
   .from("payroll_items")
   .select("*,employees:employee_id(position,department,email),payroll_runs:run_id(id,status,company,period_start,period_end)")
   .eq("id",itemId)
   .single();
  dbError(itemErr);
  if(!item)return {error:"No se encontró el comprobante."};

  const runRaw=item.payroll_runs;
  const run=Array.isArray(runRaw)?runRaw[0]:runRaw;
  if(!run||(run.status!=="draft"&&run.status!=="closed")){
   return {error:"La quincena no está disponible para envío."};
  }

  const emp=Array.isArray(item.employees)?item.employees[0]:item.employees;
  const fallback=(String(item.employee_email||"").trim()||String((emp as {email?:string}|null)?.email||"").trim()).toLowerCase();
  let to:string;
  try{
   to=emailSchema.parse(toOverride||fallback);
  }catch{
   return {error:"Indicá un correo válido en «Enviar a»."};
  }

  const company=String(run.company??"Gasolinera");
  const companyTitle=`GASOLINERA RÍO TEMPISQUE · ${company.toUpperCase()}`;
  const periodo=formatSlipPeriod(run.period_start,run.period_end);
  const position=String((emp as {position?:string}|null)?.position??"");
  const department=String((emp as {department?:string}|null)?.department??company);
  const {income,deductions,info}=linesFromPayrollItem(item);
  const mail=buildPayslipEmailHtml({
   companyName:companyTitle,
   employeeName:item.employee_name,
   employeeCode:item.employee_code,
   department,
   position,
   section:company,
   periodLabel:periodo,
   income,
   deductions,info,
   note:item.note,
  });

  try{
   await sendWithEmailJs({
    toEmail:to,
    toName:item.employee_name,
    subject:mail.subject,
    period:periodo,
    netPay:mail.netPay,
    html:mail.html,
    text:mail.text,
   });
  }catch(e){
   const msg=e instanceof Error?e.message:"No se pudo enviar";
   await markPayrollItemEmail(client,item.id,"failed",msg.slice(0,500));
   revalidatePath("/admin/planilla");
   revalidatePath(`/admin/planilla/${run.id}/reporte`);
   return {error:`No se pudo enviar a ${to}. ${msg.slice(0,200)}`};
  }

  const marked=await markPayrollItemEmail(client,item.id,"sent");
  revalidatePath("/admin/planilla");
  revalidatePath(`/admin/planilla/${run.id}/reporte`);
  const draftNote=run.status==="draft"?" (quincena en borrador)":"";
  if(!marked.ok){
   return {
    success:`Colilla enviada a ${to}${draftNote}. No se pudo guardar el estado: ejecutá en Supabase la migración 202611040001_payroll_payslip_email.sql`,
   };
  }
  return {success:`Colilla enviada a ${to}${draftNote}.`};
 }catch(e){return failure(e)}
}

/** Envío temporal y manual del comprobante de Aguinaldo 2026. */
export async function sendAguinaldo2026Email(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const {mailConfigured,sendWithEmailJs}=await import("@/lib/mail/emailjs");
  const {buildAguinaldo2026EmailHtml}=await import("@/lib/mail/aguinaldo-2026-html");

  if(!mailConfigured()){
   return {error:"Falta configurar EmailJS (SERVICE_ID, TEMPLATE_ID, PUBLIC_KEY y PRIVATE_KEY)."};
  }

  const employeeId=z.uuid().parse(form.get("employee_id"));
  const company=companySchema.parse(form.get("company"));
  const amountCents=crcToCents(String(form.get("amount")??""));
  if(!Number.isSafeInteger(amountCents)||amountCents<=0){
   return {error:"Indicá un monto de aguinaldo mayor que cero."};
  }

  const {data:employee,error}=await client
   .from("employees")
   .select("id,code,full_name,email,department,position,active")
   .eq("id",employeeId)
   .eq("department",company)
   .eq("active",true)
   .single();
  dbError(error);
  if(!employee)return {error:"No se encontró el colaborador activo en la sociedad seleccionada."};

  let to:string;
  try{
   to=emailSchema.parse(employee.email);
  }catch{
   return {error:`${employee.full_name} no tiene un correo válido registrado.`};
  }

  const mail=buildAguinaldo2026EmailHtml({
   employeeName:employee.full_name,
   employeeCode:employee.code,
   company,
   position:employee.position??"",
   amountCents,
  });
  try{
   await sendWithEmailJs({
    toEmail:to,
    toName:employee.full_name,
    subject:mail.subject,
    period:"01-12-2025 al 30-11-2026",
    netPay:mail.netPay,
    html:mail.html,
    text:mail.text,
   });
  }catch(e){
   const message=e instanceof Error?e.message:"No se pudo enviar";
   return {error:`No se pudo enviar a ${to}. ${message.slice(0,200)}`};
  }

  return {success:`Comprobante de Aguinaldo 2026 enviado a ${to}.`};
 }catch(e){return failure(e)}
}

export async function deletePayroll(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const confirm=z.string().trim().min(1).parse(form.get("confirm"));
  const {error}=await client.rpc("delete_payroll_run",{p_id:id,p_confirm:confirm});
  dbError(error);
  revalidatePath("/admin/planilla");
  revalidatePath("/admin/planilla/historial");
  return {success:"Quincena eliminada. Podés crear otra cuando quieras."};
 }catch(e){return failure(e)}
}

export async function syncPayrollOt(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const {data,error}=await client.rpc("sync_payroll_ot_from_attendance",{p_run_id:id});
  dbError(error);
  revalidatePath("/admin/planilla");
  revalidatePath("/admin/asistencia");
  const pending=typeof data==="object"&&data&&"pending" in data?Number((data as {pending:number}).pending):0;
  const holidayDays=typeof data==="object"&&data&&"holiday_days" in data?Number((data as {holiday_days:number}).holiday_days):0;
  const holidayNote=holidayDays>0
   ?` · ${holidayDays} jornada(s) en feriado: recargo ordinario + extras feriado 3× aplicados.`
   :".";
  return {success:pending>0
   ?`Asistencia sincronizada. ${pending} empleado(s) con horas extra pendientes de aprobar${holidayNote}`
   :`Asistencia sincronizada. No hay horas extra nuevas por aprobar${holidayNote}`};
 }catch(e){return failure(e)}
}

export async function approvePayrollOt(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const hoursRaw=String(form.get("hours")||"");
  const hours=hoursRaw===""?null:z.coerce.number().min(0).max(400).parse(hoursRaw);
  const {error}=await client.rpc("approve_payroll_ot",{p_item_id:id,p_hours:hours});
  dbError(error);
  revalidatePath("/admin/planilla");
  revalidatePath("/admin/asistencia");
  return {success:"Horas extra aprobadas e incluidas en el neto."};
 }catch(e){return failure(e)}
}

export async function rejectPayrollOt(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const {error}=await client.rpc("reject_payroll_ot",{p_item_id:id});
  dbError(error);
  revalidatePath("/admin/asistencia");
  revalidatePath("/admin/planilla");
  return {success:"Horas extra rechazadas (no se pagan)."};
 }catch(e){return failure(e)}
}

function parseOtItemIds(form:FormData){
 const raw=form.getAll("ids").flatMap(v=>String(v).split(",")).map(s=>s.trim()).filter(Boolean);
 const ids=[...new Set(raw.map(id=>z.uuid().parse(id)))];
 if(!ids.length)throw new Error("Seleccioná al menos un empleado.");
 return ids;
}

export async function approvePayrollOtBulk(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const ids=parseOtItemIds(form);
  let ok=0;
  for(const id of ids){
   const {error}=await client.rpc("approve_payroll_ot",{p_item_id:id,p_hours:null});
   dbError(error);
   ok++;
  }
  revalidatePath("/admin/planilla");
  revalidatePath("/admin/asistencia");
  return {success:ok===1
   ?"Horas extra aprobadas e incluidas en el neto."
   :`${ok} empleados con horas extra aprobadas.`};
 }catch(e){return failure(e)}
}

export async function rejectPayrollOtBulk(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const ids=parseOtItemIds(form);
  let ok=0;
  for(const id of ids){
   const {error}=await client.rpc("reject_payroll_ot",{p_item_id:id});
   dbError(error);
   ok++;
  }
  revalidatePath("/admin/asistencia");
  revalidatePath("/admin/planilla");
  return {success:ok===1
   ?"Horas extra rechazadas (no se pagan)."
   :`${ok} empleados con horas extra rechazadas.`};
 }catch(e){return failure(e)}
}

export async function createAguinaldo(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const year=z.coerce.number().int().min(2000).max(2100).parse(form.get("year"));
  const company=companySchema.parse(form.get("company"));
  const {error}=await client.rpc("create_aguinaldo_run",{p_year:year,p_company:company});
  dbError(error);
  revalidatePath("/admin/planilla/aguinaldo");
  return {success:`Aguinaldo ${year} de ${company} creado. Revisá la acumulación desde quincenas cerradas.`};
 }catch(e){return failure(e)}
}

export async function syncAguinaldo(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const {data,error}=await client.rpc("sync_aguinaldo_run",{p_run_id:id});
  dbError(error);
  revalidatePath("/admin/planilla/aguinaldo");
  const n=typeof data==="object"&&data&&"employees" in data?Number((data as {employees:number}).employees):0;
  return {success:n>0
   ?`Acumulación actualizada: ${n} empleado(s) con quincenas cerradas en el período.`
   :"No hay quincenas cerradas en el período para esta sociedad."};
 }catch(e){return failure(e)}
}

export async function updateAguinaldoItem(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const adjustment=crcToCentsSigned(String(form.get("adjustment")||"0"));
  const note=z.string().max(2000).parse(form.get("note")??"");
  const {error}=await client.rpc("update_aguinaldo_item",{
   p_id:id,
   p_adjustment_cents:adjustment,
   p_note:note,
   p_reviewed:form.get("reviewed")==="on",
  });
  dbError(error);
  revalidatePath("/admin/planilla/aguinaldo");
  return {success:"Ítem de aguinaldo guardado."};
 }catch(e){return failure(e)}
}

export async function closeAguinaldo(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const {error}=await client.rpc("close_aguinaldo_run",{p_id:id});
  dbError(error);
  revalidatePath("/admin/planilla/aguinaldo");
  return {success:"Aguinaldo cerrado. Ya podés proceder con el pago."};
 }catch(e){return failure(e)}
}

export async function deleteAguinaldo(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const confirm=z.string().trim().min(1).parse(form.get("confirm"));
  const {error}=await client.rpc("delete_aguinaldo_run",{p_id:id,p_confirm:confirm});
  dbError(error);
  revalidatePath("/admin/planilla/aguinaldo");
  return {success:"Corrida de aguinaldo eliminada."};
 }catch(e){return failure(e)}
}

export async function updateEmployee(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const raw={
   ...fields(form),
   exempt_from_ccss:form.get("exempt_from_ccss")==="on",
   pay_by_hours:form.get("pay_by_hours")==="on",
   night_shift:form.get("night_shift")==="on",
  };
  const v=z.object({
   id:z.uuid(),
   full_name:z.string().trim().min(3).max(120),
   department:companySchema,
   position:z.string().trim().min(2).max(80),
   salary:z.string().optional().default("0"),
   hourly_rate:z.string().optional().default("0"),
   hired_on:dateSchema,
   cedula:cedulaSchema,
   email:emailSchema,
   hours_month:z.coerce.number().min(1).max(400).default(243.36),
   exempt_from_ccss:z.coerce.boolean().default(false),
   pay_by_hours:z.coerce.boolean().default(false),
   night_shift:z.coerce.boolean().default(false),
  }).superRefine((val,ctx)=>{
   if(val.pay_by_hours){
    if(!val.hourly_rate||val.hourly_rate==="0"||!/^\d{1,9}(\.\d{1,2})?$/.test(val.hourly_rate)){
     ctx.addIssue({code:"custom",message:"Indicá el precio por hora (CRC).",path:["hourly_rate"]});
    }
   }else if(!val.salary||!/^\d{1,9}(\.\d{1,2})?$/.test(val.salary)){
    ctx.addIssue({code:"custom",message:"Indicá el salario mensual (CRC).",path:["salary"]});
   }
  }).parse(raw);
  const {error}=await client.rpc("update_employee",{
   p_id:v.id,
   p_name:v.full_name,
   p_department:v.department,
   p_position:v.position,
   p_salary:v.pay_by_hours?0:crcToCents(v.salary||"0"),
   p_hired_on:v.hired_on,
   p_cedula:v.cedula,
   p_email:v.email,
   p_hours_month:v.hours_month,
   p_exempt_ccss:v.pay_by_hours?true:v.exempt_from_ccss,
   p_pay_by_hours:v.pay_by_hours,
   p_hourly_rate:v.pay_by_hours?crcToCents(v.hourly_rate||"0"):0,
   p_night_shift:v.night_shift,
  });
  dbError(error);
  revalidatePath("/admin/empleados");
  return {success:"Datos actualizados. Las planillas existentes conservan su información histórica."};
 }catch(e){return failure(e)}
}

