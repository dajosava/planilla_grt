"use client";
import {useEffect,useState} from "react";
import {AlertTriangle,CheckCircle2,MapPin,Plus,Save,Trash2,X} from "lucide-react";
import {
 EXTINTOR_CHECKS,emptyExtintor,extintorDone,extintorHasIssue,
 type ExtintorCheckKey,type ExtintorInspection,type TriBool,
} from "@/lib/bitacoras";
import "./bitacora-extintores.css";

function pad(n:number){
 return String(n).padStart(3,"0");
}
function failCount(row:ExtintorInspection){
 return EXTINTOR_CHECKS.filter(check=>row[check.key]==="no").length;
}
function cardCode(row:ExtintorInspection,index:number){
 return row.codigo.trim()||`EXT-${pad(index+1)}`;
}
function checksHaveIssue(row:ExtintorInspection){
 return EXTINTOR_CHECKS.some(check=>row[check.key]==="no");
}

function ExtinguisherVisual({
 uid,row,
}:{
 uid:string;row:ExtintorInspection;
}){
 const done=extintorDone(row);
 const issue=extintorHasIssue(row);
 const isOk=done&&!issue;
 const isFail=issue;
 const body=isOk?`extBodyEmerald-${uid}`:isFail?`extBodyRose-${uid}`:`extBodySlate-${uid}`;
 const accent=isOk?"#10B981":isFail?"#F43F5E":"#52525B";
 const gaugeAlert=row.manometro==="no";
 const pinAlert=row.pasador==="no";
 const hoseAlert=row.manguera==="no";
 const gaugeColor=gaugeAlert?"#F43F5E":isOk?"#10B981":"#A1A1AA";
 const needle=gaugeAlert?-40:isOk?0:-15;
 return (
  <svg viewBox="0 0 88 120" className="ext-art" fill="none" aria-hidden="true">
   <defs>
    <linearGradient id={`extBodySlate-${uid}`} x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#1F242D"/>
     <stop offset="35%" stopColor="#323A47"/>
     <stop offset="65%" stopColor="#262C36"/>
     <stop offset="100%" stopColor="#14181F"/>
    </linearGradient>
    <linearGradient id={`extBodyEmerald-${uid}`} x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#065F46"/>
     <stop offset="35%" stopColor="#10B981"/>
     <stop offset="65%" stopColor="#059669"/>
     <stop offset="100%" stopColor="#064E3B"/>
    </linearGradient>
    <linearGradient id={`extBodyRose-${uid}`} x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#881337"/>
     <stop offset="35%" stopColor="#F43F5E"/>
     <stop offset="65%" stopColor="#E11D48"/>
     <stop offset="100%" stopColor="#4C0519"/>
    </linearGradient>
   </defs>
   <ellipse cx="44" cy="112" rx="22" ry="3.5" fill="#000000" fillOpacity="0.45"/>
   <path d="M52 25 C68 25, 73 45, 71 76 C70 86, 65 92, 60 94" stroke={hoseAlert?"#F43F5E":"#18181B"} strokeWidth="5" strokeLinecap="round"/>
   <path d="M52 25 C68 25, 73 45, 71 76 C70 86, 65 92, 60 94" stroke={hoseAlert?"#FDA4AF":accent} strokeWidth="1.2" strokeOpacity="0.6" strokeLinecap="round"/>
   <path d="M56 91 L62 93 L59 102 L53 99 Z" fill="#27272A" stroke={hoseAlert?"#F43F5E":"#52525B"} strokeWidth="1"/>
   <path d="M35 12 L52 7 C54 6.5 56 8 55 10 L46 15" stroke="#A1A1AA" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>
   <path d="M35 16 L54 16" stroke="#71717A" strokeWidth="2.4" strokeLinecap="round"/>
   <circle cx="31" cy="17" r="3.2" stroke={pinAlert?"#F43F5E":"#F59E0B"} strokeWidth="1.5"/>
   <line x1="34" y1="17" x2="40" y2="17" stroke={pinAlert?"#F43F5E":"#F59E0B"} strokeWidth="1.4"/>
   <rect x="38" y="16" width="12" height="12" rx="2" fill="#27272A" stroke="#52525B" strokeWidth="1"/>
   <path d="M24 44 C24 31, 32 26, 44 26 C56 26, 64 31, 64 44 L64 102 C64 106, 60 109, 56 109 L32 109 C28 109, 24 106, 24 102 Z" fill={`url(#${body})`} stroke={accent} strokeWidth="1.2"/>
   <rect x="31" y="36" width="4.5" height="64" rx="2.2" fill="#FFFFFF" fillOpacity="0.16"/>
   <rect x="30" y="58" width="28" height="34" rx="3" fill="#090B0E" fillOpacity="0.72" stroke="rgba(255,255,255,0.12)" strokeWidth="0.8"/>
   <line x1="34" y1="66" x2="54" y2="66" stroke="rgba(255,255,255,0.5)" strokeWidth="1.6" strokeLinecap="round"/>
   <line x1="34" y1="72" x2="50" y2="72" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" strokeLinecap="round"/>
   <line x1="34" y1="77" x2="48" y2="77" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" strokeLinecap="round"/>
   <rect x="34" y="82" width="20" height="4" rx="1" fill={isOk?"#10B981":isFail?"#F43F5E":"#F59E0B"} fillOpacity="0.85"/>
   <circle cx="44" cy="24" r="6" fill="#090B0E" stroke="#71717A" strokeWidth="1.2"/>
   <path d="M40.5 23 A3.8 3.8 0 0 1 47.5 23" stroke={gaugeColor} strokeWidth="1.4" strokeLinecap="round"/>
   <g transform={`translate(44, 25) rotate(${needle})`}>
    <line x1="0" y1="0" x2="0" y2="-4.2" stroke="#F8FAFC" strokeWidth="1.2" strokeLinecap="round"/>
   </g>
   <circle cx="44" cy="25" r="1" fill="#F8FAFC"/>
  </svg>
 );
}

function Choice({
 label,value,disabled,yesLabel,noLabel,onChange,
}:{
 label:string;value:TriBool;disabled?:boolean;yesLabel:string;noLabel:string;onChange:(value:TriBool)=>void;
}){
 return (
  <div className="ext-check">
   <span>{label}</span>
   <div className="ext-yesno" role="group" aria-label={label}>
    <button type="button" className={value==="si"?"is-ok":""} aria-pressed={value==="si"} disabled={disabled} onClick={()=>onChange("si")}>{yesLabel}</button>
    <button type="button" className={value==="no"?"is-fail":""} aria-pressed={value==="no"} disabled={disabled} onClick={()=>onChange("no")}>{noLabel}</button>
   </div>
  </div>
 );
}

export function BitacoraExtintores({
 extintores,locked,onChange,
}:{
 extintores:ExtintorInspection[];
 locked:boolean;
 onChange:(rows:ExtintorInspection[])=>void;
}){
 const [open,setOpen]=useState<number|null>(null);
 const [draft,setDraft]=useState<ExtintorInspection|null>(null);
 const [note,setNote]=useState<string|null>(null);
 const done=extintores.filter(extintorDone).length;
 const fails=extintores.filter(extintorHasIssue).length;
 const index=open??0;
 const row=draft;

 useEffect(()=>{
  if(open==null)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")close();};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[open]);

 function close(){
  setOpen(null);
  setDraft(null);
  setNote(null);
 }
 function openAt(next:number,source=extintores){
  const item=source[next];
  if(!item)return;
  setOpen(next);
  setDraft({...item});
  setNote(null);
 }
 function patch(next:Partial<ExtintorInspection>){
  setDraft(current=>current?{...current,...next}:current);
  setNote(null);
 }
 function setCheck(key:ExtintorCheckKey,value:TriBool){
  setDraft(current=>{
   if(!current)return current;
   const next={...current,[key]:value};
   if(value==="no")next.resultado="no";
   else if(EXTINTOR_CHECKS.every(check=>next[check.key]!=null)&&!checksHaveIssue(next))next.resultado="si";
   return next;
  });
  setNote(null);
 }
 function save(){
  if(open==null||!draft)return;
  if(extintorHasIssue(draft)&&!draft.hallazgo.trim()){
   setNote("Describí el hallazgo o la acción correctiva.");
   return;
  }
  onChange(extintores.map((item,i)=>i===open?draft:item));
  close();
 }
 function add(){
  const next=[...extintores,emptyExtintor()];
  onChange(next);
  openAt(next.length-1,next);
 }
 function remove(){
  if(open==null||extintores.length<2)return;
  onChange(extintores.filter((_,i)=>i!==open));
  close();
 }

 return (
  <div className="ext">
   <div className="ext-toolbar">
    <p>Tocá un extintor para registrar su revisión.</p>
    <span className="ext-toolbar-end">
     {fails>0?<span className="ext-fail"><AlertTriangle size={14}/>{fails} con falla</span>:null}
     <strong>{done}/{extintores.length}</strong>
    </span>
   </div>

   <div className="ext-grid">
    {extintores.map((item,i)=>{
     const ready=extintorDone(item);
     const issue=extintorHasIssue(item);
     const failsHere=failCount(item);
     return (
      <button
       key={i}
       type="button"
       className={`ext-card${ready&&!issue?" is-ok":""}${issue?" is-fail":""}`}
       aria-label={`Extintor ${i+1}, ${issue?"con falla":ready?"OK":"pendiente"}`}
       onClick={()=>openAt(i)}
      >
       <span className="ext-card-top">
        <code>{cardCode(item,i)}</code>
        {issue?(
         <span className="ext-badge is-fail"><AlertTriangle size={10}/>{failsHere||1} falla</span>
        ):ready?(
         <span className="ext-badge is-ok"><CheckCircle2 size={10}/>OK</span>
        ):(
         <span className="ext-badge is-pending">Pendiente</span>
        )}
       </span>
       <ExtinguisherVisual uid={String(i)} row={item}/>
       <strong>Extintor {i+1}</strong>
       <small><MapPin size={11}/><span>{item.ubicacion.trim()||"Sin ubicación"}</span></small>
       <em>{item.tipoCapacidad.trim()||"—"}</em>
      </button>
     );
    })}
   </div>

   {!locked?(
    <button type="button" className="ext-add" onClick={add}><Plus size={16}/> Agregar extintor</button>
   ):null}
   <p className="muted small">La firma del responsable se registra al final de la bitácora.</p>

   {open!=null&&row?(
    <div className="ext-layer">
     <div className="ext-backdrop" onClick={close}/>
     <aside className="ext-panel" role="dialog" aria-modal="true" aria-labelledby="ext-title">
      <header>
       <div>
        <h3 id="ext-title">Extintor {index+1}</h3>
        <p>{extintorHasIssue(row)?"No conforme":extintorDone(row)?"Conforme":"Pendiente"}</p>
       </div>
       <div className="ext-panel-actions">
        {!locked?(
         <button type="button" className="ext-all-ok" onClick={()=>patch({
          ...Object.fromEntries(EXTINTOR_CHECKS.map(check=>[check.key,"si" as const])),
          resultado:"si",
         })}>Todo OK</button>
        ):null}
        <button type="button" className="ext-close" aria-label="Cerrar" onClick={close}><X size={16}/></button>
       </div>
      </header>
      <div className="ext-body">
       <label>Código / N.º de extintor
        <input value={row.codigo} disabled={locked} maxLength={40} placeholder="Ej. EXT-001" onChange={e=>patch({codigo:e.target.value})}/>
       </label>
       <label>Ubicación
        <input value={row.ubicacion} disabled={locked} maxLength={80} placeholder="Ej. Isla Norte · D-01" onChange={e=>patch({ubicacion:e.target.value})}/>
       </label>
       <label>Tipo y capacidad
        <input value={row.tipoCapacidad} disabled={locked} maxLength={80} placeholder="Ej. PQS 10 lb" onChange={e=>patch({tipoCapacidad:e.target.value})}/>
       </label>
       <div className="ext-checks">
        {EXTINTOR_CHECKS.map(check=>(
         <Choice
          key={check.key}
          label={check.label}
          value={row[check.key]}
          disabled={locked}
          yesLabel="OK"
          noLabel="Falla"
          onChange={value=>setCheck(check.key,value)}
         />
        ))}
       </div>
       <div className="ext-result">
        <span>Resultado</span>
        <div className="ext-yesno" role="group" aria-label="Resultado">
         <button type="button" className={row.resultado==="si"?"is-ok":""} aria-pressed={row.resultado==="si"} disabled={locked} onClick={()=>patch({resultado:"si"})}>Conforme</button>
         <button type="button" className={row.resultado==="no"?"is-fail":""} aria-pressed={row.resultado==="no"} disabled={locked} onClick={()=>patch({resultado:"no"})}>No conforme</button>
        </div>
       </div>
       <label className={extintorHasIssue(row)?"ext-warn":undefined}>
        Hallazgo / acción correctiva{extintorHasIssue(row)?"":" (opcional)"}
        <textarea rows={3} value={row.hallazgo} disabled={locked} maxLength={1000} placeholder="Describí cualquier anomalía o acción requerida..." onChange={e=>patch({hallazgo:e.target.value})}/>
       </label>
       {note?<p className="ext-warn">{note}</p>:null}
      </div>
      <footer>
       {!locked&&extintores.length>1?(
        <button type="button" className="ext-remove" onClick={remove}><Trash2 size={15}/> Quitar</button>
       ):null}
       <button type="button" className="ext-cancel" onClick={close}>{locked?"Cerrar":"Cancelar"}</button>
       {!locked?(
        <button type="button" className="ext-save" onClick={save}><Save size={15}/> Guardar revisión</button>
       ):null}
      </footer>
     </aside>
    </div>
   ):null}
  </div>
 );
}
