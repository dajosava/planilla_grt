"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {
 Camera,ChevronDown,ChevronLeft,ChevronUp,Clock,Database,Droplets,FileCheck2,
 Fuel,Gauge,Layers,Lightbulb,MessageSquareWarning,ShieldCheck,Trash2,Truck,Wrench,
} from "lucide-react";
import {loadBitacora,saveBitacora,saveBitacoraPhoto} from "@/app/operaciones/actions";
import {BitacoraSignature} from "@/components/bitacora-signature";
import {BitacoraDispensers} from "@/components/bitacora-dispensers";
import {BitacoraInspeccion} from "@/components/bitacora-inspeccion";
import {BitacoraInspeccionInterna} from "@/components/bitacora-inspeccion-interna";
import {BitacoraMantenimiento} from "@/components/bitacora-mantenimiento";
import {BitacoraExtintores} from "@/components/bitacora-extintores";
import {BitacoraLamparas} from "@/components/bitacora-lamparas";
import {BitacoraTanques} from "@/components/bitacora-tanques";
import {BitacoraTanquesMensual} from "@/components/bitacora-tanques-mensual";
import {BitacoraTanquesMantenimiento} from "@/components/bitacora-tanques-mantenimiento";
import {
 clearBitacoraDraft,readBitacoraDraft,writeBitacoraDraft,
} from "@/lib/bitacora-offline";
import {
 BITACORA_FILTERS,DISPENSERS,FUELS,HOSES,TANK_FUELS,
 catalogOf,dueLabel,emptyPayload,inventoryDiffs,isTriYes,mergePayload,missingFields,progressOf,statusLabel,
 type BitacoraCatalogItem,type BitacoraEntry,type BitacoraFilter,type BitacoraPayload,type BitacoraStatus,type TriBool,
} from "@/lib/bitacoras";

const PHOTO_W=640,PHOTO_H=480;
const OPS_CLIENT_TOKEN_KEY="grt_ops_client_token";

function readOpsClientToken(){
 try{return sessionStorage.getItem(OPS_CLIENT_TOKEN_KEY);}catch{return null;}
}

async function fileToJpegBase64(file:File){
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,Math.min(PHOTO_W/bitmap.width,PHOTO_H/bitmap.height));
 const canvas=document.createElement("canvas");
 canvas.width=Math.max(1,Math.round(bitmap.width*scale));
 canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const ctx=canvas.getContext("2d");
 if(!ctx){bitmap.close();return null;}
 ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
 bitmap.close();
 return canvas.toDataURL("image/jpeg",0.72);
}

function LogIcon({name}:{name:string}){
 const props={size:20};
 if(name==="Gauge")return <Gauge {...props}/>;
 if(name==="Droplets")return <Droplets {...props}/>;
 if(name==="Wrench")return <Wrench {...props}/>;
 if(name==="Truck")return <Truck {...props}/>;
 if(name==="MessageSquareWarning")return <MessageSquareWarning {...props}/>;
 if(name==="Layers")return <Layers {...props}/>;
 if(name==="Trash2")return <Trash2 {...props}/>;
 if(name==="ShieldCheck")return <ShieldCheck {...props}/>;
 if(name==="Fuel")return <Fuel {...props}/>;
 if(name==="Lightbulb")return <Lightbulb {...props}/>;
 if(name==="Database")return <Database {...props}/>;
 return <Gauge {...props}/>;
}

function StatusBadge({status}:{status:BitacoraStatus}){
 const label=statusLabel(status);
 return <span className={`bit-status bit-status-${status}`}>{label}</span>;
}

export function BitacoraHub({
 entries,
 employeeName,
 ready,
 onSync,
 catalog,
}:{
 entries:BitacoraEntry[];
 employeeName:string;
 ready:boolean;
 onSync:(state:"idle"|"local"|"syncing"|"error")=>void;
 catalog?:BitacoraCatalogItem[];
}){
 const [filter,setFilter]=useState<BitacoraFilter>("Todas");
 const [openId,setOpenId]=useState<string|null>(null);
 const selected=entries.find(item=>item.id===openId)??null;

 if(!ready){
  return <p className="empty">Las bitácoras se activan cuando la administración aplica la migración SQL en Supabase.</p>;
 }

 if(selected){
  return (
   <BitacoraForm
    entry={selected}
    employeeName={employeeName}
    catalog={catalog}
    onBack={()=>setOpenId(null)}
    onSync={onSync}
   />
  );
 }

 const filtered=entries.filter(item=>{
  if(filter==="Todas")return true;
  return catalogOf(item.kind,catalog)?.category===filter;
 });

 return (
  <div className="bit-hub">
   <h2 className="bit-hub-title">Bitácoras</h2>
   <div className="bit-filters" role="tablist" aria-label="Frecuencia">
    {["Hoy",...BITACORA_FILTERS.filter(item=>item!=="Todas")].map(item=>{
     const value=(item==="Hoy"?"Todas":item) as BitacoraFilter;
     const active=filter===value;
     return (
      <button key={item} type="button" className={active?"selected":""} onClick={()=>setFilter(value)}>
       {item}
      </button>
     );
    })}
   </div>
   {!filtered.length?(
    <p className="empty">No tenés bitácoras asignadas en este filtro. Pedile a administración que te asigne la que corresponde.</p>
   ):filtered.map(entry=>{
    const meta=catalogOf(entry.kind,catalog);
    if(!meta)return null;
    const payload=mergePayload(emptyPayload(employeeName,entry.run_date),entry.payload);
    const pct=progressOf(entry.kind,payload,entry.has_signature,entry.status);
    return (
     <button key={entry.id} type="button" className="bit-card" onClick={()=>setOpenId(entry.id)}>
      <div className="bit-card-top">
       <div className="bit-card-id">
        <span className="bit-card-icon"><LogIcon name={meta.icon}/></span>
        <div>
         <h3>{meta.number}. {meta.title}</h3>
         <p><span>{meta.frequency}</span> · <Clock size={12}/> {dueLabel(entry.due_at,entry.run_date)}</p>
        </div>
       </div>
       <StatusBadge status={entry.status}/>
      </div>
      <p className="bit-card-desc">{meta.description}</p>
      <div className="bit-progress">
       <div><span>Progreso</span><strong>{pct}%</strong></div>
       <div className="bit-progress-track"><span className={`bit-progress-fill ${entry.status}`} style={{width:`${pct}%`}}/></div>
      </div>
     </button>
    );
   })}
  </div>
 );
}

function BitacoraForm({
 entry,employeeName,catalog,onBack,onSync,
}:{
 entry:BitacoraEntry;
 employeeName:string;
 catalog?:BitacoraCatalogItem[];
 onBack:()=>void;
 onSync:(state:"idle"|"local"|"syncing"|"error")=>void;
}){
 const meta=catalogOf(entry.kind,catalog)!;
 const locked=entry.status==="completed";
 const [payload,setPayload]=useState<BitacoraPayload>(()=>mergePayload(emptyPayload(employeeName,entry.run_date),entry.payload));
 const [signature,setSignature]=useState<string|null>(null);
 const [photos,setPhotos]=useState<Record<string,string>>({});
 const [step,setStep]=useState(1);
 const [dispenser,setDispenser]=useState(1);
 const [openHose,setOpenHose]=useState<number|null>(1);
 const [busy,setBusy]=useState(false);
 const [msg,setMsg]=useState<string|null>(null);
 const fileRef=useRef<HTMLInputElement>(null);
 const photoSlot=useRef<string|null>(null);
 const saveTimer=useRef<number|null>(null);

 const missing=useMemo(()=>missingFields(entry.kind,payload,Boolean(signature)||entry.has_signature),[entry,payload,signature]);

 useEffect(()=>{
  let cancelled=false;
  async function hydrate(){
   onSync("syncing");
   const [remote,draft]=await Promise.all([
    loadBitacora({id:entry.id,clientToken:readOpsClientToken()}),
    readBitacoraDraft(entry.id).catch(()=>null),
   ]);
   if(cancelled)return;
   if(remote.ok){
    const base=mergePayload(emptyPayload(employeeName,entry.run_date),remote.entry?.payload??entry.payload);
    if(draft?.pendingSync&&draft.payload){
     setPayload(mergePayload(base,draft.payload as Partial<BitacoraPayload>));
     setSignature(draft.signature);
     setPhotos(draft.photos??{});
     onSync("local");
    }else{
     setPayload(base);
     setSignature(remote.entry?.signature_employee??null);
     const next:Record<string,string>={};
     for(const [slot,b64] of Object.entries(remote.photos??{}))next[slot]=`data:image/jpeg;base64,${b64}`;
     setPhotos(next);
     onSync("idle");
    }
   }else if(draft){
    setPayload(mergePayload(emptyPayload(employeeName,entry.run_date),draft.payload as Partial<BitacoraPayload>));
    setSignature(draft.signature);
    setPhotos(draft.photos??{});
    onSync("local");
   }else{
    onSync("error");
    setMsg(remote.error??"No se pudo abrir la bitácora.");
   }
  }
  void hydrate();
  return ()=>{cancelled=true;};
 },[entry,employeeName,onSync]);

 function persistLocal(nextPayload:BitacoraPayload,nextSignature:string|null,nextPhotos:Record<string,string>,pending:boolean){
  void writeBitacoraDraft({
   id:entry.id,
   payload:nextPayload,
   signature:nextSignature,
   photos:nextPhotos,
   updatedAt:new Date().toISOString(),
   pendingSync:pending,
   schemaVersion:3,
  }).catch(()=>{});
 }

 function update(next:BitacoraPayload){
  setPayload(next);
  persistLocal(next,signature,photos,true);
  onSync("local");
  if(saveTimer.current)window.clearTimeout(saveTimer.current);
  saveTimer.current=window.setTimeout(()=>{void sync(false,next,signature,photos);},900);
 }

 async function sync(complete:boolean,next=payload,sig=signature,pics=photos){
  if(locked)return;
  setBusy(true);
  setMsg(null);
  onSync("syncing");
  try{
   for(const [slot,dataUrl] of Object.entries(pics)){
    if(dataUrl.startsWith("data:image")){
     const photo=await saveBitacoraPhoto({id:entry.id,slot,photo:dataUrl,clientToken:readOpsClientToken()});
     if(photo.error)throw new Error(photo.error);
    }
   }
   const result=await saveBitacora({
    id:entry.id,
    kind:entry.kind,
    payload:next,
    signature:sig,
    complete,
    clientToken:readOpsClientToken(),
   });
   if(result.error)throw new Error(result.error);
   persistLocal(next,sig,pics,false);
   if(complete){
    await clearBitacoraDraft(entry.id).catch(()=>{});
    onSync("idle");
    onBack();
    window.location.reload();
    return;
   }
   onSync("idle");
  }catch(error){
   persistLocal(next,sig,pics,true);
   onSync("local");
   setMsg(error instanceof Error?error.message:"Se guardó localmente. Se sincronizará cuando haya señal.");
  }finally{
   setBusy(false);
  }
 }

 function pickPhoto(slot:string){
  photoSlot.current=slot;
  if(fileRef.current)fileRef.current.value="";
  fileRef.current?.click();
 }

 async function onFile(file:File|undefined){
  const slot=photoSlot.current;
  if(!file||!slot)return;
  const dataUrl=await fileToJpegBase64(file);
  if(!dataUrl){setMsg("No se pudo usar esa imagen.");return;}
  const next={...photos,[slot]:dataUrl};
  setPhotos(next);
  const nextPayload={
   ...payload,
   photos:{...payload.photos,[slot]:true},
   trampas:slot==="certificado"?{...payload.trampas,certificado:true}:payload.trampas,
  };
  update(nextPayload);
 }

 return (
  <div className="bit-form">
   <div className="bit-form-nav">
    <button
     type="button"
     className="secondary small-button"
     onClick={e=>{e.preventDefault();e.stopPropagation();onBack();}}
    >
     <ChevronLeft size={16}/> Volver
    </button>
    <StatusBadge status={entry.status}/>
   </div>
   <section className="bit-head-card">
    <div className="bit-card-id">
     <span className="bit-card-icon"><LogIcon name={meta.icon}/></span>
     <div>
      <h2>{meta.number}. {meta.title}</h2>
      <p className="muted small">{meta.frequency} · {dueLabel(entry.due_at,entry.run_date)}</p>
     </div>
    </div>
    <div className="bit-times">
     <label>Fecha<input type="date" value={payload.fecha} disabled={locked} onChange={e=>update({...payload,fecha:e.target.value})}/></label>
     <label>Inicio<input type="time" value={payload.horaInicio} disabled={locked} onChange={e=>update({...payload,horaInicio:e.target.value})}/></label>
     <label>Fin<input type="time" value={payload.horaFin} disabled={locked} onChange={e=>update({...payload,horaFin:e.target.value})}/></label>
    </div>
   </section>

   {entry.kind==="medicion_dispensadores"?(
    <MedicionForm payload={payload} locked={locked} dispenser={dispenser} setDispenser={setDispenser} photos={photos} onChange={update} onPhoto={pickPhoto}/>
   ):null}
   {entry.kind==="reporte_operacional"?(
    <section className="bit-block">
     <h3>Lectura de hoy</h3>
     <div className="bit-grid-3">
      <label>Sólidos (ml/L)<input type="number" step="0.1" value={payload.reporte.solidos} disabled={locked} onChange={e=>update({...payload,reporte:{...payload.reporte,solidos:e.target.value}})}/></label>
      <label>pH<input type="number" step="0.1" value={payload.reporte.ph} disabled={locked} onChange={e=>update({...payload,reporte:{...payload.reporte,ph:e.target.value}})}/></label>
      <label>Temp (°C)<input type="number" step="0.1" value={payload.reporte.temperatura} disabled={locked} onChange={e=>update({...payload,reporte:{...payload.reporte,temperatura:e.target.value}})}/></label>
     </div>
     <label>Observaciones<textarea rows={3} value={payload.reporte.observaciones} disabled={locked} onChange={e=>update({...payload,reporte:{...payload.reporte,observaciones:e.target.value}})}/></label>
    </section>
   ):null}
   {entry.kind==="calibracion_dispensadores"?(
    <CalibracionForm payload={payload} locked={locked} dispenser={dispenser} setDispenser={setDispenser} openHose={openHose} setOpenHose={setOpenHose} photos={photos} onChange={update} onPhoto={pickPhoto}/>
   ):null}
   {entry.kind==="descarga_combustible"?(
    <DescargaForm payload={payload} locked={locked} step={step} setStep={setStep} photos={photos} onChange={update} onPhoto={pickPhoto}/>
   ):null}
   {entry.kind==="quejas_denuncias"?(
    <section className="bit-block">
     <div className="bit-row"><h3>Boleta de queja</h3><span className="bit-boleta">{payload.queja.boleta||"Se asigna al guardar"}</span></div>
     <label>Motivo<textarea rows={3} value={payload.queja.motivo} disabled={locked} onChange={e=>update({...payload,queja:{...payload.queja,motivo:e.target.value}})}/></label>
     <label>Solución esperada<input value={payload.queja.solucion} disabled={locked} onChange={e=>update({...payload,queja:{...payload.queja,solucion:e.target.value}})}/></label>
     <label>Contacto del cliente<input value={payload.queja.contacto} disabled={locked} onChange={e=>update({...payload,queja:{...payload.queja,contacto:e.target.value}})}/></label>
     <div className="bit-office-lock">
      <strong>Oficina / Seguimiento</strong>
      <p>Esta sección la completa el supervisor o la administración.</p>
     </div>
    </section>
   ):null}
   {entry.kind==="limpieza_tanques"?(
    <div className="bit-stack">
     {TANK_FUELS.map(fuel=>{
      const row=payload.tanques[fuel];
      return (
       <section key={fuel} className="bit-block">
        <h3>Tanque {fuel}</h3>
        <label>Hora<input type="time" value={row.hora} disabled={locked} onChange={e=>update({...payload,tanques:{...payload.tanques,[fuel]:{...row,hora:e.target.value}}})}/></label>
        <YesNo label="Agua" value={row.agua} disabled={locked} onChange={v=>update({...payload,tanques:{...payload.tanques,[fuel]:{...row,agua:v}}})}/>
        <YesNo label="Sedimentos" value={row.sedimentos} disabled={locked} onChange={v=>update({...payload,tanques:{...payload.tanques,[fuel]:{...row,sedimentos:v}}})}/>
        {(isTriYes(row.agua)||isTriYes(row.sedimentos))?(
         <label className="bit-warn">Medida correctiva<textarea rows={2} value={row.correctiva} disabled={locked} onChange={e=>update({...payload,tanques:{...payload.tanques,[fuel]:{...row,correctiva:e.target.value}}})}/></label>
        ):null}
       </section>
      );
     })}
    </div>
   ):null}
   {entry.kind==="limpieza_trampas"?(
    <section className="bit-block">
     <h3>Servicio y certificación</h3>
     <label>Empresa gestora<input value={payload.trampas.empresa} disabled={locked} onChange={e=>update({...payload,trampas:{...payload.trampas,empresa:e.target.value}})}/></label>
     <label>Técnico<input value={payload.trampas.tecnico} disabled={locked} onChange={e=>update({...payload,trampas:{...payload.trampas,tecnico:e.target.value}})}/></label>
     <label>Reciclaje
      <select value={payload.trampas.reciclaje} disabled={locked} onChange={e=>update({...payload,trampas:{...payload.trampas,reciclaje:e.target.value}})}>
       <option>Sí</option><option>No</option>
      </select>
     </label>
     <YesNo label="Visto bueno del supervisor" value={payload.trampas.vistoBueno} disabled={locked} onChange={v=>update({...payload,trampas:{...payload.trampas,vistoBueno:v}})}/>
     <button type="button" className={`bit-photo${photos.certificado||payload.trampas.certificado?" is-on":""}`} disabled={locked} onClick={()=>pickPhoto("certificado")}>
      <FileCheck2 size={16}/> {photos.certificado||payload.trampas.certificado?"Certificación adjunta":"Adjuntar certificación"}
     </button>
    </section>
   ):null}
   {entry.kind==="control_pozos"?(
    <div className="bit-stack">
     {TANK_FUELS.map(fuel=>{
      const row=payload.pozos[fuel];
      return (
       <section key={fuel} className="bit-block">
        <div className="bit-row">
         <h3>Pozo {fuel}</h3>
         <YesNo label="Combustible" value={row.presencia} disabled={locked} onChange={v=>update({...payload,pozos:{...payload.pozos,[fuel]:{...row,presencia:v}}})}/>
        </div>
        {isTriYes(row.presencia)?(
         <label className="bit-warn">Medida correctiva<textarea rows={2} value={row.correctiva} disabled={locked} onChange={e=>update({...payload,pozos:{...payload.pozos,[fuel]:{...row,correctiva:e.target.value}}})}/></label>
        ):null}
       </section>
      );
     })}
    </div>
   ):null}

   {entry.kind==="inspeccion_surtidores"?(
    <BitacoraInspeccion
     inspecciones={payload.inspeccionSurtidores}
     locked={locked}
     dispenser={dispenser}
     setDispenser={setDispenser}
     responsable={payload.responsable}
     onChange={(d,row)=>update({...payload,inspeccionSurtidores:{...payload.inspeccionSurtidores,[String(d)]:row}})}
    />
   ):null}

   {entry.kind==="inspeccion_interna_surtidores"?(
    <BitacoraInspeccionInterna
     inspecciones={payload.inspeccionInternaSurtidores}
     locked={locked}
     dispenser={dispenser}
     setDispenser={setDispenser}
     fecha={payload.fecha}
     onChange={(d,row)=>update({...payload,inspeccionInternaSurtidores:{...payload.inspeccionInternaSurtidores,[String(d)]:row}})}
    />
   ):null}

   {entry.kind==="mantenimiento_dispensadores"?(
    <BitacoraMantenimiento
     mantenimientos={payload.mantenimientoDispensadores}
     locked={locked}
     dispenser={dispenser}
     setDispenser={setDispenser}
     fecha={payload.fecha}
     responsable={payload.responsable}
     onChange={(d,row)=>update({...payload,mantenimientoDispensadores:{...payload.mantenimientoDispensadores,[String(d)]:row}})}
    />
   ):null}

   {entry.kind==="inspeccion_extintores"?(
    <BitacoraExtintores
     extintores={payload.inspeccionExtintores}
     locked={locked}
     onChange={rows=>update({...payload,inspeccionExtintores:rows})}
    />
   ):null}

   {entry.kind==="inspeccion_lamparas"?(
    <BitacoraLamparas
     lamparas={payload.inspeccionLamparas}
     locked={locked}
     fecha={payload.fecha}
     onChange={rows=>update({...payload,inspeccionLamparas:rows})}
    />
   ):null}

   {entry.kind==="inspeccion_tanques"?(
    <BitacoraTanques
     tanques={payload.inspeccionTanques}
     locked={locked}
     fecha={payload.fecha}
     onChange={rows=>update({...payload,inspeccionTanques:rows})}
    />
   ):null}

   {entry.kind==="inspeccion_interna_tanques"?(
    <BitacoraTanquesMensual
     tanques={payload.inspeccionInternaTanques}
     locked={locked}
     fecha={payload.fecha}
     onChange={rows=>update({...payload,inspeccionInternaTanques:rows})}
    />
   ):null}

   {entry.kind==="mantenimiento_tanques"?(
    <BitacoraTanquesMantenimiento
     tanques={payload.mantenimientoTanques}
     locked={locked}
     fecha={payload.fecha}
     onChange={rows=>update({...payload,mantenimientoTanques:rows})}
    />
   ):null}

   {!locked?(
    <>
     <BitacoraSignature value={signature} onChange={value=>{setSignature(value);persistLocal(payload,value,photos,true);onSync("local");}}/>
     {msg?<p className="alert error">{msg}</p>:null}
     <button type="button" className={`wide ops-complete-btn${missing.length===0?" is-ready":" is-pending"}`} disabled={busy||missing.length>0} onClick={()=>void sync(true)}>
      {busy?"Guardando…":missing.length===0?"Marcar como completada":`Faltan ${missing.length} campo${missing.length===1?"":"s"} obligatorio${missing.length===1?"":"s"}`}
     </button>
     <button type="button" className="secondary wide" disabled={busy} onClick={()=>void sync(false)}>Guardar borrador</button>
    </>
   ):(
    <p className="alert success">Esta bitácora ya quedó cerrada y guardada.</p>
   )}

   <input
    ref={fileRef}
    type="file"
    accept="image/*"
    capture="environment"
    tabIndex={-1}
    aria-hidden="true"
    className="ops-evidence-file"
    onChange={e=>{
     const file=e.target.files?.[0];
     e.target.value="";
     void onFile(file);
    }}
   />
  </div>
 );
}

function YesNo({
 label,value,onChange,disabled,yesLabel="SÍ",noLabel="NO",
}:{
 label:string;
 value:TriBool;
 onChange:(v:TriBool)=>void;
 disabled?:boolean;
 yesLabel?:string;
 noLabel?:string;
}){
 const current=value==="si"||value==="no"?value:null;
 return (
  <div className="bit-row">
   <span>{label}</span>
   <div className={`bit-yesno${current==null?" is-neutral":""}`} role="group" aria-label={label}>
    <button
     type="button"
     className={current==="si"?"selected is-yes":""}
     disabled={disabled}
     aria-pressed={current==="si"}
     onClick={()=>onChange("si")}
    >
     {yesLabel}
    </button>
    <button
     type="button"
     className={current==="no"?"selected is-no":""}
     disabled={disabled}
     aria-pressed={current==="no"}
     onClick={()=>onChange("no")}
    >
     {noLabel}
    </button>
   </div>
  </div>
 );
}

function MedicionForm({
 payload,locked,dispenser,setDispenser,photos,onChange,onPhoto,
}:{
 payload:BitacoraPayload;locked:boolean;dispenser:number;setDispenser:(n:number)=>void;
 photos:Record<string,string>;
 onChange:(p:BitacoraPayload)=>void;onPhoto:(slot:string)=>void;
}){
 return (
  <div className="bit-stack">
   <div className="bit-grid-2">
    <label>Aforador<input value={payload.aforador} disabled={locked} onChange={e=>onChange({...payload,aforador:e.target.value})}/></label>
    <label>Vigencia<input type="date" value={payload.vigenciaAforador} disabled={locked} onChange={e=>onChange({...payload,vigenciaAforador:e.target.value})}/></label>
   </div>
   <BitacoraDispensers
    mediciones={payload.mediciones}
    locked={locked}
    dispenser={dispenser}
    setDispenser={setDispenser}
    photos={photos}
    onPhoto={onPhoto}
    onUpdate={(key,row)=>onChange({...payload,mediciones:{...payload.mediciones,[key]:row}})}
    renderAgua={(row,update)=><YesNo label="Agua o sedimento" value={row.agua} disabled={locked} onChange={v=>update({...row,agua:v})}/>}
   />
  </div>
 );
}

function CalibracionForm({
 payload,locked,dispenser,setDispenser,openHose,setOpenHose,photos,onChange,onPhoto,
}:{
 payload:BitacoraPayload;locked:boolean;dispenser:number;setDispenser:(n:number)=>void;
 openHose:number|null;setOpenHose:(n:number|null)=>void;photos:Record<string,string>;
 onChange:(p:BitacoraPayload)=>void;onPhoto:(slot:string)=>void;
}){
 return (
  <div className="bit-stack">
   <div className="bit-tabs">{DISPENSERS.map(d=><button key={d} type="button" className={dispenser===d?"selected":""} onClick={()=>setDispenser(d)}>Disp. {d}</button>)}</div>
   {HOSES.map(h=>{
    const key=`${dispenser}-${h}`;
    const row=payload.calibraciones[key];
    const open=openHose===h;
    return (
     <section key={h} className="bit-hose">
      <button type="button" className="bit-accordion" onClick={()=>setOpenHose(open?null:h)}>
       <span>Manguera {h}</span>
       {open?<ChevronUp size={16}/>:<ChevronDown size={16}/>}
      </button>
      {open?(
       <div className="bit-hose-body bit-grid-2">
        <label>Grado descalibración<input value={row.descal} disabled={locked} onChange={e=>onChange({...payload,calibraciones:{...payload.calibraciones,[key]:{...row,descal:e.target.value}}})}/></label>
        <label>Calibración actual<input value={row.calActual} disabled={locked} onChange={e=>onChange({...payload,calibraciones:{...payload.calibraciones,[key]:{...row,calActual:e.target.value}}})}/></label>
        <label>Marchamo existente<input value={row.marchamoAnt} disabled={locked} onChange={e=>onChange({...payload,calibraciones:{...payload.calibraciones,[key]:{...row,marchamoAnt:e.target.value}}})}/></label>
        <label>Nuevo marchamo<input value={row.marchamoNuevo} disabled={locked} onChange={e=>onChange({...payload,calibraciones:{...payload.calibraciones,[key]:{...row,marchamoNuevo:e.target.value}}})}/></label>
        <button type="button" className={`bit-photo${photos[`cal-${key}`]?" is-on":""}`} disabled={locked} onClick={()=>onPhoto(`cal-${key}`)}>
         <Camera size={16}/> {photos[`cal-${key}`]?"Foto del marchamo":"Foto o escaneo del marchamo"}
        </button>
       </div>
      ):null}
     </section>
    );
   })}
  </div>
 );
}

function DescargaForm({
 payload,locked,step,setStep,photos,onChange,onPhoto,
}:{
 payload:BitacoraPayload;locked:boolean;step:number;setStep:(n:number)=>void;
 photos:Record<string,string>;onChange:(p:BitacoraPayload)=>void;onPhoto:(slot:string)=>void;
}){
 const diffs=inventoryDiffs(payload);
 const safety=payload.descarga.seguridad;
 return (
  <div className="bit-stack">
   <div className="bit-stepper">
    {[{n:1,label:"Seguridad"},{n:2,label:"Muestras"},{n:3,label:"Inventario"}].map(item=>(
     <button key={item.n} type="button" className={step===item.n?"selected":""} onClick={()=>setStep(item.n)}>{item.n}. {item.label}</button>
    ))}
   </div>
   {step===1?(
    <section className="bit-block">
     <h3>Seguridad y cisterna</h3>
     {([
      ["extintores","Extintores posicionados"],
      ["conos","Área acordonada con conos"],
      ["tierra","Conexión a tierra verificada"],
      ["cisternaOk","Marchamos de cisterna OK"],
     ] as const).map(([key,label])=>(
      <YesNo
       key={key}
       label={label}
       value={safety[key]}
       disabled={locked}
       yesLabel="OK"
       noLabel="Observación"
       onChange={v=>onChange({...payload,descarga:{...payload.descarga,seguridad:{...safety,[key]:v}}})}
      />
     ))}
     <button type="button" className={`bit-photo${photos.cisterna?" is-on":""}`} disabled={locked} onClick={()=>onPhoto("cisterna")}>
      <Camera size={16}/> {photos.cisterna?"Foto de cisterna guardada":"Foto de seguridad / cisterna"}
     </button>
    </section>
   ):null}
   {step===2?(
    <div className="bit-stack">
     {FUELS.map(fuel=>{
      const row=payload.descarga.muestras[fuel];
      return (
       <section key={fuel} className="bit-block">
        <h3>Muestra {fuel}</h3>
        <YesNo label="Sedimentos" value={row.sedimentos} disabled={locked} onChange={v=>onChange({...payload,descarga:{...payload.descarga,muestras:{...payload.descarga.muestras,[fuel]:{...row,sedimentos:v}}}})}/>
        <YesNo label="Agua" value={row.agua} disabled={locked} onChange={v=>onChange({...payload,descarga:{...payload.descarga,muestras:{...payload.descarga.muestras,[fuel]:{...row,agua:v}}}})}/>
        <label>Color
         <select value={row.color} disabled={locked} onChange={e=>onChange({...payload,descarga:{...payload.descarga,muestras:{...payload.descarga.muestras,[fuel]:{...row,color:e.target.value}}}})}>
          <option>OK</option><option>Observación</option>
         </select>
        </label>
       </section>
      );
     })}
    </div>
   ):null}
   {step===3?(
    <section className="bit-block">
     <h3>Tanques 1–6 e inventario</h3>
     {[1,2,3,4,5,6].map(n=>{
      const tank=payload.descarga.tanques[String(n)];
      return (
       <div key={n} className="bit-grid-3">
        <label>Tanque {n}
         <select value={tank.producto} disabled={locked} onChange={e=>onChange({...payload,descarga:{...payload.descarga,tanques:{...payload.descarga.tanques,[String(n)]:{...tank,producto:e.target.value}}}})}>
          {TANK_FUELS.map(fuel=><option key={fuel}>{fuel}</option>)}
         </select>
        </label>
        <label>Inicial<input type="number" value={tank.inicial} disabled={locked} onChange={e=>onChange({...payload,descarga:{...payload.descarga,tanques:{...payload.descarga.tanques,[String(n)]:{...tank,inicial:e.target.value}}}})}/></label>
        <label>Final<input type="number" value={tank.final} disabled={locked} onChange={e=>onChange({...payload,descarga:{...payload.descarga,tanques:{...payload.descarga.tanques,[String(n)]:{...tank,final:e.target.value}}}})}/></label>
       </div>
      );
     })}
     <div className="bit-grid-2">
      <label>Lectura inicial<input type="number" value={payload.descarga.inventario.inicial} disabled={locked} onChange={e=>onChange({...payload,descarga:{...payload.descarga,inventario:{...payload.descarga.inventario,inicial:e.target.value}}})}/></label>
      <label>Recibido RECOPE<input type="number" value={payload.descarga.inventario.recibido} disabled={locked} onChange={e=>onChange({...payload,descarga:{...payload.descarga,inventario:{...payload.descarga.inventario,recibido:e.target.value}}})}/></label>
      <label>Lectura final<input type="number" value={payload.descarga.inventario.final} disabled={locked} onChange={e=>onChange({...payload,descarga:{...payload.descarga,inventario:{...payload.descarga.inventario,final:e.target.value}}})}/></label>
      <label>Venta en descarga<input type="number" value={payload.descarga.inventario.ventaDuranteDescarga} disabled={locked} onChange={e=>onChange({...payload,descarga:{...payload.descarga,inventario:{...payload.descarga.inventario,ventaDuranteDescarga:e.target.value}}})}/></label>
     </div>
     <div className="bit-grid-2">
      <div className="bit-metric"><span>Diferencia inicial-final</span><strong>{diffs.inicialFinal.toLocaleString("es-CR")} L</strong></div>
      <div className="bit-metric"><span>Diferencia inventario</span><strong className={Math.abs(diffs.inventario)>50?"warn":""}>{diffs.inventario>0?"+":""}{diffs.inventario.toLocaleString("es-CR")} L</strong></div>
     </div>
    </section>
   ):null}
  </div>
 );
}
