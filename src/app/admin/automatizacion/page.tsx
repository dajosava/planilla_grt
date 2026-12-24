import {CalendarClock,Download,MailCheck,PauseCircle,Zap} from "lucide-react";
import {requireRole} from "@/lib/auth";
import {Heading,CollapsiblePanel} from "@/components/admin-ui";
import {KpiCard} from "@/components/ui/kpi-card";
import {AutomationBoard,AutomationPendingButton,type AutomationListItem,type AutomationRunItem} from "@/components/automation-board";
import {AutomationForm} from "@/components/automation-form";
import {mailConfigured} from "@/lib/mail/emailjs";
import {todayCR} from "@/lib/format";
import {emptyAutomationForm,type AutomationDocumentOption,type AutomationFrequency} from "@/lib/automations";
import {complaintsReportFileName,isComplaintsReport} from "@/lib/complaints-report";
export default async function Page(){
 const {client}=await requireRole("admin");
 const today=todayCR();

 const [{data:rows,error},{data:fileRows},{data:folderRows},{data:runRows}]=await Promise.all([
  client.from("automations").select("id,name,enabled,document_file_id,recipient_email,recipient_name,subject,message,frequency,run_on,schedule_month,schedule_day,schedule_month_b,schedule_day_b,next_run_on,last_run_at,last_status,last_error").order("next_run_on",{ascending:true,nullsFirst:false}),
  client.from("document_files").select("id,folder_id,file_name").order("file_name"),
  client.from("document_folders").select("id,name"),
  client.from("automation_runs").select("id,automation_id,ran_at,status,detail,recipient_email,document_name").order("ran_at",{ascending:false}).limit(30),
 ]);

 if(error){
  return <>
   <Heading title="Automatización" description="Programá tareas repetidas, como enviar un documento por correo dos veces al año."/>
   <div className="notice" role="status">
    <div>
     <strong>Módulo en desarrollo</strong>
     <p>Automatización todavía se está ajustando. Las funciones de este módulo pueden cambiar mientras se termina.</p>
    </div>
   </div>
   <p className="alert error" role="alert">Aplicá en Supabase la migración <code>supabase/migrations/202612230001_automatizacion.sql</code> y recargá esta página.</p>
  </>;
 }

 const folders=new Map((folderRows??[]).map(folder=>[folder.id,folder.name]));
 const documents:AutomationDocumentOption[]=(fileRows??[]).map(file=>({
  id:file.id,
  file_name:file.file_name,
  folder_name:folders.get(file.folder_id)??"Documentación",
 }));
 const documentNames=new Map(documents.map(doc=>[doc.id,doc.file_name]));
 const items:AutomationListItem[]=(rows??[]).map(row=>({
  id:row.id,
  name:row.name,
  enabled:row.enabled,
  document_file_id:row.document_file_id,
  document_name:row.document_file_id?(documentNames.get(row.document_file_id)??""):"",
  recipient_email:row.recipient_email,
  recipient_name:row.recipient_name??"",
  subject:row.subject,
  message:row.message??"",
  frequency:row.frequency as AutomationFrequency,
  run_on:row.run_on,
  schedule_month:row.schedule_month,
  schedule_day:row.schedule_day,
  schedule_month_b:row.schedule_month_b,
  schedule_day_b:row.schedule_day_b,
  next_run_on:row.next_run_on,
  last_run_at:row.last_run_at,
  last_status:row.last_status,
  last_error:row.last_error,
 }));
 const names=new Map(items.map(item=>[item.id,item.name]));
 const runs:AutomationRunItem[]=(runRows??[]).map(run=>({
  id:run.id,
  ran_at:run.ran_at,
  status:run.status,
  detail:run.detail??"",
  recipient_email:run.recipient_email??"",
  document_name:run.document_name??"",
  automation_name:names.get(run.automation_id)??"Automatización",
 }));

 const active=items.filter(item=>item.enabled);
 const paused=items.filter(item=>!item.enabled);
 const due=active.filter(item=>item.next_run_on&&item.next_run_on<=today);
 const sent=runs.filter(run=>run.status==="sent").length;
 const mailReady=mailConfigured();
 const complaints=documents.filter(doc=>isComplaintsReport(doc.file_name,"application/pdf"));

 return <>
  <Heading
   title="Automatización"
   description="Programá tareas repetidas del negocio, como enviar un documento por correo dos veces al año."
   actions={<AutomationPendingButton/>}
  />

  <div className="notice" role="status">
   <div>
    <strong>Módulo en desarrollo</strong>
    <p>Automatización todavía se está ajustando. Las funciones de este módulo pueden cambiar mientras se termina.</p>
   </div>
  </div>

  {!mailReady?(
   <p className="alert error" role="alert">Falta configurar EmailJS. Las automatizaciones se pueden guardar, pero el correo no sale hasta completar las variables EMAILJS.</p>
  ):(
   <p className="muted small">Para que el archivo llegue adjunto, la plantilla de EmailJS debe tener un adjunto variable con el parámetro <code>documento</code>. Si no, el correo sale con el aviso y el nombre del documento.</p>
  )}
  {!documents.length?(
   <p className="alert error" role="alert">Primero subí el archivo en Documentación. Después vas a poder elegirlo aquí.</p>
  ):null}

  <div className="stats">
   <KpiCard label="Activas" value={active.length} tone="green" icon={<Zap size={18}/>} sub="Envíos programados" subTone="green"/>
   <KpiCard label="Pendientes hoy" value={due.length} tone={due.length?"orange":"navy"} icon={<CalendarClock size={18}/>} sub="Llegó la fecha y todavía no salieron"/>
   <KpiCard label="Pausadas" value={paused.length} tone="navy" icon={<PauseCircle size={18}/>} sub="Guardadas sin envío automático"/>
   <KpiCard label="Enviados" value={sent} tone="green" icon={<MailCheck size={18}/>} sub="Correos correctos en el historial reciente" subTone="green"/>
  </div>

  {complaints.length?(
   <CollapsiblePanel title="Reporte de quejas" open>
    <p className="muted small">El PDF se genera con la fecha de hoy. La carta queda con el día, el mes y el año, y la portada con día/mes/año. El archivo guardado en Documentación no cambia.</p>
    <div className="actions">
     {complaints.map(doc=>(
      <a key={doc.id} className="button" href={`/api/documentacion/${doc.id}?generar=1`}>
       <Download size={16}/> Descargar {complaintsReportFileName(doc.file_name,today)}
      </a>
     ))}
    </div>
   </CollapsiblePanel>
  ):null}

  <CollapsiblePanel title="Nueva automatización" open={!items.length}>
   <p className="muted small">Elegí el documento, el correo y cada cuánto debe salir. El ejemplo típico es enviarlo 2 veces al año.</p>
   <AutomationForm documents={documents} today={today} initial={emptyAutomationForm(today)} submit="Crear automatización"/>
  </CollapsiblePanel>

  <AutomationBoard items={items} runs={runs} documents={documents} today={today}/>
 </>;
}
