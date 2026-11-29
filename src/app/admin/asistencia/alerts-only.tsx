import Link from "next/link";
import {requireRole} from "@/lib/auth";
import {Heading,CollapsiblePanel,Table,Empty} from "@/components/admin-ui";
import {AckAttendanceAlert} from "@/components/ack-attendance-alert";
import {Badge} from "@/components/ui/badge";
import {DeleteAttendance} from "@/components/delete-attendance";
import {EditSessionModal} from "@/components/edit-session-modal";
import {AttendanceFilters} from "@/components/attendance-filters";
import {AttendanceLoadingGate} from "@/components/attendance-loading-gate";
import {deleteAttendanceSession} from "../actions";
import {dateTime,dateCR,todayCR,labels} from "@/lib/format";

export const maxDuration=20;

const MAX_OPEN_HOURS=12;
const SESSION_COLS="id,employee_id,started_at,ended_at,break_seconds,worked_hours,adjusted";
/** Umbral rápido (sin classifyShift): diurna 8 h + gracia 0.5 h. */
const OT_HINT_HOURS=8.5;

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
 * Vista “Solo alertas”: consultas mínimas, sin fotos, sin RPC de OT ni classifyShift
 * (ese bucle minuto-a-minuto tumba Netlify en ~25 s).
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
 let otData:SessRow[]=[];
 let empData:EmpRow[]=[];
 let acksData:{kind:string;ref_id:string}[]=[];
 let noPhoto:MissingRow[]=[];
 let loadWarning:string|null=null;

 try{
  let otQ=client.from("effective_sessions").select(SESSION_COLS)
   .not("ended_at","is",null)
   .gt("worked_hours",OT_HINT_HOURS)
   .gte("started_at",startCR(alertWindowFrom))
   .lt("started_at",startCR(addDays(today,1)))
   .order("started_at",{ascending:false})
   .limit(60);
  if(employee)otQ=otQ.eq("employee_id",employee);

  let missingQ=client.from("punch_photos")
   .select("event_id,status,attendance_events!inner(id,session_id,employee_id,kind,occurred_at)")
   .eq("status","missing")
   .gte("attendance_events.occurred_at",startCR(alertWindowFrom))
   .lt("attendance_events.occurred_at",startCR(addDays(today,1)))
   .limit(30);
  if(employee)missingQ=missingQ.eq("attendance_events.employee_id",employee);

  const [open,ot,emp,acks,missing]=await Promise.all([
   client.from("effective_sessions").select(SESSION_COLS)
    .is("ended_at",null)
    .order("started_at")
    .limit(40),
   otQ,
   client.from("employees").select("id,code,full_name").order("full_name").limit(200),
   client.from("attendance_alert_acks").select("kind,ref_id")
    .in("kind",["missing_photo","missing_exit","ot_day"])
    .limit(300),
   missingQ,
  ]);

  if(open.error||ot.error||emp.error){
   loadWarning="No se pudieron cargar todos los avisos. Reintentá o filtrá por empleado.";
  }
  openData=(open.data??[]) as SessRow[];
  otData=(ot.data??[]) as SessRow[];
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
 }catch{
  loadWarning="Hubo un problema de conexión al cargar avisos.";
 }

 const ackedExit=new Set(acksData.filter(a=>a.kind==="missing_exit").map(a=>a.ref_id));
 const ackedOt=new Set(acksData.filter(a=>a.kind==="ot_day").map(a=>a.ref_id));
 const otAckRef=(s:SessRow)=>`${s.employee_id}|${dateCR(s.started_at)}`;
 const names=new Map(empData.map(e=>[e.id,`${e.full_name} (${e.code})`]));
 const missingExit=(s:SessRow)=>
  !s.ended_at&&(s.started_at<startCR(today)||openHours(s.started_at)>MAX_OPEN_HOURS);
 const alerts=openData.filter(s=>missingExit(s)&&!ackedExit.has(s.id)&&(!employee||s.employee_id===employee));

 const byId=new Map<string,SessRow>();
 for(const s of alerts)byId.set(s.id,s);
 for(const s of otData){
  if(employee&&s.employee_id!==employee)continue;
  // Si ya aceptaron el aviso OT y no falta salida, no lo listamos de nuevo.
  if(ackedOt.has(otAckRef(s))&&!missingExit(s))continue;
  byId.set(s.id,s);
 }
 const tableRows=[...byId.values()].sort((a,b)=>b.started_at.localeCompare(a.started_at));

 const presets=[
  {label:"Hoy",from:today,to:today},
  {label:"Ayer",from:addDays(today,-1),to:addDays(today,-1)},
  {label:"Últimos 5 días",from:addDays(today,-4),to:today},
  {label:"Este mes",from:today.slice(0,8)+"01",to:today},
 ];

 return <>
  <Heading
   title="Asistencia"
   description="Revisa jornadas (diurna / mixta / nocturna según legislación CR). Las extras se calculan sobre 8h, 7h o 6h según el tipo de jornada."
   actions={
    <nav className="module-tabs" aria-label="Secciones de asistencia">
     <Link
      href={`/admin/asistencia?${new URLSearchParams({desde:alertWindowFrom,hasta:today,alerta:"1",...(employee?{empleado:employee}:{})})}`}
      prefetch={false}
      className="active"
      aria-current="page"
     >
      Jornadas
     </Link>
     <Link
      href={`/admin/asistencia?${new URLSearchParams({desde:today,hasta:today,tab:"ajustes",...(employee?{empleado:employee}:{})})}`}
      prefetch={false}
     >
      Ajustes
     </Link>
    </nav>
   }
  />

  <AttendanceLoadingGate paramsKey={`alerts|${employee}|${alertWindowFrom}`}>
   <AttendanceFilters
    presets={presets}
    from={alertWindowFrom}
    to={today}
    today={today}
    employee={employee}
    employees={empData.map(e=>({id:e.id,full_name:e.full_name,code:e.code}))}
    soloAlertas
    alertWindowFrom={alertWindowFrom}
   />

   {loadWarning?(
    <p className="alert error" role="status">{loadWarning}</p>
   ):null}

   <p className="muted small">
    Vista rápida ({alertWindowFrom} → {today}): sin fotos. Podés <strong>aceptar extras</strong> o{" "}
    <strong>editar/cerrar</strong> la jornada aquí mismo.
    {" "}
    <Link href={clearHref} prefetch={false} className="text-link">Ver todas · Hoy</Link>
   </p>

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

   <CollapsiblePanel title={`Jornadas con aviso · ${alertWindowFrom} → ${today}`} open>
    {!tableRows.length?(
     <Empty text="No hay jornadas con aviso en esta ventana."/>
    ):(
     <Table headers={["Empleado","Entrada","Salida","Horas","Estado","Acciones"]}>
      {tableRows.map(s=>{
       const hours=s.worked_hours===null?null:Number(s.worked_hours);
       const isOt=hours!=null&&hours>OT_HINT_HOURS;
       const isMissing=missingExit(s);
       const empLabel=names.get(s.employee_id)??"Empleado";
       const otRef=otAckRef(s);
       const otPending=isOt&&!ackedOt.has(otRef);
       const breakMin=Math.round(Number(s.break_seconds??0)/60);
       return (
        <tr key={s.id} className={isOt?"ot-row":undefined}>
         <td>{empLabel}</td>
         <td>
          <div className="punch-cell">
           <span>{dateTime(s.started_at)}</span>
           <DeleteAttendance
            sessionId={s.id}
            employeeLabel={empLabel}
            timeLabel={dateTime(s.started_at)}
            mode="entry"
            action={deleteAttendanceSession}
           />
          </div>
         </td>
         <td>
          <div className="punch-cell">
           {s.ended_at?(
            <>
             <span>{dateTime(s.ended_at)}</span>
             <DeleteAttendance
              sessionId={s.id}
              employeeLabel={empLabel}
              timeLabel={dateTime(s.ended_at)}
              mode="exit"
              action={deleteAttendanceSession}
             />
            </>
           ):(
            <span className="text-attention">Sin salida</span>
           )}
          </div>
         </td>
         <td>
          {hours===null?"—":hours.toFixed(2)}
          {isOt&&<small className="text-attention"> · +{(hours-8).toFixed(2)} h (≈)</small>}
         </td>
         <td>
          {isMissing?<Badge tone="pending">Falta salida</Badge>:
           otPending?<Badge tone="pending">Con extras</Badge>:
           isOt?<Badge tone="approved">Extras aceptadas</Badge>:
           <Badge tone="pending">Aviso</Badge>}
         </td>
         <td>
          <div className="row-actions alert-row-actions">
           {otPending?(
            <AckAttendanceAlert kind="ot_day" refId={otRef} label="Aceptar extras"/>
           ):null}
           <EditSessionModal
            sessionId={s.id}
            employeeLabel={empLabel}
            startedAt={s.started_at}
            endedAt={s.ended_at}
            breakMinutes={breakMin}
           />
          </div>
         </td>
        </tr>
       );
      })}
     </Table>
    )}
   </CollapsiblePanel>
  </AttendanceLoadingGate>
 </>;
}
