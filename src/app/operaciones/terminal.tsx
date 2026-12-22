"use client";
import {forwardRef,useEffect,useImperativeHandle,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {ActionForm} from "@/components/action-form";
import {Camera,CameraOff,ClipboardCheck,LogOut,NotebookPen,NotebookTabs,TriangleAlert,X} from "lucide-react";
import {BitacoraHub} from "@/components/bitacora-capture";
import {completeTask,endOpsSession,reportIncident,startOpsSession,syncOpsClientToken,toggleChecklist} from "./actions";
import type {OpsActiveIncident,OpsTask} from "@/lib/ops";
import type {BitacoraEntry} from "@/lib/bitacoras";

const PHOTO_W=640,PHOTO_H=480;
const INCIDENT_POPUP_KEY="grt_ops_incident_popup";
const OPS_CLIENT_TOKEN_KEY="grt_ops_client_token";

function readOpsClientToken(){
 try{return sessionStorage.getItem(OPS_CLIENT_TOKEN_KEY);}catch{return null;}
}

function writeOpsClientToken(token:string|null){
 try{
  if(token)sessionStorage.setItem(OPS_CLIENT_TOKEN_KEY,token);
  else sessionStorage.removeItem(OPS_CLIENT_TOKEN_KEY);
 }catch{/* sessionStorage no disponible */}
}

const severityLabel:Record<string,string>={
 low:"Baja",medium:"Media",high:"Alta",critical:"Crítica",
};

const statusLabel:Record<string,string>={
 pending:"Pendiente",
 in_progress:"En progreso",
 completed:"Completada",
 approved:"Aprobada",
 rejected:"Rechazada",
};

type Props={
 needsLogin:boolean;
 tasks:OpsTask[];
 employeeName?:string;
 employeeCode?:string;
 activeIncidents?:OpsActiveIncident[];
 bitacoras?:BitacoraEntry[];
 bitacorasReady?:boolean;
 stationName?:string;
};

async function fileToJpegBase64(file:File){
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(bitmap.width/PHOTO_W,bitmap.height/PHOTO_H);
 const sw=PHOTO_W*scale,sh=PHOTO_H*scale;
 const canvas=document.createElement("canvas");
 canvas.width=PHOTO_W;
 canvas.height=PHOTO_H;
 const ctx=canvas.getContext("2d");
 if(!ctx){
  bitmap.close();
  return null;
 }
 ctx.drawImage(
  bitmap,
  (bitmap.width-sw)/2,
  (bitmap.height-sh)/2,
  sw,sh,
  0,0,PHOTO_W,PHOTO_H
 );
 bitmap.close();
 return canvas.toDataURL("image/jpeg",0.72).split(",")[1]??null;
}

export type EvidenceCaptureHandle={
 /** Abre la cámara del sistema para tomar evidencia. */
 openForEvidence:()=>Promise<"native"|"ready"|"fail">;
};

/** Captura solo con cámara nativa / archivo. Sin bloque de vista previa. */
const EvidenceCapture=forwardRef<EvidenceCaptureHandle,{
 required:boolean;
 photo:string|null;
 setPhoto:(v:string|null)=>void;
 compactOptional?:boolean;
}>(function EvidenceCapture({required,photo,setPhoto,compactOptional=false},ref){
 const rootRef=useRef<HTMLDivElement>(null);
 const fileRef=useRef<HTMLInputElement>(null);
 const [busyCam,setBusyCam]=useState(false);
 const [fail,setFail]=useState(false);

 function openNative(){
  if(fileRef.current)fileRef.current.value="";
  fileRef.current?.click();
 }

 useImperativeHandle(ref,()=>({
  async openForEvidence(){
   if(photo)return "ready";
   setFail(false);
   rootRef.current?.scrollIntoView({behavior:"smooth",block:"nearest"});
   openNative();
   return "native";
  },
 }));

 function clearPhoto(){
  setPhoto(null);
  setFail(false);
  if(fileRef.current)fileRef.current.value="";
 }

 async function onPickFile(file:File|undefined){
  if(!file)return;
  setBusyCam(true);
  setFail(false);
  try{
   const shot=await fileToJpegBase64(file);
   if(!shot){
    setFail(true);
    return;
   }
   setPhoto(shot);
  }catch{
   setFail(true);
  }finally{
   setBusyCam(false);
  }
 }

 const fileInput=(
  <input
   ref={fileRef}
   type="file"
   accept="image/*"
   capture="environment"
   tabIndex={-1}
   aria-hidden="true"
   className="ops-evidence-file"
   onChange={e=>{
    const f=e.target.files?.[0];
    e.target.value="";
    void onPickFile(f);
   }}
  />
 );

 if(compactOptional&&!required&&!photo){
  return (
   <div className="ops-evidence ops-evidence-minimal" ref={rootRef}>
    <button type="button" className="secondary wide" disabled={busyCam} onClick={openNative}>
     <Camera size={16}/> {busyCam?"Procesando…":"Agregar foto (opcional)"}
    </button>
    {fail?(
     <p className="camera-notice warning">
      <CameraOff size={16}/> No se pudo usar esa imagen. Probá de nuevo.
     </p>
    ):null}
    {fileInput}
   </div>
  );
 }

 if(!photo&&!fail&&required){
  return (
   <div className="ops-evidence ops-evidence-minimal" ref={rootRef}>
    {fileInput}
   </div>
  );
 }

 return (
  <div className="ops-evidence ops-evidence-minimal" ref={rootRef}>
   {fail?(
    <p className="camera-notice warning">
     <CameraOff size={16}/> No se pudo capturar la foto. Reintentá desde «Tomar foto».
    </p>
   ):null}
   {photo?(
    <>
     <p className="camera-notice"><Camera size={16}/> Foto lista para enviar</p>
     {/* eslint-disable-next-line @next/next/no-img-element */}
     <img
      className="ops-evidence-thumb"
      src={`data:image/jpeg;base64,${photo}`}
      alt="Evidencia capturada"
     />
     <button type="button" className="secondary wide" disabled={busyCam} onClick={clearPhoto}>
      Quitar foto
     </button>
    </>
   ):null}
   {fileInput}
  </div>
 );
});

export function OpsTerminal({needsLogin,tasks,employeeName,employeeCode,activeIncidents=[],bitacoras=[],bitacorasReady=false,stationName}:Props){
 const router=useRouter();
 const [tab,setTab]=useState<"tasks"|"bitacoras"|"incident">("tasks");
 const [busy,setBusy]=useState(false);
 const [msg,setMsg]=useState<{error?:string;ok?:string}>({});
 const [active,setActive]=useState<string|null>(null);
 const [showIncidentPopup,setShowIncidentPopup]=useState(false);
 const [syncState,setSyncState]=useState<"idle"|"local"|"syncing"|"error">("idle");

 useEffect(()=>{
  if(needsLogin){
   writeOpsClientToken(null);
   return;
  }
  if(readOpsClientToken())return;
  void syncOpsClientToken().then(r=>{
   if(r.token)writeOpsClientToken(r.token);
  });
 },[needsLogin]);

 useEffect(()=>{
  if(needsLogin||!activeIncidents.length){
   setShowIncidentPopup(false);
   return;
  }
  const signature=activeIncidents.map(i=>i.id).sort().join(",");
  try{
   if(sessionStorage.getItem(INCIDENT_POPUP_KEY)===signature){
    setShowIncidentPopup(false);
    return;
   }
  }catch{/* sessionStorage no disponible */}
  setShowIncidentPopup(true);
 },[needsLogin,activeIncidents]);

 function dismissIncidentPopup(){
  const signature=activeIncidents.map(i=>i.id).sort().join(",");
  try{sessionStorage.setItem(INCIDENT_POPUP_KEY,signature);}catch{/* ignore */}
  setShowIncidentPopup(false);
 }

 if(needsLogin){
  return (
   <main className="kiosk ops-login">
    <div className="kiosk-body ops-login-body">
     <div className="ops-login-brand">
      <img
       src="/logo-grt.png"
       alt="Gasolinera Río Tempisque"
       className="ops-login-logo"
       width={200}
       height={112}
       decoding="async"
      />
     </div>
     <p className="ops-login-eyebrow">Panel personal de trabajo</p>
     <h1 className="ops-login-title">Mis tareas del turno</h1>
     <p className="ops-login-lead">
      Entrá con tu código de empleado y PIN para ver y completar las tareas asignadas.
     </p>
     <div className="ops-login-card">
      <ActionForm action={startOpsSession} submit="Entrar">
       <label>Código de empleado
        <input
         name="code"
         type="tel"
         inputMode="numeric"
         pattern="[0-9]*"
         enterKeyHint="next"
         required
         maxLength={12}
         autoComplete="off"
         autoCorrect="off"
         autoCapitalize="off"
         spellCheck={false}
         placeholder="Ej. 5"
         onInput={e=>{const t=e.currentTarget;t.value=t.value.replace(/\D/g,"")}}
        />
       </label>
       <label>PIN (4 dígitos)
        <input
         name="pin"
         type="tel"
         inputMode="numeric"
         pattern="[0-9]*"
         enterKeyHint="done"
         className="pin-masked"
         minLength={4}
         maxLength={4}
         required
         autoComplete="off"
         autoCorrect="off"
         autoCapitalize="off"
         spellCheck={false}
         placeholder="••••"
         onInput={e=>{const t=e.currentTarget;t.value=t.value.replace(/\D/g,"")}}
        />
       </label>
      </ActionForm>
     </div>
     <p className="ops-login-foot muted small">
      Tablet de bitácoras y evidencias · solo personal autorizado
     </p>
    </div>
   </main>
  );
 }

 const openBitacoras=bitacoras.filter(item=>item.status!=="completed").length;

 return (
  <main className="kiosk ops-shell">
   <div className="kiosk-body ops-body">
    <header className="ops-top">
     <div className="ops-top-identity">
      <p className="eyebrow">OPERACIONES</p>
      <div className="ops-top-name-row">
       <h1>{employeeName??"Empleado"}</h1>
       {employeeCode?(
        <span className="ops-emp-badge" title="Código de empleado">#{employeeCode}</span>
       ):null}
      </div>
     </div>
     <form action={endOpsSession} onSubmit={()=>writeOpsClientToken(null)}>
      <button type="submit" className="secondary small-button"><LogOut size={14}/> Salir</button>
     </form>
    </header>
    <p className={`bit-sync bit-sync-${syncState}`}>
     {syncState==="syncing"?"Sincronizando":syncState==="local"?"Guardado local":syncState==="error"?"Sin sincronizar":"En línea"}
    </p>
    {msg.error?<p className="alert error">{msg.error}</p>:null}
    {msg.ok?<p className="alert success">{msg.ok}</p>:null}
    <div className="ops-tab-panel" role="tabpanel">
     {tab==="tasks"?<>
      {!tasks.length?(
       <p className="empty">No tienes tareas asignadas para hoy. Si esperabas ver alguna, pide al administrador que te la asigne.</p>
      ):tasks.map(t=>(
       <TaskCard
        key={t.id}
        task={t}
        open={active===t.id}
        onToggleOpen={()=>setActive(active===t.id?null:t.id)}
        busy={busy}
        setBusy={setBusy}
        setMsg={setMsg}
        onRefresh={()=>router.refresh()}
       />
      ))}
     </>:null}
     {tab==="bitacoras"?(
      <BitacoraHub
       entries={bitacoras}
       employeeName={employeeName??"Empleado"}
       stationName={stationName}
       ready={bitacorasReady}
       onSync={setSyncState}
      />
     ):null}
     {tab==="incident"?(
      <IncidentForm busy={busy} setBusy={setBusy} setMsg={setMsg} onDone={()=>router.refresh()}/>
     ):null}
    </div>
   </div>

   <nav className="ops-bottom-nav" role="tablist" aria-label="Secciones del panel">
    <button
     type="button"
     role="tab"
     aria-selected={tab==="tasks"}
     className={tab==="tasks"?"selected":""}
     onClick={()=>setTab("tasks")}
    >
     <ClipboardCheck size={22} aria-hidden="true"/>
     <span>Tareas</span>
    </button>
    <button
     type="button"
     role="tab"
     aria-selected={tab==="bitacoras"}
     className={tab==="bitacoras"?"selected":""}
     onClick={()=>setTab("bitacoras")}
    >
     <span className="ops-bottom-nav-icon">
      <NotebookTabs size={22} aria-hidden="true"/>
      {openBitacoras?(
       <em className="ops-bottom-nav-badge" aria-label={`${openBitacoras} pendientes`}>{openBitacoras>9?"9+":openBitacoras}</em>
      ):null}
     </span>
     <span>Bitácoras</span>
    </button>
    <button
     type="button"
     role="tab"
     aria-selected={tab==="incident"}
     className={tab==="incident"?"selected":""}
     onClick={()=>setTab("incident")}
    >
     <TriangleAlert size={22} aria-hidden="true"/>
     <span>Incidente</span>
    </button>
   </nav>

   {showIncidentPopup?(
    <div className="modal-backdrop ops-incident-popup" role="dialog" aria-modal="true" aria-labelledby="ops-incident-popup-title">
     <div className="modal ops-incident-popup-card">
      <TriangleAlert className="modal-danger-icon" size={36} aria-hidden="true"/>
      <h2 id="ops-incident-popup-title">Incidente reportado</h2>
      <p className="muted">
       Hay {activeIncidents.length===1?"un incidente activo":`${activeIncidents.length} incidentes activos`} en la estación.
      </p>
      <ul className="ops-incident-popup-list">
       {activeIncidents.slice(0,5).map(inc=>(
        <li key={inc.id}>
         <strong>{inc.title}</strong>
         <span>{inc.category} · Severidad {severityLabel[inc.severity]??inc.severity}</span>
        </li>
       ))}
      </ul>
      <div className="modal-actions" style={{justifyContent:"center"}}>
       <button type="button" className="primary" onClick={dismissIncidentPopup}>Entendido</button>
       <button type="button" className="secondary" onClick={()=>{dismissIncidentPopup();setTab("incident");}}>
        Ver reportes
       </button>
      </div>
      <button type="button" className="ops-incident-popup-close" onClick={dismissIncidentPopup} aria-label="Cerrar">
       <X size={18}/>
      </button>
     </div>
    </div>
   ):null}
  </main>
 );
}

function TaskCard({
 task,open,onToggleOpen,busy,setBusy,setMsg,onRefresh,
}:{
 task:OpsTask;
 open:boolean;
 onToggleOpen:()=>void;
 busy:boolean;
 setBusy:(v:boolean)=>void;
 setMsg:(v:{error?:string;ok?:string})=>void;
 onRefresh:()=>void;
}){
 const evidenceRef=useRef<EvidenceCaptureHandle>(null);
 const [comment,setComment]=useState("");
 const [photo,setPhoto]=useState<string|null>(null);
 const [itemPhotos,setItemPhotos]=useState<Record<string,string>>({});
 const [captureItemId,setCaptureItemId]=useState<string|null>(null);
 const [openingCam,setOpeningCam]=useState(false);

 const checklist=task.checklist??[];
 const needPhoto=checklist.some(c=>c.requires_photo);
 const doneCount=checklist.filter(c=>c.done).length;
 const totalCount=checklist.length;
 const pendingItems=totalCount-doneCount;
 const progressPct=totalCount?Math.round((doneCount/totalCount)*100):0;
 const locked=task.status==="completed"||task.status==="approved";
 const photoItemsPending=checklist.filter(c=>c.requires_photo&&!c.done);
 const checklistDone=pendingItems===0;
 const taskPhoto=Object.values(itemPhotos).at(-1)??photo;
 const canComplete=checklistDone&&(!needPhoto||!!taskPhoto);
 const statusText=statusLabel[task.status]??task.status;
 const statusClass=task.status==="in_progress"?"ops-badge-amber":`badge ${task.status}`;

 async function toggleItem(id:string,done:boolean){
  setBusy(true);
  setMsg({});
  try{
   const r=await toggleChecklist({id,done,clientToken:readOpsClientToken()});
   if(r.error)setMsg({error:r.error});
   else onRefresh();
  }catch{
   setMsg({error:"No se pudo actualizar el checklist."});
  }finally{
   setBusy(false);
  }
 }

 async function openCameraForItem(itemId:string){
  setCaptureItemId(itemId);
  setOpeningCam(true);
  setMsg({});
  try{
   await evidenceRef.current?.openForEvidence();
  }finally{
   setOpeningCam(false);
  }
 }

 async function onItemClick(c:{id:string;done:boolean;requires_photo:boolean}){
  if(c.done){
   await toggleItem(c.id,false);
   return;
  }
  if(c.requires_photo&&!itemPhotos[c.id]){
   await openCameraForItem(c.id);
   return;
  }
  await toggleItem(c.id,true);
 }

 async function send(withPhoto:string|null){
  setBusy(true);
  setOpeningCam(false);
  try{
   const r=await completeTask({
    taskId:task.id,
    comment,
    photo:withPhoto,
    clientToken:readOpsClientToken(),
   });
   if(r.error)setMsg({error:r.error});
   else{
    setMsg({ok:"Tarea enviada a revisión."});
    setPhoto(null);
    setItemPhotos({});
    setComment("");
    onRefresh();
   }
  }catch{
   setMsg({error:"No se pudo completar la tarea. Reintentá."});
  }finally{
   setBusy(false);
  }
 }

 useEffect(()=>{
  if(!photo||!captureItemId)return;
  const itemId=captureItemId;
  setItemPhotos(prev=>({...prev,[itemId]:photo}));
  setCaptureItemId(null);
  const item=checklist.find(c=>c.id===itemId);
  if(item&&!item.done)void toggleItem(itemId,true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[photo,captureItemId]);

 return (
  <section className={`panel ops-task${open?" is-open":""}`}>
   <button type="button" className="ops-task-head" onClick={onToggleOpen}>
    <span className="ops-task-head-title">{task.title}</span>
    <span className={statusClass}>{statusText}</span>
   </button>
   {open?(
    <div className="ops-task-body">
     <p className="ops-task-meta muted small">
      {task.area} · vence {new Date(task.due_at).toLocaleTimeString("es-CR",{hour:"2-digit",minute:"2-digit"})}
     </p>
     {totalCount>0?(
      <div className="ops-progress" aria-label={`Progreso ${doneCount} de ${totalCount}`}>
       <div className="ops-progress-track">
        <div className="ops-progress-fill" style={{width:`${progressPct}%`}}/>
       </div>
       <p className="ops-progress-label">{doneCount} de {totalCount} completadas ({progressPct}%)</p>
      </div>
     ):null}
     <ul className="ops-check">
      {checklist.map(c=>{
       const hasPhoto=!!itemPhotos[c.id];
       const needsEvidence=c.requires_photo&&!c.done&&!hasPhoto;
       return (
        <li key={c.id} className={`ops-check-row${c.done?" is-done":""}${needsEvidence?" needs-photo":""}`}>
         <button
          type="button"
          className={`ops-check-main${c.done?" is-done":""}${needsEvidence?" needs-photo":""}`}
          disabled={busy||locked}
          onClick={()=>void onItemClick(c)}
         >
          <span className="ops-check-mark" aria-hidden="true">{c.done?"✓":""}</span>
          <span className="ops-check-label">
           {c.label}
           {c.for_bitacora?<> <NotebookPen size={14} aria-label="Bitácora"/></>:null}
          </span>
         </button>
         {c.requires_photo&&!locked?(
          <button
           type="button"
           className={`ops-check-photo${hasPhoto||c.done?" has-photo":""}`}
           disabled={busy||openingCam}
           onClick={()=>void openCameraForItem(c.id)}
          >
           <Camera size={14}/>
           {hasPhoto||c.done?"Foto lista":"Tomar foto"}
          </button>
         ):c.requires_photo?(
          <span className="ops-check-photo-static"><Camera size={14}/> Foto</span>
         ):null}
        </li>
       );
      })}
     </ul>

     {!locked?(
      <div className="ops-complete">
       <EvidenceCapture
        ref={evidenceRef}
        required={needPhoto}
        photo={photo}
        setPhoto={setPhoto}
        compactOptional={!needPhoto}
       />

       <label className="ops-comment-label">Comentario (opcional)
        <input
         value={comment}
         onChange={e=>setComment(e.target.value)}
         maxLength={500}
         disabled={busy||openingCam}
         placeholder="Escribe un comentario…"
        />
       </label>
       <button
        className={`wide ops-complete-btn${canComplete?" is-ready":" is-pending"}`}
        disabled={busy||openingCam||pendingItems>0}
        onClick={async()=>{
         setMsg({});
         if(photoItemsPending.length>0){
          setMsg({error:"Tomá la foto de evidencia antes de marcar ese ítem como completado."});
          await openCameraForItem(photoItemsPending[0].id);
          return;
         }
         if(pendingItems>0){
          setMsg({error:`Faltan ${pendingItems} ítem${pendingItems===1?"":"s"} del checklist.`});
          return;
         }
         if(needPhoto&&!taskPhoto){
          const photoItem=checklist.find(c=>c.requires_photo);
          if(photoItem){
           setMsg({error:"Adjuntá la evidencia fotográfica antes de enviar."});
           await openCameraForItem(photoItem.id);
           return;
          }
         }
         await send(taskPhoto);
        }}
       >
        {busy?"Enviando…":openingCam?"Abriendo cámara…":photoItemsPending.length>0
         ?`Falta foto · ${photoItemsPending.length} ítem${photoItemsPending.length===1?"":"s"}`
         :pendingItems>0
          ?`Faltan ${pendingItems} ítem${pendingItems===1?"":"s"}`
          :needPhoto&&!taskPhoto
           ?"Adjuntá la evidencia"
           :"Marcar como completada"}
       </button>
      </div>
     ):null}
    </div>
   ):null}
  </section>
 );
}

function IncidentForm({
 busy,setBusy,setMsg,onDone,
}:{
 busy:boolean;
 setBusy:(v:boolean)=>void;
 setMsg:(v:{error?:string;ok?:string})=>void;
 onDone:()=>void;
}){
 const [category,setCategory]=useState("Dispensador");
 const [severity,setSeverity]=useState("medium");
 const [title,setTitle]=useState("");
 const [description,setDescription]=useState("");
 const [photo,setPhoto]=useState<string|null>(null);

 return (
  <section className="panel">
   <h2>Reportar incidente</h2>
   <EvidenceCapture required={false} photo={photo} setPhoto={setPhoto} compactOptional/>
   <label>Categoría
    <select value={category} onChange={e=>setCategory(e.target.value)}>
     {["Dispensador","Derrame","Seguridad","Caja","Tienda","Mantenimiento","Otro"].map(c=><option key={c}>{c}</option>)}
    </select>
   </label>
   <label>Severidad
    <select value={severity} onChange={e=>setSeverity(e.target.value)}>
     <option value="low">Baja</option>
     <option value="medium">Media</option>
     <option value="high">Alta</option>
     <option value="critical">Crítica</option>
    </select>
   </label>
   <label>Título<input value={title} onChange={e=>setTitle(e.target.value)} required minLength={3} maxLength={160}/></label>
   <label>Descripción<textarea value={description} onChange={e=>setDescription(e.target.value)} rows={3} maxLength={1000}/></label>
   <button
    className="primary wide"
    disabled={busy||title.trim().length<3}
    onClick={async()=>{
     setBusy(true);
     setMsg({});
     try{
      const r=await reportIncident({
       category,severity,title,description,photo,
       clientToken:readOpsClientToken(),
      });
      if(r.error)setMsg({error:r.error});
      else{
       setMsg({ok:"Incidente registrado."});
       setTitle("");
       setDescription("");
       setPhoto(null);
       onDone();
      }
     }catch{
      setMsg({error:"No se pudo registrar el incidente. Reintentá."});
     }finally{
      setBusy(false);
     }
    }}
   >
    {busy?"Enviando…":"Enviar incidente"}
   </button>
  </section>
 );
}
