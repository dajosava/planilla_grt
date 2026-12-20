"use client";

import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {Users,Clock3} from "lucide-react";
import {KpiCard} from "@/components/ui/kpi-card";
import {PageSkeleton} from "@/components/ui/skeleton";
import {PersonnelDayBoard} from "@/components/personnel-day-board";
import type {AdminResumenPayload} from "@/lib/admin-resumen-types";

export function AdminResumen(){
 const [data,setData]=useState<AdminResumenPayload|null>(null);
 const [error,setError]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);

 const load=useCallback(async(signal?:AbortSignal)=>{
  setLoading(true);
  setError(null);
  try{
   const res=await fetch("/api/admin/resumen",{cache:"no-store",signal});
   const json=await res.json() as AdminResumenPayload&{error?:string};
   if(!res.ok)throw new Error(json.error||"No se pudo cargar el resumen.");
   if(signal?.aborted)return;
   setData(json);
  }catch(err){
   if(signal?.aborted||(err instanceof DOMException&&err.name==="AbortError"))return;
   setData(null);
   setError(err instanceof Error?err.message:"No se pudo cargar el resumen.");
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
