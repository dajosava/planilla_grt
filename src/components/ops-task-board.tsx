"use client";
import {useMemo,useSyncExternalStore} from "react";
import Link from "next/link";
import {LayoutGrid,List} from "lucide-react";
import {Avatar} from "@/components/ui/avatar";
import {Badge} from "@/components/ui/badge";
import {EmptyState} from "@/components/ui/empty-state";
import {timeOnly,titleCaseName} from "@/lib/format";

export type BoardTask={
 id:string;title:string;area:string;status:string;due_at:string;run_date:string;
 assignee:{full_name?:string;code?:string}|null;
 /** task = checklist; bitacora = bitácora obligatoria */
 type?: "task"|"bitacora";
};

const COLS=[
 {key:"pending",label:"Pendiente"},
 {key:"in_progress",label:"En proceso"},
 {key:"completed",label:"Completada"},
 {key:"approved",label:"Aprobada"},
] as const;

const statusLabel:Record<string,string>={
 pending:"Pendiente",in_progress:"En proceso",completed:"Completada",approved:"Aprobada",rejected:"Rechazada",
};

function isLate(status:string,due:string,nowMs:number){
 return ["pending","in_progress"].includes(status)&&new Date(due).getTime()<nowMs;
}

const viewListeners=new Set<()=>void>();
function getView():"table"|"kanban"{
 return typeof window!=="undefined"&&localStorage.getItem("grt-ops-view")==="kanban"?"kanban":"table";
}
function setStoredView(v:"table"|"kanban"){
 localStorage.setItem("grt-ops-view",v);
 viewListeners.forEach(l=>l());
}

function itemHref(t:BoardTask){
 if(t.type==="bitacora")return `/admin/operaciones/bitacoras/${t.id}`;
 return `/admin/operaciones/tareas?fecha=${t.run_date}`;
}

function itemLabel(t:BoardTask){
 return t.type==="bitacora"?"Ver bitácora →":"Revisar →";
}

export function OpsTaskBoard({tasks,filterStatus,filterArea,nowMs}:{tasks:BoardTask[];filterStatus?:string;filterArea?:string;nowMs:number}){
 const view=useSyncExternalStore(
  (onStore)=> {viewListeners.add(onStore);return ()=>viewListeners.delete(onStore)},
  getView,
  ()=>"table" as const
 );
 const filtered=useMemo(()=>tasks.filter(t=>{
  if(filterStatus&&filterStatus!=="all"){
   if(filterStatus==="late"){
    if(!isLate(t.status,t.due_at||t.run_date,nowMs))return false;
   }else if(t.status!==filterStatus)return false;
  }
  if(filterArea&&filterArea!=="all"&&t.area!==filterArea)return false;
  return true;
 }),[tasks,filterStatus,filterArea,nowMs]);
 const bitCount=filtered.filter(t=>t.type==="bitacora").length;
 const taskCount=filtered.length-bitCount;

 function setViewMode(v:"table"|"kanban"){setStoredView(v)}

 return <div>
  <div className="panel-head" style={{marginBottom:12}}>
   <p className="muted small" style={{margin:0}}>
    {filtered.length} ítem(s)
    {bitCount||taskCount?` · ${taskCount} tarea${taskCount===1?"":"s"} · ${bitCount} bitácora${bitCount===1?"":"s"}`:""}
   </p>
   <div className="view-toggle" role="group" aria-label="Vista de tareas">
    <button type="button" className={view==="table"?"active":""} onClick={()=>setViewMode("table")} aria-pressed={view==="table"}><List size={14}/> Tabla</button>
    <button type="button" className={view==="kanban"?"active":""} onClick={()=>setViewMode("kanban")} aria-pressed={view==="kanban"}><LayoutGrid size={14}/> Kanban</button>
   </div>
  </div>

  {!filtered.length?<EmptyState text="No hay tareas ni bitácoras con estos filtros."/>:view==="kanban"?(
   <div className="kanban">
    {COLS.map(col=>{
     const items=filtered.filter(t=>t.status===col.key);
     return <div key={col.key} className="kanban-col">
      <h3>{col.label}<span className="tabular">{items.length}</span></h3>
      {items.map(t=>{
       const late=isLate(t.status,t.due_at,nowMs);
       return <article key={`${t.type??"task"}-${t.id}`} className="kanban-card">
        <strong>{t.title}</strong>
        <p className="meta">{t.type==="bitacora"?"Bitácora":t.area} · {t.due_at?timeOnly(t.due_at):t.run_date}{late?" · atrasada":""}</p>
        <p className="meta" style={{marginTop:6}}>{t.assignee?.full_name?titleCaseName(t.assignee.full_name):"Sin asignar"}</p>
        {t.type==="bitacora"&&t.status==="completed"?(
         <p className="meta" style={{marginTop:4,color:"var(--green-400)"}}>Lista para revisar</p>
        ):null}
        <Link className="text-link" href={itemHref(t)}>{itemLabel(t)}</Link>
       </article>;
      })}
     </div>;
    })}
   </div>
  ):(
   <>
    <div className="table-scroll stack-mobile">
     <table>
      <thead><tr><th>Ítem</th><th>Tipo</th><th>Responsable</th><th>Límite</th><th>Estado</th><th>Acción</th></tr></thead>
      <tbody>{filtered.map(t=>{
       const late=isLate(t.status,t.due_at||t.run_date,nowMs);
       const name=t.assignee?.full_name?titleCaseName(t.assignee.full_name):undefined;
       const statusText=t.type==="bitacora"&&t.status==="completed"
        ?"Completada · revisar"
        :(late?"Atrasada":statusLabel[t.status]??t.status);
       return <tr key={`${t.type??"task"}-${t.id}`}>
        <td><strong>{t.title}</strong><small>{t.run_date}</small></td>
        <td>{t.type==="bitacora"?"Bitácora":t.area}</td>
        <td>{name?<span className="person-cell"><Avatar name={name}/>{name}</span>:<span className="muted">Sin asignar</span>}</td>
        <td className={late?"text-danger":undefined}>{t.due_at?timeOnly(t.due_at):"—"}</td>
        <td><Badge tone={late?"late":t.status}>{statusText}</Badge></td>
        <td><Link className="text-link" href={itemHref(t)}>{itemLabel(t)}</Link></td>
       </tr>;
      })}</tbody>
     </table>
    </div>
    <div className="mobile-cards">{filtered.map(t=>{
     const late=isLate(t.status,t.due_at||t.run_date,nowMs);
     const statusText=t.type==="bitacora"&&t.status==="completed"
      ?"Completada · revisar"
      :(late?"Atrasada":statusLabel[t.status]??t.status);
     return <article key={`${t.type??"task"}-${t.id}`} className="mobile-card">
      <div className="page-heading-row"><strong>{t.title}</strong><Badge tone={late?"late":t.status}>{statusText}</Badge></div>
      <p className="small muted">{t.type==="bitacora"?"Bitácora":t.area} · {t.due_at?timeOnly(t.due_at):t.run_date}</p>
      <p className="small">{t.assignee?.full_name?titleCaseName(t.assignee.full_name):"Sin asignar"}</p>
      <Link className="text-link" href={itemHref(t)}>{itemLabel(t)}</Link>
     </article>;
    })}</div>
   </>
  )}
 </div>;
}
