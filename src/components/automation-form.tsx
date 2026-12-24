"use client";
import {useState} from "react";
import {ActionForm} from "@/components/action-form";
import {AUTOMATION_FREQUENCIES,type AutomationDocumentOption,type AutomationFormValue,type AutomationFrequency} from "@/lib/automations";
import {saveAutomation} from "@/app/admin/automatizacion/actions";

const MONTHS=["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

export function AutomationForm({
 documents,today,initial,submit,
}:{
 documents:AutomationDocumentOption[];
 today:string;
 initial:AutomationFormValue;
 submit:string;
}){
 const [frequency,setFrequency]=useState<AutomationFrequency>(initial.frequency);
 return (
  <ActionForm action={saveAutomation} submit={submit}>
   {initial.id?<input type="hidden" name="id" value={initial.id}/>:null}
   <input type="hidden" name="enabled" value={initial.enabled?"1":"0"}/>
   <label>Nombre<input name="name" required minLength={3} maxLength={120} defaultValue={initial.name} placeholder="Ej. Enviar patente municipal"/></label>
   <label>Documento<select name="document_file_id" required defaultValue={initial.document_file_id}>
    <option value="">Elegí un archivo de Documentación</option>
    {documents.map(doc=><option key={doc.id} value={doc.id}>{doc.folder_name} · {doc.file_name}</option>)}
   </select></label>
   <label>Correo de destino<input name="recipient_email" type="email" required maxLength={254} defaultValue={initial.recipient_email} placeholder="nombre@correo.com"/></label>
   <label>Nombre del destinatario<input name="recipient_name" maxLength={120} defaultValue={initial.recipient_name} placeholder="Opcional"/></label>
   <label>Asunto<input name="subject" required minLength={3} maxLength={160} defaultValue={initial.subject} placeholder="Ej. Patente municipal Río Tempisque"/></label>
   <label>Mensaje<textarea name="message" rows={3} maxLength={2000} defaultValue={initial.message} placeholder="Texto que acompaña el documento."/></label>
   <label>Frecuencia<select name="frequency" value={frequency} onChange={e=>setFrequency(e.target.value as AutomationFrequency)}>
    {AUTOMATION_FREQUENCIES.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
   </select></label>
   {frequency==="once"||frequency==="quarterly"?(
    <label>{frequency==="once"?"Fecha de envío":"Primera fecha"}<input name="run_on" type="date" required min={frequency==="once"?today:undefined} defaultValue={initial.run_on}/></label>
   ):null}
   {frequency==="monthly"?(
    <label>Día del mes<input name="schedule_day" type="number" min={1} max={31} required defaultValue={initial.schedule_day||"1"}/><small className="muted">Si el mes tiene menos días, se envía el último día.</small></label>
   ):null}
   {frequency==="yearly"||frequency==="semiannual"?(
    <>
     <label>Mes<select name="schedule_month" defaultValue={initial.schedule_month}>{MONTHS.map((month,index)=><option key={month} value={index+1}>{month}</option>)}</select></label>
     <label>Día<input name="schedule_day" type="number" min={1} max={31} required defaultValue={initial.schedule_day}/></label>
    </>
   ):null}
   {frequency==="semiannual"?(
    <>
     <label>Segundo mes<select name="schedule_month_b" defaultValue={initial.schedule_month_b}>{MONTHS.map((month,index)=><option key={month} value={index+1}>{month}</option>)}</select></label>
     <label>Segundo día<input name="schedule_day_b" type="number" min={1} max={31} required defaultValue={initial.schedule_day_b}/></label>
     <p className="muted small">El documento se enviará en esas dos fechas, todos los años.</p>
    </>
   ):null}
  </ActionForm>
 );
}
