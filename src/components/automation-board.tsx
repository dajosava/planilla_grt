"use client";
import {useActionState,useEffect,useState,type ReactNode} from "react";
import {Pencil,Pause,Play,Send,Trash2,X} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {Badge} from "@/components/ui/badge";
import {Empty,Panel,Table} from "@/components/admin-ui";
import {AutomationForm} from "@/components/automation-form";
import {frequencyLabel,scheduleSummary,type AutomationDocumentOption,type AutomationFormValue,type AutomationFrequency} from "@/lib/automations";
import {dateOnly,dateTime} from "@/lib/format";
import {deleteAutomation,runPendingAutomations,sendAutomationNow,toggleAutomation} from "@/app/admin/automatizacion/actions";

export type AutomationListItem={
 id:string;
 name:string;
 enabled:boolean;
 document_file_id:string|null;
 document_name:string;
 recipient_email:string;
 recipient_name:string;
 subject:string;
 message:string;
 frequency:AutomationFrequency;
 run_on:string|null;
 schedule_month:number|null;
 schedule_day:number|null;
 schedule_month_b:number|null;
 schedule_day_b:number|null;
 next_run_on:string|null;
 last_run_at:string|null;
 last_status:string|null;
 last_error:string|null;
};

export type AutomationRunItem={
 id:string;
 ran_at:string;
 status:string;
 detail:string;
 recipient_email:string;
 document_name:string;
 automation_name:string;
};

function formValue(item:AutomationListItem):AutomationFormValue{
 return {
  id:item.id,
  name:item.name,
  document_file_id:item.document_file_id??"",
  recipient_email:item.recipient_email,
  recipient_name:item.recipient_name,
  subject:item.subject,
  message:item.message,
  frequency:item.frequency,
  run_on:item.run_on??"",
  schedule_month:String(item.schedule_month??1),
  schedule_day:String(item.schedule_day??1),
  schedule_month_b:String(item.schedule_month_b??7),
  schedule_day_b:String(item.schedule_day_b??15),
  enabled:item.enabled,
 };
}

function RowAction({
 action,id,enabled,label,icon,danger,
}:{
 action:(state:ActionState,form:FormData)=>Promise<ActionState>;
 id:string;
 enabled?:string;
 label:string;
 icon:ReactNode;
 danger?:boolean;
}){
 const [state,formAction,pending]=useActionState(action,{});
 return (
  <form action={formAction}>
   <input type="hidden" name="id" value={id}/>
   {enabled!=null?<input type="hidden" name="enabled" value={enabled}/>:null}
   <button type="submit" className={`btn-sm ${danger?"btn-danger":"secondary"}`} disabled={pending} title={label} aria-label={label}>
    {icon}
   </button>
   {state.error?<span className="muted small">{state.error}</span>:null}
  </form>
 );
}

function EditModal({
 item,documents,today,onClose,
}:{
 item:AutomationListItem;
 documents:AutomationDocumentOption[];
 today:string;
 onClose:()=>void;
}){
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose()};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[onClose]);

 return (
  <div className="modal-backdrop" onClick={onClose}>
   <div className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby={`auto-edit-${item.id}`} onClick={e=>e.stopPropagation()}>
    <div className="modal-head">
     <div className="modal-head-copy">
      <p className="eyebrow">Editar automatización</p>
      <h2 id={`auto-edit-${item.id}`}>{item.name}</h2>
     </div>
     <button type="button" className="secondary btn-sm" onClick={onClose}><X size={14} aria-hidden="true"/>Cerrar</button>
    </div>
    <AutomationForm documents={documents} today={today} initial={formValue(item)} submit="Guardar cambios"/>
   </div>
  </div>
 );
}

export function AutomationPendingButton(){
 const [state,formAction,pending]=useActionState(runPendingAutomations,{});
 return (
  <form action={formAction} className="actions">
   <button type="submit" className="secondary" disabled={pending}><Play size={14} aria-hidden="true"/>{pending?"Revisando…":"Ejecutar pendientes"}</button>
   {state.error?<span className="muted small">{state.error}</span>:null}
   {state.success?<span className="muted small">{state.success}</span>:null}
  </form>
 );
}

export function AutomationBoard({
 items,runs,documents,today,
}:{
 items:AutomationListItem[];
 runs:AutomationRunItem[];
 documents:AutomationDocumentOption[];
 today:string;
}){
 const [editId,setEditId]=useState<string|null>(null);
 const editing=items.find(item=>item.id===editId)??null;

 return (
  <>
   <Panel title="Automatizaciones">
    {!items.length?(
     <Empty text="Todavía no hay automatizaciones. Creá la primera para enviar un documento por correo."/>
    ):(
     <Table headers={["Nombre","Documento","Destino","Frecuencia","Próximo envío","Estado","Acciones"]}>
      {items.map(item=>(
       <tr key={item.id}>
        <td>
         <strong>{item.name}</strong>
         <div className="muted small">{item.subject}</div>
        </td>
        <td>{item.document_name||"Documento no disponible"}</td>
        <td>
         {item.recipient_name||item.recipient_email}
         {item.recipient_name?<div className="muted small">{item.recipient_email}</div>:null}
        </td>
        <td>{scheduleSummary({
         frequency:item.frequency,
         runOn:item.run_on,
         month:item.schedule_month,
         day:item.schedule_day,
         monthB:item.schedule_month_b,
         dayB:item.schedule_day_b,
        })}</td>
        <td>{item.next_run_on?dateOnly(item.next_run_on):"—"}</td>
        <td>
         <Badge tone={item.enabled?(item.last_status==="failed"?"danger":"approved"):undefined}>
          {!item.enabled?"Pausada":item.last_status==="failed"?"Falló":"Activa"}
         </Badge>
         {item.last_error?<div className="muted small">{item.last_error}</div>:null}
        </td>
        <td>
         <div className="actions">
          <button type="button" className="secondary btn-sm" onClick={()=>setEditId(item.id)} aria-label={`Editar ${item.name}`} title="Editar"><Pencil size={15}/></button>
          <RowAction action={sendAutomationNow} id={item.id} label={`Enviar ahora ${item.name}`} icon={<Send size={15}/>}/>
          <RowAction action={toggleAutomation} id={item.id} enabled={item.enabled?"0":"1"} label={item.enabled?`Pausar ${item.name}`:`Activar ${item.name}`} icon={item.enabled?<Pause size={15}/>:<Play size={15}/>}/>
          <RowAction action={deleteAutomation} id={item.id} label={`Eliminar ${item.name}`} icon={<Trash2 size={15}/>} danger/>
         </div>
        </td>
       </tr>
      ))}
     </Table>
    )}
   </Panel>

   <Panel title="Historial de envíos">
    {!runs.length?(
     <Empty text="Cuando se ejecute un envío, el resultado va a quedar aquí."/>
    ):(
     <Table headers={["Fecha","Automatización","Documento","Destino","Resultado"]}>
      {runs.map(run=>(
       <tr key={run.id}>
        <td>{dateTime(run.ran_at)}</td>
        <td>{run.automation_name||frequencyLabel("")}</td>
        <td>{run.document_name||"—"}</td>
        <td>{run.recipient_email||"—"}</td>
        <td>
         <Badge tone={run.status==="sent"?"approved":"danger"}>{run.status==="sent"?"Enviado":"Falló"}</Badge>
         {run.detail?<div className="muted small">{run.detail}</div>:null}
        </td>
       </tr>
      ))}
     </Table>
    )}
   </Panel>

   {editing?<EditModal item={editing} documents={documents} today={today} onClose={()=>setEditId(null)}/>:null}
  </>
 );
}
