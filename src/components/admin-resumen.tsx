"use client";

import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {Users,Clock3} from "lucide-react";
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
   <button type="button" onClick={()=>void load()}>Reintentar</button>
  </section>;
 }

 return <>
  <header className="summary-hero">
   <div className="summary-hero-main">
    <p className="eyebrow">
     <span>{data.dateLabel}</span>
     <span>{data.shiftLabel}</span>
    </p>
    <div className="summary-hero-message">
     <div className="summary-insight">
      <span>Actividad de hoy</span>
      <p>{data.insight}</p>
     </div>
     {data.longOpen>0?(
      <p className="summary-operational-alert">
       Atención: {data.longOpen} {data.longOpen===1?"jornada abierta supera":"jornadas abiertas superan"} las 12 horas.
      </p>
     ):null}
    </div>
   </div>
   <div className="summary-hero-actions">
    <Link className="button secondary" href={`/admin/asistencia?desde=${data.today}&hasta=${data.today}`}>Ver asistencia</Link>
    <Link className="button" href="/admin/operaciones">Ir a operaciones →</Link>
   </div>
  </header>

  <div className="stats summary-stats">
   <KpiCard
    label="Empleados activos"
    value={data.activeCount}
    tone="navy"
    icon={<Users size={18}/>}
    sub={data.companySub}
    trend={data.activeTrend}
    trendTone="green"
    href="/admin/empleados"
   />
   <KpiCard
    label="Jornadas abiertas"
    value={data.openCount}
    tone={data.openCount?"danger":"green"}
    icon={<Clock3 size={18}/>}
    sub={data.openSub}
    trend={data.openTrend}
    trendTone={data.openCount?"danger":"green"}
    href="/admin/asistencia?alerta=1"
   />
   <KpiCard
    label="Total planillas cerradas"
    value={data.closedTotal}
    tone="green"
    sub={data.closedSub}
    subTone="green"
    trend={data.closedTrend}
    trendTone="green"
    title="Quincenas cerradas por sociedad"
    href="/admin/planilla"
   />
   <KpiCard
    label="Horas extras del periodo"
    value={data.otHoursLabel}
    tone="orange"
    sub={`${data.otLimitPct} % del límite interno`}
    subTone="orange"
    trend={data.otTrend}
    trendTone="orange"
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
