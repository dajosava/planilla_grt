import {requireRole} from "@/lib/auth";
import {loadBitacoraCatalog} from "@/lib/bitacora-catalog";
import {Heading,Panel,Empty} from "@/components/admin-ui";
import {OpsNavBar} from "@/components/ops-nav-bar";
import {TemplatesDirectory,type TemplateListItem} from "@/components/templates-directory";
import {BitacoraTemplatesDirectory,type BitacoraTemplateItem} from "@/components/bitacora-templates-directory";
import {GenerateBitacorasButton} from "@/components/generate-bitacoras-button";
import {PlantillaCreateActions} from "@/components/plantilla-create-modals";

type Emp={id:string;full_name:string;code:string};
type Item={label:string;sort_order:number;requires_photo:boolean;for_bitacora?:boolean};

export default async function Page(){
 const {client}=await requireRole("admin");
 const [{data:templates,error},{data:employees},{data:bitTemplates,error:bitError},catalog]=await Promise.all([
  client.from("task_templates").select("*,assignee:default_assignee_id(id,full_name,code),task_template_items(id,label,sort_order,requires_photo,for_bitacora)").order("title"),
  client.from("employees").select("id,full_name,code").eq("active",true).order("full_name"),
  client.from("bitacora_templates").select("id,title,recurrence,due_offset_minutes,active,assignee:default_assignee_id(id,full_name,code),bitacora_template_items(kind,sort_order)").order("title"),
  loadBitacoraCatalog(client),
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
  <Heading title="Plantillas de operaciones"/>
  <div className="ops-sticky-chrome">
   <OpsNavBar end={<PlantillaCreateActions employees={staff} allowBitacoras={!bitError} catalog={catalog}/>}/>
  </div>
  <Panel title="Plantillas de tareas">
   {!list.length?<Empty/>:(
    <TemplatesDirectory templates={list} employees={staff}/>
   )}
  </Panel>
  <Panel title="Plantillas de bitácoras" action={<GenerateBitacorasButton/>}>
   {bitError?(
    <p>Para crear plantillas de bitácoras con nombre, ejecutá en Supabase <code>supabase/migrations/202612200002_bitacora_templates.sql</code> y después <code>supabase/migrations/202612200003_bitacora_named_templates.sql</code>.</p>
   ):!bitList.length?<Empty text="Todavía no hay plantillas de bitácoras."/>:(
    <BitacoraTemplatesDirectory templates={bitList} employees={staff} catalog={catalog}/>
   )}
  </Panel>
 </>;
}
