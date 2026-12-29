"use client";
import {useActionState,useEffect,useState} from "react";
import {createPortal} from "react-dom";
import {Trash2,TriangleAlert,X} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {Badge} from "@/components/ui/badge";
import {deleteBitacoraTemplate,saveBitacoraTemplate} from "@/app/admin/bitacora-actions";
import {
 BITACORA_CATALOG,BITACORA_RECURRENCE_LABEL,BITACORA_RECURRENCES,activeBitacoraCatalog,catalogOf,
 type BitacoraCatalogItem,type BitacoraRecurrence,
} from "@/lib/bitacoras";

export type BitacoraTemplateItem={
 id:string;
 title:string;
 kinds:string[];
 recurrence:string;
 due_offset_minutes:number;
 active:boolean;
 assignee:null|{id:string;full_name:string;code:string};
};

type Emp={id:string;full_name:string;code:string};

function kindLabels(kinds:string[],catalog:BitacoraCatalogItem[]){
 return kinds.map(kind=>{
  const meta=catalogOf(kind,catalog);
  return meta?`${meta.number}. ${meta.title}`:kind;
 }).join(" · ");
}

function Fields({
 employees,template,catalog,
}:{
 employees:Emp[];
 template?:BitacoraTemplateItem;
 catalog:BitacoraCatalogItem[];
}){
 const selected=new Set(template?.kinds??[]);
 const options=catalog.filter(item=>item.active!==false||selected.has(item.kind));
 return (
  <>
   {template?<input type="hidden" name="id" value={template.id}/>:null}
   <label>Nombre de la plantilla
    <input name="title" required minLength={3} maxLength={120} defaultValue={template?.title??""} placeholder="Ej. Apertura de turno"/>
   </label>
   <fieldset className="bitacora-kind-picker">
    <legend>Bitácoras de esta plantilla</legend>
    <div className="bitacora-kind-grid">
     {options.map(item=>(
      <label key={item.kind} className="bitacora-kind-option">
       <input type="checkbox" name="kinds" value={item.kind} defaultChecked={selected.has(item.kind)}/>
       <span>
        <strong>{item.number}. {item.title}</strong>
        <small>{item.active===false?"Fuera de uso":item.frequency}</small>
       </span>
      </label>
     ))}
    </div>
   </fieldset>
   <label>Recurrencia
    <select name="recurrence" defaultValue={template?.recurrence??"daily"}>
     {BITACORA_RECURRENCES.map(value=><option key={value} value={value}>{BITACORA_RECURRENCE_LABEL[value]}</option>)}
    </select>
    <small className="muted">Cada período (día, semana, mes o año) crea su propio registro para historial e impresión.</small>
   </label>
   <label>Vence (minutos desde medianoche CR)
    <input name="due_offset_minutes" type="number" defaultValue={template?.due_offset_minutes??1080} min={5} max={44640} required/>
   </label>
   <div className="bit-template-assignee-row">
    <label>Asignar por defecto a
     <select name="assignee" defaultValue={template?.assignee?.id??""}>
      <option value="">Sin asignar (se puede asignar después)</option>
      {employees.map(e=><option key={e.id} value={e.id}>{e.full_name} ({e.code})</option>)}
     </select>
    </label>
    <label className="template-active-check">
     <input type="checkbox" name="active" defaultChecked={template?.active??true}/>
     <span>Activa</span>
    </label>
   </div>
  </>
 );
}

export function BitacoraTemplateCreateFields({employees,catalog=BITACORA_CATALOG}:{employees:Emp[];catalog?:BitacoraCatalogItem[]}){
 return <Fields employees={employees} catalog={activeBitacoraCatalog(catalog)}/>;
}

function DeleteTemplateButton({
 id,title,disabled,onDeleted,
}:{
 id:string;
 title:string;
 disabled?:boolean;
 onDeleted:()=>void;
}){
 const [state,formAction,pending]=useActionState(deleteBitacoraTemplate,{} as ActionState);
 const [open,setOpen]=useState(false);
 const [typed,setTyped]=useState("");
 const close=()=>{if(!pending){setOpen(false);setTyped("")}};

 useEffect(()=>{
  if(!open)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!pending){setOpen(false);setTyped("")}};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[open,pending]);

 useEffect(()=>{
  if(state.success){
   setOpen(false);
   setTyped("");
   onDeleted();
  }
 },[state.success,onDeleted]);

 const dialog=open?createPortal(
  <div className="modal-backdrop" onClick={close} style={{zIndex:60}}>
   <div
    className="modal"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby={`del-bit-tpl-${id}`}
    onClick={e=>e.stopPropagation()}
   >
    <TriangleAlert size={48} className="modal-danger-icon"/>
    <h2 id={`del-bit-tpl-${id}`}>Eliminar plantilla</h2>
    <p>Se borrará <strong>{title}</strong> y las bitácoras abiertas que haya generado.</p>
    <p className="muted small">Esta acción no se puede deshacer.</p>
    <form action={formAction}>
     <input type="hidden" name="id" value={id}/>
     <label>
      Para confirmar, escribí el nombre <strong>{title}</strong>
      <input
       name="confirm_title"
       value={typed}
       onChange={e=>setTyped(e.target.value)}
       autoComplete="off"
       autoFocus
       disabled={pending}
      />
     </label>
     {state.error&&<p role="alert" className="alert error">{state.error}</p>}
     <div className="modal-actions">
      <button type="button" className="secondary" onClick={close} disabled={pending}><X size={14} aria-hidden="true"/>Cancelar</button>
      <button className="danger-solid" disabled={pending||typed.trim()!==title}>
       <Trash2 size={15}/>{pending?"Eliminando…":"Eliminar plantilla"}
      </button>
     </div>
    </form>
   </div>
  </div>,
  document.body
 ):null;

 return <>
  <button
   type="button"
   className="danger small-button"
   disabled={disabled||pending}
   onClick={()=>setOpen(true)}
  >
   <Trash2 size={13}/>Eliminar plantilla
  </button>
  {dialog}
 </>;
}

function EditModal({
 template,employees,catalog,onClose,
}:{
 template:BitacoraTemplateItem;
 employees:Emp[];
 catalog:BitacoraCatalogItem[];
 onClose:()=>void;
}){
 const [state,formAction,pending]=useActionState(saveBitacoraTemplate,{} as ActionState);

 useEffect(()=>{
  if(state.success)onClose();
 },[state.success,onClose]);

 return createPortal(
  <div className="modal-backdrop" onClick={onClose}>
   <div className="modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
    <div className="modal-head">
     <div className="modal-head-copy">
      <p className="eyebrow">Editar plantilla de bitácoras</p>
      <h2>{template.title}</h2>
     </div>
     <button type="button" className="btn-icon secondary" onClick={onClose} aria-label="Cerrar"><X size={18}/></button>
    </div>
    <form action={formAction} className="form-grid">
     <Fields employees={employees} template={template} catalog={catalog}/>
     <div className="form-footer">
      {state.error&&<p role="alert" className="alert error">{state.error}</p>}
      {state.success&&<p role="status" className="alert success">{state.success}</p>}
      <button disabled={pending}>{pending?"Guardando…":"Guardar cambios"}</button>
      <DeleteTemplateButton id={template.id} title={template.title} disabled={pending} onDeleted={onClose}/>
     </div>
    </form>
   </div>
  </div>,
  document.body
 );
}

export function BitacoraTemplatesDirectory({
 templates,employees,catalog=BITACORA_CATALOG,
}:{
 templates:BitacoraTemplateItem[];
 employees:Emp[];
 catalog?:BitacoraCatalogItem[];
}){
 const [openId,setOpenId]=useState<string|null>(null);
 const selected=templates.find(item=>item.id===openId)??null;

 return (
  <>
   <p className="muted small">Tocá una plantilla para cambiar el nombre, las bitácoras o el empleado. Solo se genera si tiene empleado asignado.</p>
   <div className="directory-scroll">
    {templates.map(item=>{
     const recurrence=BITACORA_RECURRENCE_LABEL[item.recurrence as BitacoraRecurrence]??item.recurrence;
     return (
      <button key={item.id} type="button" className="employee-dir-row template-dir-row" onClick={()=>setOpenId(item.id)}>
       <span className="employee-dir-main">
        <strong>{item.title}</strong>
        <small>{item.kinds.length} bitácora{item.kinds.length===1?"":"s"} · {kindLabels(item.kinds,catalog)}</small>
        <small>{recurrence} · vence a los {item.due_offset_minutes} min</small>
       </span>
       <span className="employee-dir-meta muted small">
        {item.assignee?`${item.assignee.full_name} (${item.assignee.code})`:"Sin asignar"}
       </span>
       <Badge tone={item.active?"approved":"pending"}>{item.active?"Activa":"Inactiva"}</Badge>
      </button>
     );
    })}
   </div>
   {selected?(
    <EditModal key={selected.id} template={selected} employees={employees} catalog={catalog} onClose={()=>setOpenId(null)}/>
   ):null}
  </>
 );
}
