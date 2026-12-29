"use client";
import {useEffect,useState,type ReactNode} from "react";
import {AlertTriangle,Camera,CheckCircle2,Save,ShieldCheck,X} from "lucide-react";
import {
 DESCARGA_SAFETY,DESCARGA_TOLERANCIA,TANQUES_ESTACION,
 descargaSampleKey,descargaTankKeys,formatLitros,inventoryDiffs,parseLitros,tanqueLabel,
 type BitacoraPayload,type TankReading,type TriBool,
} from "@/lib/bitacoras";
import "./bitacora-tanques.css";
import "./bitacora-descarga.css";

type Descarga=BitacoraPayload["descarga"];
type Safety=Descarga["seguridad"];
type Sample=Descarga["muestras"][string];
type Inventory=Descarga["inventario"];
type State="idle"|"active"|"done"|"issue";

const PRODUCT={
 Súper:{short:"SÚP",color:"#10B981"},
 Regular:{short:"REG",color:"#F59E0B"},
 Diésel:{short:"DSL",color:"#38BDF8"},
} as const;

const EMPTY_SAMPLE:Sample={sedimentos:null,color:"OK",agua:null};
const INVENTORY_FIELDS:{key:keyof Inventory;label:string}[]=[
 {key:"inicial",label:"Lectura inicial (L)"},
 {key:"recibido",label:"Recibido RECOPE (L)"},
 {key:"final",label:"Lectura final (L)"},
 {key:"ventaDuranteDescarga",label:"Venta en descarga (L)"},
];

const filled=(value:string|undefined)=>value!=null&&String(value).trim()!=="";
const isDone=(state:State)=>state==="done"||state==="issue";

function delta(row:TankReading){
 const inicial=parseLitros(row.inicial);
 const final=parseLitros(row.final);
 return inicial!=null&&final!=null?final-inicial:null;
}

function groupState(sample:Sample,tanks:TankReading[]):State{
 const answers=[sample.sedimentos!=null,sample.agua!=null,...tanks.flatMap(t=>[filled(t.inicial),filled(t.final)])];
 const colorIssue=asColor(sample.color)==="no";
 if(answers.every(Boolean))return sample.sedimentos==="si"||sample.agua==="si"||colorIssue?"issue":"done";
 return answers.some(Boolean)||colorIssue?"active":"idle";
}
function asColor(color:string):TriBool{
 if(color==="OK"||color==="si")return "si";
 if(color==="Observación"||color==="no")return "no";
 return null;
}
function safetyState(safety:Safety):State{
 const values=DESCARGA_SAFETY.map(c=>safety[c.key]);
 if(values.every(v=>v!=null))return values.includes("no")?"issue":"done";
 return values.some(v=>v!=null)?"active":"idle";
}
const stateLabel=(state:State)=>state==="done"?"Completada":state==="issue"?"Observación":state==="active"?"En descarga":"Pendiente";

function groupsOf(payload:BitacoraPayload){
 const {tanques,muestras}=payload.descarga;
 const keys=descargaTankKeys(payload);
 const known=(key:string)=>TANQUES_ESTACION.some(t=>t.producto===tanques[key]?.producto);
 return TANQUES_ESTACION.map((tank,index)=>{
  const sampleKey=descargaSampleKey(tank.producto);
  const sample=muestras[sampleKey]??EMPTY_SAMPLE;
  const tankKeys=keys.filter(key=>tanques[key]?.producto===tank.producto||(index===0&&!known(key)));
  const rows=tankKeys.map(key=>tanques[key]);
  const deltas=rows.map(delta).filter((n):n is number=>n!=null);
  const finals=rows.map(r=>parseLitros(r.final)??parseLitros(r.inicial)).filter((n):n is number=>n!=null);
  return {
   ...tank,
   ...PRODUCT[tank.producto],
   legacy:keys.length>TANQUES_ESTACION.length,
   label:keys.length>TANQUES_ESTACION.length?tank.producto:tanqueLabel(tank,index),
   code:`T-${tank.numero.padStart(2,"0")}`,
   sampleKey,sample,tankKeys,
   state:groupState(sample,rows),
   delta:deltas.length?deltas.reduce((a,b)=>a+b,0):null,
   level:finals.length?finals.reduce((a,b)=>a+b,0):null,
  };
 });
}
type Group=ReturnType<typeof groupsOf>[number];

const CENTERS=[53,160,267];
const DIVIDERS=[106,214];

function Cistern({groups,onSelect}:{groups:Group[];onSelect:(i:number)=>void}){
 const cols=groups.map((g,i)=>({g,i,x:CENTERS[i],left:[0,...DIVIDERS][i],right:[...DIVIDERS,320][i]}));
 return (
  <svg viewBox="0 0 320 110" className="dsc-art" fill="none" aria-hidden="true">
   <defs>
    <linearGradient id="dscShell" x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#323A47"/>
     <stop offset="18%" stopColor="#525C6C"/>
     <stop offset="48%" stopColor="#262D38"/>
     <stop offset="85%" stopColor="#14181F"/>
     <stop offset="100%" stopColor="#0C0F14"/>
    </linearGradient>
    <linearGradient id="dscDome" x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#3F4756"/>
     <stop offset="50%" stopColor="#717D91"/>
     <stop offset="100%" stopColor="#272D38"/>
    </linearGradient>
    <clipPath id="dscInner"><rect x="10" y="17" width="300" height="42" rx="19"/></clipPath>
   </defs>
   <rect x="30" y="10" width="260" height="3.5" rx="1.5" fill="#3F4756"/>
   {cols.map(({g,x})=>(
    <g key={g.numero}>
     <rect x={x-14} y="4" width="28" height="8" rx="2.5" fill="url(#dscDome)" stroke="#525C6C" strokeWidth="0.9"/>
     <rect x={x-8} y="2" width="16" height="2.5" rx="1" fill={g.color} fillOpacity="0.85"/>
    </g>
   ))}
   <rect x="5" y="12" width="310" height="52" rx="24" fill="url(#dscShell)" stroke="#525C6C" strokeWidth="1.2"/>
   <g clipPath="url(#dscInner)">
    {cols.map(({g,left,right})=>{
     const h=isDone(g.state)?9:g.state==="active"?26:34;
     return <rect key={g.numero} x={left+1} y={59-h} width={right-left-2} height={h} fill={g.color} fillOpacity={isDone(g.state)?0.22:g.state==="active"?0.36:0.24}/>;
    })}
   </g>
   {cols.map(({g,i,x})=>(
    <g key={g.numero}>
     <text x={i===0?x+3:i===2?x-3:x} y="36" textAnchor="middle" fill={g.color} fontSize="9.5" fontWeight="700" fontFamily="monospace" letterSpacing="0.06em">{g.short}</text>
     <text x={i===0?x+3:i===2?x-3:x} y="48" textAnchor="middle" fill="#E4E4E7" fontSize="9" fontFamily="monospace" opacity="0.85">{g.delta!=null?`${formatLitros(g.delta)} L`:"— L"}</text>
    </g>
   ))}
   <rect x="26" y="16" width="268" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.18"/>
   {DIVIDERS.map(x=>(
    <g key={x}>
     <line x1={x} y1="12" x2={x} y2="64" stroke="#090B0E" strokeWidth="2.5" strokeOpacity="0.65"/>
     <line x1={x+1.5} y1="12" x2={x+1.5} y2="64" stroke="#FFFFFF" strokeWidth="0.8" strokeOpacity="0.22"/>
    </g>
   ))}
   {cols.map(({g,i,x,left,right})=>{
    const active=g.state==="active";
    const done=isDone(g.state);
    return (
     <g key={g.numero}>
      <path d={`M${x} 69 V102`} stroke="#18181B" strokeWidth="7" strokeLinecap="round"/>
      <path
       d={`M${x} 69 V102`}
       stroke={done||active?g.color:"#3F3F46"}
       strokeWidth={active?3:2.2}
       strokeDasharray={active?"5 5":undefined}
       strokeOpacity={done?0.75:active?1:0.5}
       className={active?"dsc-flow":undefined}
      />
      <rect x={x-9} y="62" width="18" height="7" rx="2" fill="#27272A" stroke="#52525B" strokeWidth="1"/>
      <rect x={x-7} y="100" width="14" height="6" rx="2" fill={active?g.color:g.state==="issue"?"#F43F5E":done?"#10B981":"#3F3F46"}/>
      <rect className="dsc-hit" data-col={g.numero} x={left} y="0" width={right-left} height="110" fill="transparent" onClick={()=>onSelect(i)}/>
     </g>
    );
   })}
  </svg>
 );
}

function Choice({
 label,value,disabled,invert=false,yes="OK",no="Observación",onChange,
}:{
 label:string;value:TriBool;disabled:boolean;invert?:boolean;yes?:string;no?:string;onChange:(v:"si"|"no")=>void;
}){
 const options:{v:"si"|"no";text:string;tone:string}[]=invert
  ?[{v:"no",text:"NO",tone:"is-ok"},{v:"si",text:"SÍ",tone:"is-fail"}]
  :[{v:"si",text:yes,tone:"is-ok"},{v:"no",text:no,tone:"is-fail"}];
 return (
  <div className="tnq-check">
   <span>{label}</span>
   <div className="tnq-yesno" role="group" aria-label={label}>
    {options.map(o=>(
     <button key={o.v} type="button" className={value===o.v?o.tone:""} aria-pressed={value===o.v} disabled={disabled} onClick={()=>onChange(o.v)}>{o.text}</button>
    ))}
   </div>
  </div>
 );
}

function Liters({label,value,disabled,onChange}:{label:string;value:string;disabled:boolean;onChange:(v:string)=>void}){
 return (
  <label>{label}
   <input type="number" inputMode="decimal" min="0" step="any" placeholder="0" value={value??""} disabled={disabled} onChange={e=>onChange(e.target.value)}/>
  </label>
 );
}

function Metric({label,value,tone}:{label:string;value:string;tone?:"ok"|"fail"}){
 return <div className="dsc-metric"><span>{label}</span><strong className={tone?`is-${tone}`:undefined}>{value}</strong></div>;
}

function Modal({
 title,subtitle,locked,onClose,onSave,onAllOk,children,
}:{
 title:string;subtitle:string;locked:boolean;onClose:()=>void;onSave:()=>void;onAllOk?:()=>void;children:ReactNode;
}){
 useEffect(()=>{
  const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")onClose();};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[onClose]);
 return (
  <div className="tnq-layer dsc-layer">
   <div className="tnq-backdrop" onClick={onClose}/>
   <aside className="tnq-panel" role="dialog" aria-modal="true" aria-labelledby="dsc-title">
    <header>
     <div><h3 id="dsc-title">{title}</h3><p>{subtitle}</p></div>
     <div className="tnq-panel-actions">
      {!locked&&onAllOk?<button type="button" className="tnq-all-ok" onClick={onAllOk}>Todo OK</button>:null}
      <button type="button" className="tnq-close" aria-label="Cerrar ventana" onClick={onClose}><X size={16}/></button>
     </div>
    </header>
    <div className="tnq-body">{children}</div>
    <footer>
     <button type="button" className="tnq-cancel" onClick={onClose}>{locked?"Cerrar":"Cancelar"}</button>
     {!locked?<button type="button" className="tnq-save" onClick={onSave}><Save size={15}/> Guardar</button>:null}
    </footer>
   </aside>
  </div>
 );
}

function StateText({state,children}:{state:State;children:ReactNode}){
 return (
  <span className={`dsc-state is-${state}`}>
   {state==="done"?<CheckCircle2 size={14}/>:state==="issue"?<AlertTriangle size={14}/>:null}
   {children}
  </span>
 );
}

type Editor=
 |{kind:"safety";safety:Safety}
 |{kind:"tank";index:number;sample:Sample;tanks:Record<string,TankReading>};

const litersText=(n:number|null,signed=false)=>n==null?"—":`${formatLitros(n,signed)} L`;

export function BitacoraDescarga({
 payload,locked,hasPhoto,onChange,onPhoto,
}:{
 payload:BitacoraPayload;
 locked:boolean;
 hasPhoto:boolean;
 onChange:(next:Descarga)=>void;
 onPhoto:()=>void;
}){
 const [editor,setEditor]=useState<Editor|null>(null);
 const data=payload.descarga;
 const groups=groupsOf(payload);
 const done=groups.filter(g=>isDone(g.state)).length;
 const safety=safetyState(data.seguridad);
 const safetyCount=DESCARGA_SAFETY.filter(c=>data.seguridad[c.key]!=null).length;
 const inv=data.inventario;
 const diffs=inventoryDiffs(payload);
 const hasLevels=filled(inv.inicial)&&filled(inv.final);
 const hasBalance=INVENTORY_FIELDS.every(f=>filled(inv[f.key]));
 const offBalance=Math.abs(diffs.inventario)>DESCARGA_TOLERANCIA;
 const received=parseLitros(inv.recibido);

 const close=()=>setEditor(null);
 function openTank(index:number){
  const g=groups[index];
  setEditor({kind:"tank",index,sample:{...g.sample},tanks:Object.fromEntries(g.tankKeys.map(k=>[k,{...data.tanques[k]}]))});
 }
 function save(){
  if(!editor)return;
  onChange(editor.kind==="safety"
   ?{...data,seguridad:editor.safety}
   :{...data,tanques:{...data.tanques,...editor.tanks},muestras:{...data.muestras,[groups[editor.index].sampleKey]:editor.sample}});
  close();
 }

 let modal:ReactNode=null;
 if(editor?.kind==="safety"){
  modal=(
   <Modal
    title="Seguridad y cisterna"
    subtitle={`${DESCARGA_SAFETY.filter(c=>editor.safety[c.key]!=null).length}/${DESCARGA_SAFETY.length} verificaciones`}
    locked={locked} onClose={close} onSave={save}
    onAllOk={()=>setEditor({kind:"safety",safety:{extintores:"si",conos:"si",tierra:"si",cisternaOk:"si"}})}
   >
    <div className="tnq-checks">
     {DESCARGA_SAFETY.map(c=>(
      <Choice key={c.key} label={c.label} value={editor.safety[c.key]} disabled={locked} onChange={v=>setEditor({kind:"safety",safety:{...editor.safety,[c.key]:v}})}/>
     ))}
    </div>
    <button type="button" className={`bit-photo dsc-photo${hasPhoto?" is-on":""}`} disabled={locked} onClick={onPhoto}>
     <Camera size={16}/> {hasPhoto?"Foto de cisterna guardada":"Foto de seguridad / cisterna"}
    </button>
   </Modal>
  );
 }else if(editor?.kind==="tank"){
  const {sample,tanks}=editor;
  const g=groups[editor.index];
  const keys=Object.keys(tanks).sort((a,b)=>Number(a)-Number(b));
  const setSample=(next:Partial<Sample>)=>setEditor({...editor,sample:{...sample,...next}});
  const setTank=(key:string,next:Partial<TankReading>)=>setEditor({...editor,tanks:{...tanks,[key]:{...tanks[key],...next}}});
  modal=(
   <Modal title={g.label} subtitle={`${g.legacy?"":`${g.code} · `}${stateLabel(groupState(sample,Object.values(tanks)))}`} locked={locked} onClose={close} onSave={save}>
    {keys.map(key=>{
     const row=tanks[key];
     const d=delta(row);
     return (
      <section key={key} className="dsc-section">
       <h4>{keys.length>1||key!==g.numero?`Tanque ${key}`:"Lecturas del tanque"}</h4>
       <div className="tnq-pair dsc-pair">
        <Liters label="Inicial (L)" value={row.inicial} disabled={locked} onChange={v=>setTank(key,{inicial:v})}/>
        <Liters label="Final (L)" value={row.final} disabled={locked} onChange={v=>setTank(key,{final:v})}/>
       </div>
       <div className="dsc-metrics is-wide">
        <Metric label="Diferencia inicial-final" value={litersText(d,true)} tone={d==null?undefined:d<0?"fail":"ok"}/>
       </div>
      </section>
     );
    })}
    <section className="dsc-section">
     <div className="dsc-section-head">
      <h4>Muestra de calidad</h4>
      {!locked?<button type="button" className="tnq-all-ok" onClick={()=>setSample({sedimentos:"no",agua:"no",color:"OK"})}>Todo OK</button>:null}
     </div>
     <div className="tnq-checks">
      <Choice invert label="Sedimentos" value={sample.sedimentos} disabled={locked} onChange={v=>setSample({sedimentos:v})}/>
      <Choice invert label="Agua" value={sample.agua} disabled={locked} onChange={v=>setSample({agua:v})}/>
      <Choice label="Color" value={asColor(sample.color)} disabled={locked} onChange={v=>setSample({color:v==="si"?"OK":"Observación"})}/>
     </div>
    </section>
   </Modal>
  );
 }

 return (
  <div className="tnq dsc">
   <section className="dsc-scene">
    <div className="dsc-head">
     <div>
      <p>Cisterna RECOPE</p>
      <small>{received!=null?`${formatLitros(received)} L recibidos`:`${groups.length} productos`}</small>
     </div>
     <span className={`tnq-badge ${done===groups.length?"is-ok":"is-pending"}`} aria-label={`${done} de ${groups.length} tanques completados`}>{done}/{groups.length}</span>
    </div>
    <div className="dsc-stage">
     <Cistern groups={groups} onSelect={openTank}/>
     <div className="dsc-tanks">
      {groups.map((g,i)=>{
       const fill=isDone(g.state)?86:g.state==="active"?68:24;
       return (
        <button key={g.numero} type="button" className={`dsc-tank is-${g.state}`} aria-label={`${g.label}, ${stateLabel(g.state).toLowerCase()}`} onClick={()=>openTank(i)}>
         <em style={{color:g.color,borderColor:`${g.color}55`,background:`${g.color}1A`}}>{g.short}</em>
         <span className="dsc-gauge">
          <i style={{height:`${fill}%`,backgroundColor:g.color,opacity:g.state==="idle"?0.18:0.38}}/>
          <b style={{bottom:`${fill}%`,backgroundColor:g.color}}/>
          <code>{g.code}</code>
         </span>
         <strong>{g.delta!=null?litersText(g.delta,true):litersText(g.level)}</strong>
         <small className={`dsc-state is-${g.state}`}>{stateLabel(g.state)}</small>
        </button>
       );
      })}
     </div>
    </div>
   </section>

   <button type="button" className="dsc-row" onClick={()=>setEditor({kind:"safety",safety:{...data.seguridad}})}>
    <span className="dsc-row-main">
     <ShieldCheck size={18} className="dsc-icon"/>
     <span>
      <strong>Seguridad y cisterna</strong>
      <small>{safetyCount}/{DESCARGA_SAFETY.length} verificaciones{hasPhoto?" · Foto adjunta":""}</small>
     </span>
    </span>
    <StateText state={safety}>{safety==="done"?"Verificada":safety==="active"?"En proceso":stateLabel(safety)}</StateText>
   </button>


   <section className="dsc-scene tnq-body dsc-inventory" aria-labelledby="dsc-inv">
    <div className="dsc-section-head">
     <h3 id="dsc-inv">Balance de inventario</h3>
     {hasBalance?(
      <span className={`tnq-badge ${offBalance?"is-fail":"is-ok"}`}>{offBalance?"Diferencia":"Cuadrado"}</span>
     ):null}
    </div>
    <div className="tnq-pair dsc-pair">
     {INVENTORY_FIELDS.map(f=>(
      <Liters key={f.key} label={f.label} value={inv[f.key]} disabled={locked} onChange={v=>onChange({...data,inventario:{...inv,[f.key]:v}})}/>
     ))}
    </div>
    <div className="dsc-metrics">
     <Metric label="Diferencia inicial-final" value={hasLevels?litersText(diffs.inicialFinal,true):"—"} tone={hasLevels?"ok":undefined}/>
     <Metric label="Diferencia inventario" value={hasBalance?litersText(diffs.inventario,true):"—"} tone={!hasBalance?undefined:offBalance?"fail":"ok"}/>
    </div>
   </section>
   {modal}
  </div>
 );
}
