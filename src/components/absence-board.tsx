"use client";
import {useActionState,useEffect,useMemo,useState} from "react";
import {
 Check,CheckCircle2,ChevronDown,ChevronUp,ClipboardList,Clock,Plus,X,
} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {createAbsence,reviewAbsence} from "@/app/admin/actions";
import {labels} from "@/lib/format";

export type AbsenceEmployee={
 id:string;
 code:string;
 full_name:string;
 department:string;
 vacation_balance:number;
};

export type AbsenceRecord={
 id:string;
 employee_id:string;
 employee_name:string;
 department:string;
 kind:"vacation"|"sick"|"permission";
 starts_on:string;
 ends_on:string;
 vacation_days:number;
 note:string;
 status:"pending"|"approved"|"rejected";
};

const FILTERS=[
 {id:"all",label:"Todas"},
 {id:"vacation",label:"Vacaciones"},
 {id:"sick",label:"Incapacidad"},
 {id:"permission",label:"Permiso"},
] as const;

type FilterId=(typeof FILTERS)[number]["id"];

function formatDateShort(dateStr:string){
 if(!dateStr)return "—";
 const [y,m,d]=dateStr.split("-");
 return `${d}/${m}/${y.slice(2)}`;
}

function calcBusinessDays(startStr:string,endStr:string,holidays:Set<string>){
 if(!startStr||!endStr)return 0;
 const start=new Date(`${startStr}T00:00:00Z`);
 const end=new Date(`${endStr}T00:00:00Z`);
 if(Number.isNaN(start.getTime())||Number.isNaN(end.getTime())||end<start)return 0;
 let count=0;
 const cur=new Date(start);
 while(cur<=end){
  const day=cur.getUTCDay();
  const iso=cur.toISOString().slice(0,10);
  if(day!==0&&day!==6&&!holidays.has(iso))count+=1;
  cur.setUTCDate(cur.getUTCDate()+1);
 }
 return count;
}

function formatDays(n:number){
 return Number.isInteger(n)?String(n):n.toFixed(2).replace(/0+$/,"").replace(/\.$/,"");
}

function ReviewActions({id}:{id:string}){
 const [state,action,pending]=useActionState(reviewAbsence,{} as ActionState);
 return (
  <form action={action} className="abs-row-actions">
   <input type="hidden" name="id" value={id}/>
   <button type="submit" name="status" value="approved" className="abs-icon-btn" disabled={pending} title="Aprobar" aria-label="Aprobar ausencia">
    <Check size={15}/>
   </button>
   <button type="submit" name="status" value="rejected" className="abs-icon-btn abs-reject" disabled={pending} title="Rechazar" aria-label="Rechazar ausencia">
    <X size={15}/>
   </button>
   {state.error?<p className="alert error" role="alert">{state.error}</p>:null}
  </form>
 );
}

export function AbsenceBoard({
 employees,
 records,
 holidays,
}:{
 employees:AbsenceEmployee[];
 records:AbsenceRecord[];
 holidays:string[];
}){
 const holidaySet=useMemo(()=>new Set(holidays),[holidays]);
 const [filter,setFilter]=useState<FilterId>("all");
 const [formOpen,setFormOpen]=useState(true);
 const [employeeId,setEmployeeId]=useState("");
 const [kind,setKind]=useState<AbsenceRecord["kind"]>("vacation");
 const [fromDate,setFromDate]=useState("");
 const [toDate,setToDate]=useState("");
 const [days,setDays]=useState("0");
 const [note,setNote]=useState("");
 const [state,action,pending]=useActionState(createAbsence,{} as ActionState);

 const selected=employees.find(e=>e.id===employeeId)??null;
 const isVacation=kind==="vacation";
 const autoDays=calcBusinessDays(fromDate,toDate,holidaySet);

 useEffect(()=>{
  if(fromDate&&toDate)setDays(String(calcBusinessDays(fromDate,toDate,holidaySet)));
  else setDays("0");
 },[fromDate,toDate,holidaySet]);

 useEffect(()=>{
  if(!state.success)return;
  setEmployeeId("");
  setKind("vacation");
  setFromDate("");
  setToDate("");
  setDays("0");
  setNote("");
 },[state.success]);

 const filtered=useMemo(()=>filter==="all"?records:records.filter(r=>r.kind===filter),[records,filter]);
 const stats=useMemo(()=>{
  const pendingCount=records.filter(r=>r.status==="pending").length;
  const approved=records.filter(r=>r.status==="approved").length;
  const vacationDays=records.filter(r=>r.kind==="vacation"&&r.status==="approved").reduce((sum,r)=>sum+Number(r.vacation_days||0),0);
  return {total:records.length,pending:pendingCount,approved,vacationDays};
 },[records]);

 const deduct=isVacation?Number(days)||0:0;
 const remaining=selected?selected.vacation_balance-deduct:null;
 const overBalance=isVacation&&selected!=null&&deduct>selected.vacation_balance;

 function openForm(){
  setFormOpen(true);
  document.getElementById("ausencias-form")?.scrollIntoView({behavior:"smooth",block:"start"});
 }

 function clearForm(){
  setEmployeeId("");
  setKind("vacation");
  setFromDate("");
  setToDate("");
  setDays("0");
  setNote("");
 }

 return (
  <div className="abs-board">
   <section className="abs-toolbar">
    <div className="abs-stats">
     <span>Total: <strong>{stats.total}</strong></span>
     <span>Pendientes: <strong className="is-pending">{stats.pending}</strong></span>
     <span>Aprobadas: <strong className="is-ok">{stats.approved}</strong></span>
     <span>Días vacaciones: <strong>{formatDays(stats.vacationDays)}</strong></span>
    </div>
    <div className="abs-filters" role="tablist" aria-label="Filtrar historial">
     {FILTERS.map(tab=>(
      <button
       key={tab.id}
       type="button"
       role="tab"
       aria-selected={filter===tab.id}
       className={`abs-filter${filter===tab.id?" is-on":""}`}
       onClick={()=>setFilter(tab.id)}
      >
       {tab.label}
      </button>
     ))}
    </div>
   </section>

   <section className="abs-panel" id="ausencias-form">
    <button type="button" className="abs-panel-toggle" onClick={()=>setFormOpen(v=>!v)}>
     <span className="abs-panel-icon"><Plus size={16} aria-hidden="true"/></span>
     <span>
      <strong>Registrar ausencia</strong>
      <small>Los días laborables se calculan automáticamente al definir el rango de fechas.</small>
     </span>
     {formOpen?<ChevronUp size={16} aria-hidden="true"/>:<ChevronDown size={16} aria-hidden="true"/>}
    </button>
    {formOpen?(
     <form action={action} className="abs-form">
      {state.error?<p className="alert error" role="alert">{state.error}</p>:null}
      {state.success?<p className="alert success" role="status">{state.success}</p>:null}
      <div className="abs-form-grid">
       <label>
        <span className="abs-label-row">
         Empleado
         {selected?<em className="abs-balance">Saldo disponible: {formatDays(selected.vacation_balance)} días</em>:null}
        </span>
        <select name="employee_id" required value={employeeId} onChange={e=>setEmployeeId(e.target.value)}>
         <option value="" disabled>Selecciona un empleado</option>
         {employees.map(e=><option key={e.id} value={e.id}>{e.code} · {e.full_name}</option>)}
        </select>
       </label>
       <label>Tipo
        <select name="kind" value={kind} onChange={e=>setKind(e.target.value as AbsenceRecord["kind"])}>
         <option value="vacation">Vacaciones</option>
         <option value="sick">Incapacidad</option>
         <option value="permission">Permiso</option>
        </select>
       </label>
       <label>Desde
        <input name="starts_on" type="date" required value={fromDate} onChange={e=>setFromDate(e.target.value)}/>
       </label>
       <label>Hasta
        <input name="ends_on" type="date" required min={fromDate||undefined} value={toDate} onChange={e=>setToDate(e.target.value)}/>
       </label>
       <label>
        <span className="abs-label-row">
         Días laborables a descontar (solo vacaciones)
         {isVacation&&fromDate&&toDate?<em>Cálculo automático</em>:null}
        </span>
        <input
         name="vacation_days"
         type="number"
         min="0"
         max="365"
         step="0.01"
         required
         disabled={!isVacation}
         value={isVacation?days:"0"}
         onChange={e=>setDays(e.target.value)}
         onWheel={e=>e.currentTarget.blur()}
        />
        {!isVacation?<input type="hidden" name="vacation_days" value="0"/>:null}
       </label>
       <label>Referencia / observaciones
        <input name="note" maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="Referencia del documento; evita incluir diagnósticos"/>
       </label>
      </div>
      <div className="abs-form-foot">
       <p className={`abs-impact${overBalance?" is-warn":""}`}>
        {!selected||!fromDate||!toDate
         ?"Elegí empleado y fechas para ver el impacto."
         :isVacation
          ?overBalance
           ?`Esta solicitud descuenta ${formatDays(deduct)} días y supera el saldo de ${formatDays(selected.vacation_balance)}.`
           :`Se descontarán ${formatDays(deduct)} días. Saldo restante: ${formatDays(remaining??0)}.`
          :`${autoDays} día${autoDays===1?"":"s"} laborable${autoDays===1?"":"s"} en el rango. Esta novedad no descuenta vacaciones.`}
       </p>
       <div className="abs-form-actions">
        <button type="button" className="secondary" onClick={clearForm}><X size={14} aria-hidden="true"/>Cancelar / Limpiar</button>
        <button type="submit" disabled={pending}>
         <Check size={14} aria-hidden="true"/>{pending?"Registrando…":"Registrar ausencia"}
        </button>
       </div>
      </div>
     </form>
    ):null}
   </section>

   <section className="abs-panel">
    <div className="abs-history-head">
     <div>
      <h2>Historial de ausencias</h2>
      <p>Últimas 100 novedades registradas · Mostrando {filtered.length}</p>
     </div>
    </div>
    {!filtered.length?(
     <div className="abs-empty">
      <span className="abs-empty-icon"><ClipboardList size={20} aria-hidden="true"/></span>
      <h3>{records.length?"No hay registros en este filtro.":"Todavía no hay registros."}</h3>
      <p>{records.length?"Cambiá el filtro para ver otras categorías.":"Usá el formulario superior para registrar una nueva ausencia."}</p>
      {!records.length?(
       <button type="button" className="secondary" onClick={openForm}>
        <Plus size={14} aria-hidden="true"/>Registrar ausencia
       </button>
      ):null}
     </div>
    ):(
     <div className="abs-table-wrap">
      <table className="abs-table">
       <thead>
        <tr>
         <th>Empleado</th>
         <th>Tipo</th>
         <th>Rango de fechas</th>
         <th>Días</th>
         <th>Estado</th>
         <th>Referencia</th>
         <th>Acciones</th>
        </tr>
       </thead>
       <tbody>
        {filtered.map(rec=>(
         <tr key={rec.id}>
          <td>
           <strong>{rec.employee_name}</strong>
           <small>{rec.department}</small>
          </td>
          <td><span className={`abs-kind is-${rec.kind}`}>{labels[rec.kind]}</span></td>
          <td className="abs-num">
           {formatDateShort(rec.starts_on)}
           {rec.starts_on!==rec.ends_on?<> <span>→</span> {formatDateShort(rec.ends_on)}</>:null}
          </td>
          <td className="abs-num abs-days">{rec.kind==="vacation"?formatDays(Number(rec.vacation_days)):formatDays(calcBusinessDays(rec.starts_on,rec.ends_on,holidaySet))}</td>
          <td>
           {rec.status==="approved"?(
            <span className="abs-status is-ok"><CheckCircle2 size={14} aria-hidden="true"/>Aprobada</span>
           ):rec.status==="rejected"?(
            <span className="abs-status is-no"><X size={14} aria-hidden="true"/>Rechazada</span>
           ):(
            <span className="abs-status is-pending"><Clock size={14} aria-hidden="true"/>Pendiente</span>
           )}
          </td>
          <td className="abs-note">{rec.note||"—"}</td>
          <td>{rec.status==="pending"?<ReviewActions id={rec.id}/>:<span className="muted small">—</span>}</td>
         </tr>
        ))}
       </tbody>
      </table>
     </div>
    )}
   </section>
  </div>
 );
}
