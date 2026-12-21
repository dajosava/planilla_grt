import {requireRole} from "@/lib/auth";
import {Heading,Panel,Empty,CollapsiblePanel} from "@/components/admin-ui";
import {ActionForm} from "@/components/action-form";
import {OpsNavBar} from "@/components/ops-nav-bar";
import {TemplatesDirectory,TemplateCreateFields,type TemplateListItem} from "@/components/templates-directory";
import {saveTemplate} from "../../ops-actions";
import {saveBitacoraTemplate} from "../../bitacora-actions";
import {BitacoraTemplateCreateFields,BitacoraTemplatesDirectory,type BitacoraTemplateItem} from "@/components/bitacora-templates-directory";
import {GenerateBitacorasButton} from "@/components/generate-bitacoras-button";

type Emp={id:string;full_name:string;code:string};
type Item={label:string;sort_order:number;requires_photo:boolean;for_bitacora?:boolean};

export default async function Page(){
 const {client}=await requireRole("admin");
 const [{data:templates,error},{data:employees},{data:bitTemplates,error:bitError}]=await Promise.all([
  client.from("task_templates").select("*,assignee:default_assignee_id(id,full_name,code),task_template_items(id,label,sort_order,requires_photo,for_bitacora)").order("title"),
  client.from("employees").select("id,full_name,code").eq("active",true).order("full_name"),
  client.from("bitacora_templates").select("id,title,recurrence,due_offset_minutes,active,assignee:default_assignee_id(id,full_name,code),bitacora_template_items(kind,sort_order)").order("title"),
 ]);
 if(error)throw new Error("No se pudieron cargar las plantillas");
 const staff=(employees??[]) as Emp[];
 type BitItem={kind:string;sort_order:number};
 const bitList:BitacoraTemplateItem[]=(bitTemplates??[]).map(t=>{
  const raw=t.assignee as Emp|Emp[]|null;
  const assignee=Array.isArray(raw)?raw[0]??null:raw;
  const items=Array.isArray(t.bitacora_template_items)?(t.bitacora_template_items as BitItem[]):[];
  return {
   id:t.id as string,
   title:t.title as string,
   kinds:items.slice().sort((a,b)=>a.sort_order-b.sort_order).map(item=>item.kind),
   recurrence:t.recurrence as string,
   due_offset_minutes:Number(t.due_offset_minutes),
   active:!!t.active,
   assignee:assignee?{id:assignee.id,full_name:assignee.full_name,code:assignee.code}:null,
  };
 });

 const list:TemplateListItem[]=(templates??[]).map(t=>{
  const raw=Array.isArray(t.task_template_items)?(t.task_template_items as Item[]):[];
  const items=raw.slice().sort((a,b)=>a.sort_order-b.sort_order).map(i=>({
   label:i.label,
   requires_photo:!!i.requires_photo,
   for_bitacora:!!i.for_bitacora,
  }));
  const assignee=t.assignee as Emp|null;
  return {
   id:t.id as string,
   title:t.title as string,
   area:t.area as string,
   recurrence:t.recurrence as string,
   due_offset_minutes:Number(t.due_offset_minutes),
   active:!!t.active,
   assignee:assignee?{id:assignee.id,full_name:assignee.full_name,code:assignee.code}:null,
   items,
  };
 });

 return <>
  <Heading title="Plantillas de operaciones" description="Definí checklists y plantillas de bitácoras con nombre. Cada plantilla de bitácoras puede incluir las que necesités."/>
  <OpsNavBar/>
  <Panel title="Plantillas de tareas">
   {!list.length?<Empty/>:(
    <TemplatesDirectory templates={list} employees={staff}/>
   )}
  </Panel>
  <CollapsiblePanel title="Nueva plantilla de tarea">
   <p className="muted small">Agregá ítems al checklist. Cámara = foto obligatoria. Bitácora = queda para posible impresión.</p>
   <ActionForm action={saveTemplate} submit="Crear plantilla">
    <TemplateCreateFields employees={staff}/>
   </ActionForm>
  </CollapsiblePanel>
  <Panel title="Plantillas de bitácoras" action={<GenerateBitacorasButton/>}>
   {bitError?(
    <p>Para crear plantillas de bitácoras con nombre, ejecutá en Supabase <code>supabase/migrations/202612200002_bitacora_templates.sql</code> y después <code>supabase/migrations/202612200003_bitacora_named_templates.sql</code>.</p>
   ):!bitList.length?<Empty text="Todavía no hay plantillas de bitácoras."/>:(
    <BitacoraTemplatesDirectory templates={bitList} employees={staff}/>
   )}
  </Panel>
  {!bitError?(
   <CollapsiblePanel title="Nueva plantilla de bitácoras">
    <p className="muted small">Poné un nombre y marcá las bitácoras que van adentro. Usá “Cuando sea necesario” para asignarla solo cuando la pidas.</p>
    <ActionForm action={saveBitacoraTemplate} submit="Crear plantilla de bitácoras">
     <BitacoraTemplateCreateFields employees={staff}/>
    </ActionForm>
   </CollapsiblePanel>
  ):null}
 </>;
}
