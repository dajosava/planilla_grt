import Link from "next/link";
import {dateTime,titleCaseName} from "@/lib/format";
import {shortDate,type IncapacityPunch,type IncapacityRecord} from "@/lib/incapacities";

export function IncapacityPunchAlert({punches,showModuleLink=true}:{punches:IncapacityPunch[];showModuleLink?:boolean}){
 if(!punches.length)return null;
 return (
  <div className="alert error inc-alert" role="alert">
   <strong>⚠ {punches.length===1?"1 jornada marcada":`${punches.length} jornadas marcadas`} durante una incapacidad</strong>
   <p>Revisá si la marca o las fechas de la boleta son correctas. Con la incapacidad aprobada, esas horas no generan pago automático. Si corresponde pagarlas, agregalas a mano en Planilla.</p>
   <ul>
    {punches.slice(0,10).map(p=>(
     <li key={p.session_id}>
      <Link className="text-link" prefetch={false} href={`/admin/asistencia?${new URLSearchParams({desde:p.work_date,hasta:p.work_date,empleado:p.employee_id,sesion:p.session_id})}`}>
       {titleCaseName(p.full_name)} ({p.code}) · {dateTime(p.started_at)}
      </Link>
      {` · ${p.incapacity_type} boleta ${p.certificate_number}${p.status==="pending"?" (pendiente)":""}`}
     </li>
    ))}
   </ul>
   {punches.length>10?<p>Y {punches.length-10} más.</p>:null}
   {showModuleLink?<Link className="text-link" href="/admin/incapacidades" prefetch={false}>Ir a Incapacidades</Link>:null}
  </div>
 );
}

export type AttendanceIncapacity=Pick<IncapacityRecord,"id"|"employee_id"|"incapacity_type"|"certificate_number"|"start_date"|"end_date"|"status">;

export function IncapacityAttendance({active,names}:{active:AttendanceIncapacity[];names:Map<string,string>}){
 if(!active.length)return null;
 return (
  <div className="alert inc-alert" role="status">
   <strong>Ausencias justificadas por incapacidad</strong>
   <ul>
    {active.map(c=>(
     <li key={c.id}>
      {names.get(c.employee_id)??"Empleado"} · Incapacidad {c.incapacity_type} · {shortDate(c.start_date)}{c.end_date!==c.start_date?` → ${shortDate(c.end_date)}`:""}{c.status==="pending"?" (pendiente de aprobar)":""}
     </li>
    ))}
   </ul>
   <Link className="text-link" href="/admin/incapacidades" prefetch={false}>Ir a Incapacidades</Link>
  </div>
 );
}
