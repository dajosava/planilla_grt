import Link from "next/link";
import {Eye} from "lucide-react";
import {requireRole} from "@/lib/auth";
import {Heading,Panel,Empty,Table} from "@/components/admin-ui";
import {OpsNavBar} from "@/components/ops-nav-bar";
import {OpsDateFilters} from "@/components/ops-date-filters";
import {BitacoraAdminBoard,type BitacoraTemplateOption} from "@/components/bitacora-admin-board";
import {BitacoraDeleteButton} from "@/components/bitacora-delete-button";
import {assignBitacora,assignBitacoraTemplate,saveBitacoraCatalog} from "../../bitacora-actions";
import {catalogOf,periodLabel,statusLabel,type BitacoraStatus} from "@/lib/bitacoras";
import {loadBitacoraCatalog} from "@/lib/bitacora-catalog";
import {dateOnly,dateTime,todayCR} from "@/lib/format";

type Emp={id:string;full_name:string;code:string};
type Row={
 id:string;kind:string;run_date:string;due_at:string|null;status:BitacoraStatus;
 assignee:{full_name:string;code:string}|null;
 template:{recurrence:string;title:string}|null;
};

const isDate=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v);

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {client}=await requireRole("admin");
 const params=await searchParams;
 const today=todayCR();
 const monthStart=`${today.slice(0,8)}01`;
 let from=isDate(params.desde)?params.desde:monthStart;
 let to=isDate(params.hasta)?params.hasta:today;
 if(from>to)[from,to]=[to,from];

 const [{data,error},{data:employees},{data:templates},{error:catalogError},catalog]=await Promise.all([
  client.from("bitacora_entries")
   .select("id,kind,run_date,due_at,status,assignee:assigned_employee_id(full_name,code),template:template_id(recurrence,title)")
   .gte("run_date",from)
   .lte("run_date",to)
   .order("run_date",{ascending:false})
   .limit(400),
  client.from("employees").select("id,full_name,code").eq("active",true).order("full_name"),
  client.from("bitacora_templates").select("id,title,recurrence,bitacora_template_items(kind,sort_order)").eq("active",true).order("title"),
  client.from("bitacora_catalog").select("kind").limit(1),
  loadBitacoraCatalog(client),
 ]);

 const staff=(employees??[]) as Emp[];
 const rows=(data??[]) as unknown as Row[];
 type BitItem={kind:string;sort_order:number};
 const templateOptions:BitacoraTemplateOption[]=(templates??[]).map(t=>{
  const items=Array.isArray(t.bitacora_template_items)?(t.bitacora_template_items as BitItem[]):[];
  return {
   id:t.id as string,
   title:t.title as string,
   recurrence:t.recurrence as string|null,
   kinds:items.slice().sort((a,b)=>a.sort_order-b.sort_order).map(item=>item.kind),
  };
 });

 return <>
  <Heading title="Bitácoras"/>
  <div className="ops-sticky-chrome">
   <OpsNavBar end={<OpsDateFilters basePath="/admin/operaciones/bitacoras" from={from} to={to}/>}/>
  </div>
  {error?(
   <Panel title="Migración pendiente">
    <p>Para activar las bitácoras, ejecutá en el SQL Editor de Supabase el archivo <code>supabase/migrations/202612200001_bitacoras_obligatorias.sql</code>.</p>
   </Panel>
  ):<>
   <BitacoraAdminBoard
    catalog={catalog}
    ready={!catalogError}
    templates={templateOptions}
    employees={staff}
    defaultDate={from}
    saveCatalog={saveBitacoraCatalog}
    assignTemplate={assignBitacoraTemplate}
    assignOne={assignBitacora}
   />
   <Panel title={`Historial · ${dateOnly(from)}${from===to?"":` → ${dateOnly(to)}`}`}>
    <p className="muted small" style={{marginTop:0}}>Cada período queda como registro independiente. Abrí uno para consultarlo o imprimirlo.</p>
    {!rows.length?<Empty text="No hay bitácoras en este rango. Ampliá las fechas o generá/asigná el período."/>:<Table headers={["Bitácora","Período","Estado","Asignado","Vence","Acción"]}>{rows.map(row=>{
     const meta=catalogOf(row.kind,catalog);
     const recurrence=row.template?.recurrence;
     return <tr key={row.id}>
      <td>
       <strong>{meta?`${meta.number}. ${meta.title}`:row.kind}</strong>
       <small>{row.template?.title?row.template.title:meta?.frequency}</small>
      </td>
      <td>{periodLabel(recurrence,row.run_date)}</td>
      <td><span className="badge">{statusLabel(row.status)}</span></td>
      <td>{row.assignee?`${row.assignee.full_name} (${row.assignee.code})`:"—"}</td>
      <td>{row.due_at?dateTime(row.due_at):"—"}</td>
      <td>
       <div className="row-actions">
        <Link className="button" href={`/admin/operaciones/bitacoras/${row.id}`}><Eye size={14} aria-hidden="true"/>Ver / imprimir</Link>
        <BitacoraDeleteButton id={row.id} title={meta?`${meta.number}. ${meta.title}`:row.kind} completed={row.status==="completed"}/>
       </div>
      </td>
     </tr>;
    })}</Table>}
   </Panel>
  </>}
 </>;
}
