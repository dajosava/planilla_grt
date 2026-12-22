"use client";

import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {Check,ChevronRight,CircleAlert} from "lucide-react";
import {Avatar} from "@/components/ui/avatar";
import {Badge} from "@/components/ui/badge";
import {timeOnly,titleCaseName} from "@/lib/format";

export type DashboardSession={
 id:string;
 employeeName:string;
 department:string;
 startedAt:string;
 endedAt:string|null;
 workedHours:number|null;
 adjusted:boolean;
};

type Filter="all"|"open"|"closed";

function minuteInDay(value:string|Date,dayStart:number){
 return Math.max(
  0,
  Math.min(1440,((typeof value==="string"?new Date(value):value).getTime()-dayStart)/60000),
 );
}

function durationLabel(session:DashboardSession,now:Date){
 const end=session.endedAt?new Date(session.endedAt):now;
 const ms=Math.max(0,end.getTime()-new Date(session.startedAt).getTime());
 const net=Math.max(0,ms/3600000);
 return `${net.toFixed(2)} h`;
}

function tickLabel(minutes:number){
 const normalized=((Math.floor(minutes)%1440)+1440)%1440;
 const hour=Math.floor(normalized/60);
 const minute=normalized%60;
 return `${String(hour).padStart(2,"0")}:${String(minute).padStart(2,"0")}`;
}

export function PersonnelDayBoard({
 sessions,today,nowIso,closeChecks,
}:{
 sessions:DashboardSession[];
 today:string;
 nowIso:string;
 closeChecks:Array<{label:string;detail:string;done:boolean;href:string}>;
}){
 const [filter,setFilter]=useState<Filter>("all");
 const [now,setNow]=useState(()=>new Date(nowIso));
 const dayStart=useMemo(()=>new Date(`${today}T00:00:00-06:00`).getTime(),[today]);
 const dayEnd=dayStart+24*60*60*1000;

 useEffect(()=>{
  const timer=window.setInterval(()=>setNow(new Date()),60_000);
  return()=>window.clearInterval(timer);
 },[]);

 const visible=useMemo(()=>sessions.filter(session=>{
  if(filter==="open")return !session.endedAt;
  if(filter==="closed")return Boolean(session.endedAt);
  return true;
 }),[filter,sessions]);
 const timeline=visible;

 const timelineRange=useMemo(()=>{
  const points=[minuteInDay(now,dayStart),...timeline.flatMap(session=>[
   minuteInDay(session.startedAt,dayStart),
   minuteInDay(session.endedAt??now,dayStart),
  ])];
  const min=Math.min(...points);
  const max=Math.max(...points);
  let start=Math.max(0,Math.floor(min/120)*120);
  let end=Math.min(1440,Math.ceil(max/120)*120);
  if(end-start<480){
   const missing=480-(end-start);
   start=Math.max(0,start-Math.floor(missing/2));
   end=Math.min(1440,start+480);
   start=Math.max(0,end-480);
  }
  return {start,end};
 },[dayStart,now,timeline]);
 const span=Math.max(1,timelineRange.end-timelineRange.start);
 const pct=(minute:number)=>Math.max(0,Math.min(100,(minute-timelineRange.start)/span*100));
 const ticks=Array.from({length:5},(_,index)=>Math.round(timelineRange.start+span*index/4));
 const doneCount=closeChecks.filter(check=>check.done).length;

 return <div className="summary-dashboard-grid">
  <section className="summary-timeline-card">
    <div className="summary-section-head">
    <div>
     <h2>Jornadas del día</h2>
     <p>Desde la entrada hasta la salida o la hora actual.</p>
    </div>
    <div className="summary-head-tools">
     <div className="summary-seg" role="group" aria-label="Filtrar jornadas">
      {([
       ["all",`Todas (${sessions.length})`],
       ["open",`Abiertas (${sessions.filter(s=>!s.endedAt).length})`],
       ["closed",`Cerradas (${sessions.filter(s=>s.endedAt).length})`],
      ] as Array<[Filter,string]>).map(([id,label])=>(
       <button key={id} type="button" className={filter===id?"is-on":undefined} onClick={()=>setFilter(id)}>{label}</button>
      ))}
     </div>
     <div className="summary-legend" aria-label="Leyenda">
      <span><i className="is-open"/>Abierta</span>
      <span><i className="is-closed"/>Cerrada</span>
     </div>
    </div>
   </div>
   {!timeline.length?(
    <p className="summary-empty">Todavía no hay jornadas registradas hoy.</p>
   ):(
    <div className="summary-timeline">
     <div className="summary-timeline-axis">
      <span/>
      <div>{ticks.map(tick=><span key={tick}>{tickLabel(tick)}</span>)}</div>
     </div>
     <div className="summary-timeline-body">
      <div className="summary-timeline-rows">
       {timeline.map(session=>{
        const startedBeforeToday=new Date(session.startedAt).getTime()<dayStart;
        const endsAfterToday=!session.endedAt||new Date(session.endedAt).getTime()>dayEnd;
        const start=pct(minuteInDay(session.startedAt,dayStart));
        const finish=pct(minuteInDay(session.endedAt??now,dayStart));
        const barWidth=finish-start;
        return <div className="summary-timeline-row" key={session.id}>
         <span title={titleCaseName(session.employeeName)}>{titleCaseName(session.employeeName)}</span>
         <div className="summary-timeline-track">
          <i
           className={session.endedAt?"is-closed":"is-open"}
           style={{
            left:`${start}%`,
            width:session.endedAt?`${Math.max(1.5,barWidth)}%`:`max(3px, ${barWidth}%)`,
            transform:session.endedAt?undefined:"translateX(-2.75px)",
           }}
           title={`${startedBeforeToday?"Continúa del día anterior · 00:00":timeOnly(session.startedAt)} → ${endsAfterToday?"continúa":session.endedAt?timeOnly(session.endedAt):"ahora"}`}
          />
         </div>
        </div>;
       })}
      </div>
      <div className="summary-now-line" style={{left:`calc(124px + (100% - 124px - 10px) * ${pct(minuteInDay(now,dayStart))/100})`}}>
       <span>{tickLabel(minuteInDay(now,dayStart))}</span>
      </div>
     </div>
    </div>
   )}
  </section>

  <aside className="summary-close-card">
   <div className="summary-section-head">
    <div>
     <h2>Cierre de planilla</h2>
     <p>Lo que falta antes de cerrar el período.</p>
    </div>
   </div>
   <div className="summary-close-progress">
    <div><span>Progreso</span><strong>{doneCount} de {closeChecks.length}</strong></div>
    <i><span style={{width:`${closeChecks.length?doneCount/closeChecks.length*100:0}%`}}/></i>
   </div>
   <div className="summary-checklist">
    {closeChecks.map(check=>(
     <Link href={check.href} key={check.label} className={check.done?"is-done":undefined}>
      <span className="summary-check-icon">{check.done?<Check size={14}/>:<CircleAlert size={14}/>}</span>
      <span><strong>{check.label}</strong><small>{check.detail}</small></span>
      <ChevronRight size={15}/>
     </Link>
    ))}
   </div>
   <Link href="/admin/planilla" className="button summary-close-cta">Revisar planilla</Link>
  </aside>

  <section className="summary-sessions-card">
   <div className="summary-section-head summary-sessions-head">
    <div>
     <h2>Jornadas de hoy</h2>
     <p>Ordenadas por la hora de entrada.</p>
    </div>
    <div className="summary-filter" role="group" aria-label="Filtrar jornadas">
     {([
      ["all",`Todas · ${sessions.length}`],
      ["open",`Abiertas · ${sessions.filter(s=>!s.endedAt).length}`],
      ["closed",`Cerradas · ${sessions.filter(s=>s.endedAt).length}`],
     ] as Array<[Filter,string]>).map(([id,label])=>(
      <button key={id} type="button" className={filter===id?"active":undefined} onClick={()=>setFilter(id)}>{label}</button>
     ))}
     <Link href={`/admin/asistencia?desde=${today}&hasta=${today}`}>Ver asistencia →</Link>
    </div>
   </div>
   {!visible.length?(
    <p className="summary-empty">No hay jornadas en este filtro.</p>
   ):(
    <div className="table-scroll summary-table">
     <table>
      <thead><tr><th>Empleado</th><th>Sociedad</th><th>Entrada → salida</th><th>Duración</th><th>Estado</th><th/></tr></thead>
      <tbody>{visible.map(session=>(
       <tr key={session.id}>
        <td><span className="summary-person"><Avatar name={titleCaseName(session.employeeName)}/><strong>{titleCaseName(session.employeeName)}</strong></span></td>
        <td><span className="summary-area-chip">{session.department}</span></td>
        <td className="tabular">{timeOnly(session.startedAt)} → {session.endedAt?timeOnly(session.endedAt):"ahora"}</td>
        <td className="tabular">{durationLabel(session,now)}</td>
        <td>{!session.endedAt?<Badge tone="late">Abierta</Badge>:session.adjusted?<Badge tone="pending">Ajustada</Badge>:<Badge tone="approved">Cerrada</Badge>}</td>
        <td><Link className="summary-row-link" href={`/admin/asistencia?desde=${today}&hasta=${today}&sesion=${session.id}`}>{session.endedAt?"Ver detalle":"Resolver"}</Link></td>
       </tr>
      ))}</tbody>
     </table>
    </div>
   )}
  </section>
 </div>;
}
