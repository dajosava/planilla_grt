import {requireRole} from "@/lib/auth";
import {employees} from "@/lib/data";
import {Heading} from "@/components/admin-ui";
import {AbsenceBoard,type AbsenceEmployee,type AbsenceRecord} from "@/components/absence-board";
import {titleCaseName,todayCR} from "@/lib/format";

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
 const year=Number(todayCR().slice(0,4));
 const [list,{data,error},holidays]=await Promise.all([
  employees(),
  client.from("absences").select("id,employee_id,kind,starts_on,ends_on,vacation_days,note,status,employees(full_name,department)").order("starts_on",{ascending:false}).limit(100),
  loadHolidays(client,[year-1,year,year+1]),
 ]);
 if(error)throw new Error("No se pudieron cargar las ausencias");

 const staff:AbsenceEmployee[]=list.filter(e=>e.active).map(e=>({
  id:e.id,
  code:e.code,
  full_name:titleCaseName(e.full_name),
  department:e.department,
  vacation_balance:Number(e.vacation_balance??0),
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
   note:row.note??"",
   status:row.status,
  };
 });

 return <>
  <Heading title="Vacaciones y ausencias" description="Registra novedades y aprueba las vacaciones contra el saldo disponible."/>
  <AbsenceBoard employees={staff} records={records} holidays={holidays}/>
 </>;
}
