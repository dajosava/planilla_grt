import Link from "next/link";
import {requireRole} from "@/lib/auth";
import {AttendanceOtAlert,type AttendanceOtItem} from "@/components/attendance-ot-alert";

function daysBetween(a:string,b:string){
 const ms=Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z");
 return Math.floor(ms/86400000)+1;
}

/** Carga OT en Suspense. Solo rangos cortos: el RPC es pesado y tumba Netlify. */
export async function OtAlertsSection({
 from,
 to,
 employee,
}:{
 from:string;
 to:string;
 employee:string;
}){
 if(daysBetween(from,to)>2){
  return (
   <p className="muted small">
    El panel de horas extra exactas solo corre en Hoy/Ayer. Usá{" "}
    <Link href={`/admin/asistencia?alerta=1`} prefetch={false} className="text-link">Solo alertas</Link>
    {" "}para un resumen liviano de varios días.
   </p>
  );
 }

 try{
  const {client}=await requireRole("admin");
  const {data,error}=await client.rpc("list_attendance_ot_alerts",{p_from:from,p_to:to});
  if(error||!data||typeof data!=="object")return null;

  const otData=data as {items?:AttendanceOtItem[];people?:number};
  let items=(otData.items??[]) as AttendanceOtItem[];
  if(employee)items=items.filter(i=>i.employee_id===employee);
  items=items.slice(0,40);
  if(!items.length)return null;

  const people=employee?(items.length?1:0):Number(otData.people??0);
  const otHours=items.reduce((s,i)=>s+Number(i.ot_hours||0),0);
  return <AttendanceOtAlert items={items} people={people} otHours={otHours}/>;
 }catch{
  return null;
 }
}
