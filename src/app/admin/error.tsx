"use client";
import {AlertTriangle,RefreshCw} from "lucide-react";
export default function ErrorPage({error,retry,reset}:{error:Error&{digest?:string};retry?:()=>void;reset?:()=>void}){
 return <section className="panel" role="alert">
  <div className="page-heading-row">
   <div>
    <p className="eyebrow">Error</p>
    <h1>No se pudo cargar esta sección</h1>
    <p className="muted">Comprobá la conexión e intentá de nuevo. En Asistencia, si el rango es amplio, filtrá por Hoy, Últimos 5 días o por un empleado.</p>
    {error.digest?<p className="muted">Código: {error.digest}</p>:null}
   </div>
   <AlertTriangle style={{color:"var(--danger)"}} size={28} aria-hidden="true"/>
  </div>
  <button type="button" onClick={()=>{(retry??reset)?.();}}><RefreshCw size={14} aria-hidden="true"/>Reintentar</button>
 </section>;
}
