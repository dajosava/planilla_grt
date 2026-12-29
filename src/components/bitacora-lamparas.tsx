"use client";
import {useEffect,useState} from "react";
import {AlertTriangle,CheckCircle2,MapPin,Plus,Save,Trash2,X} from "lucide-react";
import {
 LAMPARA_CHECKS,emptyLampara,lamparaDone,lamparaHasIssue,
 type LamparaCheckKey,type LamparaInspection,type TriBool,
} from "@/lib/bitacoras";
import "./bitacora-lamparas.css";

function pad(n:number){
 return String(n).padStart(3,"0");
}
function failCount(row:LamparaInspection){
 return LAMPARA_CHECKS.filter(check=>row[check.key]==="no").length;
}
function cardCode(row:LamparaInspection,index:number){
 return row.codigo.trim()||`LAM-${pad(index+1)}`;
}
function checksHaveIssue(row:LamparaInspection){
 return LAMPARA_CHECKS.some(check=>row[check.key]==="no");
}

function LampVisual({uid,row,fecha}:{uid:string;row:LamparaInspection;fecha:string}){
 const done=lamparaDone(row,fecha);
 const issue=lamparaHasIssue(row);
 const isOk=done&&!issue;
 const isFail=issue;
 const body=isOk?`lamBodyEmerald-${uid}`:isFail?`lamBodyRose-${uid}`:`lamBodySlate-${uid}`;
 const powerAlert=row.energia==="no";
 const lightAlert=row.encendido==="no"||row.iluminacion==="no";
 const housingAlert=row.carcasa==="no";
 const accent=housingAlert?"#F43F5E":isOk?"#10B981":isFail?"#F43F5E":"#52525B";
 const led=powerAlert?"#F43F5E":isOk?"#10B981":"#F59E0B";
 const lens=lightAlert?"#27272A":isOk?"#D1FAE5":isFail?"#FFE4E6":"#3F3F46";
 const glow=lightAlert?0.08:isOk?0.85:0.25;
 return (
  <svg viewBox="0 0 112 86" className="lam-art" fill="none" aria-hidden="true">
   <defs>
    <linearGradient id={`lamBodySlate-${uid}`} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#2B323E"/>
     <stop offset="100%" stopColor="#14181F"/>
    </linearGradient>
    <linearGradient id={`lamBodyEmerald-${uid}`} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#065F46"/>
     <stop offset="100%" stopColor="#064E3B"/>
    </linearGradient>
    <linearGradient id={`lamBodyRose-${uid}`} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#881337"/>
     <stop offset="100%" stopColor="#4C0519"/>
    </linearGradient>
    <radialGradient id={`lamBeamOk-${uid}`} cx="50%" cy="50%" r="50%">
     <stop offset="0%" stopColor="#34D399" stopOpacity="0.45"/>
     <stop offset="100%" stopColor="#10B981" stopOpacity="0"/>
    </radialGradient>
    <radialGradient id={`lamBeamFail-${uid}`} cx="50%" cy="50%" r="50%">
     <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.28"/>
     <stop offset="100%" stopColor="#F43F5E" stopOpacity="0"/>
    </radialGradient>
   </defs>
   {isOk&&!lightAlert?(
    <>
     <circle cx="24" cy="24" r="18" fill={`url(#lamBeamOk-${uid})`}/>
     <circle cx="88" cy="24" r="18" fill={`url(#lamBeamOk-${uid})`}/>
    </>
   ):null}
   {isFail?(
    <>
     <circle cx="24" cy="24" r="14" fill={`url(#lamBeamFail-${uid})`}/>
     <circle cx="88" cy="24" r="14" fill={`url(#lamBeamFail-${uid})`}/>
    </>
   ):null}
   <rect x="21" y="34" width="6" height="12" rx="2" fill="#27272A" stroke="#52525B" strokeWidth="1"/>
   <rect x="85" y="34" width="6" height="12" rx="2" fill="#27272A" stroke="#52525B" strokeWidth="1"/>
   <rect x="10" y="10" width="28" height="26" rx="6" fill="#1F242D" stroke={lightAlert?"#F43F5E":accent} strokeWidth="1.2"/>
   <circle cx="24" cy="23" r="8.5" fill={lens}/>
   <circle cx="24" cy="23" r="5" fill="#FFFFFF" fillOpacity={glow}/>
   <rect x="74" y="10" width="28" height="26" rx="6" fill="#1F242D" stroke={lightAlert?"#F43F5E":accent} strokeWidth="1.2"/>
   <circle cx="88" cy="23" r="8.5" fill={lens}/>
   <circle cx="88" cy="23" r="5" fill="#FFFFFF" fillOpacity={glow}/>
   <rect x="16" y="43" width="80" height="32" rx="6" fill={`url(#${body})`} stroke={accent} strokeWidth="1.3"/>
   <line x1="22" y1="47" x2="90" y2="47" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.5" strokeLinecap="round"/>
   <g stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" strokeLinecap="round">
    <line x1="25" y1="56" x2="43" y2="56"/>
    <line x1="25" y1="61" x2="43" y2="61"/>
    <line x1="25" y1="66" x2="43" y2="66"/>
   </g>
   <rect x="52" y="55" width="18" height="11" rx="3" fill="#090B0E" stroke="rgba(255,255,255,0.15)" strokeWidth="0.9"/>
   <text x="61" y="62.5" textAnchor="middle" fill="#A1A1AA" fontSize="5.2" fontWeight="700" fontFamily="monospace">TEST</text>
   <circle cx="80" cy="60.5" r="3.2" fill={led}/>
   <circle cx="80" cy="60.5" r="5.2" fill={led} fillOpacity="0.22"/>
   <ellipse cx="56" cy="80" rx="34" ry="2.8" fill="#000000" fillOpacity="0.45"/>
  </svg>
 );
}

function Choice({
 label,value,disabled,yesLabel,noLabel,onChange,
}:{
 label:string;value:TriBool;disabled?:boolean;yesLabel:string;noLabel:string;onChange:(value:TriBool)=>void;
}){
 return (
  <div className="lam-check">
   <span>{label}</span>
   <div className="lam-yesno" role="group" aria-label={label}>
    <button type="button" className={value==="si"?"is-ok":""} aria-pressed={value==="si"} disabled={disabled} onClick={()=>onChange("si")}>{yesLabel}</button>
    <button type="button" className={value==="no"?"is-fail":""} aria-pressed={value==="no"} disabled={disabled} onClick={()=>onChange("no")}>{noLabel}</button>
   </div>
  </div>
 );
}

export function BitacoraLamparas({
 lamparas,locked,fecha,onChange,
}:{
 lamparas:LamparaInspection[];
 locked:boolean;
 fecha:string;
 onChange:(rows:LamparaInspection[])=>void;
}){
 const [open,setOpen]=useState<number|null>(null);
 const [draft,setDraft]=useState<LamparaInspection|null>(null);
 const [note,setNote]=useState<string|null>(null);
 const done=lamparas.filter(row=>lamparaDone(row,fecha)).length;
 const fails=lamparas.filter(lamparaHasIssue).length;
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
 function openAt(next:number,source=lamparas){
  const item=source[next];
  if(!item)return;
  setOpen(next);
  setDraft({...item,fecha:item.fecha||fecha});
  setNote(null);
 }
 function patch(next:Partial<LamparaInspection>){
  setDraft(current=>current?{...current,...next}:current);
  setNote(null);
 }
 function setCheck(key:LamparaCheckKey,value:TriBool){
  setDraft(current=>{
   if(!current)return current;
   const next={...current,[key]:value};
   if(value==="no")next.resultado="no";
   else if(LAMPARA_CHECKS.every(check=>next[check.key]!=null)&&!checksHaveIssue(next))next.resultado="si";
   return next;
  });
  setNote(null);
 }
 function save(){
  if(open==null||!draft)return;
  if(lamparaHasIssue(draft)&&!draft.hallazgo.trim()){
   setNote("Describí el hallazgo o la acción correctiva.");
   return;
  }
  onChange(lamparas.map((item,i)=>i===open?{...draft,fecha:draft.fecha||fecha}:item));
  close();
 }
 function add(){
  const next=[...lamparas,emptyLampara(fecha)];
  onChange(next);
  openAt(next.length-1,next);
 }
 function remove(){
  if(open==null||lamparas.length<2)return;
  onChange(lamparas.filter((_,i)=>i!==open));
  close();
 }

 return (
  <div className="lam">
   <div className="lam-toolbar">
    <p>Tocá una lámpara para registrar la prueba.</p>
    <span className="lam-toolbar-end">
     {fails>0?<span className="lam-fail"><AlertTriangle size={14}/>{fails} con falla</span>:null}
     <strong>{done}/{lamparas.length}</strong>
    </span>
   </div>

   <div className="lam-grid">
    {lamparas.map((item,i)=>{
     const ready=lamparaDone(item,fecha);
     const issue=lamparaHasIssue(item);
     const failsHere=failCount(item);
     return (
      <button
       key={i}
       type="button"
       className={`lam-card${ready&&!issue?" is-ok":""}${issue?" is-fail":""}`}
       aria-label={`Lámpara ${i+1}, ${issue?"con falla":ready?"OK":"pendiente"}`}
       onClick={()=>openAt(i)}
      >
       <span className="lam-card-top">
        <code>{cardCode(item,i)}</code>
        {issue?(
         <span className="lam-badge is-fail"><AlertTriangle size={10}/>{failsHere||1} falla</span>
        ):ready?(
         <span className="lam-badge is-ok"><CheckCircle2 size={10}/>OK</span>
        ):(
         <span className="lam-badge is-pending">Pendiente</span>
        )}
       </span>
       <LampVisual uid={String(i)} row={item} fecha={fecha}/>
       <strong>Lámpara {i+1}</strong>
       <small><MapPin size={11}/><span>{item.ubicacion.trim()||"Sin ubicación"}</span></small>
      </button>
     );
    })}
   </div>

   {!locked?(
    <button type="button" className="lam-add" onClick={add}><Plus size={16}/> Agregar lámpara</button>
   ):null}
   <p className="muted small">La firma del responsable se registra al final de la bitácora.</p>

   {open!=null&&row?(
    <div className="lam-layer">
     <div className="lam-backdrop" onClick={close}/>
     <aside className="lam-panel" role="dialog" aria-modal="true" aria-labelledby="lam-title">
      <header>
       <div>
        <h3 id="lam-title">Lámpara {index+1}</h3>
        <p>{lamparaHasIssue(row)?"No conforme":lamparaDone(row,fecha)?"Conforme":"Pendiente"}</p>
       </div>
       <div className="lam-panel-actions">
        {!locked?(
         <button type="button" className="lam-all-ok" onClick={()=>patch({
          ...Object.fromEntries(LAMPARA_CHECKS.map(check=>[check.key,"si" as const])),
          resultado:"si",
         })}>Todo OK</button>
        ):null}
        <button type="button" className="lam-close" aria-label="Cerrar" onClick={close}><X size={16}/></button>
       </div>
      </header>
      <div className="lam-body">
       <label>Fecha
        <input type="date" value={row.fecha||fecha} disabled={locked} onChange={e=>patch({fecha:e.target.value})}/>
       </label>
       <label>Código / N.º de lámpara
        <input value={row.codigo} disabled={locked} maxLength={40} placeholder="Ej. LAM-001" onChange={e=>patch({codigo:e.target.value})}/>
       </label>
       <label>Ubicación
        <input value={row.ubicacion} disabled={locked} maxLength={80} placeholder="Ej. Salida de emergencia" onChange={e=>patch({ubicacion:e.target.value})}/>
       </label>
       <div className="lam-checks">
        {LAMPARA_CHECKS.map(check=>(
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
       <div className="lam-result">
        <span>Resultado</span>
        <div className="lam-yesno" role="group" aria-label="Resultado">
         <button type="button" className={row.resultado==="si"?"is-ok":""} aria-pressed={row.resultado==="si"} disabled={locked} onClick={()=>patch({resultado:"si"})}>Conforme</button>
         <button type="button" className={row.resultado==="no"?"is-fail":""} aria-pressed={row.resultado==="no"} disabled={locked} onClick={()=>patch({resultado:"no"})}>No conforme</button>
        </div>
       </div>
       <label className={lamparaHasIssue(row)?"lam-warn":undefined}>
        Hallazgo / acción correctiva{lamparaHasIssue(row)?"":" (opcional)"}
        <textarea rows={3} value={row.hallazgo} disabled={locked} maxLength={1000} placeholder="Describí cualquier anomalía o acción requerida..." onChange={e=>patch({hallazgo:e.target.value})}/>
       </label>
       <label>Responsable / firma
        <input value={row.responsable} disabled={locked} maxLength={80} placeholder="Nombre o iniciales" onChange={e=>patch({responsable:e.target.value})}/>
       </label>
       {note?<p className="lam-warn">{note}</p>:null}
      </div>
      <footer>
       {!locked&&lamparas.length>1?(
        <button type="button" className="lam-remove" onClick={remove}><Trash2 size={15}/> Quitar</button>
       ):null}
       <button type="button" className="lam-cancel" onClick={close}>{locked?"Cerrar":"Cancelar"}</button>
       {!locked?(
        <button type="button" className="lam-save" onClick={save}><Save size={15}/> Guardar revisión</button>
       ):null}
      </footer>
     </aside>
    </div>
   ):null}
  </div>
 );
}
