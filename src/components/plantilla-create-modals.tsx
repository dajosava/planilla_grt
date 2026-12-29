"use client";
import {useActionState,useEffect,useState} from "react";
import {createPortal} from "react-dom";
import {Plus,X} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {TemplateCreateFields} from "@/components/templates-directory";
import {BitacoraTemplateCreateFields} from "@/components/bitacora-templates-directory";
import {saveTemplate} from "@/app/admin/ops-actions";
import {saveBitacoraTemplate} from "@/app/admin/bitacora-actions";
import type {BitacoraCatalogItem} from "@/lib/bitacoras";

type Emp={id:string;full_name:string;code:string};
type ModalKind="task"|"bitacora"|null;

function CreateModal({
 kind,employees,catalog,onClose,
}:{
 kind:Exclude<ModalKind,null>;
 employees:Emp[];
 catalog?:BitacoraCatalogItem[];
 onClose:()=>void;
}){
 const action=kind==="task"?saveTemplate:saveBitacoraTemplate;
 const [state,formAction,pending]=useActionState(action,{} as ActionState);
 const title=kind==="task"?"Nueva plantilla de tarea":"Nueva plantilla de bitácoras";
 const submit=kind==="task"?"Crear plantilla":"Crear plantilla de bitácoras";
 const hint=kind==="task"
  ?"Agregá ítems al checklist. Cámara = foto obligatoria. Bitácora = queda para posible impresión."
  :"Poné un nombre y marcá las bitácoras que van adentro. Usá “Cuando sea necesario” para asignarla solo cuando la pidas.";

 useEffect(()=>{
  if(state.success){
   const t=window.setTimeout(onClose,500);
   return ()=>window.clearTimeout(t);
  }
 },[state.success,onClose]);

 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!pending)onClose()};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[onClose,pending]);

 return createPortal(
  <div className="modal-backdrop" onClick={()=>{if(!pending)onClose()}}>
   <div
    className="modal modal-lg"
    role="dialog"
    aria-modal="true"
    aria-labelledby="plantilla-create-title"
    onClick={e=>e.stopPropagation()}
   >
    <div className="modal-head">
     <div className="modal-head-copy">
      <p className="eyebrow">Plantillas de operaciones</p>
      <h2 id="plantilla-create-title">{title}</h2>
     </div>
     <button type="button" className="btn-icon secondary" onClick={onClose} disabled={pending} aria-label="Cerrar">
      <X size={18}/>
     </button>
    </div>
    <p className="muted small" style={{marginTop:0}}>{hint}</p>
    <form action={formAction} className="form-grid modal-form-grid template-edit-form">
     {kind==="task"?(
      <TemplateCreateFields employees={employees}/>
     ):(
      <BitacoraTemplateCreateFields employees={employees} catalog={catalog}/>
     )}
     <div className="form-footer">
      {state.error&&<p role="alert" className="alert error">{state.error}</p>}
      {state.success&&<p role="status" className="alert success">{state.success}</p>}
      <button type="button" className="secondary" onClick={onClose} disabled={pending}><X size={14} aria-hidden="true"/>Cancelar</button>
      <button disabled={pending}>{pending?"Guardando…":submit}</button>
     </div>
    </form>
   </div>
  </div>,
  document.body
 );
}

export function PlantillaCreateActions({
 employees,
 allowBitacoras=true,
 catalog,
}:{
 employees:Emp[];
 allowBitacoras?:boolean;
 catalog?:BitacoraCatalogItem[];
}){
 const [open,setOpen]=useState<ModalKind>(null);

 return (
  <>
   <div className="plantilla-create-actions">
    <button type="button" onClick={()=>setOpen("task")}>
     <Plus size={16}/> Nueva plantilla de tarea
    </button>
    {allowBitacoras?(
     <button type="button" className="secondary" onClick={()=>setOpen("bitacora")}>
      <Plus size={16}/> Nueva plantilla de bitácoras
     </button>
    ):null}
   </div>
   {open?(
    <CreateModal
     key={open}
     kind={open}
     employees={employees}
     catalog={catalog}
     onClose={()=>setOpen(null)}
    />
   ):null}
  </>
 );
}
