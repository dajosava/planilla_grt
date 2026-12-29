"use client";
import {useEffect,useState} from "react";
import {Check,ChevronLeft,ChevronRight,Fuel,X} from "lucide-react";
import {
 DISPENSERS,MAINTENANCE_REQUIRED,maintenanceDone,maintenanceFilledCount,maintenanceTouched,
 type DispenserMaintenance,
} from "@/lib/bitacoras";
import {SurtidorFace,useDispenserPrices} from "@/components/surtidor-face";
import "./bitacora-dispensers.css";

function pad(n:number){
 return String(n).padStart(2,"0");
}
function statusOf(row:DispenserMaintenance|undefined){
 if(maintenanceDone(row))return "Registrado";
 if(maintenanceTouched(row))return "En registro";
 return "Pendiente";
}

export function BitacoraMantenimiento({
 mantenimientos,locked,dispenser,setDispenser,fecha,responsable,onChange,
}:{
 mantenimientos:Record<string,DispenserMaintenance>;
 locked:boolean;
 dispenser:number;
 setDispenser:(n:number)=>void;
 fecha:string;
 responsable:string;
 onChange:(dispenser:number,row:DispenserMaintenance)=>void;
}){
 const [open,setOpen]=useState(false);
 const prices=useDispenserPrices();
 const row=mantenimientos[String(dispenser)];
 const done=DISPENSERS.filter(d=>maintenanceDone(mantenimientos[String(d)])).length;
 const filled=maintenanceFilledCount(row);
 const total=MAINTENANCE_REQUIRED.length;
 const complete=maintenanceDone(row);
 const code=`D-${pad(dispenser)}`;
 const status=statusOf(row);

 useEffect(()=>{
  if(!open)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpen(false);};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[open]);

 const set=(patch:Partial<DispenserMaintenance>)=>onChange(dispenser,{...row,...patch});

 return (
  <>
  <div className="dsp dsp-inspect">
   <div className="dsp-progress">
    <div><span>Mantenimiento de dispensadores</span><strong>{done} atendido{done===1?"":"s"}</strong></div>
    <div className="dsp-progress-track"><span style={{width:`${done?Math.min(100,done*100/DISPENSERS.length):0}%`}}/></div>
   </div>

   <div className="dsp-picker" role="group" aria-label="Dispensadores">
    {DISPENSERS.map(d=>{
     const item=mantenimientos[String(d)];
     const ready=maintenanceDone(item);
     return (
      <button
       key={d}
       type="button"
       aria-pressed={dispenser===d}
       aria-label={`Dispensador ${d}, ${statusOf(item)}`}
       className={`${dispenser===d?"is-on":""}${ready?" is-done":""}`}
       onClick={()=>setDispenser(d)}
      >
       <strong>D-{pad(d)}</strong>
       <small>{ready?"OK":maintenanceTouched(item)?`${maintenanceFilledCount(item)}/${total}`:"—"}</small>
      </button>
     );
    })}
   </div>

   <section className="dsp-cabinet" aria-label={`Dispensador ${dispenser}`}>
    <header className="dsp-cabinet-head">
     <div>
      <h3>Dispensador {pad(dispenser)} <span>{code}</span></h3>
     </div>
     <span className={`dsp-count${complete?" is-done":""}`}>{status}</span>
    </header>

    <button type="button" className={`dsp-unit${complete?" is-done":""}`} onClick={()=>setOpen(true)} aria-label={`Abrir mantenimiento del dispensador ${dispenser}`}>
     <div className="dsp-body">
      <div className="dsp-canopy">
       <span><Fuel size={14}/>Río Tempisque</span>
       <b>{code}</b>
      </div>
      <SurtidorFace
       className="dsp-tower-solo"
       label="Mantenimiento"
       value={filled}
       total={total}
       status={complete?"REGISTRADO":filled?"EN REGISTRO":"PENDIENTE"}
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
     <aside className="dsp-drawer" role="dialog" aria-modal="true" aria-labelledby="dsp-maint-title">
      <header>
       <div>
        <div className="dsp-drawer-meta">
         <span className="dsp-fuel-tag">Evento</span>
         <small>{code}</small>
        </div>
        <h3 id="dsp-maint-title">Dispensador {pad(dispenser)}</h3>
       </div>
       <button type="button" className="dsp-close" aria-label="Cerrar" onClick={()=>setOpen(false)}><X size={16}/></button>
      </header>
      <div className="dsp-drawer-body">
       <p className="muted small">Fecha: {fecha||"—"}. Completá este dispensador solo si recibió mantenimiento.</p>
       <label>N.º surtidor / isla
        <span className="dsp-inspect-island">
         <b>Surtidor {dispenser}</b>
         <input value={row.isla} disabled={locked} maxLength={40} placeholder="Isla (opcional)" onChange={e=>set({isla:e.target.value})}/>
        </span>
       </label>
       <label>Tipo de mantenimiento
        <input value={row.tipo} disabled={locked} maxLength={80} onChange={e=>set({tipo:e.target.value})}/>
       </label>
       <label>Trabajo / componente atendido
        <input value={row.trabajo} disabled={locked} maxLength={160} onChange={e=>set({trabajo:e.target.value})}/>
       </label>
       <label>Condición detectada
        <textarea rows={3} value={row.condicion} disabled={locked} maxLength={1000} onChange={e=>set({condicion:e.target.value})}/>
       </label>
       <label>Repuesto / material
        <input value={row.repuesto} disabled={locked} maxLength={160} placeholder="Opcional" onChange={e=>set({repuesto:e.target.value})}/>
       </label>
       <label>Técnico / empresa
        <input value={row.tecnico} disabled={locked} maxLength={120} onChange={e=>set({tecnico:e.target.value})}/>
       </label>
       <div className="bit-grid-2">
        <label>Hora inicio
         <input type="time" value={row.horaInicio} disabled={locked} onChange={e=>set({horaInicio:e.target.value})}/>
        </label>
        <label>Hora final
         <input type="time" value={row.horaFin} disabled={locked} onChange={e=>set({horaFin:e.target.value})}/>
        </label>
       </div>
       <label>Costo (₡)
        <input inputMode="decimal" value={row.costo} disabled={locked} maxLength={16} placeholder="Opcional" onChange={e=>set({costo:e.target.value})}/>
       </label>
       <label>Orden / comprobante
        <input value={row.orden} disabled={locked} maxLength={80} onChange={e=>set({orden:e.target.value})}/>
       </label>
       <p className="muted small">Responsable: {responsable}. La firma se registra al final de la bitácora.</p>
      </div>
      <footer>
       <button type="button" className="dsp-step" aria-label="Dispensador anterior" disabled={dispenser===1} onClick={()=>setDispenser(dispenser-1)}><ChevronLeft size={16}/></button>
       <button type="button" className="dsp-step" aria-label="Dispensador siguiente" disabled={dispenser===DISPENSERS.length} onClick={()=>setDispenser(dispenser+1)}><ChevronRight size={16}/></button>
       <button type="button" className="dsp-ready" onClick={()=>setOpen(false)}><Check size={15}/>{locked?"Cerrar":"Listo"}</button>
      </footer>
     </aside>
    </div>
   ):null}
  </>
 );
}
