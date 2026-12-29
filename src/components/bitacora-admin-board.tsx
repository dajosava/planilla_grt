"use client";
import {useRef,useState,type KeyboardEvent} from "react";
import Link from "next/link";
import {BookOpen,ClipboardCheck,FolderKanban,FolderOpen,Layers} from "lucide-react";
import {ActionForm} from "@/components/action-form";
import {Badge} from "@/components/ui/badge";
import {EmptyState} from "@/components/ui/empty-state";
import {BitacoraCatalogDirectory} from "@/components/bitacora-catalog-directory";
import {
 BitacoraAccordion,BitacoraIcon,bitacoraCount,groupByCategory,type BitacoraAction,
} from "@/components/bitacora-accordion";
import {
 BITACORA_RECURRENCE_LABEL,activeBitacoraCatalog,catalogOf,
 type BitacoraCatalogItem,type BitacoraRecurrence,
} from "@/lib/bitacoras";

type Emp={id:string;full_name:string;code:string};
export type BitacoraTemplateOption={id:string;title:string;recurrence?:string|null;kinds:string[]};

const TABS=[
 {id:"actuales",label:"Bitácoras actuales",Icon:BookOpen},
 {id:"plantillas",label:"Asignar plantillas",Icon:Layers},
 {id:"asignar",label:"Asignar bitácoras",Icon:ClipboardCheck},
] as const;
type TabId=typeof TABS[number]["id"];

function AssignFields({employees,date}:{employees:Emp[];date:string}){
 return <>
  <label>Empleado
   <select name="employee" required defaultValue="">
    <option value="" disabled>Elegí un empleado</option>
    {employees.map(e=><option key={e.id} value={e.id}>{e.full_name} ({e.code})</option>)}
   </select>
  </label>
  <label>Fecha<input name="run_date" type="date" defaultValue={date} required/></label>
 </>;
}

function TemplateAssign({
 templates,catalog,employees,date,action,
}:{
 templates:BitacoraTemplateOption[];
 catalog:BitacoraCatalogItem[];
 employees:Emp[];
 date:string;
 action:BitacoraAction;
}){
 const [openId,setOpenId]=useState<string|null>(null);
 if(!templates.length){
  return <div className="bab-empty">
   <EmptyState text="Todavía no hay plantillas de bitácoras activas."/>
   <Link className="button secondary" href="/admin/operaciones/plantillas">Ir a Plantillas</Link>
  </div>;
 }
 return (
  <>
   <p className="bab-intro">Abrí una plantilla para asignar a un empleado todas las bitácoras que incluye.</p>
   <div className="bab-list">
    {templates.map(template=>{
     const items=template.kinds.flatMap(kind=>catalogOf(kind,catalog)??[]);
     const usable=items.filter(item=>item.active!==false).length;
     const recurrence=BITACORA_RECURRENCE_LABEL[template.recurrence as BitacoraRecurrence];
     const open=openId===template.id;
     return (
      <BitacoraAccordion
       key={template.id}
       icon={<FolderKanban size={17}/>}
       title={template.title}
       subtitle={[recurrence,bitacoraCount(usable)].filter(Boolean).join(" · ")}
       open={open}
       onToggle={()=>setOpenId(open?null:template.id)}
      >
       <ul className="bab-included" aria-label="Bitácoras incluidas">
        {items.map(item=>(
         <li key={item.kind} className={item.active===false?"is-off":undefined}>
          <BitacoraIcon name={item.icon}/>
          <span>{item.number}. {item.title}</span>
          {item.active===false?<Badge tone="pending">Fuera de uso</Badge>:null}
         </li>
        ))}
       </ul>
       {usable?(
        <ActionForm action={action} submit="Asignar plantilla" className="bab-form">
         <input type="hidden" name="template" value={template.id}/>
         <AssignFields employees={employees} date={date}/>
        </ActionForm>
       ):<p className="bab-intro">Esta plantilla no tiene bitácoras en uso para asignar.</p>}
      </BitacoraAccordion>
     );
    })}
   </div>
  </>
 );
}

function SingleAssign({
 catalog,employees,date,action,
}:{
 catalog:BitacoraCatalogItem[];
 employees:Emp[];
 date:string;
 action:BitacoraAction;
}){
 const [openId,setOpenId]=useState<string|null>(null);
 if(!catalog.length)return <EmptyState text="No hay bitácoras en uso. Activá alguna en Bitácoras actuales para poder asignarla."/>;
 return (
  <>
   <p className="bab-intro">Abrí una categoría, elegí la bitácora y asignala a un empleado.</p>
   <div className="bab-list">
    {groupByCategory(catalog).map(({category,items})=>{
     const open=openId===category;
     return (
      <BitacoraAccordion
       key={category}
       icon={<FolderOpen size={17}/>}
       title={category}
       subtitle={items.map(item=>item.title).join(" · ")}
       meta={<Badge>{bitacoraCount(items.length)}</Badge>}
       open={open}
       onToggle={()=>setOpenId(open?null:category)}
      >
       <ActionForm key={items.map(item=>item.kind).join()} action={action} submit="Asignar bitácora" className="bab-form bab-form-3">
        <fieldset className="bab-full bab-choices">
         <legend>Bitácora</legend>
         <div>
          {items.map(item=>(
           <label key={item.kind} className="bab-choice">
            <input type="radio" name="kind" value={item.kind} required defaultChecked={items.length===1}/>
            <BitacoraIcon name={item.icon}/>
            <span>{item.number}. {item.title}</span>
           </label>
          ))}
         </div>
        </fieldset>
        <AssignFields employees={employees} date={date}/>
        <label>Vence (minutos desde medianoche CR)<input name="due_offset_minutes" type="number" defaultValue={1080} min={5} max={44640} required/></label>
       </ActionForm>
      </BitacoraAccordion>
     );
    })}
   </div>
  </>
 );
}

export function BitacoraAdminBoard({
 catalog,ready,templates,employees,defaultDate,saveCatalog,assignTemplate,assignOne,
}:{
 catalog:BitacoraCatalogItem[];
 ready:boolean;
 templates:BitacoraTemplateOption[];
 employees:Emp[];
 defaultDate:string;
 saveCatalog:BitacoraAction;
 assignTemplate:BitacoraAction;
 assignOne:BitacoraAction;
}){
 const [tab,setTab]=useState<TabId>("actuales");
 const refs=useRef<(HTMLButtonElement|null)[]>([]);
 const assignable=activeBitacoraCatalog(catalog);
 const counts:Record<TabId,number>={actuales:catalog.length,plantillas:templates.length,asignar:assignable.length};

 function onKeyDown(event:KeyboardEvent,index:number){
  const last=TABS.length-1;
  const next=event.key==="ArrowRight"?(index===last?0:index+1)
   :event.key==="ArrowLeft"?(index===0?last:index-1)
   :event.key==="Home"?0
   :event.key==="End"?last
   :null;
  if(next===null)return;
  event.preventDefault();
  setTab(TABS[next].id);
  refs.current[next]?.focus();
 }

 return (
  <section className="panel bab">
   <div className="bab-tabs" role="tablist" aria-label="Gestión de bitácoras">
    {TABS.map(({id,label,Icon},index)=>(
     <button
      key={id}
      ref={node=>{refs.current[index]=node;}}
      type="button"
      role="tab"
      id={`bab-tab-${id}`}
      className="bab-tab"
      aria-selected={tab===id}
      aria-controls={`bab-panel-${id}`}
      tabIndex={tab===id?0:-1}
      onClick={()=>setTab(id)}
      onKeyDown={event=>onKeyDown(event,index)}
     >
      <Icon size={16} aria-hidden="true"/>
      {label}
      <span className="bab-tab-count">{counts[id]}</span>
     </button>
    ))}
   </div>
   {TABS.map(({id})=>(
    <div key={id} role="tabpanel" id={`bab-panel-${id}`} aria-labelledby={`bab-tab-${id}`} className="bab-panel" hidden={tab!==id}>
     {id==="actuales"?<BitacoraCatalogDirectory catalog={catalog} ready={ready} action={saveCatalog}/>:null}
     {id==="plantillas"?<TemplateAssign templates={templates} catalog={catalog} employees={employees} date={defaultDate} action={assignTemplate}/>:null}
     {id==="asignar"?<SingleAssign catalog={assignable} employees={employees} date={defaultDate} action={assignOne}/>:null}
    </div>
   ))}
  </section>
 );
}
