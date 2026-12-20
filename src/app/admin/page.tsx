import Link from "next/link";
import {unstable_rethrow} from "next/navigation";
import {Users,Clock3} from "lucide-react";
import {requireRole} from "@/lib/auth";
import {errorDetail,serverError,serverLog} from "@/lib/server-log";
import {KpiCard} from "@/components/ui/kpi-card";
import {todayCR} from "@/lib/format";
import {fortnightBounds} from "@/lib/payroll";
import {classifyShift,overtimeHours} from "@/lib/shift-cr";
import {PersonnelDayBoard,type DashboardSession} from "@/components/personnel-day-board";

const startCR=(date:string)=>new Date(`${date}T00:00:00-06:00`).toISOString();
const addDays=(date:string,days:number)=>{
 const value=new Date(`${date}T12:00:00Z`);
 value.setUTCDate(value.getUTCDate()+days);
 return value.toISOString().slice(0,10);
};
const companyOrder=["Gasolinera","Supermercado","Transporte"];
/** Soft budget: 2 h OT por empleado activo en la quincena. */
const OT_INTERNAL_HOURS_PER_EMPLOYEE=2;

function currentFortnight(today:string){
 const y=Number(today.slice(0,4));
 const m=Number(today.slice(5,7));
 const d=Number(today.slice(8,10));
 const lastDay=new Date(Date.UTC(y,m,0)).getUTCDate();
 if(d===lastDay){
  const nextM=m===12?1:m+1;
  const nextY=m===12?y+1:y;
  return fortnightBounds(`${nextY}-${String(nextM).padStart(2,"0")}`,1);
 }
 if(d<=14)return fortnightBounds(`${y}-${String(m).padStart(2,"0")}`,1);
 return fortnightBounds(`${y}-${String(m).padStart(2,"0")}`,2);
}

function formatOtHours(hours:number){
 const rounded=Math.round(hours*10)/10;
 return Number.isInteger(rounded)?`${rounded} h`:`${rounded.toFixed(1)} h`;
}

/** Conteo de jornadas abiertas por hora (últimas N horas). */
function openSessionsHourlyTrend(
 sessions:Array<{started_at:string;ended_at:string|null}>,
 now:Date,
 buckets=12,
){
 const points:number[]=[];
 for(let i=buckets-1;i>=0;i--){
  const at=now.getTime()-i*3_600_000;
  let open=0;
  for(const session of sessions){
   const start=new Date(session.started_at).getTime();
   if(!Number.isFinite(start)||start>at)continue;
   const end=session.ended_at?new Date(session.ended_at).getTime():Number.POSITIVE_INFINITY;
   if(end>at)open+=1;
  }
  points.push(open);
 }
 return points;
}

function joinEs(items:string[]){
 if(items.length<=1)return items[0]??"";
 if(items.length===2)return `${items[0]} y ${items[1]}`;
 return `${items.slice(0,-1).join(", ")} y ${items[items.length-1]}`;
}

function queryFailed(result:{error:unknown}|Array<{error:unknown}>){
 return Array.isArray(result)?result.some(item=>item.error):Boolean(result.error);
}

async function loadOrRetry<T>(label:string,started:number,load:()=>Promise<T>):Promise<T>{
 try{
  const first=await load();
  if(!queryFailed(first as {error:unknown}|Array<{error:unknown}>))return first;
  serverError("admin-dashboard","retry",{query:label,ms:Date.now()-started});
 }catch(error){
  unstable_rethrow(error);
  serverError("admin-dashboard","retry",{query:label,ms:Date.now()-started,...errorDetail(error)});
 }
 return await load();
}

function currentShift(now:Date){
 const hour=Number(new Intl.DateTimeFormat("en-US",{
  timeZone:"America/Costa_Rica",hour:"2-digit",hourCycle:"h23",
 }).format(now));
 if(hour>=5&&hour<12)return "turno mañana";
 if(hour>=12&&hour<19)return "turno tarde";
 return "turno noche";
}

function ageLabel(startedAt:string,now:Date){
 const minutes=Math.max(0,Math.floor((now.getTime()-new Date(startedAt).getTime())/60000));
 if(minutes<60)return `${minutes} min`;
 const hours=Math.floor(minutes/60);
 const rest=minutes%60;
 return `${hours} h${rest?` ${rest} min`:""}`;
}

export const dynamic="force-dynamic";
export const maxDuration=60;

export default async function Dashboard(){
 const started=Date.now();
 try{
  return await renderDashboard(started);
 }catch(error){
  unstable_rethrow(error);
  serverError("admin-dashboard","render_failed",{ms:Date.now()-started,...errorDetail(error)});
  throw error;
 }
}

async function renderDashboard(started:number){
 const {client}=await requireRole("admin");
 const now=new Date();
 const today=todayCR();
 const tomorrow=addDays(today,1);
 const yesterday=addDays(today,-1);
 const sessionCols="id,employee_id,started_at,ended_at,worked_hours,adjusted";
 const fortnight=currentFortnight(today);
 const [employees,openSessions,pending,todaySessions,draftRuns,periodRuns,periodSessions,closedRuns]=await loadOrRetry("dashboard",started,()=>Promise.all([
  client.from("employees").select("id,full_name,department,active").limit(400),
  client.from("effective_sessions").select(sessionCols).is("ended_at",null).order("started_at").limit(50),
  client.from("absences").select("id",{count:"exact",head:true}).eq("status","pending"),
  client.from("effective_sessions")
   .select(sessionCols)
   .gte("started_at",startCR(yesterday))
   .lt("started_at",startCR(tomorrow))
   .order("started_at",{ascending:false})
   .limit(80),
  client.from("payroll_runs").select("id,company,period_start,period_end").eq("status","draft").order("period_start",{ascending:false}).limit(12),
  client.from("payroll_runs")
   .select("id")
   .eq("period_start",fortnight.start)
   .eq("period_end",fortnight.end)
   .limit(12),
  client.from("effective_sessions")
   .select("employee_id,started_at,ended_at,worked_hours")
   .gte("started_at",startCR(fortnight.start))
   .lt("started_at",startCR(addDays(fortnight.end,1)))
   .limit(800),
  client.from("payroll_runs")
   .select("id,company,period_start")
   .eq("status","closed")
   .order("period_start",{ascending:true})
   .limit(240),
 ]));
 const dashboardQueries=[
  ["employees",employees],
  ["openSessions",openSessions],
  ["pendingAbsences",pending],
  ["todaySessions",todaySessions],
  ["draftRuns",draftRuns],
  ["periodRuns",periodRuns],
  ["periodSessions",periodSessions],
  ["closedRuns",closedRuns],
 ] as const;
 for(const [name,result] of dashboardQueries){
  if(result.error)serverError("admin-dashboard","query_failed",{query:name,ms:Date.now()-started,...errorDetail(result.error)});
 }
 if(dashboardQueries.some(([,result])=>result.error)){
  throw new Error("No se pudo cargar el resumen. Revisa las migraciones de Supabase.");
 }
 const runIds=(draftRuns.data??[]).map(run=>run.id);
 const periodRunIds=(periodRuns.data??[]).map(run=>run.id);
 const otItemCols="ot_hours,ot_double_hours,ot_triple_hours,holiday_ot_hours,rest_day_ot_hours,suggested_ot_hours,ot_status";
 let [payrollItems,periodOtItems]=await loadOrRetry("payroll",started,()=>Promise.all([
  runIds.length
   ?client.from("payroll_items").select("run_id,reviewed,ot_status").in("run_id",runIds).limit(500)
   :Promise.resolve({data:[],error:null}),
  periodRunIds.length
   ?client.from("payroll_items").select(
    `${otItemCols},payroll_ot_days(work_date,ot_hours)`,
   ).in("run_id",periodRunIds).limit(500)
   :Promise.resolve({data:[],error:null}),
 ]));
 let otItemRows=(periodOtItems.data??[]) as Array<Record<string,unknown>&{payroll_ot_days?:Array<{work_date:string;ot_hours:number}>}>;
 if(periodOtItems.error&&periodRunIds.length){
  serverError("admin-dashboard","query_failed",{query:"periodOtItems",ms:Date.now()-started,...errorDetail(periodOtItems.error)});
  const fallback=await client.from("payroll_items").select(otItemCols).in("run_id",periodRunIds).limit(500);
  if(fallback.error){
   serverError("admin-dashboard","query_failed",{query:"periodOtItems",ms:Date.now()-started,...errorDetail(fallback.error)});
   throw new Error("No se pudieron cargar las horas extra del periodo.");
  }
  otItemRows=(fallback.data??[]) as typeof otItemRows;
 }else if(periodOtItems.error){
  serverError("admin-dashboard","query_failed",{query:"periodOtItems",ms:Date.now()-started,...errorDetail(periodOtItems.error)});
  throw new Error("No se pudieron cargar las horas extra del periodo.");
 }
 if(payrollItems.error){
  serverError("admin-dashboard","query_failed",{query:"payrollItems",ms:Date.now()-started,...errorDetail(payrollItems.error)});
  throw new Error("No se pudo revisar el estado de la planilla.");
 }
 serverLog("admin-dashboard","ok",{ms:Date.now()-started});

 type EmployeeRow={id:string;full_name:string|null;department:string|null;active:boolean|null};
 type SessionRow={
  id:string;employee_id:string;started_at:string;ended_at:string|null;
  worked_hours:number|null;adjusted:boolean|null;
 };
 const employeeById=new Map((employees.data??[] as EmployeeRow[]).map(employee=>[employee.id,employee]));
 const todayStartMs=new Date(startCR(today)).getTime();
 const tomorrowStartMs=new Date(startCR(tomorrow)).getTime();
 const dayById=new Map<string,SessionRow>();
 for(const row of [...(openSessions.data??[]),...(todaySessions.data??[])] as SessionRow[]){
  const started=new Date(row.started_at).getTime();
  const ended=row.ended_at?new Date(row.ended_at).getTime():null;
  if(started<tomorrowStartMs&&(ended==null||ended>=todayStartMs))dayById.set(row.id,row);
 }
 const dayRows=[...dayById.values()];
 const sessions:DashboardSession[]=dayRows
  .sort((a,b)=>new Date(b.started_at).getTime()-new Date(a.started_at).getTime())
  .map(row=>{
   const employee=employeeById.get(row.employee_id);
   return {
    id:row.id,
    employeeName:employee?.full_name??"Colaborador",
    department:employee?.department??"Sin sociedad",
    startedAt:row.started_at,
    endedAt:row.ended_at,
    workedHours:row.worked_hours==null?null:Number(row.worked_hours),
    adjusted:Boolean(row.adjusted),
   };
  });
 const employeeRows=(employees.data??[] as EmployeeRow[]).filter(employee=>employee.active);
 const companyCounts=companyOrder
  .map(company=>({company,count:employeeRows.filter(employee=>employee.department===company).length}))
  .filter(item=>item.count>0);
 const activeCount=employeeRows.length;
 const todayRows=dayRows.filter(row=>new Date(row.started_at).getTime()>=todayStartMs);
 const openRows=(openSessions.data??[]) as SessionRow[];
 const presentToday=new Set(todayRows.map(session=>session.employee_id)).size;
 const presentByCompany=companyOrder
  .map(company=>({
   company,
   count:new Set(todayRows.filter(row=>employeeById.get(row.employee_id)?.department===company).map(row=>row.employee_id)).size,
  }))
  .filter(item=>item.count>0);
 const companyInsight=joinEs(
  presentByCompany.map(item=>`${item.count} de ${item.company}`),
 );
 const currentlyWorking=new Set(openRows.map(row=>row.employee_id)).size;
 const finishedToday=new Set(dayRows.filter(row=>row.ended_at).map(row=>row.employee_id)).size;
 const longOpen=openRows.filter(row=>now.getTime()-new Date(row.started_at).getTime()>=12*3600000).length;
 const oldestOpen=(openSessions.data?.[0] as SessionRow|undefined)?.started_at??null;
 const itemRows=payrollItems.data??[];
 const payrollReady=itemRows.length>0&&itemRows.every(item=>item.reviewed&&item.ot_status!=="pending");
 const dailyOt=new Map<string,number>();
 let periodOtHours=0;
 const otDaysAvailable=otItemRows.some(item=>((item.payroll_ot_days)??[]).length>0);
 if(otItemRows.length){
  for(const item of otItemRows){
   const typed=
    Number(item.ot_hours??0)
    +Number(item.ot_double_hours??0)
    +Number(item.ot_triple_hours??0)
    +Number(item.holiday_ot_hours??0)
    +Number(item.rest_day_ot_hours??0);
   const hours=typed>0?typed:Number(item.suggested_ot_hours??0);
   periodOtHours+=hours;
   const days=item.payroll_ot_days??[];
   for(const day of days){
    const key=String(day.work_date).slice(0,10);
    dailyOt.set(key,(dailyOt.get(key)??0)+Number(day.ot_hours??0));
   }
  }
 }
 if(!otItemRows.length||!otDaysAvailable){
  for(const row of periodSessions.data??[]){
   const hours=row.worked_hours==null?null:Number(row.worked_hours);
   if(hours==null||!row.ended_at)continue;
   try{
    const shift=classifyShift(row.started_at,row.ended_at);
    const ot=overtimeHours(hours,shift);
    if(ot<=0)continue;
    if(!otItemRows.length)periodOtHours+=ot;
    const dayKey=new Intl.DateTimeFormat("en-CA",{
     timeZone:"America/Costa_Rica",year:"numeric",month:"2-digit",day:"2-digit",
    }).format(new Date(row.started_at));
    dailyOt.set(dayKey,(dailyOt.get(dayKey)??0)+ot);
   }catch{/* jornada inválida */}
  }
 }
 const activeForLimit=Math.max(employeeRows.length,1);
 const otLimitHours=activeForLimit*OT_INTERNAL_HOURS_PER_EMPLOYEE;
 const otLimitPct=Math.min(999,Math.round((periodOtHours/otLimitHours)*100));
 const otTrendDays:string[]=[];
 for(let cursor=fortnight.start;cursor<=fortnight.end;cursor=addDays(cursor,1)){
  otTrendDays.push(cursor);
  if(otTrendDays.length>=16)break;
 }
 const otTrend=otTrendDays.map(day=>dailyOt.get(day)??0);
 const hasOtTrend=otTrend.some(v=>v>0);
 const dailyPresent=new Map<string,Set<string>>();
 for(const row of periodSessions.data??[]){
  if(!row.employee_id)continue;
  const dayKey=new Intl.DateTimeFormat("en-CA",{
   timeZone:"America/Costa_Rica",year:"numeric",month:"2-digit",day:"2-digit",
  }).format(new Date(row.started_at));
  let set=dailyPresent.get(dayKey);
  if(!set){set=new Set();dailyPresent.set(dayKey,set)}
  set.add(row.employee_id);
 }
 const activeTrend=otTrendDays.map(day=>dailyPresent.get(day)?.size??0);
 const hasActiveTrend=activeTrend.some(v=>v>0);
 const openCount=openSessions.data?.length??0;
 const openTrend=openSessionsHourlyTrend(dayRows,now,12);
 const hasOpenTrend=openTrend.some(v=>v>0)||openCount>0;
 const closedRows=closedRuns.data??[];
 const closedTotal=closedRows.length;
 const closedByPeriod=new Map<string,number>();
 for(const run of closedRows){
  const key=String(run.period_start).slice(0,10);
  closedByPeriod.set(key,(closedByPeriod.get(key)??0)+1);
 }
 const closedPeriods=[...closedByPeriod.keys()].sort();
 const closedTrendPeriods=closedPeriods.slice(-12);
 let closedCum=closedPeriods
  .slice(0,Math.max(0,closedPeriods.length-closedTrendPeriods.length))
  .reduce((sum,period)=>sum+(closedByPeriod.get(period)??0),0);
 const closedTrend=closedTrendPeriods.map(period=>{
  closedCum+=(closedByPeriod.get(period)??0);
  return closedCum;
 });
 const closedThisPeriod=closedRows.filter(run=>
  String(run.period_start).slice(0,10)===fortnight.start
 ).length;
 const closedByCompany=companyOrder
  .map(company=>({company,count:closedRows.filter(run=>run.company===company).length}))
  .filter(item=>item.count>0);
 const closedSub=closedTotal
  ?(closedThisPeriod
   ?`${closedThisPeriod} en esta quincena · ${closedByCompany.map(i=>`${i.count} ${i.company}`).join(" · ")}`
   :closedByCompany.map(i=>`${i.count} ${i.company}`).join(" · "))
  :"Todavía no hay quincenas cerradas";
 const dateLabel=new Intl.DateTimeFormat("es-CR",{
  timeZone:"America/Costa_Rica",weekday:"long",day:"numeric",month:"long",
 }).format(now).toUpperCase();
 const closeChecks=[
  {
   label:openSessions.data?.length?`Resolver ${openSessions.data.length} marca(s) sin salida`:"Jornadas completas",
   detail:openSessions.data?.length?"Hay entradas que requieren revisión.":"No hay jornadas abiertas.",
   done:!openSessions.data?.length,
   href:`/admin/asistencia?desde=${today}&hasta=${today}&alerta=1`,
  },
  {
   label:runIds.length?"Revisar conceptos de pago":"Crear planilla del período",
   detail:runIds.length?(payrollReady?"Todos los conceptos están revisados.":"Hay conceptos o extras pendientes."):"Todavía no hay una corrida en borrador.",
   done:payrollReady,
   href:"/admin/planilla",
  },
  {
   label:pending.count?"Revisar ausencias pendientes":"Ausencias revisadas",
   detail:pending.count?`${pending.count} solicitud(es) esperan decisión.`:"No hay solicitudes pendientes.",
   done:(pending.count??0)===0,
   href:"/admin/ausencias",
  },
 ];

 return <>
  <header className="summary-hero">
   <div className="summary-hero-main">
    <p className="eyebrow">
     <span>{dateLabel}</span>
     <span>{currentShift(now).toUpperCase()}</span>
    </p>
    <div className="summary-hero-message">
     <div className="summary-insight">
      <span>Actividad de hoy</span>
      <p>
       {presentToday
        ?`${presentToday} personas marcaron hoy${companyInsight?`: ${companyInsight}`:""}. ${currentlyWorking} continúan trabajando y ${finishedToday} ya finalizaron su jornada.`
        :"Todavía no hay marcaciones registradas hoy."}
      </p>
     </div>
     {longOpen>0?(
      <p className="summary-operational-alert">
       Atención: {longOpen} {longOpen===1?"jornada abierta supera":"jornadas abiertas superan"} las 12 horas.
      </p>
     ):null}
    </div>
   </div>
   <div className="summary-hero-actions">
    <Link className="button secondary" href={`/admin/asistencia?desde=${today}&hasta=${today}`}>Ver asistencia</Link>
    <Link className="button" href="/admin/operaciones">Ir a operaciones →</Link>
   </div>
  </header>

  <div className="stats summary-stats">
   <KpiCard
    label="Empleados activos"
    value={activeCount}
    tone="navy"
    icon={<Users size={18}/>}
    sub={companyCounts.map(item=>`${item.count} ${item.company}`).join(" · ")||"Sin empleados activos"}
    trend={hasActiveTrend?activeTrend:[Math.max(activeCount-1,0),activeCount]}
    trendTone="green"
    href="/admin/empleados"
   />
   <KpiCard
    label="Jornadas abiertas"
    value={openCount}
    tone={openCount?"danger":"green"}
    icon={<Clock3 size={18}/>}
    sub={oldestOpen?`La más antigua inició hace ${ageLabel(oldestOpen,now)}`:"Todas las salidas están registradas"}
    trend={hasOpenTrend?openTrend:[0,Math.max(openCount,0)]}
    trendTone={openCount?"danger":"green"}
    href="/admin/asistencia?alerta=1"
   />
   <KpiCard
    label="Total planillas cerradas"
    value={closedTotal}
    tone="green"
    sub={closedSub}
    subTone="green"
    trend={closedTrend.length>=2?closedTrend:[0,Math.max(closedTotal,0)]}
    trendTone="green"
    title="Quincenas cerradas por sociedad"
    href="/admin/planilla"
   />
   <KpiCard
    label="Horas extras del periodo"
    value={formatOtHours(periodOtHours)}
    tone="orange"
    sub={`${otLimitPct} % del límite interno`}
    subTone="orange"
    trend={hasOtTrend?otTrend:[0,Math.max(periodOtHours,0.01)]}
    trendTone="orange"
    title={`Quincena ${fortnight.start} → ${fortnight.end}`}
    href="/admin/planilla"
   />
  </div>

  <PersonnelDayBoard
   sessions={sessions}
   today={today}
   nowIso={now.toISOString()}
   closeChecks={closeChecks}
  />
 </>;
}
