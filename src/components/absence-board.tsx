"use client";
import {useActionState,useMemo,useState} from "react";
import Link from "next/link";
import {
 Check,CheckCircle2,ChevronDown,ChevronUp,ClipboardList,Clock,Plus,Undo2,X,
} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {cancelUnjustifiedAbsence,cancelVacationAbsence,createAbsence,reviewAbsence} from "@/app/admin/actions";
import {labels,money} from "@/lib/format";
import {formatVacationDays} from "@/lib/vacations";
import {absenceDaysLabel,absenceDeductionCents,fortnightAdvanceCents,fortnightEndOf} from "@/lib/payroll";

type Action=(state:ActionState,form:FormData)=>Promise<ActionState>;
export type AbsenceActions={create:Action;review:Action;cancel:Action;cancelVacation?:Action};
const defaultActions:AbsenceActions={create:createAbsence,review:reviewAbsence,cancel:cancelUnjustifiedAbsence,cancelVacation:cancelVacationAbsence};

export type AbsenceEmployee={
 id:string;
 code:string;
 full_name:string;
 department:string;
 vacation_balance:number;
 monthly_salary_cents:number;
 pay_by_hours:boolean;
};

export type AbsenceRecord={
 id:string;
 employee_id:string;
 employee_name:string;
 department:string;
 kind:"vacation"|"sick"|"permission"|"unjustified";
 starts_on:string;
 ends_on:string;
 vacation_days:number;
 unpaid_days:number;
 note:string;
 status:"pending"|"approved"|"rejected"|"cancelled";
};

const FILTERS=[
 {id:"all",label:"Todas"},
 {id:"vacation",label:"Vacaciones"},
 {id:"sick",label:"Incapacidad"},
 {id:"permission",label:"Permiso"},
 {id:"unjustified",label:"Injustificada"},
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

/** Incluye fines de semana: el personal trabaja en turnos rotativos. */
function calcCalendarDays(startStr:string,endStr:string){
 if(!startStr||!endStr||endStr<startStr)return 0;
 return Math.round((Date.parse(endStr)-Date.parse(startStr))/86400000)+1;
}

function CancelAction({id,cancel,confirmLabel,askLabel}:{id:string;cancel:Action;confirmLabel:string;askLabel:string}){
 const [state,action,pending]=useActionState(cancel,{} as ActionState);
 const [confirming,setConfirming]=useState(false);
 return (
  <form action={action} className="abs-row-actions">
   <input type="hidden" name="id" value={id}/>
   {confirming?(
    <>
     <span className="abs-row-confirm">
      <span>{confirmLabel}</span>
      <button key="yes" type="submit" className="abs-icon-btn abs-reject" disabled={pending} title="Confirmar anulación" aria-label="Confirmar anulación"><Check size={15}/></button>
      <button key="no" type="button" className="abs-icon-btn" disabled={pending} title="Conservar" aria-label="Conservar ausencia" onClick={()=>setConfirming(false)}><X size={15}/></button>
     </span>
    </>
   ):(
    <button key="ask" type="button" className="abs-icon-btn abs-reject" title={askLabel} aria-label={askLabel} onClick={()=>setConfirming(true)}><Undo2 size={15}/></button>
   )}
   {confirming&&state.error?<p className="alert error" role="alert">{state.error}</p>:null}
  </form>
 );
}

function ReviewActions({id,review}:{id:string;review:Action}){
 const [state,action,pending]=useActionState(review,{} as ActionState);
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
 actions=defaultActions,
}:{
 employees:AbsenceEmployee[];
 records:AbsenceRecord[];
 holidays:string[];
 actions?:AbsenceActions;
}){
 const holidaySet=useMemo(()=>new Set(holidays),[holidays]);
 const [filter,setFilter]=useState<FilterId>("all");
 const [formOpen,setFormOpen]=useState(true);
 const [employeeId,setEmployeeId]=useState("");
 const [kind,setKind]=useState<AbsenceRecord["kind"]>("vacation");
 const [incapacity,setIncapacity]=useState<""|"CCSS"|"INS">("");
 const [fromDate,setFromDate]=useState("");
 const [toDate,setToDate]=useState("");
 // null = usar el cálculo automático; se descarta al cambiar fechas o tipo.
 const [editedDays,setDays]=useState<string|null>(null);
 const [note,setNote]=useState("");
 const [state,action,pending]=useActionState(async(prev:ActionState,form:FormData)=>{
  const result=await actions.create(prev,form);
  if(result.success)clearForm();
  return result;
 },{} as ActionState);

 const selected=employees.find(e=>e.id===employeeId)??null;
 const isVacation=kind==="vacation";
 const isUnjustified=kind==="unjustified";
 const autoDays=calcBusinessDays(fromDate,toDate,holidaySet);
 const spanDays=calcCalendarDays(fromDate,toDate);
 const days=editedDays??String(isUnjustified?spanDays:autoDays);
 const periodEnd=isUnjustified&&fromDate?fortnightEndOf(fromDate):"";
 const crossesPeriod=Boolean(periodEnd&&toDate>periodEnd);
 const unpaidDays=isUnjustified?Number(days)||0:0;
 const advance=selected?fortnightAdvanceCents(selected.monthly_salary_cents):0;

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
  setIncapacity("");
  setFromDate("");
  setToDate("");
  setDays(null);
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
     {FILTERS.filter(tab=>tab.id!=="sick"||records.some(r=>r.kind==="sick")).map(tab=>(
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
     // Los campos son controlados; el reset automático de React desincroniza los selects si hay error.
     <form action={action} className="abs-form" onReset={e=>e.preventDefault()}>
      {state.error?<p className="alert error" role="alert">{state.error}</p>:null}
      {state.success?<p className="alert success" role="status">{state.success}</p>:null}
      <div className="abs-form-grid">
       <label>
        <span className="abs-label-row">
         Empleado
         {selected?<em className="abs-balance">Saldo disponible: {formatVacationDays(selected.vacation_balance)} días</em>:null}
        </span>
        <select name="employee_id" required value={employeeId} onChange={e=>setEmployeeId(e.target.value)}>
         <option value="" disabled>Selecciona un empleado</option>
         {employees.map(e=><option key={e.id} value={e.id}>{e.code} · {e.full_name}</option>)}
        </select>
       </label>
       <label>Tipo
        <select name="kind" value={incapacity||kind} onChange={e=>{
         const picked=e.target.value;
         if(picked==="CCSS"||picked==="INS"){setIncapacity(picked);setKind("permission");return;}
         setIncapacity("");
         const next=picked as AbsenceRecord["kind"];
         setKind(next);
         setDays(null);
         if(next==="unjustified"&&fromDate&&!toDate)setToDate(fromDate);
        }}>
         <option value="vacation">Vacaciones</option>
         <option value="CCSS">Incapacidad CCSS</option>
         <option value="INS">Incapacidad INS</option>
         <option value="permission">Permiso</option>
         <option value="unjustified">Ausencia injustificada</option>
        </select>
       </label>
       <label>Desde
        <input name="starts_on" type="date" required value={fromDate} onChange={e=>{
         const next=e.target.value;
         setFromDate(next);
         setDays(null);
         if(isUnjustified&&next&&(!toDate||toDate<next||toDate===fromDate))setToDate(next);
        }}/>
       </label>
       <label>Hasta
        <input name="ends_on" type="date" required min={fromDate||undefined} max={periodEnd||undefined} value={toDate} onChange={e=>{setToDate(e.target.value);setDays(null);}}/>
       </label>
       {incapacity?null:<>
       <label>
        <span className="abs-label-row">
         {isUnjustified?"Días a rebajar del salario":"Días laborables a descontar (solo vacaciones)"}
         {isVacation&&fromDate&&toDate?<em>Cálculo automático</em>:null}
         {isUnjustified&&spanDays>0?<em>Máximo {spanDays}</em>:null}
        </span>
        <input
         name={isUnjustified?"unpaid_days":"vacation_days"}
         type="number"
         min={isUnjustified?"0.01":"0"}
         max={isUnjustified?spanDays||31:365}
         step="0.01"
         required
         disabled={!isVacation&&!isUnjustified}
         value={isVacation||isUnjustified?days:"0"}
         onChange={e=>setDays(e.target.value)}
         onWheel={e=>e.currentTarget.blur()}
        />
        {!isVacation?<input type="hidden" name="vacation_days" value="0"/>:null}
       </label>
       <label>Referencia / observaciones
        <input name="note" maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="Referencia del documento; evita incluir diagnósticos"/>
       </label>
       </>}
      </div>
      {incapacity?(
      <div className="abs-form-foot">
       <p className="abs-impact">Las incapacidades {incapacity} se registran en su propio módulo, con número de boleta y cálculo del subsidio.</p>
       <div className="abs-form-actions">
        <button type="button" className="secondary" onClick={clearForm}><X size={14} aria-hidden="true"/>Cancelar / Limpiar</button>
        <Link className="button" href={`/admin/incapacidades?${new URLSearchParams({tipo:incapacity,empleado:employeeId,desde:fromDate,hasta:toDate})}`}>Continuar en Incapacidades</Link>
       </div>
      </div>
      ):(
      <div className="abs-form-foot">
       <p className={`abs-impact${overBalance||crossesPeriod?" is-warn":""}`}>
        {crossesPeriod
         ?`El rango cruza dos quincenas. Esta termina el ${formatDateShort(periodEnd)}; registrá el resto por separado.`
         :!selected||!fromDate||!toDate
         ?"Elegí empleado y fechas para ver el impacto."
         :isUnjustified
          ?selected.pay_by_hours
           ?"Empleado por horas: queda en el historial sin rebajo adicional, porque solo se le pagan las horas marcadas."
           :`Al aprobarla se rebajarán ${money(absenceDeductionCents(advance,unpaidDays))} de la quincena por ${absenceDaysLabel(unpaidDays)}.${unpaidDays!==1?` Valor aproximado del día: ${money(absenceDeductionCents(advance,1))}.`:""}`
         :isVacation
          ?overBalance
           ?`Esta solicitud descuenta ${formatDays(deduct)} días y supera el saldo de ${formatVacationDays(selected.vacation_balance)}.`
           :`Se descontarán ${formatDays(deduct)} días. Saldo restante: ${formatVacationDays(remaining??0)}.`
          :`${autoDays} día${autoDays===1?"":"s"} laborable${autoDays===1?"":"s"} en el rango. Esta novedad no descuenta vacaciones.`}
       </p>
       <div className="abs-form-actions">
        <button type="button" className="secondary" onClick={clearForm}><X size={14} aria-hidden="true"/>Cancelar / Limpiar</button>
        <button type="submit" disabled={pending}>
         <Check size={14} aria-hidden="true"/>{pending?"Registrando…":"Registrar ausencia"}
        </button>
       </div>
      </div>
      )}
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
          <td className="abs-num abs-days">{rec.kind==="vacation"?formatDays(Number(rec.vacation_days)):rec.kind==="unjustified"?formatDays(Number(rec.unpaid_days)):formatDays(calcBusinessDays(rec.starts_on,rec.ends_on,holidaySet))}</td>
          <td>
           {rec.status==="approved"?(
            <span className="abs-status is-ok"><CheckCircle2 size={14} aria-hidden="true"/>Aprobada</span>
           ):rec.status==="rejected"?(
            <span className="abs-status is-no"><X size={14} aria-hidden="true"/>Rechazada</span>
           ):rec.status==="cancelled"?(
            <span className="abs-status is-no"><Undo2 size={14} aria-hidden="true"/>Anulada</span>
           ):(
            <span className="abs-status is-pending"><Clock size={14} aria-hidden="true"/>Pendiente</span>
           )}
          </td>
          <td className="abs-note">{rec.note||"—"}</td>
          <td>{rec.status==="pending"?<ReviewActions id={rec.id} review={actions.review}/>:rec.kind==="unjustified"&&rec.status==="approved"?<CancelAction id={rec.id} cancel={actions.cancel} confirmLabel="¿Anular rebajo?" askLabel="Anular ausencia y rebajo"/>:rec.kind==="vacation"&&rec.status==="approved"&&actions.cancelVacation?<CancelAction id={rec.id} cancel={actions.cancelVacation} confirmLabel="¿Restaurar saldo?" askLabel="Anular vacaciones y restaurar saldo"/>:<span className="muted small">—</span>}</td>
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
