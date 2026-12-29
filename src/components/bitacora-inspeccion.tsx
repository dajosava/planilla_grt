"use client";
import {useEffect,useState} from "react";
import {Check,ChevronLeft,ChevronRight,Fuel,X} from "lucide-react";
import {
 DISPENSERS,SURTIDOR_CHECKS,inspectionDone,inspectionHasIssue,
 type SurtidorInspection,type TriBool,
} from "@/lib/bitacoras";
import {SurtidorFace,useDispenserPrices} from "@/components/surtidor-face";
import "./bitacora-dispensers.css";

function pad(n:number){
 return String(n).padStart(2,"0");
}
function checkedCount(row:SurtidorInspection|undefined){
 if(!row)return 0;
 return SURTIDOR_CHECKS.filter(c=>row[c.key]!=null).length+(row.resultado!=null?1:0);
}
function statusOf(row:SurtidorInspection|undefined){
 if(inspectionDone(row))return inspectionHasIssue(row)?"No conforme":"Conforme";
 if(checkedCount(row))return "En revisión";
 return "Pendiente";
}

function YesNo({
 label,value,onChange,disabled,yesLabel,noLabel,
}:{
 label:string;value:TriBool;onChange:(v:TriBool)=>void;disabled?:boolean;yesLabel:string;noLabel:string;
}){
 const current=value==="si"||value==="no"?value:null;
 return (
  <div className="bit-row">
   <span>{label}</span>
   <div className={`bit-yesno${current==null?" is-neutral":""}`} role="group" aria-label={label}>
    <button type="button" className={current==="si"?"selected is-yes":""} aria-pressed={current==="si"} disabled={disabled} onClick={()=>onChange("si")}>{yesLabel}</button>
    <button type="button" className={current==="no"?"selected is-no":""} aria-pressed={current==="no"} disabled={disabled} onClick={()=>onChange("no")}>{noLabel}</button>
   </div>
  </div>
 );
}

export function BitacoraInspeccion({
 inspecciones,locked,dispenser,setDispenser,responsable,onChange,
}:{
 inspecciones:Record<string,SurtidorInspection>;
 locked:boolean;
 dispenser:number;
 setDispenser:(n:number)=>void;
 responsable:string;
 onChange:(dispenser:number,row:SurtidorInspection)=>void;
}){
 const [open,setOpen]=useState(false);
 const prices=useDispenserPrices();
 const row=inspecciones[String(dispenser)];
 const done=DISPENSERS.filter(d=>inspectionDone(inspecciones[String(d)])).length;
 const filled=checkedCount(row);
 const total=SURTIDOR_CHECKS.length+1;
 const issue=inspectionHasIssue(row);
 const complete=inspectionDone(row);
 const code=`D-${pad(dispenser)}`;
 const status=statusOf(row);

 useEffect(()=>{
  if(!open)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpen(false);};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[open]);

 const set=(patch:Partial<SurtidorInspection>)=>onChange(dispenser,{...row,...patch});

 return (
  <>
  <div className="dsp dsp-inspect">
   <div className="dsp-progress">
    <div><span>Inspección visual externa de surtidores</span><strong>{done}/{DISPENSERS.length}</strong></div>
    <div className="dsp-progress-track"><span style={{width:`${Math.round(done*100/DISPENSERS.length)}%`}}/></div>
   </div>

   <div className="dsp-picker" role="group" aria-label="Surtidores">
    {DISPENSERS.map(d=>{
     const item=inspecciones[String(d)];
     const ready=inspectionDone(item);
     const bad=inspectionHasIssue(item);
     return (
      <button
       key={d}
       type="button"
       aria-pressed={dispenser===d}
       aria-label={`Surtidor ${d}, ${statusOf(item)}`}
       className={`${dispenser===d?"is-on":""}${ready&&!bad?" is-done":""}${ready&&bad?" is-issue":""}`}
       onClick={()=>setDispenser(d)}
      >
       <strong>D-{pad(d)}</strong>
       <small>{ready?(bad?"Falla":"OK"):`${checkedCount(item)}/${total}`}</small>
      </button>
     );
    })}
   </div>

   <section className="dsp-cabinet" aria-label={`Surtidor ${dispenser}`}>
    <header className="dsp-cabinet-head">
     <div>
      <h3>Surtidor {pad(dispenser)} <span>{code}</span></h3>
     </div>
     <span className={`dsp-count${complete?(issue?" is-issue":" is-done"):""}`}>{status}</span>
    </header>

    <button type="button" className={`dsp-unit${complete?" is-done":""}${issue?" is-issue":""}`} onClick={()=>setOpen(true)} aria-label={`Abrir inspección del surtidor ${dispenser}`}>
     <div className="dsp-body">
      <div className="dsp-canopy">
       <span><Fuel size={14}/>Río Tempisque</span>
       <b>{code}</b>
      </div>
      <SurtidorFace
       className="dsp-tower-solo"
       label="Inspección"
       value={filled}
       total={total}
       status={complete?(issue?"NO CONFORME":"CONFORME"):filled?"EN REVISIÓN":"PENDIENTE"}
       prices={prices}
      />
      <div className="dsp-base" aria-hidden="true"><i/></div>
      <div className="dsp-ground" aria-hidden="true"/>
     </div>
    </button>
   </section>
  </div>

   {open&&row?(
    <div className="dsp-drawer-layer is-center">
     <div className="dsp-drawer-backdrop" onClick={()=>setOpen(false)}/>
     <aside className="dsp-drawer" role="dialog" aria-modal="true" aria-labelledby="dsp-inspect-title">
      <header>
       <div>
        <div className="dsp-drawer-meta">
         <span className="dsp-fuel-tag">Semanal</span>
         <small>{code}</small>
        </div>
        <h3 id="dsp-inspect-title">Surtidor {pad(dispenser)}</h3>
       </div>
       <button type="button" className="dsp-close" aria-label="Cerrar" onClick={()=>setOpen(false)}><X size={16}/></button>
      </header>
      <div className="dsp-drawer-body">
       {!locked?(
        <button type="button" className="dsp-all-ok" onClick={()=>set({...Object.fromEntries(SURTIDOR_CHECKS.map(c=>[c.key,"si" as const])),resultado:"si"})}>Todo OK</button>
       ):null}
       <label>N.º surtidor / isla
        <span className="dsp-inspect-island">
         <b>Surtidor {dispenser}</b>
         <input value={row.isla} disabled={locked} maxLength={40} placeholder="Isla (opcional)" onChange={e=>set({isla:e.target.value})}/>
        </span>
       </label>
       {SURTIDOR_CHECKS.map(c=>(
        <YesNo
         key={c.key}
         label={c.label}
         value={row[c.key]}
         disabled={locked}
         yesLabel="OK"
         noLabel="Falla"
         onChange={v=>set(v==="no"?{[c.key]:v,resultado:"no"}:{[c.key]:v})}
        />
       ))}
       <YesNo label="Resultado" value={row.resultado} disabled={locked} yesLabel="Conforme" noLabel="No conforme" onChange={v=>set({resultado:v})}/>
       <label className={issue?"bit-warn":undefined}>Hallazgo / acción correctiva{issue?"":" (opcional)"}
        <textarea rows={3} value={row.hallazgo} disabled={locked} maxLength={1000} onChange={e=>set({hallazgo:e.target.value})}/>
       </label>
       <p className="muted small">Responsable: {responsable}. La firma se registra al final de la bitácora.</p>
      </div>
      <footer>
       <button type="button" className="dsp-step" aria-label="Surtidor anterior" disabled={dispenser===1} onClick={()=>setDispenser(dispenser-1)}><ChevronLeft size={16}/></button>
       <button type="button" className="dsp-step" aria-label="Surtidor siguiente" disabled={dispenser===DISPENSERS.length} onClick={()=>setDispenser(dispenser+1)}><ChevronRight size={16}/></button>
       <button type="button" className="dsp-ready" onClick={()=>setOpen(false)}><Check size={15}/>{locked?"Cerrar":"Listo"}</button>
      </footer>
     </aside>
    </div>
   ):null}
  </>
 );
}
