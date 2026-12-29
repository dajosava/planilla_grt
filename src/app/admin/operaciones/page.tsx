import {Suspense} from "react";
import Link from "next/link";
import {AlertTriangle,Eye,Filter} from "lucide-react";
import {requireRole} from "@/lib/auth";
import {Heading,Panel} from "@/components/admin-ui";
import {GenerateTasksButton} from "@/components/generate-tasks-button";
import {OpsTaskBoard,type BoardTask} from "@/components/ops-task-board";
import {OpsNavBar} from "@/components/ops-nav-bar";
import {OpsStatusOverview,type OpsAreaRow} from "@/components/ops-status-overview";
import {KpiCard} from "@/components/ui/kpi-card";
import {Badge} from "@/components/ui/badge";
import type {OpsDashboard} from "@/lib/ops";
import {catalogOf} from "@/lib/bitacoras";
import {loadBitacoraCatalog} from "@/lib/bitacora-catalog";
import {todayCR,titleCaseName} from "@/lib/format";

function addDays(iso:string,n:number){
 const d=new Date(iso+"T12:00:00Z");
 d.setUTCDate(d.getUTCDate()+n);
 return d.toISOString().slice(0,10);
}
function parseDay(v:string|string[]|undefined,fallback:string){
 return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:fallback;
}
function qs(base:Record<string,string>,extra?:Record<string,string|undefined>){
 const p=new URLSearchParams(base);
 if(extra)Object.entries(extra).forEach(([k,v])=>{if(v)p.set(k,v);else p.delete(k)});
 return `?${p.toString()}`;
}

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {client}=await requireRole("admin");
 const params=await searchParams;
 const today=todayCR();
 const from=parseDay(params.desde,parseDay(params.fecha,today));
 const to=parseDay(params.hasta,from);
 const weekStart=addDays(today,-6);
 const monthStart=`${today.slice(0,8)}01`;
 const monthEnd=addDays(addDays(monthStart,32).slice(0,8)+"01",-1);
 const estado=typeof params.estado==="string"?params.estado:undefined;
 const area=typeof params.area==="string"?params.area:undefined;

 const {data,error}=await client.rpc("ops_dashboard",{p_from:from,p_to:to});
 if(error)throw new Error(error.message.includes("rango")||error.message.includes("fecha")?error.message:"No se pudo cargar el dashboard de operaciones");
 const dash=data as OpsDashboard;

 const [{data:tasksRaw},{data:bitRaw},catalog]=await Promise.all([
  client.from("tasks")
   .select("id,title,area,status,due_at,run_date,assignee:assigned_employee_id(full_name,code)")
   .gte("run_date",from).lte("run_date",to).order("due_at",{ascending:true}).limit(100),
  client.from("bitacora_entries")
   .select("id,kind,status,due_at,run_date,assignee:assigned_employee_id(full_name,code)")
   .gte("run_date",from).lte("run_date",to).order("due_at",{ascending:true}).limit(100),
  loadBitacoraCatalog(client),
 ]);

 const taskItems:BoardTask[]=(tasksRaw??[]).map(t=>{
  const raw=t.assignee as BoardTask["assignee"];
  return {
   id:t.id as string,
   title:t.title as string,
   area:t.area as string,
   status:t.status as string,
   due_at:String(t.due_at??""),
   run_date:t.run_date as string,
   assignee:raw?{full_name:raw.full_name?titleCaseName(raw.full_name):raw.full_name,code:raw.code}:null,
   type:"task" as const,
  };
 });

 const bitItems:BoardTask[]=(bitRaw??[]).map(b=>{
  const meta=catalogOf(String(b.kind??""),catalog);
  const raw=b.assignee as BoardTask["assignee"]|BoardTask["assignee"][]|null;
  const assignee=Array.isArray(raw)?raw[0]??null:raw;
  return {
   id:b.id as string,
   title:meta?`${meta.number}. ${meta.title}`:String(b.kind??"Bitácora"),
   area:"Bitácoras",
   status:String(b.status??"pending"),
   due_at:b.due_at?String(b.due_at):"",
   run_date:String(b.run_date??""),
   assignee:assignee?{full_name:assignee.full_name?titleCaseName(assignee.full_name):assignee.full_name,code:assignee.code}:null,
   type:"bitacora" as const,
  };
 });

 const tasks:BoardTask[]=[...taskItems,...bitItems].sort((a,b)=>{
  const ad=a.due_at||a.run_date;
  const bd=b.due_at||b.run_date;
  return ad.localeCompare(bd);
 });

 const t=dash.tasks;
 const total=t?.total??0;
 const done=t?.done??((t?.completed??0)+(t?.approved??0));
 const pct=total?Math.round(done*100/total):0;
 const nowMs=Date.now();
 const lateCount=t?.late??0;
 const openCount=Math.max(0,(t?.pending??0)+(t?.in_progress??0)-lateCount);
 const lateByArea=new Map<string,number>();
 const ownerByArea=new Map<string,string>();
 for(const item of [...taskItems,...bitItems]){
  const late=["pending","in_progress"].includes(item.status)&&item.due_at&&new Date(item.due_at).getTime()<nowMs;
  if(late)lateByArea.set(item.area,(lateByArea.get(item.area)??0)+1);
  if(item.assignee?.full_name&&!ownerByArea.has(item.area))ownerByArea.set(item.area,item.assignee.full_name);
 }
 const areaRows:OpsAreaRow[]=(dash.by_area??[]).map(a=>({
  area:a.area,
  pending:a.pending,
  late:lateByArea.get(a.area)??0,
  in_progress:a.in_progress,
  done:a.done,
  total:a.total,
  responsable:ownerByArea.get(a.area),
 }));
 const lateAreas=[...lateByArea.entries()].sort((a,b)=>b[1]-a[1]).map(([name])=>name);
 const base={desde:from,hasta:to};

 return <div className="ops-dashboard">
  <Heading title="Operaciones"/>

  <div className="ops-sticky-chrome">
   <OpsNavBar end={<GenerateTasksButton/>}/>
   <div className="ops-toolbar-filters ops-dash-filter-row">
    <div className="ops-dash-presets" role="group" aria-label="Filtros rápidos">
     <Link className={`seg${from===today&&to===today?" is-on":""}`} href={`/admin/operaciones${qs({desde:today,hasta:today})}`}>Hoy</Link>
     <Link className={`seg${from===weekStart&&to===today?" is-on":""}`} href={`/admin/operaciones${qs({desde:weekStart,hasta:today})}`}>7d</Link>
     <Link className={`seg${from===monthStart&&to===today?" is-on":""}`} href={`/admin/operaciones${qs({desde:monthStart,hasta:today})}`}>Mes</Link>
     <Link className={`seg${from===monthStart&&to===monthEnd?" is-on":""}`} href={`/admin/operaciones${qs({desde:monthStart,hasta:monthEnd})}`}>Mes completo</Link>
    </div>
    <form className="filters ops-dash-filters" method="get" key={`${from}-${to}`}>
     <label>Desde<input type="date" name="desde" defaultValue={from} required/></label>
     <label>Hasta<input type="date" name="hasta" defaultValue={to} required/></label>
     {estado&&<input type="hidden" name="estado" value={estado}/>}
     {area&&<input type="hidden" name="area" value={area}/>}
     <button type="submit" className="secondary"><Filter size={14} aria-hidden="true"/>Aplicar</button>
    </form>
   </div>
  </div>

  {lateCount>0?(
   <div className="ops-attention">
    <p>
     <strong>Requiere atención:</strong>{" "}
     {lateCount} {lateCount===1?"ítem atrasado":"ítems atrasados"}
     {lateAreas.length?` en ${lateAreas.join(" y ")}`:""}.
    </p>
    <Link className="button secondary" href={`/admin/operaciones${qs(base,{estado:"late"})}`}><Eye size={14} aria-hidden="true"/>Ver atrasadas</Link>
   </div>
  ):null}

  <div className="stats ops-stats">
   <KpiCard
    label="Cumplimiento" value={`${pct}%`} tone="green" progress={pct}
    sub={`${done} de ${total} ítems completados`}
    title="Porcentaje de tareas y bitácoras completadas o aprobadas en el periodo"
    href={`/admin/operaciones${qs(base)}`}
   />
   <KpiCard
    label="Atrasadas" value={lateCount} tone={lateCount?"danger":"navy"}
    sub={lateCount? (lateAreas.length?`En ${lateAreas.join(" y ")}`:"Ítems vencidos del periodo") :"Sin atrasos en el periodo"}
    badge={lateCount>0?<Badge tone="late"><AlertTriangle size={12}/> Acción requerida</Badge>:undefined}
    href={`/admin/operaciones${qs(base,{estado:"late"})}`}
   />
   <KpiCard
    label="En proceso" value={t?.in_progress??0} tone="amber"
    sub="En ejecución activa"
    badge={(dash.unassigned??0)>0?<Badge tone="pending">{dash.unassigned} sin asignar</Badge>:undefined}
    href={`/admin/operaciones${qs(base,{estado:"in_progress"})}`}
   />
   <KpiCard
    label="Completadas" value={done} tone="green"
    sub={`${t?.approved??0} aprobadas · ${t?.completed??0} por aprobar`}
    href={`/admin/operaciones${qs(base,{estado:"completed"})}`}
   />
   <KpiCard
    label="Incidentes" value={dash.incidents?.open??0} tone={(dash.incidents?.critical??0)>0?"danger":"navy"}
    sub={`${dash.incidents?.open??0} abiertos · ${dash.incidents?.reported??0} en el periodo`}
    badge={(dash.incidents?.critical??0)>0?<Badge tone="critical">{dash.incidents!.critical} críticos</Badge>:(dash.incidents?.open??0)===0?<Badge tone="approved">Operación normal</Badge>:undefined}
    href="/admin/incidentes"
   />
  </div>

  <Suspense fallback={<p className="muted small">Cargando resumen por área…</p>}>
   <OpsStatusOverview
    areas={areaRows}
    total={total}
    periodLabel="Avance consolidado de tareas y bitácoras."
    counts={{
     late:lateCount,
     open:openCount,
     review:t?.completed??0,
     done:t?.approved??0,
     reject:t?.rejected??0,
    }}
   />
  </Suspense>

  <Panel title="Tablero de tareas y bitácoras" action={
   <div className="row-actions">
    <Link className="text-link" href="/admin/operaciones/tareas">Tareas →</Link>
    <Link className="text-link" href="/admin/operaciones/bitacoras">Bitácoras →</Link>
   </div>
  }>
   <OpsTaskBoard tasks={tasks} filterStatus={estado} filterArea={area} nowMs={Date.now()}/>
  </Panel>
 </div>;
}
