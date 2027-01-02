import {Suspense} from "react";
import Link from "next/link";
import {Clock3,SlidersHorizontal} from "lucide-react";
import {requireRole} from "@/lib/auth";
import {Heading,CollapsiblePanel,Panel,Table,Empty} from "@/components/admin-ui";
import {ActionForm} from "@/components/action-form";
import {EmployeeSelect} from "@/components/employee-select";
import {AckAttendanceAlert} from "@/components/ack-attendance-alert";
import {Badge} from "@/components/ui/badge";
import {createManualSession,deleteAttendanceSession} from "../actions";
import {DeleteAttendance} from "@/components/delete-attendance";
import {AttendancePhotoThumb} from "@/components/attendance-photo-thumb";
import {CorrectSessionForm,type CorrectableSession} from "@/components/correct-session-form";
import {ScrollToSession} from "@/components/scroll-to-session";
import {dateTime,dateCR,todayCR,labels,titleCaseName} from "@/lib/format";
import {classifyShift,overtimeHours,type ShiftResult} from "@/lib/shift-cr";
import {AttendanceFilters} from "@/components/attendance-filters";
import {AttendanceLoadingGate} from "@/components/attendance-loading-gate";
import {AsistenciaAlertsOnly} from "./alerts-only";
import {OtAlertsSection} from "./ot-alerts-section";
import {IncapacitySection} from "./incapacity-section";

/** Evita 502/timeouts en hosting al pedir rangos muy amplios. */
export const maxDuration=60;

const MAX_OPEN_HOURS=12;
const MAX_RANGE_DAYS=31;
const PHOTO_EAGER_MS=24*60*60*1000;
const SESSION_COLS="id,employee_id,started_at,ended_at,break_seconds,worked_hours,adjusted";
/** Sin embed de fotos: el join tumba PostgREST/Netlify en rangos de varios días. */
const EVENT_COLS="id,session_id,employee_id,kind,occurred_at";

const isDate=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v));
const addDays=(date:string,days:number)=>{const d=new Date(date+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
const startCR=(date:string)=>new Date(date+"T00:00:00-06:00").toISOString();
const openHours=(start:string)=>(Date.now()-new Date(start).getTime())/3600000;
const photoEager=(occurredAt:string,now:number)=>now-new Date(occurredAt).getTime()<PHOTO_EAGER_MS;
const daysBetween=(a:string,b:string)=>{
 const ms=Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z");
 return Math.floor(ms/86400000)+1;
};
type DbClient=Awaited<ReturnType<typeof requireRole>>["client"];

/** Estados de foto: pocos IDs y lotes chicos (menos payload / menos riesgo de timeout). */
async function loadPhotoStatus(client:DbClient,eventIds:string[],cap=120){
 const status=new Map<string,string|null>();
 const ids=eventIds.slice(0,cap);
 const chunk=40;
 for(let i=0;i<ids.length;i+=chunk){
  const slice=ids.slice(i,i+chunk);
  try{
   const {data,error}=await client.from("punch_photos").select("event_id,status").in("event_id",slice);
   if(error||!data)continue;
   for(const row of data)status.set(String(row.event_id),row.status??null);
  }catch{/* ignore lote */}
 }
 return status;
}

/** Eventos solo de las jornadas visibles (evita bajar todo el rango). */
async function loadEventsForSessions(client:DbClient,sessionIds:string[],cap=200){
 const ids=[...new Set(sessionIds)].slice(0,80);
 const out: {id:string;session_id:string;employee_id:string;kind:string;occurred_at:string}[]=[];
 const chunk=40;
 for(let i=0;i<ids.length;i+=chunk){
  const slice=ids.slice(i,i+chunk);
  try{
   const {data,error}=await client.from("attendance_events")
    .select(EVENT_COLS)
    .in("session_id",slice)
    .in("kind",["entry","exit"])
    .order("occurred_at")
    .limit(cap);
   if(error||!data)continue;
   for(const row of data)out.push(row as typeof out[number]);
  }catch{/* ignore lote */}
 }
 return out.slice(0,cap);
}
/** Incluye jornadas que cruzan medianoche (ej. sale el 16 aunque entró el 15). */
function overlapsRange(startedAt:string,endedAt:string|null,from:string,to:string){
 const start=dateCR(startedAt);
 const end=endedAt?dateCR(endedAt):start;
 return end>=from&&start<=to;
}

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {client}=await requireRole("admin");
 const params=await searchParams;
 const today=todayCR();
 let from=isDate(params.desde)?params.desde:today;
 let to=isDate(params.hasta)?params.hasta:today;
 if(from>to)[from,to]=[to,from];
 let rangeClamped=false;
 if(daysBetween(from,to)>MAX_RANGE_DAYS){
  from=addDays(to,1-MAX_RANGE_DAYS);
  rangeClamped=true;
 }
 const employee=typeof params.empleado==="string"&&/^[0-9a-f-]{36}$/i.test(params.empleado)?params.empleado:"";
 const focusSession=typeof params.sesion==="string"&&/^[0-9a-f-]{36}$/i.test(params.sesion)?params.sesion:"";
 const soloAlertas=params.alerta==="1";
 const tab=params.tab==="ajustes"?"ajustes":"jornadas";
 /** Misma ventana que el badge del menú (hoy − 6 → hoy). */
 const alertWindowFrom=addDays(today,-6);

 // Vista liviana: sin fotos, sin classifyShift ni RPC OT (evita timeout Netlify ~26 s).
 if(soloAlertas&&tab==="jornadas"){
  return <AsistenciaAlertsOnly employee={employee}/>;
 }

 const rangeDays=daysBetween(from,to);
 const sessionLimit=rangeDays<=1?300:rangeDays<=5?180:120;
 // Buffer −1 día: jornadas nocturnas que empiezan el día anterior y terminan en el rango.
 let query=client.from("effective_sessions").select(SESSION_COLS)
  .gte("started_at",startCR(addDays(from,-1)))
  .lt("started_at",startCR(addDays(to,1)))
  .order("started_at",{ascending:false})
  .limit(sessionLimit);
 if(employee)query=query.eq("employee_id",employee);

 type SessRow={id:string;employee_id:string;started_at:string;ended_at:string|null;break_seconds:number|null;worked_hours:number|null;adjusted:boolean|null};
 type EmpRow={id:string;code:string;full_name:string};
 type EvRow={id:string;session_id:string;employee_id:string;kind:string;occurred_at:string};

 let sessionsData:SessRow[]=[];
 let openData:SessRow[]=[];
 let empData:EmpRow[]=[];
 let eventsData:EvRow[]=[];
 let acksData:{kind:string;ref_id:string}[]=[];
 let loadWarning:string|null=null;

 // Fase 1: jornadas + empleados + acks (sin eventos/fotos ni count RPC — el badge ya viene del layout).
 try{
  const [sessions,open,emp,acks]=await Promise.all([
   query,
   client.from("effective_sessions").select(SESSION_COLS)
    .is("ended_at",null)
    .order("started_at")
    .limit(50),
   client.from("employees").select("id,code,full_name").order("full_name").limit(200),
   client.from("attendance_alert_acks").select("kind,ref_id").in("kind",["missing_photo","missing_exit"]).limit(200),
  ]);
  if(sessions.error||open.error||emp.error){
   loadWarning="No se pudieron cargar todas las jornadas. Probá Hoy o filtrá por un empleado.";
  }
  sessionsData=(sessions.data??[]) as SessRow[];
  openData=(open.data??[]) as SessRow[];
  empData=(emp.data??[]) as EmpRow[];
  acksData=(acks.data??[]) as {kind:string;ref_id:string}[];
 }catch{
  loadWarning="Hubo un problema de conexión al cargar asistencia. Mostramos lo disponible; reintentá si falta data.";
 }

 function sessionShift(_employeeId:string,startedAt:string,endedAt:string|null):ShiftResult|null{
  if(!endedAt)return null;
  try{return classifyShift(startedAt,endedAt)}catch{return null}
 }

 const ackedPhoto=new Set(acksData.filter(a=>a.kind==="missing_photo").map(a=>a.ref_id));
 const ackedExit=new Set(acksData.filter(a=>a.kind==="missing_exit").map(a=>a.ref_id));

 const names=new Map(empData.map(e=>[e.id,`${titleCaseName(e.full_name)} (${e.code})`]));
 const missingExit=(s:{ended_at:string|null;started_at:string})=>!s.ended_at&&(s.started_at<startCR(today)||openHours(s.started_at)>MAX_OPEN_HOURS);
 const alerts=openData.filter(s=>missingExit(s)&&!ackedExit.has(s.id)&&(!employee||s.employee_id===employee));
 const rows=sessionsData.filter(s=>overlapsRange(s.started_at,s.ended_at,from,to));

 // Fase 2: eventos solo de jornadas visibles (thumbs).
 const sessionsForEvents=rows.slice(0,rangeDays<=1?80:40);
 try{
  eventsData=await loadEventsForSessions(
   client,
   sessionsForEvents.map(s=>s.id),
   rangeDays<=1?160:100,
  );
 }catch{
  loadWarning=loadWarning??"No se pudieron cargar todas las marcas/fotos de este rango.";
 }

 type PunchEvent={id:string;session_id:string;employee_id:string;kind:string;occurred_at:string;photo:string|null};

 // Alertas sin foto: query liviana (tope 40).
 let noPhoto:PunchEvent[]=[];
 try{
  let missingQ=client.from("punch_photos")
   .select("event_id,status,attendance_events!inner(id,session_id,employee_id,kind,occurred_at)")
   .eq("status","missing")
   .gte("attendance_events.occurred_at",startCR(from))
   .lt("attendance_events.occurred_at",startCR(addDays(to,1)))
   .limit(40);
  if(employee)missingQ=missingQ.eq("attendance_events.employee_id",employee);
  const {data:missingRows}=await missingQ;
  noPhoto=(missingRows??[]).flatMap(row=>{
   const ev=Array.isArray(row.attendance_events)?row.attendance_events[0]:row.attendance_events;
   if(!ev||ackedPhoto.has(String(ev.id)))return [];
   return [{
    id:String(ev.id),
    session_id:String(ev.session_id),
    employee_id:String(ev.employee_id),
    kind:String(ev.kind),
    occurred_at:String(ev.occurred_at),
    photo:"missing",
   } satisfies PunchEvent];
  });
 }catch{/* sin panel de fotos faltantes */}

 const tableRows=rows;

 // Fase 3: estados de foto para thumbs visibles.
 const bySession=new Map<string,PunchEvent[]>();
 {
  const photoSessionIds=new Set(sessionsForEvents.map(s=>s.id));
  const eventsForPhotos=eventsData.filter(ev=>photoSessionIds.has(ev.session_id));
  let photoByEvent=new Map<string,string|null>();
  try{
   photoByEvent=await loadPhotoStatus(client,eventsForPhotos.map(ev=>String(ev.id)),80);
  }catch{/* thumbs sin estado */}
  for(const ev of eventsForPhotos){
   const p:PunchEvent={
    id:ev.id,
    session_id:ev.session_id,
    employee_id:ev.employee_id,
    kind:ev.kind,
    occurred_at:ev.occurred_at,
    photo:photoByEvent.get(String(ev.id))??null,
   };
   bySession.set(p.session_id,[...(bySession.get(p.session_id)??[]),p]);
  }
 }

 const correctable=[...alerts,...rows.filter(r=>!alerts.some(a=>a.id===r.id))];
 const correctableOptions:CorrectableSession[]=correctable.map(s=>{
  const breakMin=Math.round(Number(s.break_seconds??0)/60);
  const range=s.ended_at
   ?`${dateTime(s.started_at)} → ${dateTime(s.ended_at)}`
   :`${dateTime(s.started_at)} · sin salida`;
  const flags=[
   missingExit(s)?"⚠ Sin salida":"",
   s.adjusted?"Ajustada":"",
  ].filter(Boolean).join(" · ");
  return {
   id:s.id,
   label:`${flags?flags+" · ":""}${names.get(s.employee_id)??"Empleado"} · ${range}`,
   started_at:s.started_at,
   ended_at:s.ended_at,
   break_minutes:breakMin,
  };
 });
 const tabHref=(id:"jornadas"|"ajustes")=>{
  const p=new URLSearchParams({desde:from,hasta:to,...(employee?{empleado:employee}:{})});
  if(id==="ajustes")p.set("tab","ajustes");
  return `/admin/asistencia?${p}`;
 };
 const presets=[
  {label:"Hoy",from:today,to:today},
  {label:"Ayer",from:addDays(today,-1),to:addDays(today,-1)},
  {label:"Últimos 5 días",from:addDays(today,-4),to:today},
  {label:"Este mes",from:today.slice(0,8)+"01",to:today},
 ];

 const photoNow=Date.now();
 /** Cache: classifyShift es caro (bucle por minuto); no recalcular por celda. */
 const shiftCache=new Map<string,ShiftResult|null>();
 const shiftFor=(s:{id:string;employee_id:string;started_at:string;ended_at:string|null})=>{
  if(shiftCache.has(s.id))return shiftCache.get(s.id)??null;
  const v=sessionShift(s.employee_id,s.started_at,s.ended_at);
  shiftCache.set(s.id,v);
  return v;
 };

 const sectionTabs=(
  <nav className="attendance-section-tabs" aria-label="Secciones de asistencia">
   <Link href={tabHref("ajustes")} prefetch={false} className={`button${tab==="ajustes"?" active":""}`} aria-current={tab==="ajustes"?"page":undefined}>
    <SlidersHorizontal size={14} aria-hidden="true"/>Ajustes de jornada
   </Link>
   <Link href={tabHref("jornadas")} prefetch={false} className={`button${tab==="jornadas"?" active":""}`} aria-current={tab==="jornadas"?"page":undefined}>
    <Clock3 size={14} aria-hidden="true"/>Jornadas
   </Link>
  </nav>
 );

 return <div className="attendance-board">
  {tab==="jornadas"&&focusSession?<ScrollToSession sessionId={focusSession}/>:null}
  <Heading title="Asistencia"/>

  {tab==="ajustes"?(
  <AttendanceLoadingGate paramsKey={`ajustes|${from}|${to}|${employee}`}>
   <div className="attendance-topbar">
    <AttendanceFilters
     presets={presets}
     from={from}
     to={to}
     today={today}
     employee={employee}
     employees={empData.map(e=>({id:e.id,full_name:titleCaseName(e.full_name),code:e.code}))}
     alertWindowFrom={alertWindowFrom}
     tab="ajustes"
     showAlertasFilter={false}
    />
    {sectionTabs}
   </div>
   <div className="attendance-scroll">
   {rangeClamped?(
    <p className="muted small" role="status">
     El rango se limitó a los últimos {MAX_RANGE_DAYS} días ({from} → {to}) para que la página cargue sin errores.
    </p>
   ):null}
   <Panel title="Ajustes de jornada">
    <div className="attendance-adjust-block" style={{borderTop:"none",paddingTop:0}}>
     <h3>Registrar jornada faltante</h3>
     <p className="muted small">
      Cuando no hubo marcación en la tablet. Queda como ajustada (sin fotos). Horario Costa Rica.
     </p>
     <ActionForm action={createManualSession} submit="Registrar jornada">
      <EmployeeSelect
       employees={empData.map(e=>({id:e.id,full_name:titleCaseName(e.full_name),code:e.code}))}
       defaultEmployeeId={employee||undefined}
      />
      <label>Entrada<input name="started_at" type="datetime-local" required/></label>
      <label>Salida<input name="ended_at" type="datetime-local" required/></label>
      <label>Descanso total (minutos)
       <input name="break_minutes" type="number" min={0} max={1440} defaultValue={0} required/>
      </label>
      <label>Motivo
       <input name="reason" minLength={5} maxLength={500} required placeholder="No marcó en tablet · jornada 16–17 nov"/>
      </label>
     </ActionForm>
    </div>
    <div className="attendance-adjust-block">
     <h3>Corregir una jornada existente</h3>
     <p className="muted small">
      Podés ajustar la misma jornada más de una vez. Al elegirla se cargan entrada/salida actuales (hora CR).
      Las jornadas nocturnas se listan con ambas fechas (ej. 15/11 10:11 p. m. → 16/11 5:09 a. m.).
      {employee||from!==today||to!==today
       ?` Listado filtrado: ${from} → ${to}${employee?" · empleado seleccionado":""} (${correctableOptions.length}).`
       :null}
     </p>
     {correctableOptions.length===0?(
      <Empty text="No hay jornadas en este rango. Cambiá fechas o empleado arriba."/>
     ):(
      <CorrectSessionForm sessions={correctableOptions}/>
     )}
    </div>
   </Panel>
   </div>
  </AttendanceLoadingGate>
  ):(
  <AttendanceLoadingGate paramsKey={`${from}|${to}|${employee}|${focusSession}|${tab}`}>
  <div className="attendance-topbar">
   <AttendanceFilters
    presets={presets}
    from={from}
    to={to}
    today={today}
    employee={employee}
       employees={empData.map(e=>({id:e.id,full_name:titleCaseName(e.full_name),code:e.code}))}
    soloAlertas={false}
    alertWindowFrom={alertWindowFrom}
   />
   {sectionTabs}
  </div>
  <div className="attendance-scroll">

  {rangeClamped?(
   <p className="muted small" role="status">
    El rango se limitó a los últimos {MAX_RANGE_DAYS} días ({from} → {to}) para que la página cargue sin errores.
   </p>
  ):null}
  {loadWarning?(
   <p className="alert error" role="status">{loadWarning}</p>
  ):null}

  <Suspense fallback={null}>
   <IncapacitySection from={from} to={to} employee={employee} names={names}/>
  </Suspense>

  {rangeDays<=2?(
   <Suspense fallback={<p className="muted small">Cargando alertas de horas extra…</p>}>
    <OtAlertsSection from={from} to={to} employee={employee}/>
   </Suspense>
  ):(
   <p className="muted small">
    Panel de horas extra disponible en Hoy / Ayer. Para avisos de varios días usá{" "}
    <Link href={`/admin/asistencia?${new URLSearchParams({desde:alertWindowFrom,hasta:today,alerta:"1"})}`} prefetch={false} className="text-link">
     Solo alertas
    </Link>.
   </p>
  )}

  {alerts.length>0&&(
   <section className="panel attendance-alerts" role="alert">
    <h2>⚠ {alerts.length===1?"1 jornada sin marca de salida":`${alerts.length} jornadas sin marca de salida`}</h2>
    <p className="muted small">
     Estas jornadas son de días anteriores o llevan más de {MAX_OPEN_HOURS} horas abiertas.
     Hacé clic en la fila para filtrar esa jornada; o aceptá el aviso si ya la revisaste.
    </p>
    <Table headers={["Empleado","Entrada","Tiempo abierta","Acción"]}>
     {alerts.map(s=>{
      const day=dateCR(s.started_at);
      const filterHref=`/admin/asistencia?${new URLSearchParams({
       desde:day,
       hasta:day,
       empleado:s.employee_id,
       sesion:s.id,
      })}`;
      const active=focusSession===s.id;
      return (
       <tr key={s.id} className={active?"alert-exit-row is-active":"alert-exit-row"}>
        <td>
         <Link href={filterHref} prefetch={false} className="alert-exit-filter-link">
          <strong>{names.get(s.employee_id)}</strong>
         </Link>
        </td>
        <td>
         <Link href={filterHref} prefetch={false} className="alert-exit-filter-link">{dateTime(s.started_at)}</Link>
        </td>
        <td>
         <Link href={filterHref} prefetch={false} className="alert-exit-filter-link">
          <span className="badge pending">{Math.floor(openHours(s.started_at))} h sin salida</span>
          <span className="muted small"> · Ver jornada</span>
         </Link>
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
    <h2>📷 {noPhoto.length===1?"1 marca sin foto":`${noPhoto.length} marcas sin foto`} en este rango</h2>
    <p className="muted small">La cámara de la tablet no estaba disponible al marcar. Confirmá con el empleado y aceptá el aviso si la marca es válida.</p>
    <Table headers={["Empleado","Marca","Hora","Acción"]}>
     {noPhoto.map(p=>(
      <tr key={p.id}>
       <td><strong>{names.get(p.employee_id)}</strong></td>
       <td>{labels[p.kind]}</td>
       <td>{dateTime(p.occurred_at)}</td>
       <td className="alert-row-actions">
        <AckAttendanceAlert kind="missing_photo" refId={p.id} label="Aceptar aviso"/>
       </td>
      </tr>
     ))}
    </Table>
   </section>
  )}

  <CollapsiblePanel
   title={from===to?`Jornadas del ${from}`:`Jornadas del ${from} al ${to}`}
   open
  >
   {focusSession?(
    <p className="muted small" style={{marginTop:0}}>
     Filtrado desde aviso de salida faltante.
     {" "}
     <Link
      href={`/admin/asistencia?${new URLSearchParams({desde:today,hasta:today})}`}
      prefetch={false}
      className="text-link"
      style={{marginTop:0}}
     >
      Quitar filtro → Hoy
     </Link>
    </p>
   ):null}
   {!tableRows.length?(
    <Empty text="No hay jornadas en este rango."/>
   ):(
    <Table headers={["Empleado","Fotos","Entrada","Salida","Jornada","Horas","Estado"]}>
     {tableRows.map(s=>{
      const hours=s.worked_hours===null?null:Number(s.worked_hours);
      const classified=shiftFor(s);
      const ot=classified&&hours!=null?overtimeHours(hours,classified):0;
      const isOt=ot>0;
      const empLabel=names.get(s.employee_id)??"Empleado";
      return (
       <tr
        key={s.id}
        id={focusSession===s.id?`sesion-${s.id}`:undefined}
        className={[isOt?"ot-row":"",focusSession===s.id?"session-focus":""].filter(Boolean).join(" ")||undefined}
       >
        <td>{empLabel}</td>
        <td>
         <div className="photo-thumbs">
          {(bySession.get(s.id)??[]).map(p=>(
           <AttendancePhotoThumb
            key={p.id}
            id={p.id}
            kindLabel={labels[p.kind]??p.kind}
            title={`${labels[p.kind]??p.kind} · ${dateTime(p.occurred_at)}`}
            status={p.photo}
            eager={photoEager(p.occurred_at,photoNow)}
           />
          ))}
         </div>
        </td>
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
           <span className={missingExit(s)?"text-attention":undefined}>Sin salida</span>
          )}
         </div>
        </td>
        <td>
         {classified?(
          <span title="Según marcación entrada/salida">
           {classified.label}
           <small className="muted"> · lim. {classified.legalOrdinaryLimitHours} h</small>
          </span>
         ):"—"}
        </td>
        <td>
         {hours===null?"—":hours.toFixed(2)}
         {isOt&&<small className="text-attention"> · +{ot.toFixed(2)} h extra</small>}
        </td>
        <td>
         {missingExit(s)?<span className="attendance-status is-missing">Falta salida</span>:
          isOt?<Badge tone="pending">Con extras</Badge>:
          <span className={`attendance-status ${s.adjusted?"is-adjusted":s.ended_at?"is-complete":"is-open"}`}>
           {s.adjusted?"Ajustada":s.ended_at?"Completa":"En turno"}
          </span>}
        </td>
       </tr>
      );
     })}
    </Table>
   )}
   {rows.length>=sessionLimit&&(
    <p className="muted small">Se muestran las primeras {sessionLimit} jornadas. Reduce el rango o filtrá por empleado.</p>
   )}
  </CollapsiblePanel>
  </div>
  </AttendanceLoadingGate>
  )}
 </div>;
}
