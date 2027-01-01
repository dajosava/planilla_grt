"use client";

import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {Users,Clock3,FileCheck2,Timer,TriangleAlert,X,CalendarClock,RefreshCw} from "lucide-react";
import {KpiCard} from "@/components/ui/kpi-card";
import {PageSkeleton} from "@/components/ui/skeleton";
import {PersonnelDayBoard} from "@/components/personnel-day-board";
import type {AdminResumenPayload} from "@/lib/admin-resumen-types";

function isAbort(err:unknown,signal?:AbortSignal){
 return Boolean(signal?.aborted)||(err instanceof DOMException&&err.name==="AbortError");
}

function networkMessage(err:unknown,ms:number){
 const raw=err instanceof Error?err.message:"";
 if(!raw||raw==="Failed to fetch"||raw==="Load failed"||raw==="NetworkError when attempting to fetch resource."){
  const seconds=Math.max(1,Math.round(ms/1000));
  return `No hubo respuesta del servidor (${seconds} s). Reintentá.`;
 }
 return raw;
}

async function readResumen(signal?:AbortSignal){
 const started=Date.now();
 const res=await fetch("/api/admin/resumen",{cache:"no-store",credentials:"same-origin",signal});
 const text=await res.text();
 let json:AdminResumenPayload&{error?:string};
 try{
  json=JSON.parse(text) as AdminResumenPayload&{error?:string};
 }catch{
  throw new Error(`El servidor respondió ${res.status} sin datos del resumen.`);
 }
 if(!res.ok)throw new Error(json.error||"No se pudo cargar el resumen.");
 return {json,ms:Date.now()-started};
}

export function AdminResumen(){
 const [data,setData]=useState<AdminResumenPayload|null>(null);
 const [error,setError]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [alertOpen,setAlertOpen]=useState(false);

 const load=useCallback(async(signal?:AbortSignal)=>{
  setLoading(true);
  setError(null);
  const started=Date.now();
  try{
   let payload:AdminResumenPayload;
   try{
    payload=(await readResumen(signal)).json;
   }catch(first){
    if(isAbort(first,signal))return;
    // Un corte de red o del service worker suele recuperarse al segundo intento.
    if(!(first instanceof TypeError))throw first;
    payload=(await readResumen(signal)).json;
   }
   if(signal?.aborted)return;
   setData(payload);
   setAlertOpen(payload.longOpen>0);
  }catch(err){
   if(isAbort(err,signal))return;
   setData(null);
   setError(networkMessage(err,Date.now()-started));
  }finally{
   if(!signal?.aborted)setLoading(false);
  }
 },[]);

 useEffect(()=>{
  const controller=new AbortController();
  void load(controller.signal);
  return ()=>controller.abort();
 },[load]);

 useEffect(()=>{
  if(!alertOpen)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")setAlertOpen(false)};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[alertOpen]);

 if(loading)return <PageSkeleton label="Cargando resumen…"/>;
 if(error||!data){
  return <section className="panel" role="alert">
   <div className="page-heading-row">
    <div>
     <p className="eyebrow">Error</p>
     <h1>No se pudo cargar esta sección</h1>
     <p className="muted">{error??"Comprobá la conexión e intentá de nuevo."}</p>
    </div>
   </div>
   <button type="button" onClick={()=>void load()}><RefreshCw size={14} aria-hidden="true"/>Reintentar</button>
  </section>;
 }

 const longOpenLabel=data.longOpen===1
  ?"jornada abierta supera"
  :"jornadas abiertas superan";
 const finishedLabel=data.finishedToday===1?"finalizó":"finalizaron";
 const companyTone=(company:string)=>company==="Supermercado"?"super":company==="Transporte"?"transporte":"gasolinera";
 const companyLabel=(company:string)=>company==="Supermercado"?"Super":company;
 const presentByCompany=data.presentByCompany??[];

 return <>
  {alertOpen&&data.longOpen>0?(
   <div className="summary-alert-backdrop" onClick={()=>setAlertOpen(false)}>
    <div
     className="summary-alert-dialog"
     role="alertdialog"
     aria-modal="true"
     aria-labelledby="summary-alert-title"
     aria-describedby="summary-alert-text"
     onClick={event=>event.stopPropagation()}
    >
     <div className="summary-alert-head">
      <span className="summary-alert-icon" aria-hidden="true"><TriangleAlert size={18}/></span>
      <button type="button" className="summary-alert-close" onClick={()=>setAlertOpen(false)} aria-label="Cerrar alerta">
       <X size={16}/>
      </button>
     </div>
     <h2 id="summary-alert-title">Atención</h2>
     <p id="summary-alert-text">
      {data.longOpen} {longOpenLabel} las 12 horas.
     </p>
     <p className="summary-alert-note">Esta alerta vuelve a aparecer cada vez que entrás al resumen, hasta que esas jornadas queden resueltas.</p>
     <div className="summary-alert-actions">
      <button type="button" className="secondary" onClick={()=>setAlertOpen(false)}><X size={14} aria-hidden="true"/>Cerrar</button>
      <Link className="button" href="/admin/asistencia?alerta=1">Revisar jornadas</Link>
     </div>
    </div>
   </div>
  ):null}
  <header className="summary-hero">
   <div className="summary-hero-main">
    <p className="eyebrow">
     <span>{data.dateLabel}</span>
     <span>{data.shiftLabel}</span>
    </p>
    <div className="summary-hero-message">
     <div className="summary-pulse" role="status" aria-label={data.insight}>
      {data.presentToday?(
       <>
        <div className="summary-pulse-marked">
         <strong>{data.presentToday}</strong>
         <span>
          <b>Marcaron hoy</b>
          <small>De {data.activeCount} activos</small>
         </span>
        </div>
        {presentByCompany.length?(
         <div className="summary-pulse-mix">
          <div className="summary-pulse-legend">
           {presentByCompany.map(item=>(
            <span key={item.company} className={`is-${companyTone(item.company)}`}>
             <i aria-hidden="true"/>{companyLabel(item.company)} <b>{item.count}</b>
            </span>
           ))}
          </div>
          <div className="summary-pulse-bar" aria-hidden="true">
           {presentByCompany.map(item=>(
            <i key={item.company} className={`is-${companyTone(item.company)}`} style={{flexGrow:item.count}}/>
           ))}
          </div>
         </div>
        ):null}
        <div className="summary-pulse-status">
         <span className="summary-pulse-chip is-working">{data.currentlyWorking} trabajando</span>
         <span className="summary-pulse-chip is-done">{data.finishedToday} {finishedLabel}</span>
        </div>
       </>
      ):(
       <p className="summary-pulse-empty">Todavía no hay marcaciones registradas hoy.</p>
      )}
     </div>
    </div>
    <div className="summary-hero-actions">
     <Link className="button secondary" href={`/admin/asistencia?desde=${data.today}&hasta=${data.today}`}><CalendarClock size={14} aria-hidden="true"/>Ver asistencia</Link>
     <Link className="button" href="/admin/operaciones">Ir a operaciones →</Link>
    </div>
   </div>
  </header>

  <div className="stats summary-stats">
   <KpiCard
    label="Empleados activos"
    value={data.activeCount}
    tone="navy"
    icon={<Users size={18}/>}
    sub={data.companySub}
    href="/admin/empleados"
   />
   <KpiCard
    label="Jornadas abiertas"
    value={data.openCount}
    tone={data.openCount?"danger":"green"}
    icon={<Clock3 size={18}/>}
    sub={data.openSub}
    href="/admin/asistencia?alerta=1"
   />
   <KpiCard
    label="Total planillas cerradas"
    value={data.closedTotal}
    tone="green"
    icon={<FileCheck2 size={16}/>}
    sub={data.closedSub}
    title="Quincenas cerradas por sociedad"
    href="/admin/planilla"
   />
   <KpiCard
    label="Horas extras del periodo"
    value={data.otHoursLabel}
    tone="orange"
    icon={<Timer size={16}/>}
    sub={`${data.otLimitPct} % del límite interno`}
    title={data.otTitle}
    href="/admin/planilla"
   />
  </div>

  <PersonnelDayBoard
   sessions={data.sessions}
   today={data.today}
   nowIso={data.nowIso}
   closeChecks={data.closeChecks}
  />
 </>;
}
