"use client";
import {useEffect,useState} from "react";
import {AlertTriangle,CheckCircle2,Save,X} from "lucide-react";
import {
 TANQUE_CHECKS,TANK_FUELS,tanqueDone,tanqueHasIssue,tanqueLabel,
 type TanqueCheckKey,type TanqueInspection,type TriBool,
} from "@/lib/bitacoras";
import "./bitacora-tanques.css";

const PRODUCT={
 Súper:{short:"SÚP",color:"#10B981"},
 Regular:{short:"REG",color:"#F59E0B"},
 Diésel:{short:"DSL",color:"#38BDF8"},
} as const;

function productMeta(producto:string){
 return PRODUCT[producto as keyof typeof PRODUCT]??{short:"TAN",color:"#A1A1AA"};
}
function failCount(row:TanqueInspection){
 return TANQUE_CHECKS.filter(check=>row[check.key]==="no").length;
}
function checksHaveIssue(row:TanqueInspection){
 return TANQUE_CHECKS.some(check=>row[check.key]==="no");
}
function tankCode(row:TanqueInspection,index:number){
 const numero=(row.numero.trim()||String(index+1)).padStart(2,"0");
 return `T-${numero}`;
}

function TankVisual({uid,row,fecha}:{uid:string;row:TanqueInspection;fecha:string}){
 const prod=productMeta(row.producto);
 const done=tanqueDone(row,fecha);
 const issue=tanqueHasIssue(row);
 const isOk=done&&!issue;
 const isFail=issue;
 const lidAlert=row.tapa==="no";
 const bucketAlert=row.contenedor==="no";
 const pipeAlert=row.tuberias==="no";
 const ventAlert=row.ventilacion==="no";
 const leakAlert=row.fuga==="no";
 const shell=leakAlert?"#F43F5E":isOk?"#10B981":isFail?"#F43F5E":"#52525B";
 const vent=ventAlert?"#F43F5E":"#71717A";
 const lid=lidAlert?"#F43F5E":isOk?"#10B981":"#71717A";
 const pipe=pipeAlert?"#F43F5E":"#71717A";
 const bucket=bucketAlert?"#F43F5E":"#3F3F46";
 return (
  <svg viewBox="0 0 144 92" className="tnq-art" fill="none" aria-hidden="true">
   <defs>
    <linearGradient id={`tnqShell-${uid}`} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#262D38"/>
     <stop offset="55%" stopColor="#14181F"/>
     <stop offset="100%" stopColor="#0C0F14"/>
    </linearGradient>
    <linearGradient id={`tnqFuel-${uid}`} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor={prod.color} stopOpacity="0.45"/>
     <stop offset="100%" stopColor={prod.color} stopOpacity="0.18"/>
    </linearGradient>
   </defs>
   <line x1="6" y1="30" x2="138" y2="30" stroke="#3F3F46" strokeWidth="1.5" strokeDasharray="3 3"/>
   <path d="M28 45 V12 C28 9 30 7 33 7 H38" stroke={vent} strokeWidth="2.4" strokeLinecap="round"/>
   <circle cx="39" cy="7" r="2.2" fill={ventAlert?"#F43F5E":"#52525B"}/>
   <rect x="56" y="29" width="26" height="11" rx="2" fill={bucketAlert?"#4C0519":"#14181F"} stroke={bucket} strokeWidth="1.3"/>
   <rect x="53" y="25" width="32" height="4" rx="1.5" fill={lid}/>
   <rect x="66.5" y="34" width="5" height="12" fill="#27272A"/>
   <path d="M104 45 V24 H124" stroke={pipe} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
   <rect x="100" y="32" width="8" height="4" rx="1" fill="#27272A" stroke={pipe} strokeWidth="0.9"/>
   {leakAlert?<circle cx="72" cy="64" r="34" fill="#F43F5E" fillOpacity="0.1" stroke="#F43F5E" strokeWidth="1" strokeDasharray="3 3"/>:null}
   <rect x="16" y="44" width="112" height="38" rx="18" fill={`url(#tnqShell-${uid})`} stroke={shell} strokeWidth="1.4"/>
   <path d="M22 62 H122 C122 72 115 79 106 79 H38 C29 79 22 72 22 62 Z" fill={`url(#tnqFuel-${uid})`}/>
   <line x1="23" y1="62" x2="121" y2="62" stroke={prod.color} strokeOpacity="0.65" strokeWidth="1.2"/>
   <line x1="48" y1="45" x2="48" y2="81" stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="1"/>
   <line x1="96" y1="45" x2="96" y2="81" stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="1"/>
   <line x1="34" y1="49" x2="110" y2="49" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1.6" strokeLinecap="round"/>
   <text x="72" y="61" textAnchor="middle" fill={prod.color} fontSize="8.5" fontWeight="700" fontFamily="monospace" letterSpacing="0.08em">{prod.short}</text>
  </svg>
 );
}

function Choice({
 label,value,disabled,yesLabel,noLabel,onChange,
}:{
 label:string;value:TriBool;disabled?:boolean;yesLabel:string;noLabel:string;onChange:(value:TriBool)=>void;
}){
 return (
  <div className="tnq-check">
   <span>{label}</span>
   <div className="tnq-yesno" role="group" aria-label={label}>
    <button type="button" className={value==="si"?"is-ok":""} aria-pressed={value==="si"} disabled={disabled} onClick={()=>onChange("si")}>{yesLabel}</button>
    <button type="button" className={value==="no"?"is-fail":""} aria-pressed={value==="no"} disabled={disabled} onClick={()=>onChange("no")}>{noLabel}</button>
   </div>
  </div>
 );
}

export function BitacoraTanques({
 tanques,locked,fecha,onChange,
}:{
 tanques:TanqueInspection[];
 locked:boolean;
 fecha:string;
 onChange:(rows:TanqueInspection[])=>void;
}){
 const [open,setOpen]=useState<number|null>(null);
 const [draft,setDraft]=useState<TanqueInspection|null>(null);
 const [note,setNote]=useState<string|null>(null);
 const done=tanques.filter(row=>tanqueDone(row,fecha)).length;
 const fails=tanques.filter(tanqueHasIssue).length;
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
 function openAt(next:number,source=tanques){
  const item=source[next];
  if(!item)return;
  setOpen(next);
  setDraft({...item,fecha:item.fecha||fecha});
  setNote(null);
 }
 function patch(next:Partial<TanqueInspection>){
  setDraft(current=>current?{...current,...next}:current);
  setNote(null);
 }
 function setCheck(key:TanqueCheckKey,value:TriBool){
  setDraft(current=>{
   if(!current)return current;
   const next={...current,[key]:value};
   if(value==="no")next.resultado="no";
   else if(TANQUE_CHECKS.every(check=>next[check.key]!=null)&&!checksHaveIssue(next))next.resultado="si";
   return next;
  });
  setNote(null);
 }
 function save(){
  if(open==null||!draft)return;
  if(tanqueHasIssue(draft)&&!draft.hallazgo.trim()){
   setNote("Describí el hallazgo o la acción correctiva.");
   return;
  }
  onChange(tanques.map((item,i)=>i===open?{...draft,fecha:draft.fecha||fecha}:item));
  close();
 }
 return (
  <div className="tnq">
   <div className="tnq-toolbar">
    <p>Tocá un tanque para registrar su revisión.</p>
    <span className="tnq-toolbar-end">
     {fails>0?<span className="tnq-fail"><AlertTriangle size={14}/>{fails} con falla</span>:null}
     <strong>{done}/{tanques.length}</strong>
    </span>
   </div>

   <div className="tnq-grid">
    {tanques.map((item,i)=>{
     const ready=tanqueDone(item,fecha);
     const issue=tanqueHasIssue(item);
     const prod=productMeta(item.producto);
     const failsHere=failCount(item);
     return (
      <button
       key={`${item.numero}-${i}`}
       type="button"
       className={`tnq-card${ready&&!issue?" is-ok":""}${issue?" is-fail":""}`}
       aria-label={`${tanqueLabel(item,i)}, ${issue?"con falla":ready?"OK":"pendiente"}`}
       onClick={()=>openAt(i)}
      >
       <span className="tnq-card-top">
        <span className="tnq-card-id">
         <em style={{color:prod.color,borderColor:`${prod.color}55`,background:`${prod.color}1A`}}>{prod.short}</em>
         <strong>Tanque {item.numero.trim()||i+1}</strong>
        </span>
        {issue?(
         <span className="tnq-badge is-fail"><AlertTriangle size={10}/>{failsHere||1} falla</span>
        ):ready?(
         <span className="tnq-badge is-ok"><CheckCircle2 size={10}/>OK</span>
        ):(
         <span className="tnq-badge is-pending">Pendiente</span>
        )}
       </span>
       <TankVisual uid={String(i)} row={item} fecha={fecha}/>
       <span className="tnq-card-foot">
        <code>{tankCode(item,i)} · {item.producto.trim()||"Sin producto"}</code>
       </span>
      </button>
     );
    })}
   </div>

   <p className="muted small">La firma del responsable se registra al final de la bitácora.</p>

   {open!=null&&row?(
    <div className="tnq-layer">
     <div className="tnq-backdrop" onClick={close}/>
     <aside className="tnq-panel" role="dialog" aria-modal="true" aria-labelledby="tnq-title">
      <header>
       <div>
        <h3 id="tnq-title">{tanqueLabel(row,index)}</h3>
        <p>{tanqueHasIssue(row)?"No conforme":tanqueDone(row,fecha)?"Conforme":"Pendiente"}</p>
       </div>
       <div className="tnq-panel-actions">
        {!locked?(
         <button type="button" className="tnq-all-ok" onClick={()=>patch({
          ...Object.fromEntries(TANQUE_CHECKS.map(check=>[check.key,"si" as const])),
          resultado:"si",
         })}>Todo OK</button>
        ):null}
        <button type="button" className="tnq-close" aria-label="Cerrar" onClick={close}><X size={16}/></button>
       </div>
      </header>
      <div className="tnq-body">
       <label>Fecha
        <input type="date" value={row.fecha||fecha} disabled={locked} onChange={e=>patch({fecha:e.target.value})}/>
       </label>
       <div className="tnq-pair">
        <label>N.º de tanque
         <input value={row.numero} disabled={locked} maxLength={8} inputMode="numeric" placeholder="Ej. 1" onChange={e=>patch({numero:e.target.value})}/>
        </label>
        <label>Producto
         <select value={row.producto} disabled={locked} onChange={e=>patch({producto:e.target.value})}>
          <option value="">Elegí el producto</option>
          {TANK_FUELS.map(fuel=><option key={fuel}>{fuel}</option>)}
         </select>
        </label>
       </div>
       <div className="tnq-checks">
        {TANQUE_CHECKS.map(check=>(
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
       <div className="tnq-result">
        <span>Resultado</span>
        <div className="tnq-yesno" role="group" aria-label="Resultado">
         <button type="button" className={row.resultado==="si"?"is-ok":""} aria-pressed={row.resultado==="si"} disabled={locked} onClick={()=>patch({resultado:"si"})}>Conforme</button>
         <button type="button" className={row.resultado==="no"?"is-fail":""} aria-pressed={row.resultado==="no"} disabled={locked} onClick={()=>patch({resultado:"no"})}>No conforme</button>
        </div>
       </div>
       <label className={tanqueHasIssue(row)?"tnq-warn":undefined}>
        Hallazgo / acción correctiva{tanqueHasIssue(row)?"":" (opcional)"}
        <textarea rows={3} value={row.hallazgo} disabled={locked} maxLength={1000} placeholder="Describí cualquier hallazgo o acción requerida..." onChange={e=>patch({hallazgo:e.target.value})}/>
       </label>
       <label>Responsable / firma
        <input value={row.responsable} disabled={locked} maxLength={80} placeholder="Nombre o iniciales" onChange={e=>patch({responsable:e.target.value})}/>
       </label>
       <label>Observaciones (opcional)
        <textarea rows={2} value={row.observaciones} disabled={locked} maxLength={1000} placeholder="Notas adicionales de la inspección exterior..." onChange={e=>patch({observaciones:e.target.value})}/>
       </label>
       {note?<p className="tnq-warn">{note}</p>:null}
      </div>
      <footer>
       <button type="button" className="tnq-cancel" onClick={close}>{locked?"Cerrar":"Cancelar"}</button>
       {!locked?(
        <button type="button" className="tnq-save" onClick={save}><Save size={15}/> Guardar revisión</button>
       ):null}
      </footer>
     </aside>
    </div>
   ):null}
  </div>
 );
}
