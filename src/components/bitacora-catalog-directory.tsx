"use client";
import {useActionState,useEffect,useState} from "react";
import {createPortal} from "react-dom";
import {Pencil,X} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {Badge} from "@/components/ui/badge";
import {saveBitacoraCatalog} from "@/app/admin/bitacora-actions";
import {BITACORA_FILTERS,type BitacoraCatalogItem} from "@/lib/bitacoras";

const CATEGORIES=BITACORA_FILTERS.filter(item=>item!=="Todas");

function EditModal({
 item,onClose,
}:{
 item:BitacoraCatalogItem;
 onClose:()=>void;
}){
 const [state,formAction,pending]=useActionState(saveBitacoraCatalog,{} as ActionState);

 useEffect(()=>{
  if(state.success)onClose();
 },[state.success,onClose]);

 useEffect(()=>{
  const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape"&&!pending)onClose();};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[onClose,pending]);

 return createPortal(
  <div className="modal-backdrop" onClick={()=>{if(!pending)onClose();}}>
   <div className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="bit-catalog-title" onClick={e=>e.stopPropagation()}>
    <div className="modal-head">
     <div className="modal-head-copy">
      <p className="eyebrow">Editar bitácora</p>
      <h2 id="bit-catalog-title">{item.number}. {item.title}</h2>
     </div>
     <button type="button" className="btn-icon secondary" onClick={onClose} aria-label="Cerrar" disabled={pending}><X size={18}/></button>
    </div>
    <form action={formAction} className="form-grid bit-catalog-form">
     <input type="hidden" name="kind" value={item.kind}/>
     <label>Nombre
      <input name="title" required minLength={3} maxLength={120} defaultValue={item.title}/>
     </label>
     <label>Categoría
      <select name="category" defaultValue={item.category}>
       {CATEGORIES.map(category=><option key={category}>{category}</option>)}
      </select>
     </label>
     <label>Frecuencia
      <input name="frequency" required minLength={2} maxLength={40} defaultValue={item.frequency}/>
      <small className="muted">Es el texto que ve el empleado. La recurrencia de generación se define en la plantilla.</small>
     </label>
     <label>Descripción
      <textarea name="description" required minLength={3} maxLength={280} rows={3} defaultValue={item.description}/>
     </label>
     <label className="template-active-check">
      <input type="checkbox" name="active" defaultChecked={item.active!==false}/>
      <span>En uso</span>
     </label>
     <p className="muted small">Si la quitás de uso, deja de asignarse y de generarse. El historial y las bitácoras ya abiertas se conservan.</p>
     <div className="form-footer">
      {state.error&&<p role="alert" className="alert error">{state.error}</p>}
      <button disabled={pending}>{pending?"Guardando…":"Guardar cambios"}</button>
      <button type="button" className="secondary" onClick={onClose} disabled={pending}>Cancelar</button>
     </div>
    </form>
   </div>
  </div>,
  document.body
 );
}

export function BitacoraCatalogDirectory({
 catalog,ready,
}:{
 catalog:BitacoraCatalogItem[];
 ready:boolean;
}){
 const [openKind,setOpenKind]=useState<string|null>(null);
 const selected=catalog.find(item=>item.kind===openKind)??null;

 if(!ready){
  return <p>Para administrar el catálogo, ejecutá en el SQL Editor de Supabase el archivo <code>supabase/migrations/202612280008_bitacora_catalogo.sql</code>.</p>;
 }

 return (
  <>
   <p className="muted small">Tocá una bitácora para cambiar el nombre, la categoría, la frecuencia o la descripción. Si alguna no la necesitás, abrila y desmarcá En uso.</p>
   <div className="directory-scroll bit-catalog-scroll">
    {catalog.map(item=>(
     <button key={item.kind} type="button" className="employee-dir-row template-dir-row" onClick={()=>setOpenKind(item.kind)}>
      <span className="employee-dir-main">
       <strong>{item.number}. {item.title}</strong>
       <small>{item.category} · {item.frequency}</small>
       <small>{item.description}</small>
      </span>
      <span className="employee-dir-meta muted small"><Pencil size={14} aria-hidden="true"/> Editar</span>
      <Badge tone={item.active===false?"pending":"approved"}>{item.active===false?"Fuera de uso":"En uso"}</Badge>
     </button>
    ))}
   </div>
   {selected?<EditModal key={selected.kind} item={selected} onClose={()=>setOpenKind(null)}/>:null}
  </>
 );
}
