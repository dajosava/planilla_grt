"use client";

import {useEffect,useId,useState} from "react";
import {usePathname} from "next/navigation";
import {BridgeMark} from "@/components/brand-mark";

type LoadModule={
 label:string;
 subtitle:string;
};

const MODULES:{test:(path:string)=>boolean;mod:LoadModule}[]=[
 {test:(path)=>path.startsWith("/admin/operaciones"),mod:{label:"Operaciones",subtitle:"Control de pista, bitácoras y turnos"}},
 {test:(path)=>path.startsWith("/admin/incidentes"),mod:{label:"Incidentes",subtitle:"Reportes y seguimiento de incidencias"}},
 {test:(path)=>path==="/admin"||path==="/admin/",mod:{label:"Resumen",subtitle:"Resumen de personal y planilla"}},
 {test:(path)=>path.startsWith("/admin/empleados"),mod:{label:"Empleados",subtitle:"Directorio de colaboradores y salarios"}},
 {test:(path)=>path.startsWith("/admin/asistencia"),mod:{label:"Asistencia",subtitle:"Jornadas, marcas y horas del periodo"}},
 {test:(path)=>path.startsWith("/admin/ausencias"),mod:{label:"Vacaciones",subtitle:"Saldos, permisos y ausencias"}},
 {test:(path)=>path.startsWith("/admin/planilla"),mod:{label:"Planilla",subtitle:"Cierres, pagos y reportes quincenales"}},
 {test:(path)=>path.startsWith("/admin/recordatorios"),mod:{label:"Recordatorios",subtitle:"Avisos y vencimientos del personal"}},
 {test:(path)=>path.startsWith("/admin/documentacion"),mod:{label:"Documentación",subtitle:"Certificaciones, patentes y permisos"}},
 {test:(path)=>path.startsWith("/admin/auditoria"),mod:{label:"Auditoría",subtitle:"Historial de cambios del sistema"}},
];

function moduleFor(path:string):LoadModule{
 return MODULES.find((item)=>item.test(path))?.mod??{label:"Administración",subtitle:"Panel de operaciones y personal"};
}

function Tanker({uid}:{uid:string}){
 const g=(name:string)=>`${name}-${uid}`;
 return (
  <svg viewBox="0 0 360 112" className="tl-tanker" aria-hidden="true">
   <defs>
    <linearGradient id={g("headlight")} x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.62"/>
     <stop offset="22%" stopColor="#F59E0B" stopOpacity="0.34"/>
     <stop offset="65%" stopColor="#F59E0B" stopOpacity="0.09"/>
     <stop offset="100%" stopColor="#F59E0B" stopOpacity="0"/>
    </linearGradient>
    <linearGradient id={g("aluminum")} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#F4F4F5"/>
     <stop offset="12%" stopColor="#FFFFFF"/>
     <stop offset="26%" stopColor="#D4D4D8"/>
     <stop offset="48%" stopColor="#A1A1AA"/>
     <stop offset="72%" stopColor="#E4E4E7"/>
     <stop offset="88%" stopColor="#71717A"/>
     <stop offset="100%" stopColor="#3F3F46"/>
    </linearGradient>
    <linearGradient id={g("chrome")} x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#52525B"/>
     <stop offset="25%" stopColor="#E4E4E7"/>
     <stop offset="48%" stopColor="#FFFFFF"/>
     <stop offset="75%" stopColor="#A1A1AA"/>
     <stop offset="100%" stopColor="#3F3F46"/>
    </linearGradient>
    <linearGradient id={g("cab")} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#34D399"/>
     <stop offset="22%" stopColor="#10B981"/>
     <stop offset="60%" stopColor="#059669"/>
     <stop offset="100%" stopColor="#064E3B"/>
    </linearGradient>
    <linearGradient id={g("fairing")} x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#FBBF24"/>
     <stop offset="55%" stopColor="#F59E0B"/>
     <stop offset="100%" stopColor="#10B981"/>
    </linearGradient>
    <linearGradient id={g("emerald")} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#34D399"/>
     <stop offset="45%" stopColor="#10B981"/>
     <stop offset="100%" stopColor="#047857"/>
    </linearGradient>
    <linearGradient id={g("amber")} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#FCD34D"/>
     <stop offset="48%" stopColor="#F59E0B"/>
     <stop offset="100%" stopColor="#B45309"/>
    </linearGradient>
    <linearGradient id={g("shadow")} x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#000000" stopOpacity="0"/>
     <stop offset="12%" stopColor="#000000" stopOpacity="0.85"/>
     <stop offset="88%" stopColor="#000000" stopOpacity="0.85"/>
     <stop offset="100%" stopColor="#000000" stopOpacity="0"/>
    </linearGradient>
    <radialGradient id={g("rim")} cx="50%" cy="50%" r="50%">
     <stop offset="0%" stopColor="#E4E4E7"/>
     <stop offset="35%" stopColor="#71717A"/>
     <stop offset="70%" stopColor="#D4D4D8"/>
     <stop offset="100%" stopColor="#27272A"/>
    </radialGradient>
    <radialGradient id={g("tail")} cx="50%" cy="50%" r="50%">
     <stop offset="0%" stopColor="#FB7185" stopOpacity="0.95"/>
     <stop offset="45%" stopColor="#F43F5E" stopOpacity="0.4"/>
     <stop offset="100%" stopColor="#F43F5E" stopOpacity="0"/>
    </radialGradient>
   </defs>

   <polygon points="296,65 380,44 380,96 296,76" fill={`url(#${g("headlight")})`} className="tl-headlight"/>
   <circle cx="17" cy="72" r="11" fill={`url(#${g("tail")})`}/>
   <ellipse cx="158" cy="95" rx="146" ry="4.5" fill={`url(#${g("shadow")})`}/>
   <circle cx="207" cy="14" r="3.4" fill="#A1A1AA" className="tl-exhaust"/>
   <circle cx="204" cy="12" r="2.6" fill="#71717A" className="tl-exhaust" style={{animationDelay:"-0.48s"}}/>

   <rect x="20" y="72" width="268" height="7" rx="2" fill="#18181B"/>
   <rect x="24" y="69" width="166" height="4" rx="1.5" fill="#27272A"/>
   <rect x="116" y="75" width="32" height="12" rx="1.5" fill="#27272A" stroke="#3F3F46" strokeWidth="1"/>
   <line x1="128" y1="77" x2="136" y2="77" stroke="#71717A" strokeWidth="1"/>

   <line x1="21" y1="22" x2="21" y2="74" stroke="#71717A" strokeWidth="1.6"/>
   <line x1="25" y1="22" x2="25" y2="74" stroke="#52525B" strokeWidth="1.2"/>
   <line x1="21" y1="30" x2="25" y2="30" stroke="#71717A" strokeWidth="1"/>
   <line x1="21" y1="42" x2="25" y2="42" stroke="#71717A" strokeWidth="1"/>
   <line x1="21" y1="54" x2="25" y2="54" stroke="#71717A" strokeWidth="1"/>

   <rect x="14" y="68" width="7" height="11" rx="1.5" fill="#27272A" stroke="#3F3F46" strokeWidth="0.8"/>
   <rect x="15" y="70" width="2.5" height="5" rx="0.8" fill="#FB7185"/>

   <rect x="34" y="18" width="152" height="3.5" rx="1" fill="#52525B"/>
   <rect x="64" y="13" width="20" height="6" rx="2" fill={`url(#${g("chrome")})`} stroke="#3F3F46" strokeWidth="0.8"/>
   <rect x="61" y="12" width="26" height="2" rx="1" fill="#A1A1AA"/>
   <rect x="138" y="13" width="20" height="6" rx="2" fill={`url(#${g("chrome")})`} stroke="#3F3F46" strokeWidth="0.8"/>
   <rect x="135" y="12" width="26" height="2" rx="1" fill="#A1A1AA"/>

   <rect x="22" y="21" width="174" height="50" rx="22" fill={`url(#${g("aluminum")})`} stroke="#52525B" strokeWidth="0.9"/>
   {[62,108,154].map((xPos)=>(
    <g key={xPos}>
     <line x1={xPos} y1="21" x2={xPos} y2="71" stroke="#52525B" strokeWidth="1.2" strokeOpacity="0.65"/>
     <line x1={xPos+1.2} y1="21" x2={xPos+1.2} y2="71" stroke="#FFFFFF" strokeWidth="0.8" strokeOpacity="0.45"/>
    </g>
   ))}
   <rect x="23" y="38" width="172" height="8" rx="0.5" fill={`url(#${g("amber")})`}/>
   <rect x="23" y="47" width="172" height="5.5" rx="0.5" fill={`url(#${g("emerald")})`}/>
   <rect x="38" y="25" width="142" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.55"/>
   <rect x="28" y="68" width="96" height="3" rx="1.2" fill={`url(#${g("chrome")})`}/>
   <circle cx="102" cy="70" r="2.2" fill="#A1A1AA" stroke="#27272A" strokeWidth="0.6"/>

   <rect x="192" y="67" width="22" height="7" rx="1.5" fill="#27272A"/>
   <path d="M196 58C202 58 202 68 208 68" stroke="#F43F5E" strokeWidth="1.2" fill="none" strokeOpacity="0.7"/>
   <path d="M196 62C201 62 201 70 207 70" stroke="#38BDF8" strokeWidth="1.2" fill="none" strokeOpacity="0.7"/>

   <rect x="220" y="75" width="32" height="14" rx="5" fill={`url(#${g("chrome")})`} stroke="#3F3F46" strokeWidth="0.8"/>
   <line x1="228" y1="75" x2="228" y2="89" stroke="#27272A" strokeWidth="1"/>
   <line x1="244" y1="75" x2="244" y2="89" stroke="#27272A" strokeWidth="1"/>

   <rect x="208" y="16" width="5" height="52" rx="2" fill={`url(#${g("chrome")})`}/>
   <path d="M210.5 16L205.5 11.5" stroke="#D4D4D8" strokeWidth="3.2" strokeLinecap="round"/>
   <rect x="206.5" y="34" width="8" height="22" rx="1" fill="#3F3F46" stroke="#71717A" strokeWidth="0.6"/>
   <path d="M216 25C228 19 242 21 250 28H216V25Z" fill={`url(#${g("fairing")})`}/>
   <path d="M215 28H252C258 28 263 32 266 39L272 52L292 55C296 56 298 59 298 63V80H215V28Z" fill={`url(#${g("cab")})`} stroke="#064E3B" strokeWidth="0.8"/>
   <path d="M268 54L293 57" stroke="#6EE7B7" strokeWidth="1.2" strokeOpacity="0.65" strokeLinecap="round"/>
   <path d="M265 78C265 65 294 65 294 78" fill="none" stroke="#064E3B" strokeWidth="2.5"/>
   <path d="M235 33H252C256 33 259 36 261.5 41L265 49H235V33Z" fill="#090B0E" fillOpacity="0.92" stroke="#1F2937" strokeWidth="0.8"/>
   <path d="M240 35H247L242 47H237L240 35Z" fill="#FFFFFF" fillOpacity="0.14"/>
   <rect x="255" y="37" width="3" height="10" rx="1" fill={`url(#${g("chrome")})`}/>
   <line x1="252" y1="39" x2="255" y2="39" stroke="#71717A" strokeWidth="1"/>
   <line x1="252" y1="45" x2="255" y2="45" stroke="#71717A" strokeWidth="1"/>
   <rect x="232" y="51" width="22" height="24" rx="1" fill="none" stroke="#065F46" strokeWidth="0.8"/>
   <rect x="236" y="61" width="5" height="1.6" rx="0.6" fill="#E4E4E7"/>
   <rect x="252" y="74" width="12" height="2.2" rx="0.6" fill={`url(#${g("chrome")})`}/>
   <rect x="252" y="78" width="12" height="2.2" rx="0.6" fill={`url(#${g("chrome")})`}/>
   <rect x="293" y="58" width="5" height="13" rx="1" fill={`url(#${g("chrome")})`}/>
   <rect x="290" y="72" width="10" height="7" rx="1.5" fill={`url(#${g("chrome")})`} stroke="#3F3F46" strokeWidth="0.7"/>
   <ellipse cx="296.5" cy="69.5" rx="3" ry="3.8" fill="#FEF08A"/>
   <ellipse cx="296.5" cy="69.5" rx="5.5" ry="6" fill="#F59E0B" fillOpacity="0.4"/>

   {[52,82,180,276].map((cx)=>(
    <g key={cx} transform={`translate(${cx}, 83)`}>
     <circle r="12.5" fill="#111317" stroke="#27272A" strokeWidth="1.6"/>
     <circle r="9.5" fill="none" stroke="#18181B" strokeWidth="2.5"/>
     <g className="tl-wheel">
      <circle r="6.8" fill={`url(#${g("rim")})`} stroke="#A1A1AA" strokeWidth="1"/>
      <circle r="2.2" fill="#27272A" stroke="#E4E4E7" strokeWidth="0.8"/>
      {[0,60,120,180,240,300].map((deg)=>(
       <line key={deg} x1="0" y1="-2.5" x2="0" y2="-5.8" stroke="#3F3F46" strokeWidth="1.1" transform={`rotate(${deg})`}/>
      ))}
     </g>
    </g>
   ))}
  </svg>
 );
}

export function PageLoading({label="Cargando contenido…"}:{label?:string}){
 const pathname=usePathname()||"/admin";
 const mod=moduleFor(pathname);
 const uid=useId().replace(/[^a-zA-Z0-9]/g,"");
 const [progress,setProgress]=useState(8);

 useEffect(()=>{
  const started=performance.now();
  let frame=0;
  const tick=(now:number)=>{
   const t=(now-started)/1000;
   const next=Math.min(92,Math.round(8+84*(1-Math.exp(-t/1.35))));
   setProgress(next);
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  return()=>cancelAnimationFrame(frame);
 },[]);

 return (
  <div className="page-loading" role="status" aria-live="polite" aria-busy="true">
   <div className="tl-card">
    <div className="tl-head">
     <div className="tl-brand">
      <BridgeMark className="tl-mark"/>
      <div className="tl-brand-copy">
       <span className="tl-kicker">Gasolinera</span>
       <p className="tl-name"><span>Río</span> <span>Tempisque</span></p>
       <p className="tl-context">{label} · <strong>{mod.label}</strong></p>
      </div>
     </div>
     <span className="tl-online"><i/>En línea</span>
    </div>

    <div className="tl-body">
     <div className="tl-stage">
      <div className="tl-streaks" aria-hidden="true">
       <span className="tl-streak" style={{top:18,width:80,animationDelay:"-0.2s"}}/>
       <span className="tl-streak is-emerald" style={{top:40,width:108,animationDelay:"-0.6s"}}/>
       <span className="tl-streak is-amber" style={{top:64,width:68,animationDelay:"-0.4s"}}/>
      </div>
      <div className="tl-chassis">
       <Tanker uid={uid}/>
      </div>
      <div className="tl-road" aria-hidden="true">
       <div className="tl-asphalt">
        {Array.from({length:18}).map((_,idx)=>(
         <span key={idx} className="tl-dash"><i/></span>
        ))}
       </div>
      </div>
     </div>

     <div className="tl-meter">
      <div
       className="tl-track"
       role="progressbar"
       aria-valuemin={0}
       aria-valuemax={100}
       aria-valuenow={progress}
       aria-label={label}
      >
       <span className="tl-fill" style={{width:`${progress}%`}}/>
      </div>
      <div className="tl-status">
       <p><i/>{label}</p>
       <strong>{progress}%</strong>
      </div>
     </div>
    </div>

    <div className="tl-foot">
     <span>{mod.subtitle}</span>
     <span className="tl-foot-state"><i/>Conectado</span>
    </div>
   </div>
  </div>
 );
}
