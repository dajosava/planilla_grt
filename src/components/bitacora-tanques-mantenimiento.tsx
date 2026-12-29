"use client";
import {useEffect,useState} from "react";
import {CheckCircle2,Save,X} from "lucide-react";
import {
 TANK_FUELS,tankMaintenanceDone,tankMaintenanceTouched,tanqueLabel,
 type TanqueMaintenance,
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
function tankCode(row:TanqueMaintenance,index:number){
 const numero=(row.numero.trim()||String(index+1)).padStart(2,"0");
 return `T-${numero}`;
}
function statusOf(row:TanqueMaintenance,fecha:string){
 if(tankMaintenanceDone(row,fecha))return "Registrado";
 if(tankMaintenanceTouched(row))return "En registro";
 return "Sin registro";
}

function TankVisual({uid,row,fecha}:{uid:string;row:TanqueMaintenance;fecha:string}){
 const prod=productMeta(row.producto);
 const done=tankMaintenanceDone(row,fecha);
 const touched=tankMaintenanceTouched(row);
 const shell=done?"#10B981":touched?"#F59E0B":"#52525B";
 const lid=done?"#10B981":touched?"#F59E0B":"#71717A";
 const pipe=done?"#10B981":"#71717A";
 return (
  <svg viewBox="0 0 144 92" className="tnq-art" fill="none" aria-hidden="true">
   <defs>
    <linearGradient id={`tnqxShell-${uid}`} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#262D38"/>
     <stop offset="55%" stopColor="#14181F"/>
     <stop offset="100%" stopColor="#0C0F14"/>
    </linearGradient>
    <linearGradient id={`tnqxFuel-${uid}`} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor={prod.color} stopOpacity="0.45"/>
     <stop offset="100%" stopColor={prod.color} stopOpacity="0.18"/>
    </linearGradient>
   </defs>
   <line x1="6" y1="30" x2="138" y2="30" stroke="#3F3F46" strokeWidth="1.5" strokeDasharray="3 3"/>
   <path d="M28 45 V12 C28 9 30 7 33 7 H38" stroke="#71717A" strokeWidth="2.4" strokeLinecap="round"/>
   <circle cx="39" cy="7" r="2.2" fill={lid}/>
   <rect x="56" y="29" width="26" height="11" rx="2" fill="#14181F" stroke="#3F3F46" strokeWidth="1.3"/>
   <rect x="53" y="25" width="32" height="4" rx="1.5" fill={lid}/>
   <rect x="66.5" y="34" width="5" height="12" fill="#27272A"/>
   <path d="M104 45 V24 H124" stroke={pipe} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
   <rect x="100" y="32" width="8" height="4" rx="1" fill="#27272A" stroke={pipe} strokeWidth="0.9"/>
   <rect x="16" y="44" width="112" height="38" rx="18" fill={`url(#tnqxShell-${uid})`} stroke={shell} strokeWidth="1.4"/>
   <path d="M22 62 H122 C122 72 115 79 106 79 H38 C29 79 22 72 22 62 Z" fill={`url(#tnqxFuel-${uid})`}/>
   <line x1="23" y1="62" x2="121" y2="62" stroke={prod.color} strokeOpacity="0.65" strokeWidth="1.2"/>
   <line x1="48" y1="45" x2="48" y2="81" stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="1"/>
   <line x1="96" y1="45" x2="96" y2="81" stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="1"/>
   <line x1="34" y1="49" x2="110" y2="49" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1.6" strokeLinecap="round"/>
   <text x="72" y="61" textAnchor="middle" fill={prod.color} fontSize="8.5" fontWeight="700" fontFamily="monospace" letterSpacing="0.08em">{prod.short}</text>
  </svg>
 );
}

export function BitacoraTanquesMantenimiento({
 tanques,locked,fecha,onChange,
}:{
 tanques:TanqueMaintenance[];
 locked:boolean;
 fecha:string;
 onChange:(rows:TanqueMaintenance[])=>void;
}){
 const [open,setOpen]=useState<number|null>(null);
 const [draft,setDraft]=useState<TanqueMaintenance|null>(null);
 const done=tanques.filter(row=>tankMaintenanceDone(row,fecha)).length;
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
 }
 function openAt(next:number,source=tanques){
  const item=source[next];
  if(!item)return;
  setOpen(next);
  setDraft({...item,fecha:item.fecha||fecha});
 }
 function patch(next:Partial<TanqueMaintenance>){
  setDraft(current=>current?{...current,...next}:current);
 }
 function save(){
  if(open==null||!draft)return;
  onChange(tanques.map((item,i)=>i===open?{...draft,fecha:draft.fecha||fecha}:item));
  close();
 }
 return (
  <div className="tnq">
   <div className="tnq-toolbar">
    <p>Tocá un tanque para registrar su mantenimiento.</p>
    <span className="tnq-toolbar-end">
     <strong>{done} registrado{done===1?"":"s"}</strong>
    </span>
   </div>

   <div className="tnq-grid">
    {tanques.map((item,i)=>{
     const ready=tankMaintenanceDone(item,fecha);
     const touched=tankMaintenanceTouched(item);
     const prod=productMeta(item.producto);
     const status=statusOf(item,fecha);
     return (
      <button
       key={`${item.numero}-${i}`}
       type="button"
       className={`tnq-card${ready?" is-ok":""}`}
       aria-label={`${tanqueLabel(item,i)}, ${status.toLowerCase()}`}
       onClick={()=>openAt(i)}
      >
       <span className="tnq-card-top">
        <span className="tnq-card-id">
         <em style={{color:prod.color,borderColor:`${prod.color}55`,background:`${prod.color}1A`}}>{prod.short}</em>
         <strong>Tanque {item.numero.trim()||i+1}</strong>
        </span>
        {ready?(
         <span className="tnq-badge is-ok"><CheckCircle2 size={10}/>Registrado</span>
        ):(
         <span className="tnq-badge is-pending">{touched?"En registro":"Sin registro"}</span>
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

   <p className="muted small">Completá solo los tanques que recibieron mantenimiento. La firma del responsable se registra al final de la bitácora.</p>

   {open!=null&&row?(
    <div className="tnq-layer">
     <div className="tnq-backdrop" onClick={close}/>
     <aside className="tnq-panel" role="dialog" aria-modal="true" aria-labelledby="tnqx-title">
      <header>
       <div>
        <h3 id="tnqx-title">{tanqueLabel(row,index)}</h3>
        <p>{statusOf(row,fecha)}</p>
       </div>
       <div className="tnq-panel-actions">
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
       <label>Tipo de mantenimiento
        <input value={row.tipo} disabled={locked} maxLength={80} placeholder="Preventivo, correctivo..." onChange={e=>patch({tipo:e.target.value})}/>
       </label>
       <label>Componente intervenido
        <input value={row.componente} disabled={locked} maxLength={160} placeholder="Sump, válvula, detector..." onChange={e=>patch({componente:e.target.value})}/>
       </label>
       <label>Trabajo realizado
        <textarea rows={3} value={row.trabajo} disabled={locked} maxLength={1000} placeholder="Describí el trabajo realizado..." onChange={e=>patch({trabajo:e.target.value})}/>
       </label>
       <label>Condición detectada
        <textarea rows={3} value={row.condicion} disabled={locked} maxLength={1000} placeholder="Describí la condición encontrada..." onChange={e=>patch({condicion:e.target.value})}/>
       </label>
       <label>Repuesto / material (opcional)
        <input value={row.repuesto} disabled={locked} maxLength={160} placeholder="Opcional" onChange={e=>patch({repuesto:e.target.value})}/>
       </label>
       <label>Técnico / empresa
        <input value={row.tecnico} disabled={locked} maxLength={80} placeholder="Nombre o empresa" onChange={e=>patch({tecnico:e.target.value})}/>
       </label>
       <div className="tnq-pair">
        <label>Hora inicio
         <input type="time" value={row.horaInicio} disabled={locked} onChange={e=>patch({horaInicio:e.target.value})}/>
        </label>
        <label>Hora final
         <input type="time" value={row.horaFin} disabled={locked} onChange={e=>patch({horaFin:e.target.value})}/>
        </label>
       </div>
       <label>Costo (₡)
        <input inputMode="decimal" value={row.costo} disabled={locked} maxLength={16} placeholder="Opcional" onChange={e=>patch({costo:e.target.value})}/>
       </label>
       <label>Orden / informe
        <input value={row.orden} disabled={locked} maxLength={80} placeholder="Número de orden o informe" onChange={e=>patch({orden:e.target.value})}/>
       </label>
       <label>Responsable (opcional)
        <input value={row.responsable} disabled={locked} maxLength={80} placeholder="Nombre o iniciales" onChange={e=>patch({responsable:e.target.value})}/>
       </label>
       <p className="muted small">Completá tipo, componente, trabajo, condición, técnico, horas y orden para marcar el tanque como registrado.</p>
      </div>
      <footer>
       <button type="button" className="tnq-cancel" onClick={close}>{locked?"Cerrar":"Cancelar"}</button>
       {!locked?(
        <button type="button" className="tnq-save" onClick={save}><Save size={15}/> Guardar mantenimiento</button>
       ):null}
      </footer>
     </aside>
    </div>
   ):null}
  </div>
 );
}
