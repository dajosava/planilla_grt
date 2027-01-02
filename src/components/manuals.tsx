import Link from "next/link";
import {AlarmClock,ArrowRight,BookOpen,CalendarDays,ClipboardCheck,ClipboardList,Clock3,Download,ExternalLink,FileText,FolderOpen,LayoutDashboard,ScrollText,Stethoscope,TriangleAlert,Users,Wallet,Zap} from "lucide-react";
import {Heading} from "@/components/admin-ui";
import {Badge} from "@/components/ui/badge";
import {MANUALS,manualUrl} from "@/lib/manuals";
import "./manuals.css";

const ICONS:Record<string,typeof FileText>={
 "manual-operativo":BookOpen,
 operaciones:ClipboardCheck,
 incidentes:TriangleAlert,
 resumen:LayoutDashboard,
 empleados:Users,
 asistencia:Clock3,
 ausencias:ClipboardList,
 incapacidades:Stethoscope,
 planilla:Wallet,
 "corte-quincenal":CalendarDays,
 recordatorios:AlarmClock,
 documentacion:FolderOpen,
 automatizacion:Zap,
 auditoria:ScrollText,
};

/** Acceso directo al manual de un módulo. */
export function ManualLink({id,label="Ver manual"}:{id:string;label?:string}){
 return <a className="button secondary" href={manualUrl(id)} target="_blank" rel="noopener"><BookOpen size={14} aria-hidden="true"/>{label}</a>;
}

export function ManualsLibrary(){
 return <>
  <Heading title="Manuales" description="Guías para usar el sistema. Abrí un manual para consultarlo o descargalo en PDF."/>
  <div className="manuals-grid">
   {MANUALS.map(m=>{
    const Icon=ICONS[m.id]??FileText;
    return (
     <article key={m.id} className="abs-panel manual-card">
      <div className="manual-card-head">
       <span className="abs-panel-icon"><Icon size={18} aria-hidden="true"/></span>
       <Badge>{m.category}</Badge>
      </div>
      <h2>{m.title}</h2>
      <p>{m.description}</p>
      {m.module?<Link className="text-link manual-card-module" href={m.module.href}>{m.module.label}<ArrowRight size={13} aria-hidden="true"/></Link>:null}
      <div className="manual-card-actions">
       <a className="button" href={manualUrl(m.id)} target="_blank" rel="noopener" aria-label={`Abrir ${m.title}`}><ExternalLink size={14} aria-hidden="true"/>Abrir</a>
       <a className="button secondary" href={manualUrl(m.id,true)} aria-label={`Descargar ${m.title}`}><Download size={14} aria-hidden="true"/>Descargar</a>
      </div>
     </article>
    );
   })}
  </div>
 </>;
}
