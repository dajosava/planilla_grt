import Link from "next/link";
import {Users,Clock3,ClipboardList,AlarmClock} from "lucide-react";
import {requireRole} from "@/lib/auth";
import {KpiCard} from "@/components/ui/kpi-card";
import {todayCR} from "@/lib/format";
import {PersonnelDayBoard,type DashboardSession} from "@/components/personnel-day-board";

const startCR=(date:string)=>new Date(`${date}T00:00:00-06:00`).toISOString();
const addDays=(date:string,days:number)=>{
 const value=new Date(`${date}T12:00:00Z`);
 value.setUTCDate(value.getUTCDate()+days);
 return value.toISOString().slice(0,10);
};
const companyOrder=["Gasolinera","Supermercado","Transporte"];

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

export default async function Dashboard(){
 const {client}=await requireRole("admin");
 const now=new Date();
 const today=todayCR();
 const tomorrow=addDays(today,1);
 const yesterday=addDays(today,-1);
 const sessionCols="id,employee_id,started_at,ended_at,worked_hours,adjusted,employees(full_name,department)";
 const [employees,openSessions,pending,todaySessions,reminderAlerts,draftRuns]=await Promise.all([
  client.from("employees").select("id,department").eq("active",true).limit(300),
  client.from("effective_sessions").select(sessionCols).is("ended_at",null).order("started_at").limit(50),
  client.from("absences").select("id",{count:"exact",head:true}).eq("status","pending"),
  client.from("effective_sessions")
   .select(sessionCols)
   .gte("started_at",startCR(yesterday))
   .lt("started_at",startCR(tomorrow))
   .order("started_at",{ascending:false})
   .limit(80),
  client.rpc("count_reminder_alerts"),
  client.from("payroll_runs").select("id,company,period_start,period_end").eq("status","draft").order("period_start",{ascending:false}).limit(12),
 ]);
 if([employees,openSessions,pending,todaySessions,draftRuns].some(result=>result.error)){
  throw new Error("No se pudo cargar el resumen. Revisa las migraciones de Supabase.");
 }
 const alerts=typeof reminderAlerts.data==="number"?reminderAlerts.data:0;
 const runIds=(draftRuns.data??[]).map(run=>run.id);
 const payrollItems=runIds.length
  ?await client.from("payroll_items").select("run_id,reviewed,ot_status").in("run_id",runIds).limit(500)
  :{data:[],error:null};
 if(payrollItems.error)throw new Error("No se pudo revisar el estado de la planilla.");

 type SessionRow={
  id:string;employee_id:string;started_at:string;ended_at:string|null;
  worked_hours:number|null;adjusted:boolean|null;
  employees:{full_name:string;department:string}|Array<{full_name:string;department:string}>|null;
 };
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
   const relation=Array.isArray(row.employees)?row.employees[0]:row.employees;
   return {
    id:row.id,
    employeeName:relation?.full_name??"Colaborador",
    department:relation?.department??"Sin sociedad",
    startedAt:row.started_at,
    endedAt:row.ended_at,
    workedHours:row.worked_hours==null?null:Number(row.worked_hours),
    adjusted:Boolean(row.adjusted),
   };
  });
 const employeeRows=employees.data??[];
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
   count:new Set(todayRows.filter(row=>{
    const employee=Array.isArray(row.employees)?row.employees[0]:row.employees;
    return employee?.department===company;
   }).map(row=>row.employee_id)).size,
  }))
  .filter(item=>item.count>0);
 const companyInsight=new Intl.ListFormat("es",{style:"long",type:"conjunction"}).format(
  presentByCompany.map(item=>`${item.count} de ${item.company}`),
 );
 const currentlyWorking=new Set(openRows.map(row=>row.employee_id)).size;
 const finishedToday=new Set(dayRows.filter(row=>row.ended_at).map(row=>row.employee_id)).size;
 const longOpen=openRows.filter(row=>now.getTime()-new Date(row.started_at).getTime()>=12*3600000).length;
 const oldestOpen=(openSessions.data?.[0] as SessionRow|undefined)?.started_at??null;
 const itemRows=payrollItems.data??[];
 const payrollReady=itemRows.length>0&&itemRows.every(item=>item.reviewed&&item.ot_status!=="pending");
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
    href="/admin/empleados"
   />
   <KpiCard
    label="Jornadas abiertas"
    value={openSessions.data?.length??0}
    tone={openSessions.data?.length?"danger":"green"}
    icon={<Clock3 size={18}/>}
    sub={oldestOpen?`La más antigua inició hace ${ageLabel(oldestOpen,now)}`:"Todas las salidas están registradas"}
    href="/admin/asistencia?alerta=1"
   />
   <KpiCard
    label="Ausencias por revisar"
    value={pending.count??0}
    tone={pending.count?"orange":"amber"}
    icon={<ClipboardList size={18}/>}
    sub={pending.count?"Vacaciones, permisos e incapacidades":"Solicitudes al día"}
    href="/admin/ausencias"
   />
   <KpiCard
    label="Recordatorios en alarma"
    value={alerts}
    tone={alerts?"danger":"amber"}
    icon={<AlarmClock size={18}/>}
    sub={alerts?"Trámites o renovaciones por atender":"Trámites y renovaciones al día"}
    href="/admin/recordatorios?vista=alarmas"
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
