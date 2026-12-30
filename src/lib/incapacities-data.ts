import type {requireRole} from "@/lib/auth";
import {titleCaseName} from "@/lib/format";
import type {AttendanceIncapacity as ActiveIncapacity} from "@/components/incapacity-alerts";
import type {IncapacityPunch,IncapacityRecord} from "@/lib/incapacities";

type DbClient=Awaited<ReturnType<typeof requireRole>>["client"];

export const isMissingMigration=(e:{code?:string;message?:string}|null)=>
 !!e&&(["42P01","42883","PGRST202","PGRST205"].includes(e.code??"")||/schema cache|does not exist/i.test(e.message??""));

export async function loadIncapacities(client:DbClient,range?:{start:string;end:string}){
 let q=client.from("incapacities").select("*,employees(full_name,code,cedula,department)").order("start_date",{ascending:false});
 q=range?q.eq("status","approved").lte("start_date",range.end).gte("end_date",range.start):q.limit(500);
 const {data,error}=await q;
 const records:IncapacityRecord[]=(data??[]).map(r=>{
  const e=Array.isArray(r.employees)?r.employees[0]:r.employees;
  return {
   id:r.id,employee_id:r.employee_id,
   employee_name:titleCaseName(e?.full_name??"Empleado"),employee_code:e?.code??"",cedula:e?.cedula??"",department:e?.department??"",
   incapacity_type:r.incapacity_type,certificate_number:r.certificate_number,
   start_date:r.start_date,end_date:r.end_date,total_days:Number(r.total_days),
   parent_incapacity_id:r.parent_incapacity_id,prior_days:Number(r.prior_days),pay_by_hours:!!r.pay_by_hours,
   monthly_base_cents:Number(r.monthly_base_cents),
   ins_minimum_daily_cents:r.ins_minimum_daily_cents==null?null:Number(r.ins_minimum_daily_cents),
   employer_subsidy_cents:Number(r.employer_subsidy_cents),external_subsidy_cents:Number(r.external_subsidy_cents),
   document_url:r.document_url,skip_closed_periods:!!r.skip_closed_periods,note:r.note??"",status:r.status,
  };
 });
 return {records,error,missing:isMissingMigration(error)};
}

/** Consulta liviana para Asistencia y Planilla; sin migración devuelve vacío. */
export async function loadIncapacityActivity(client:DbClient,from:string,to:string,employee=""){
 try{
  let q=client.from("incapacities").select("id,employee_id,incapacity_type,certificate_number,start_date,end_date,status")
   .neq("status","cancelled").lte("start_date",to).gte("end_date",from).order("start_date").limit(100);
  if(employee)q=q.eq("employee_id",employee);
  const {data,error}=await q;
  const active=(error?[]:data??[]) as ActiveIncapacity[];
  if(!active.length)return {active,punches:[] as IncapacityPunch[]};
  const res=await client.rpc("list_incapacity_punches",{p_from:from,p_to:to});
  const punches=(Array.isArray(res.data)?res.data:[]) as IncapacityPunch[];
  return {active,punches:employee?punches.filter(p=>p.employee_id===employee):punches};
 }catch{
  return {active:[] as ActiveIncapacity[],punches:[] as IncapacityPunch[]};
 }
}
