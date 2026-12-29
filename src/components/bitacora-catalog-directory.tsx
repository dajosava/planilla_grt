"use client";
import {useState,useTransition,type FormEvent} from "react";
import {FolderOpen,Pencil} from "lucide-react";
import {Badge} from "@/components/ui/badge";
import {
 BITACORA_CATEGORIES,BitacoraAccordion,BitacoraIcon,bitacoraCount,groupByCategory,
 type BitacoraAction,type BitacoraCategory,
} from "@/components/bitacora-accordion";
import type {BitacoraCatalogItem} from "@/lib/bitacoras";

function EditForm({
 item,action,onCancel,onSaved,
}:{
 item:BitacoraCatalogItem;
 action:BitacoraAction;
 onCancel:()=>void;
 onSaved:(message:string,category:BitacoraCategory)=>void;
}){
 const [error,setError]=useState<string|null>(null);
 const [pending,startTransition]=useTransition();

 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const data=new FormData(event.currentTarget);
  setError(null);
  startTransition(async()=>{
   const result=await action({},data);
   if(result.success)onSaved(result.success,data.get("category") as BitacoraCategory);
   else setError(result.error??"No se pudo guardar.");
  });
 }

 return (
  <form onSubmit={submit} className="form-grid bab-form" aria-label={`Editar ${item.title}`}>
   <input type="hidden" name="kind" value={item.kind}/>
   <label className="bab-full">Nombre
    <input name="title" required minLength={3} maxLength={120} defaultValue={item.title} autoFocus/>
   </label>
   <label>Categoría
    <select name="category" defaultValue={item.category}>
     {BITACORA_CATEGORIES.map(category=><option key={category}>{category}</option>)}
    </select>
   </label>
   <label>Frecuencia
    <input name="frequency" required minLength={2} maxLength={40} defaultValue={item.frequency}/>
    <small className="muted">Es el texto que ve el empleado. La recurrencia de generación se define en la plantilla.</small>
   </label>
   <label className="bab-full">Descripción
    <textarea name="description" required minLength={3} maxLength={280} rows={3} defaultValue={item.description}/>
   </label>
   <div className="bab-full bab-toggle">
    <label className="template-active-check">
     <input type="checkbox" name="active" defaultChecked={item.active!==false}/>
     <span>En uso</span>
    </label>
    <p className="muted small">Si la quitás de uso, deja de asignarse y de generarse. El historial y las bitácoras ya abiertas se conservan.</p>
   </div>
   <div className="form-footer">
    {error&&<p role="alert" className="alert error">{error}</p>}
    <button type="submit" disabled={pending}>{pending?"Guardando…":"Guardar cambios"}</button>
    <button type="button" className="secondary" onClick={onCancel} disabled={pending}>Cancelar</button>
   </div>
  </form>
 );
}

export function BitacoraCatalogDirectory({
 catalog,ready,action,
}:{
 catalog:BitacoraCatalogItem[];
 ready:boolean;
 action:BitacoraAction;
}){
 const [openGroup,setOpenGroup]=useState<BitacoraCategory|null>(null);
 const [editing,setEditing]=useState<string|null>(null);
 const [notice,setNotice]=useState<string|null>(null);

 if(!ready){
  return <p>Para administrar el catálogo, ejecutá en el SQL Editor de Supabase el archivo <code>supabase/migrations/202612280008_bitacora_catalogo.sql</code>.</p>;
 }

 return (
  <>
   <p className="bab-intro">Abrí una categoría y tocá Editar para cambiar una bitácora. Si alguna no la necesitás, desmarcá En uso.</p>
   {notice?<p role="status" className="alert success bab-notice">{notice}</p>:null}
   <div className="bab-list">
    {groupByCategory(catalog).map(({category,items})=>{
     const off=items.filter(item=>item.active===false).length;
     const open=openGroup===category;
     return (
      <BitacoraAccordion
       key={category}
       icon={<FolderOpen size={17}/>}
       title={category}
       subtitle={items.map(item=>item.title).join(" · ")}
       meta={<>
        {off?<Badge tone="pending">{off} fuera de uso</Badge>:null}
        <Badge>{bitacoraCount(items.length)}</Badge>
       </>}
       open={open}
       onToggle={()=>{setOpenGroup(open?null:category);setEditing(null);setNotice(null);}}
      >
       <ul className="bab-rows">
        {items.map(item=>(
         <li key={item.kind} className={item.active===false?"is-off":undefined}>
          <div className="bab-row">
           <span className="bab-row-icon"><BitacoraIcon name={item.icon}/></span>
           <span className="bab-heading">
            <strong>{item.number}. {item.title}</strong>
            <small>{item.frequency} · {item.description}</small>
           </span>
           <Badge tone={item.active===false?"pending":"approved"}>{item.active===false?"Fuera de uso":"En uso"}</Badge>
           {editing!==item.kind?(
            <button type="button" className="secondary" aria-label={`Editar ${item.title}`} onClick={()=>{setEditing(item.kind);setNotice(null);}}>
             <Pencil size={14} aria-hidden="true"/>Editar
            </button>
           ):null}
          </div>
          {editing===item.kind?(
           <EditForm
            item={item}
            action={action}
            onCancel={()=>setEditing(null)}
            onSaved={(message,next)=>{setEditing(null);setOpenGroup(next);setNotice(message);}}
           />
          ):null}
         </li>
        ))}
       </ul>
      </BitacoraAccordion>
     );
    })}
   </div>
  </>
 );
}
