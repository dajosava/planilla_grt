import {Suspense} from "react";
import Link from "next/link";
import {IncapacitySection} from "./incapacity-section";
import {Clock3,SlidersHorizontal} from "lucide-react";
import {requireRole} from "@/lib/auth";
import {Heading,CollapsiblePanel,Table,Empty} from "@/components/admin-ui";
import {AckAttendanceAlert} from "@/components/ack-attendance-alert";
import {AlertsOtBulkTable,type AlertOtRow} from "@/components/alerts-ot-bulk-table";
import {AttendanceOtAlert,type AttendanceOtItem} from "@/components/attendance-ot-alert";
import {AttendanceFilters} from "@/components/attendance-filters";
import {AttendanceLoadingGate} from "@/components/attendance-loading-gate";
import {dateTime,dateCR,todayCR,labels,titleCaseName} from "@/lib/format";

export const maxDuration=25;

const MAX_OPEN_HOURS=12;
const SESSION_COLS="id,employee_id,started_at,ended_at,break_seconds,worked_hours,adjusted";

const addDays=(date:string,days:number)=>{
 const d=new Date(date+"T00:00:00Z");
 d.setUTCDate(d.getUTCDate()+days);
 return d.toISOString().slice(0,10);
};
const startCR=(date:string)=>new Date(date+"T00:00:00-06:00").toISOString();
const openHours=(start:string)=>(Date.now()-new Date(start).getTime())/3600000;

type SessRow={
 id:string;
 employee_id:string;
 started_at:string;
 ended_at:string|null;
 break_seconds:number|null;
 worked_hours:number|null;
 adjusted:boolean|null;
};

/**
 * Vista “Solo alertas”: misma ventana y mismas reglas que el badge del menú
 * (sin salida + sin foto + OT por jornada CR vía RPC lite).
 */
export async function AsistenciaAlertsOnly({employee}:{employee:string}){
 const {client}=await requireRole("admin");
 const today=todayCR();
 const alertWindowFrom=addDays(today,-6);
 const clearHref=`/admin/asistencia?${new URLSearchParams({desde:today,hasta:today})}`;

 type EmpRow={id:string;code:string;full_name:string};
 type MissingRow={
  id:string;
  session_id:string;
  employee_id:string;
  kind:string;
  occurred_at:string;
 };

 let openData:SessRow[]=[];
 let empData:EmpRow[]=[];
 let acksData:{kind:string;ref_id:string}[]=[];
 let noPhoto:MissingRow[]=[];
 let otItems:AttendanceOtItem[]=[];
 let loadWarning:string|null=null;
 let otRpcMissing=false;

 try{
  let missingQ=client.from("punch_photos")
   .select("event_id,status,attendance_events!inner(id,session_id,employee_id,kind,occurred_at)")
   .eq("status","missing")
   .gte("attendance_events.occurred_at",startCR(alertWindowFrom))
   .lt("attendance_events.occurred_at",startCR(addDays(today,1)))
   .limit(30);
  if(employee)missingQ=missingQ.eq("attendance_events.employee_id",employee);

  const [open,emp,acks,missing,otLite]=await Promise.all([
   client.from("effective_sessions").select(SESSION_COLS)
    .is("ended_at",null)
    .order("started_at")
    .limit(40),
   client.from("employees").select("id,code,full_name").order("full_name").limit(200),
   client.from("attendance_alert_acks").select("kind,ref_id")
    .in("kind",["missing_photo","missing_exit","ot_day"])
    .limit(300),
   missingQ,
   client.rpc("list_attendance_ot_day_alerts_lite",{p_from:alertWindowFrom,p_to:today}),
  ]);

  if(open.error||emp.error){
   loadWarning="No se pudieron cargar todos los avisos. Reintentá o filtrá por empleado.";
  }
  openData=(open.data??[]) as SessRow[];
  empData=(emp.data??[]) as EmpRow[];
  acksData=(acks.data??[]) as {kind:string;ref_id:string}[];

  const ackedPhoto=new Set(acksData.filter(a=>a.kind==="missing_photo").map(a=>a.ref_id));
  noPhoto=((missing.data??[]) as {event_id:string;attendance_events:unknown}[]).flatMap(row=>{
   const ev=Array.isArray(row.attendance_events)?row.attendance_events[0]:row.attendance_events;
   if(!ev||typeof ev!=="object")return [];
   const e=ev as Record<string,unknown>;
   const id=String(e.id??"");
   if(!id||ackedPhoto.has(id))return [];
   return [{
    id,
    session_id:String(e.session_id??""),
    employee_id:String(e.employee_id??""),
    kind:String(e.kind??""),
    occurred_at:String(e.occurred_at??""),
   }];
  });

  if(otLite.error){
   const msg=otLite.error.message??"";
   otRpcMissing=/list_attendance_ot_day_alerts_lite|schema cache|Could not find the function/i.test(msg);
   loadWarning=otRpcMissing
    ?"Falta aplicar la migración 202611300003_list_ot_alerts_lite.sql (lista de extras = badge)."
    :(loadWarning??"No se pudieron cargar las horas extra pendientes.");
  }else if(otLite.data&&typeof otLite.data==="object"){
   const payload=otLite.data as {items?:AttendanceOtItem[];ok?:boolean};
   let items=(payload.items??[]) as AttendanceOtItem[];
   if(employee)items=items.filter(i=>i.employee_id===employee);
   otItems=items.slice(0,80);
  }
 }catch{
  loadWarning="Hubo un problema de conexión al cargar avisos.";
 }

 const ackedExit=new Set(acksData.filter(a=>a.kind==="missing_exit").map(a=>a.ref_id));
 const names=new Map(empData.map(e=>[e.id,`${titleCaseName(e.full_name)} (${e.code})`]));
 const missingExit=(s:SessRow)=>
  !s.ended_at&&(s.started_at<startCR(today)||openHours(s.started_at)>MAX_OPEN_HOURS);
 const alerts=openData.filter(s=>missingExit(s)&&!ackedExit.has(s.id)&&(!employee||s.employee_id===employee));

 const editRows:AlertOtRow[]=alerts.map(s=>({
  id:s.id,
  employeeLabel:names.get(s.employee_id)??"Empleado",
  startedAt:s.started_at,
  endedAt:s.ended_at,
  hours:s.worked_hours===null?null:Number(s.worked_hours),
  isOt:false,
  isMissing:true,
  otPending:false,
  otRef:`${s.employee_id}|${dateCR(s.started_at)}`,
  breakMinutes:Math.round(Number(s.break_seconds??0)/60),
 }));

 const otPeople=new Set(otItems.map(i=>i.employee_id)).size;
 const totalShown=alerts.length+noPhoto.length+otItems.length;

 const presets=[
  {label:"Hoy",from:today,to:today},
  {label:"Ayer",from:addDays(today,-1),to:addDays(today,-1)},
  {label:"Últimos 5 días",from:addDays(today,-4),to:today},
  {label:"Este mes",from:today.slice(0,8)+"01",to:today},
 ];

 return <div className="attendance-board">
  <Heading title="Asistencia"/>

  <AttendanceLoadingGate paramsKey={`alerts|${employee}|${alertWindowFrom}|${otItems.length}`}>
   <div className="attendance-topbar">
    <AttendanceFilters
     presets={presets}
     from={alertWindowFrom}
     to={today}
     today={today}
     employee={employee}
     employees={empData.map(e=>({id:e.id,full_name:titleCaseName(e.full_name),code:e.code}))}
     soloAlertas
     alertWindowFrom={alertWindowFrom}
    />
    <nav className="attendance-section-tabs" aria-label="Secciones de asistencia">
     <Link
      href={`/admin/asistencia?${new URLSearchParams({desde:today,hasta:today,tab:"ajustes",...(employee?{empleado:employee}:{})})}`}
      prefetch={false}
      className="button"
     >
      <SlidersHorizontal size={14} aria-hidden="true"/>Ajustes de jornada
     </Link>
     <Link
      href={`/admin/asistencia?${new URLSearchParams({desde:alertWindowFrom,hasta:today,alerta:"1",...(employee?{empleado:employee}:{})})}`}
      prefetch={false}
      className="button active"
      aria-current="page"
     >
      <Clock3 size={14} aria-hidden="true"/>Jornadas
     </Link>
    </nav>
   </div>
   <div className="attendance-scroll">

   {loadWarning?(
    <p className="alert error" role="status">{loadWarning}</p>
   ):null}

   <p className="muted small">
    Vista rápida ({alertWindowFrom} → {today}): mismos avisos que el badge del menú
    {totalShown>0?` · ${totalShown} en pantalla`:""}.
    {" "}
    <Link href={clearHref} prefetch={false} className="text-link">Ver todas · Hoy</Link>
   </p>

   <Suspense fallback={null}>
    <IncapacitySection from={alertWindowFrom} to={today} employee={employee}/>
   </Suspense>

   {alerts.length>0&&(
    <section className="panel attendance-alerts" role="alert">
     <h2>⚠ {alerts.length===1?"1 jornada sin marca de salida":`${alerts.length} jornadas sin marca de salida`}</h2>
     <Table headers={["Empleado","Entrada","Tiempo abierta","Acción"]}>
      {alerts.map(s=>{
       const day=dateCR(s.started_at);
       const filterHref=`/admin/asistencia?${new URLSearchParams({
        desde:day,hasta:day,empleado:s.employee_id,sesion:s.id,
       })}`;
       return (
        <tr key={s.id} className="alert-exit-row">
         <td>
          <Link href={filterHref} prefetch={false} className="alert-exit-filter-link">
           <strong>{names.get(s.employee_id)}</strong>
          </Link>
         </td>
         <td>
          <Link href={filterHref} prefetch={false} className="alert-exit-filter-link">{dateTime(s.started_at)}</Link>
         </td>
         <td>
          <span className="badge pending">{Math.floor(openHours(s.started_at))} h sin salida</span>
         </td>
         <td className="alert-row-actions">
          <AckAttendanceAlert kind="missing_exit" refId={s.id} label="Aceptar aviso"/>
         </td>
        </tr>
       );
      })}
     </Table>
    </section>
   )}

   {noPhoto.length>0&&(
    <section className="panel attendance-alerts">
     <h2>📷 {noPhoto.length===1?"1 marca sin foto":`${noPhoto.length} marcas sin foto`}</h2>
     <Table headers={["Empleado","Marca","Hora","Acción"]}>
      {noPhoto.map(p=>(
       <tr key={p.id}>
        <td><strong>{names.get(p.employee_id)}</strong></td>
        <td>{labels[p.kind]??p.kind}</td>
        <td>{dateTime(p.occurred_at)}</td>
        <td className="alert-row-actions">
         <AckAttendanceAlert kind="missing_photo" refId={p.id} label="Aceptar aviso"/>
        </td>
       </tr>
      ))}
     </Table>
    </section>
   )}

   {otItems.length>0?(
    <AttendanceOtAlert items={otItems} people={otPeople}/>
   ):!otRpcMissing&&alerts.length===0&&noPhoto.length===0?(
    <CollapsiblePanel title={`Avisos · ${alertWindowFrom} → ${today}`} open>
     <Empty text="No hay avisos pendientes en esta ventana (coincide con el badge si está en 0)."/>
    </CollapsiblePanel>
   ):null}

   {editRows.length>0?(
    <CollapsiblePanel title="Cerrar / editar jornadas abiertas" open={false}>
     <AlertsOtBulkTable rows={editRows}/>
    </CollapsiblePanel>
   ):null}
   </div>
  </AttendanceLoadingGate>
 </div>;
}
