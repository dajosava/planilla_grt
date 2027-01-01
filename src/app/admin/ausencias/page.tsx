import Link from "next/link";
import {requireRole} from "@/lib/auth";
import {employees} from "@/lib/data";
import {Heading} from "@/components/admin-ui";
import {AbsenceBoard,type AbsenceEmployee,type AbsenceRecord} from "@/components/absence-board";
import {titleCaseName,todayCR} from "@/lib/format";
import {syncVacationAccrual} from "@/lib/vacation-accrual";

async function loadHolidays(client:Awaited<ReturnType<typeof requireRole>>["client"],years:number[]){
 const dates=new Set<string>();
 for(const year of years){
  try{
   const {data}=await client.rpc("list_holidays",{p_year:year});
   if(data&&typeof data==="object"&&Array.isArray((data as {holidays?:unknown}).holidays)){
    for(const row of (data as {holidays:Record<string,unknown>[]}).holidays){
     const date=String(row.date??"").slice(0,10);
     if(/^\d{4}-\d{2}-\d{2}$/.test(date))dates.add(date);
    }
   }
  }catch{/* RPC aún no migrado */}
 }
 return [...dates];
}

export default async function Page(){
 const {client}=await requireRole("admin");
 await syncVacationAccrual(client);
 const year=Number(todayCR().slice(0,4));
 const [list,{data,error},holidays]=await Promise.all([
  employees(),
  client.from("absences").select("*,employees(full_name,department)").order("starts_on",{ascending:false}).limit(100),
  loadHolidays(client,[year-1,year,year+1]),
 ]);
 if(error)throw new Error("No se pudieron cargar las ausencias");

 const staff:AbsenceEmployee[]=list.filter(e=>e.active).map(e=>({
  id:e.id,
  code:e.code,
  full_name:titleCaseName(e.full_name),
  department:e.department,
  vacation_balance:Number(e.vacation_balance??0),
  monthly_salary_cents:Number(e.monthly_salary_cents??0),
  pay_by_hours:Boolean(e.pay_by_hours),
 }));

 const records:AbsenceRecord[]=(data??[]).map(row=>{
  const emp=Array.isArray(row.employees)?row.employees[0]:row.employees;
  return {
   id:row.id,
   employee_id:row.employee_id,
   employee_name:titleCaseName(emp?.full_name??"Empleado"),
   department:emp?.department??"",
   kind:row.kind,
   starts_on:row.starts_on,
   ends_on:row.ends_on,
   vacation_days:Number(row.vacation_days??0),
   unpaid_days:Number(row.unpaid_days??0),
   note:row.note??"",
   status:row.status,
  };
 });

 return <>
  <Heading title="Vacaciones y ausencias" description="Registra novedades, aprueba vacaciones contra el saldo y rebaja ausencias injustificadas de la quincena."/>
  {records.some(r=>r.kind==="sick")?<p className="alert" role="status">Las incapacidades sin clasificar son registros anteriores y no afectan la planilla. Si deben rebajarse, registralas de nuevo en <Link className="text-link" href="/admin/incapacidades">Incapacidades</Link>.</p>:null}
  <AbsenceBoard employees={staff} records={records} holidays={holidays}/>
 </>;
}
