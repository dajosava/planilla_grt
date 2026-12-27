"use client";

import {Filter} from "lucide-react";
import {useAdminBadges} from "@/components/admin-badges";
import {useAttendanceNavigate} from "@/components/attendance-loading-gate";

type Preset={label:string;from:string;to:string};
type EmployeeOpt={id:string;full_name:string;code:string};

/** Filtros de tiempo: activan la animación de carga en cada cambio. */
export function AttendanceFilters({
 presets,
 from,
 to,
 today,
 employee,
 employees,
 soloAlertas=false,
 alertWindowFrom,
 tab="jornadas",
 showAlertasFilter=true,
}:{
 presets:Preset[];
 from:string;
 to:string;
 today:string;
 employee:string;
 employees:EmployeeOpt[];
 /** Solo jornadas con aviso (sin salida, sin foto, extras). */
 soloAlertas?:boolean;
 /** Inicio de la ventana de 7 días del contador global. */
 alertWindowFrom:string;
 /** Conserva la pestaña al filtrar (jornadas | ajustes). */
 tab?: "jornadas"|"ajustes";
 /** Ocultar "Solo alertas" (p. ej. en ajustes de jornada). */
 showAlertasFilter?:boolean;
}){
 const navigate=useAttendanceNavigate();
 const {attendance:alertCount}=useAdminBadges();

 function hrefFor(desde:string,hasta:string,opts?:{empleado?:string;alerta?:boolean}){
  const p=new URLSearchParams({desde,hasta});
  const emp=opts?.empleado??employee;
  if(emp)p.set("empleado",emp);
  const keepAlertas=opts?.alerta??soloAlertas;
  if(keepAlertas)p.set("alerta","1");
  if(tab==="ajustes")p.set("tab","ajustes");
  return `/admin/asistencia?${p}`;
 }

 function onFilterSubmit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();
  const fd=new FormData(e.currentTarget);
  const desde=String(fd.get("desde")??"").trim()||today;
  const hasta=String(fd.get("hasta")??"").trim()||today;
  const emp=String(fd.get("empleado")??"").trim();
  navigate(hrefFor(desde,hasta,{empleado:emp,alerta:false}));
 }

 function toggleAlertas(){
  if(soloAlertas){
   navigate(hrefFor(today,today,{alerta:false}));
   return;
  }
  // Misma ventana que el badge del menú, con queries acotados en el server.
  navigate(hrefFor(alertWindowFrom,today,{alerta:true}));
 }

 return (
  <div className="attendance-toolbar-filters">
   <div className="attendance-filter-presets" role="group" aria-label="Filtros rápidos">
    {presets.map(p=>(
     <button
      key={p.label}
      type="button"
      className={`badge${p.from===from&&p.to===to?" selected":""}`}
      aria-pressed={p.from===from&&p.to===to}
      onClick={()=>navigate(hrefFor(p.from,p.to,{alerta:false}))}
     >
      {p.label}
     </button>
    ))}
    {showAlertasFilter?(
     <button
      type="button"
      className={`badge alerts-filter${soloAlertas?" selected":""}`}
      aria-pressed={soloAlertas}
      title={`Muestra los ${alertCount} avisos activos de los últimos 7 días (mismo total que el menú)`}
      onClick={toggleAlertas}
     >
      {soloAlertas?"Ver todas":"Solo alertas"}
      {alertCount>0?(
       <span className="alerts-filter-count" aria-label={`${alertCount} avisos`}>
        {alertCount}
       </span>
      ):null}
     </button>
    ):null}
   </div>
   <form className="attendance-filters" onSubmit={onFilterSubmit} key={`${from}|${to}|${employee}|${tab}`}>
    <label>Desde<input type="date" name="desde" defaultValue={from} max={today}/></label>
    <label>Hasta<input type="date" name="hasta" defaultValue={to} max={today}/></label>
    <label>Empleado
     <select name="empleado" defaultValue={employee}>
      <option value="">Todos</option>
      {employees.map(e=>(
       <option key={e.id} value={e.id}>{e.full_name} ({e.code})</option>
      ))}
     </select>
    </label>
    <button type="submit" className="secondary"><Filter size={14} aria-hidden="true"/>Filtrar</button>
   </form>
  </div>
 );
}
