import {requireRole} from "@/lib/auth";
import {Heading,Panel,Empty} from "@/components/admin-ui";
import {ActionForm} from "@/components/action-form";
import {OpsNavBar} from "@/components/ops-nav-bar";
import {TaskEvidenceThumbs} from "@/components/task-evidence-thumbs";
import {updateIncident} from "../ops-actions";
import {dateTime,titleCaseName} from "@/lib/format";
import {ChevronDown} from "lucide-react";

const sev:Record<string,string>={low:"Baja",medium:"Media",high:"Alta",critical:"Crítica"};
const st:Record<string,string>={open:"Abierto",assigned:"Asignado",resolved:"Resuelto",closed:"Cerrado"};
const sevTone:Record<string,string>={low:"approved",medium:"pending",high:"danger",critical:"critical"};

type Emp={full_name?:string;code?:string}|null;
type Evidence={id:string;kind:string;created_at?:string};

function asEvidence(raw:unknown):Evidence[]{
 if(!Array.isArray(raw))return [];
 return raw.flatMap(item=>{
  if(!item||typeof item!=="object")return [];
  const row=item as Record<string,unknown>;
  const id=String(row.id??"");
  const kind=String(row.kind??"");
  if(!id||!kind)return [];
  return [{id,kind,created_at:row.created_at?String(row.created_at):undefined}];
 });
}

function IncidentPhoto({items}:{items:Evidence[]}){
 const photos=items.filter(item=>item.kind==="photo");
 if(!photos.length)return <span className="muted small">Sin foto</span>;
 return <TaskEvidenceThumbs items={photos} photoBase="/api/evidencias-incidente"/>;
}

function IncidentActions({id,status,note}:{id:string;status:string;note:string}){
 return (
  <details>
   <summary className="button secondary btn-sm" style={{listStyle:"none",cursor:"pointer"}}>
    <ChevronDown size={14} aria-hidden="true"/> Actualizar
   </summary>
   <ActionForm action={updateIncident} submit="Guardar">
    <input type="hidden" name="id" value={id}/>
    <label>Estado
     <select name="status" defaultValue={status}>
      <option value="open">Abierto</option>
      <option value="assigned">Asignado</option>
      <option value="resolved">Resuelto</option>
      <option value="closed">Cerrado</option>
     </select>
    </label>
    <label>Nota<input name="note" defaultValue={note} maxLength={1000}/></label>
   </ActionForm>
  </details>
 );
}

export default async function Page(){
 const {client}=await requireRole("admin");
 const {data,error}=await client
  .from("incidents")
  .select("*,employees:reported_by_employee_id(full_name,code),incident_evidence(id,kind,created_at)")
  .order("created_at",{ascending:false})
  .limit(100);
 if(error)throw new Error("No se pudieron cargar los incidentes");
 return <>
  <Heading title="Incidentes" description="Reportes operativos desde la tablet. Asigna, resuelve y cierra."/>
  <div className="ops-sticky-chrome">
   <OpsNavBar/>
  </div>
  <Panel title="Últimos 100">{!data?.length?<Empty text="Sin incidentes."/>:<>
   <div className="table-scroll stack-mobile"><table>
    <thead><tr>{["Fecha","Título","Categoría","Severidad","Estado","Reportó","Foto","Acción"].map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{data.map(i=>{
     const emp=i.employees as Emp;
     const evidence=asEvidence(i.incident_evidence);
     return <tr key={i.id}>
      <td>{dateTime(i.created_at)}</td>
      <td><strong>{i.title}</strong><small>{i.description}</small></td>
      <td>{i.category}</td>
      <td><span className={`badge ${sevTone[i.severity]??""}`}>{sev[i.severity]}</span></td>
      <td><span className="badge">{st[i.status]}</span></td>
      <td>{emp?`${emp.full_name?titleCaseName(emp.full_name):"—"} (${emp.code})`:"—"}</td>
      <td><IncidentPhoto items={evidence}/></td>
      <td><IncidentActions id={i.id} status={i.status} note={i.resolved_note??""}/></td>
     </tr>;
    })}</tbody>
   </table></div>
   <div className="mobile-cards">{data.map(i=>{
    const emp=i.employees as Emp;
    const evidence=asEvidence(i.incident_evidence);
    return <article key={i.id} className="mobile-card">
     <div className="page-heading-row">
      <strong>{i.title}</strong>
      <span className={`badge ${sevTone[i.severity]??""}`}>{sev[i.severity]}</span>
     </div>
     <p className="small muted">{dateTime(i.created_at)} · {i.category} · {st[i.status]}</p>
     {i.description?<p className="small">{i.description}</p>:null}
     <p className="small">{emp?`${emp.full_name?titleCaseName(emp.full_name):"—"} (${emp.code})`:"—"}</p>
     <IncidentPhoto items={evidence}/>
     <IncidentActions id={i.id} status={i.status} note={i.resolved_note??""}/>
    </article>;
   })}</div>
  </>}</Panel>
 </>;
}
