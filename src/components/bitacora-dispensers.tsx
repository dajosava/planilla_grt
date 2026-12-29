"use client";
import {useEffect,useState,type ReactNode} from "react";
import {Camera,Check,CheckCircle2,ChevronLeft,ChevronRight,Fuel,TriangleAlert,X} from "lucide-react";
import {DISPENSERS,FUELS,HOSES,isTriYes,type HoseMeasure} from "@/lib/bitacoras";
import {FuelKeys,SurtidorFace,fuelVars,useDispenserPrices} from "@/components/surtidor-face";
import "./bitacora-dispensers.css";

const FIELDS=["m1","m2","m3"] as const;

function fuelOf(value:string){
 const colors:Record<string,string>={"Súper":"#10B981","Plus 91":"#F59E0B","Diésel":"#38BDF8"};
 return {color:colors[value]??"#F59E0B",short:value==="Súper"?"SÚP":value==="Diésel"?"DSL":"P91"};
}
function filledCount(row:HoseMeasure){
 return FIELDS.filter(f=>String(row[f]??"").trim()).length;
}
function isDone(row:HoseMeasure){
 return filledCount(row)===FIELDS.length;
}
function pad(n:number){
 return String(n).padStart(2,"0");
}

function NozzleArt({color,mirrored}:{color:string;mirrored:boolean}){
 return (
  <svg viewBox="0 0 48 56" fill="none" aria-hidden="true" className={mirrored?"is-mirrored":undefined}>
   <path d="M46 6 C46 28, 34 46, 22 48 C13 49, 10 43, 12 36" stroke="#18181B" strokeWidth="5.5" strokeLinecap="round"/>
   <path d="M46 6 C46 28, 34 46, 22 48 C13 49, 10 43, 12 36" stroke={color} strokeWidth="1.6" strokeOpacity=".55" strokeLinecap="round"/>
   <path d="M14 14 L27 12 C29.5 11.7 31 13.5 31 16 L31 24 C31 26.5 29.2 28 26.8 28 L20 28 L17 38 L10.5 36 L14 14Z" fill={color} fillOpacity=".92" stroke="#090B0E" strokeWidth="1"/>
   <path d="M16.5 16.5 L27 15" stroke="#FFFFFF" strokeOpacity=".45" strokeWidth="1.5" strokeLinecap="round"/>
   <path d="M21 28 L21 34 C21 35.5 22.5 36 24 35.5 L27 28" stroke="#27272A" strokeWidth="1.6" strokeLinejoin="round"/>
   <path d="M21 13 L21 5.5" stroke="#D4D4D8" strokeWidth="3.2" strokeLinecap="round"/>
   <path d="M21 5.5 L19 3.5" stroke="#E4E4E7" strokeWidth="2.4" strokeLinecap="round"/>
  </svg>
 );
}

function Nozzle({hose,row,side,selected,onOpen}:{hose:number;row:HoseMeasure;side:"A"|"B";selected:boolean;onOpen:()=>void}){
 const fuel=fuelOf(row.fuel);
 const count=filledCount(row);
 const done=count===FIELDS.length;
 const alert=isTriYes(row.agua);
 return (
  <button
   type="button"
   className={`dsp-nozzle side-${side}${done?" is-done":""}${selected?" is-selected":""}`}
   style={fuelVars(row.fuel)}
   onClick={onOpen}
   aria-label={`Manguera ${hose}, ${row.fuel}, ${count} de 3 medidas`}
  >
   <span className="dsp-nozzle-art">
    <NozzleArt color={fuel.color} mirrored={side==="B"}/>
    <i className="dsp-led"/>
   </span>
   <span className="dsp-nozzle-info">
    <span className="dsp-nozzle-top">
     <strong>M{hose}</strong>
     <span className="dsp-fuel-tag">{fuel.short}</span>
     {alert?<TriangleAlert size={12} className="dsp-alert" aria-label="Agua o sedimento"/>:null}
    </span>
    <span className="dsp-nozzle-value">{count?FIELDS.map(f=>String(row[f]??"").trim()||"—").join(" · "):`${count}/3 medidas`}</span>
    {done?(
     <span className="dsp-nozzle-state is-done"><CheckCircle2 size={12}/>Leída</span>
    ):(
     <span className="dsp-nozzle-state">{count?`${count}/3 medidas`:"Tocar"}</span>
    )}
   </span>
  </button>
 );
}

export function BitacoraDispensers({
 mediciones,locked,dispenser,setDispenser,photos,onUpdate,onPhoto,renderAgua,
}:{
 mediciones:Record<string,HoseMeasure>;
 locked:boolean;
 dispenser:number;
 setDispenser:(n:number)=>void;
 photos:Record<string,string>;
 onUpdate:(key:string,row:HoseMeasure)=>void;
 onPhoto:(slot:string)=>void;
 renderAgua:(row:HoseMeasure,update:(row:HoseMeasure)=>void)=>ReactNode;
}){
 const [openHose,setOpenHose]=useState<number|null>(null);
 const prices=useDispenserPrices();
 const rowOf=(d:number,h:number)=>mediciones[`${d}-${h}`];
 const doneIn=(d:number)=>HOSES.filter(h=>isDone(rowOf(d,h))).length;
 const done=doneIn(dispenser);
 const complete=done===HOSES.length;
 const totalDone=DISPENSERS.reduce((acc,d)=>acc+doneIn(d),0);
 const total=DISPENSERS.length*HOSES.length;
 const measures=HOSES.reduce((acc,h)=>acc+filledCount(rowOf(dispenser,h)),0);
 const code=`D-${pad(dispenser)}`;

 useEffect(()=>{
  if(openHose==null)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpenHose(null);};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[openHose]);

 const summary=(
  <div className="dsp-summary">
   {FUELS.map(f=>{
    const n=HOSES.filter(h=>rowOf(dispenser,h).fuel===f).length;
    return n?<span key={f} style={fuelVars(f)}><i/>{n} {f}</span>:null;
   })}
  </div>
 );

 const side=(name:"A"|"B",hoses:readonly number[])=>(
  <div className={`dsp-side side-${name}`}>
   <div className="dsp-side-head">
    <span>Lado {name}</span>
    <small>M{hoses[0]}–M{hoses[hoses.length-1]}</small>
   </div>
   {hoses.map(h=>(
    <Nozzle key={h} hose={h} row={rowOf(dispenser,h)} side={name} selected={openHose===h} onOpen={()=>setOpenHose(h)}/>
   ))}
  </div>
 );

 const key=openHose!=null?`${dispenser}-${openHose}`:"";
 const row=openHose!=null?mediciones[key]:null;
 const update=(next:HoseMeasure)=>onUpdate(key,next);
 const hasPhoto=Boolean(photos[`med-${key}`]);

 return (
  <>
  <div className="dsp">
   <div className="dsp-progress">
    <div><span>Mangueras medidas</span><strong>{totalDone}/{total}</strong></div>
    <div className="dsp-progress-track"><span style={{width:`${Math.round(totalDone*100/total)}%`}}/></div>
   </div>

   <div className="dsp-picker" role="group" aria-label="Dispensadores">
    {DISPENSERS.map(d=>{
     const n=doneIn(d);
     return (
      <button
       key={d}
       type="button"
       aria-pressed={dispenser===d}
       aria-label={`Dispensador ${d}, ${n} de ${HOSES.length} mangueras`}
       className={`${dispenser===d?"is-on":""}${n===HOSES.length?" is-done":""}`}
       onClick={()=>setDispenser(d)}
      >
       <strong>D-{pad(d)}</strong>
       <small>{n}/{HOSES.length}</small>
      </button>
     );
    })}
   </div>

   <section className="dsp-cabinet" aria-label={`Dispensador ${dispenser}`}>
    <header className="dsp-cabinet-head">
     <div>
      <h3>Dispensador {pad(dispenser)} <span>{code}</span></h3>
      {summary}
     </div>
     <span className={`dsp-count${complete?" is-done":""}`}>{done} / {HOSES.length} leídas</span>
    </header>

    <div className="dsp-body">
     <div className="dsp-canopy">
      <span><Fuel size={14}/>Río Tempisque</span>
      <b>{code}</b>
     </div>
     <div className="dsp-lcd-compact">
      <div>
       <small>Medidas</small>
       <strong>{measures}<em> / {HOSES.length*FIELDS.length}</em></strong>
      </div>
      <FuelKeys prices={prices}/>
     </div>

     <div className="dsp-grid">
      {side("A",HOSES.slice(0,3))}
      <SurtidorFace label="Medidas" value={measures} total={HOSES.length*FIELDS.length} status={complete?"COMPLETO":"EN LECTURA"} prices={prices}/>
      {side("B",HOSES.slice(3))}
     </div>

     <div className="dsp-base" aria-hidden="true"><i/></div>
     <div className="dsp-ground" aria-hidden="true"/>
    </div>
   </section>
  </div>

   {row&&openHose!=null?(
    <div className="dsp-drawer-layer">
     <div className="dsp-drawer-backdrop" onClick={()=>setOpenHose(null)}/>
     <aside className="dsp-drawer" role="dialog" aria-modal="true" aria-labelledby="dsp-drawer-title" style={fuelVars(row.fuel)}>
      <header>
       <div>
        <div className="dsp-drawer-meta">
         <span className="dsp-fuel-tag"><i/>{row.fuel}</span>
         <small>Lado {openHose<=3?"A":"B"} · M{openHose}</small>
        </div>
        <h3 id="dsp-drawer-title">Dispensador {pad(dispenser)} · Manguera {openHose}</h3>
       </div>
       <button type="button" className="dsp-close" aria-label="Cerrar" onClick={()=>setOpenHose(null)}><X size={16}/></button>
      </header>
      <div className="dsp-drawer-body">
       <div className="dsp-field">
        <span>Combustible</span>
        <div className="dsp-fuel-picker">
         {FUELS.map(fuel=>(
          <button
           key={fuel}
           type="button"
           style={fuelVars(fuel)}
           className={row.fuel===fuel?"is-on":""}
           aria-pressed={row.fuel===fuel}
           disabled={locked}
           onClick={()=>update({...row,fuel})}
          >
           <i/>{fuel}
          </button>
         ))}
        </div>
       </div>
       <div className="dsp-measures">
        {FIELDS.map((field,idx)=>(
         <label key={field}>Medida {idx+1}
          <input
           type="number"
           inputMode="decimal"
           step="0.01"
           value={row[field]}
           disabled={locked}
           onChange={e=>update({...row,[field]:e.target.value})}
          />
         </label>
        ))}
       </div>
       <div className="dsp-drawer-card">{renderAgua(row,update)}</div>
       <button type="button" className={`bit-photo${hasPhoto?" is-on":""}`} disabled={locked} onClick={()=>onPhoto(`med-${key}`)}>
        <Camera size={16}/> {hasPhoto?"Foto adjuntada":"Tomar foto de lectura"}
       </button>
      </div>
      <footer>
       <button type="button" className="dsp-step" aria-label="Manguera anterior" disabled={openHose===1} onClick={()=>setOpenHose(openHose-1)}><ChevronLeft size={16}/></button>
       <button type="button" className="dsp-step" aria-label="Manguera siguiente" disabled={openHose===HOSES.length} onClick={()=>setOpenHose(openHose+1)}><ChevronRight size={16}/></button>
       <button type="button" className="dsp-ready" onClick={()=>setOpenHose(null)}><Check size={15}/>{locked?"Cerrar":"Listo"}</button>
      </footer>
     </aside>
    </div>
   ):null}
  </>
 );
}
