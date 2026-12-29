"use client";
import {useActionState,useEffect,useState} from "react";
import {createPortal} from "react-dom";
import {Trash2,TriangleAlert,X} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {deleteBitacora} from "@/app/admin/bitacora-actions";

export function BitacoraDeleteButton({
 id,title,completed,
}:{
 id:string;
 title:string;
 completed:boolean;
}){
 const [state,formAction,pending]=useActionState(deleteBitacora,{} as ActionState);
 const [open,setOpen]=useState(false);
 const close=()=>{if(!pending)setOpen(false);};

 useEffect(()=>{
  if(!open)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape"&&!pending)setOpen(false);};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[open,pending]);

 useEffect(()=>{
  if(state.success)setOpen(false);
 },[state.success]);

 const dialog=open?createPortal(
  <div className="modal-backdrop" onClick={close} style={{zIndex:60}}>
   <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby={`del-bit-${id}`} onClick={e=>e.stopPropagation()}>
    <TriangleAlert size={48} className="modal-danger-icon"/>
    <h2 id={`del-bit-${id}`}>Eliminar bitácora</h2>
    <p>Se borrará el registro de <strong>{title}</strong>{completed?", incluida la bitácora ya completada":""}.</p>
    <p className="muted small">Esta acción no se puede deshacer.</p>
    <form action={formAction}>
     <input type="hidden" name="id" value={id}/>
     {state.error&&<p role="alert" className="alert error">{state.error}</p>}
     <div className="modal-actions">
      <button type="button" className="secondary" onClick={close} disabled={pending}><X size={14} aria-hidden="true"/>Cancelar</button>
      <button className="danger-solid" disabled={pending}><Trash2 size={15}/>{pending?"Eliminando…":"Eliminar"}</button>
     </div>
    </form>
   </div>
  </div>,
  document.body
 ):null;

 return <>
  <button type="button" className="danger small-button" disabled={pending} onClick={()=>setOpen(true)}>
   <Trash2 size={13}/>Eliminar
  </button>
  {dialog}
 </>;
}
