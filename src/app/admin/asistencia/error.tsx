"use client";

import {AlertTriangle,CalendarDays,RefreshCw} from "lucide-react";
import Link from "next/link";

export default function AsistenciaError({reset}:{reset:()=>void}){
 return (
  <section className="panel" role="alert">
   <div className="page-heading-row">
    <div>
     <p className="eyebrow">Error</p>
     <h1>No se pudo cargar Asistencia</h1>
     <p className="muted">
      Probá <strong>Hoy</strong> o filtrá por un empleado. Si el rango es amplio, la carga se corta para no tumbar el servidor.
     </p>
    </div>
    <AlertTriangle style={{color:"var(--danger)"}} size={28} aria-hidden="true"/>
   </div>
   <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <button type="button" onClick={reset}><RefreshCw size={14} aria-hidden="true"/>Reintentar</button>
    <Link href="/admin/asistencia" className="secondary" prefetch={false}><CalendarDays size={14} aria-hidden="true"/>Ir a Hoy</Link>
   </div>
  </section>
 );
}
