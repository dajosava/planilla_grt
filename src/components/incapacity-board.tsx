"use client";
import {Fragment,useActionState,useEffect,useState} from "react";
import {Calculator,Check,CheckCircle2,ChevronDown,ChevronUp,Clock,Download,Eye,Paperclip,Plus,Stethoscope,Undo2,X} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {approveIncapacity,cancelIncapacity,createIncapacity,uploadIncapacityDocument} from "@/app/admin/incapacidades/actions";
import {IncapacityPunchAlert} from "@/components/incapacity-alerts";
import {COMPANIES} from "@/lib/companies";
import {money} from "@/lib/format";
import {absenceDaysLabel} from "@/lib/payroll";
import {
 CONTINUITY_WINDOW_DAYS,DOCUMENT_MIMES,INS_FIRST_STAGE_DAYS,MAX_DOCUMENT_BYTES,MAX_INCAPACITY_DAYS,
 calcIncapacity,calcSpan,calendarDays,extensionCandidates,incapacityDailyCents,monthlyIncapacityReport,
 recentIncapacity,shortDate,splitByFortnight,
 type IncapacityCalc,type IncapacityPunch,type IncapacityRecord,type IncapacityType,
} from "@/lib/incapacities";
import "./incapacity-board.css";

type Action=(state:ActionState,form:FormData)=>Promise<ActionState>;
export type IncapacityActions={create:Action;approve:Action;cancel:Action;upload:Action};
const defaultActions:IncapacityActions={create:createIncapacity,approve:approveIncapacity,cancel:cancelIncapacity,upload:uploadIncapacityDocument};

export type IncapacityEmployee={id:string;code:string;full_name:string;department:string;monthly_salary_cents:number;pay_by_hours:boolean};
export type ClosedPeriod={company:string;start:string;end:string};
export type IncapacityPrefill={type?:IncapacityType;employee?:string;from?:string;to?:string};

const toCents=(v:string)=>{const n=Number(v);return Number.isFinite(n)&&n>0?Math.round(n*100):0;};
const range=(a:string,b:string)=>a===b?shortDate(a):`${shortDate(a)} → ${shortDate(b)}`;
const RULES:Record<IncapacityType,string>={
 CCSS:"Enfermedad o accidente no laboral. Días 1 a 3: la empresa paga 50%. Desde el día 4: la CCSS paga cerca del 60%.",
 INS:"Accidente laboral o enfermedad profesional. El INS paga desde el primer día y la empresa no paga subsidio.",
};

function Breakdown({type,calc,monthly}:{type:IncapacityType;calc:IncapacityCalc;monthly:number}){
 return (
  <div className="inc-breakdown">
   <dl className="inc-kpis">
    <div><dt>Salario diario (÷ 30)</dt><dd>{money(incapacityDailyCents(monthly))}</dd></div>
    <div><dt>Salario de {absenceDaysLabel(calc.days)}</dt><dd>{money(calc.salaryCents)}</dd></div>
    <div className="is-main"><dt>Subsidio patronal{calc.employerDays?` (${absenceDaysLabel(calc.employerDays)})`:""}</dt><dd>{money(calc.employerCents)}</dd></div>
    <div><dt>Subsidio {type} estimado</dt><dd>{money(calc.externalCents)}</dd></div>
    <div><dt>Monto no cubierto</dt><dd>{calc.unestimatedDays?"—":money(calc.uncoveredCents)}</dd></div>
   </dl>
   {calc.unestimatedDays>0?(
    <p className="inc-hint is-warn">{absenceDaysLabel(calc.unestimatedDays)} desde el día 46 sin estimar. Indicá el salario mínimo diario para calcular el 100% del mínimo más el 67% del excedente.</p>
   ):null}
  </div>
 );
}

function SplitTable({record}:{record:Parameters<typeof splitByFortnight>[0]&{pay_by_hours:boolean}}){
 const parts=splitByFortnight(record);
 if(!parts.length)return null;
 return (
  <div className="abs-table-wrap">
   <table className="abs-table inc-split">
    <thead><tr><th>Quincena</th><th>Días</th><th>Rebajo de salario</th><th>Subsidio patronal</th><th>{record.incapacity_type} (externo)</th></tr></thead>
    <tbody>
     {parts.map(p=>(
      <tr key={p.periodEnd} className="abs-num">
       <td>{range(p.periodStart,p.periodEnd)}</td>
       <td>{p.days}</td>
       <td>{money(record.pay_by_hours?0:p.deductionCents)}</td>
       <td>{money(p.employerCents)}</td>
       <td>{money(p.externalCents)}</td>
      </tr>
     ))}
    </tbody>
   </table>
  </div>
 );
}

function FileInput({required=false}:{required?:boolean}){
 const [fileName,setFileName]=useState("");
 return <span className="inc-file">
  <label className="inc-file-pick">
   <Paperclip size={14} aria-hidden="true"/>
   <span>Elegir archivo</span>
   <input type="file" name="document" required={required} accept={DOCUMENT_MIMES.join(",")} onChange={e=>{
    const file=e.target.files?.[0];
    const big=(file?.size??0)>MAX_DOCUMENT_BYTES;
    e.target.setCustomValidity(big?"El comprobante supera 4 MB.":"");
    if(big)e.target.reportValidity();
    setFileName(file?.name??"");
   }}/>
  </label>
  <span className="inc-file-name">{fileName||"Ningún archivo seleccionado"}</span>
 </span>;
}

const blank={employee:"",type:"CCSS" as IncapacityType,cert:"",from:"",to:"",continuity:"",parent:"",prior:"",ref:"",min:"",note:"",skip:false};

function IncapacityForm({employees,records,closed,prefill,create}:{employees:IncapacityEmployee[];records:IncapacityRecord[];closed:ClosedPeriod[];prefill:IncapacityPrefill;create:Action}){
 const [open,setOpen]=useState(true);
 const [v,setV]=useState(()=>({...blank,type:prefill.type??"CCSS",employee:employees.some(e=>e.id===prefill.employee)?prefill.employee!:"",from:prefill.from??"",to:prefill.to??""}));
 const [formKey,setFormKey]=useState(0);
 const set=(patch:Partial<typeof blank>)=>setV(s=>({...s,...patch}));
 const reset=()=>{setV(blank);setFormKey(k=>k+1);};
 const [state,action,pending]=useActionState(async(prev:ActionState,f:FormData)=>{
  const res=await create(prev,f);
  if(res.success)reset();
  return res;
 },{} as ActionState);

 const emp=employees.find(e=>e.id===v.employee);
 const days=calendarDays(v.from,v.to);
 const valid=days>0&&days<=MAX_INCAPACITY_DAYS;
 const recent=recentIncapacity(records,v.employee,v.type,v.from);
 const candidates=extensionCandidates(records,v.employee,v.type,v.from);
 const overlap=valid?records.find(r=>r.employee_id===v.employee&&r.status!=="cancelled"&&r.start_date<=v.to&&r.end_date>=v.from):undefined;
 const closedHit=valid?closed.find(c=>c.company===emp?.department&&c.start<=v.to&&c.end>=v.from):undefined;
 const isExt=v.continuity==="extension";
 const parentId=v.parent==="manual"||candidates.some(c=>c.id===v.parent)?v.parent:(candidates[0]?.id??"manual");
 const parent=candidates.find(c=>c.id===parentId);
 const prior=!isExt?0:parent?parent.prior_days+parent.total_days:Math.max(0,Math.floor(Number(v.prior)||0));
 const monthly=!emp?0:emp.pay_by_hours?toCents(v.ref)*30:emp.monthly_salary_cents;
 const needsMin=v.type==="INS"&&prior+days>INS_FIRST_STAGE_DAYS;
 const span={incapacity_type:v.type,start_date:v.from,end_date:v.to,prior_days:prior,monthly_base_cents:monthly,ins_minimum_daily_cents:needsMin?toCents(v.min)||null:null,pay_by_hours:!!emp?.pay_by_hours};
 const blocked=!!overlap||days>MAX_INCAPACITY_DAYS;

 return (
  <section className="abs-panel">
   <button type="button" className="abs-panel-toggle" aria-expanded={open} onClick={()=>setOpen(o=>!o)}>
    <span className="abs-panel-icon"><Plus size={16} aria-hidden="true"/></span>
    <span><strong>Registrar incapacidad</strong><small>Se cuentan todos los días de la boleta, incluidos descansos y feriados.</small></span>
    {open?<ChevronUp size={16} aria-hidden="true"/>:<ChevronDown size={16} aria-hidden="true"/>}
   </button>
   {open?(
    <form action={action} className="abs-form" onReset={e=>e.preventDefault()}>
     {state.error?<p className="alert error" role="alert">{state.error}</p>:null}
     {state.success?<p className="alert success" role="status">{state.success}</p>:null}
     <div className="abs-form-grid" key={formKey}>
      <label>Empleado
       <select name="employee_id" required value={v.employee} onChange={e=>set({employee:e.target.value,continuity:"",parent:"",ref:"",skip:false})}>
        <option value="" disabled>Seleccioná un empleado</option>
        {employees.map(e=><option key={e.id} value={e.id}>{e.code} · {e.full_name}</option>)}
       </select>
      </label>
      <label>Tipo de incapacidad
       <select name="incapacity_type" value={v.type} onChange={e=>set({type:e.target.value as IncapacityType,continuity:"",parent:""})}>
        <option value="CCSS">Incapacidad CCSS</option>
        <option value="INS">Incapacidad INS</option>
       </select>
      </label>
      <p className="inc-hint inc-wide">{RULES[v.type]} No usés este módulo para licencias de maternidad.</p>
      <label>Fecha inicial
       <input type="date" name="start_date" required value={v.from} onChange={e=>{
        const from=e.target.value;
        set({from,to:!v.to||v.to<from||v.to===v.from?from:v.to,skip:false});
       }}/>
      </label>
      <label>
       <span className="abs-label-row">Fecha final{days?<em>{absenceDaysLabel(days)}</em>:null}</span>
       <input type="date" name="end_date" required min={v.from||undefined} value={v.to} onChange={e=>set({to:e.target.value,skip:false})}/>
      </label>
      <label>Número de boleta
       <input name="certificate_number" required maxLength={60} value={v.cert} onChange={e=>set({cert:e.target.value})}/>
      </label>
      <label>Continuidad
       <select name="continuity" required={!!recent} value={v.continuity} onChange={e=>set({continuity:e.target.value})}>
        <option value="" disabled={!!recent}>{recent?"Indicá si es nueva o prórroga":"Incapacidad nueva"}</option>
        {recent||v.continuity==="new"?<option value="new">Incapacidad nueva (otro caso)</option>:null}
        <option value="extension">Prórroga de una incapacidad anterior</option>
       </select>
      </label>
      {recent&&!v.continuity?(
       <p className="inc-hint is-warn inc-wide">Este empleado tuvo la boleta {recent.certificate_number} hasta el {shortDate(recent.end_date)}, dentro de los últimos {CONTINUITY_WINDOW_DAYS} días. Confirmá si corresponde continuar el conteo de días.</p>
      ):null}
      {isExt?(
       <label>Boleta anterior
        <select value={parentId} onChange={e=>set({parent:e.target.value})}>
         {candidates.map(c=><option key={c.id} value={c.id}>{c.certificate_number} · {range(c.start_date,c.end_date)}</option>)}
         <option value="manual">No está registrada en el sistema</option>
        </select>
        <input type="hidden" name="parent_id" value={parent?.id??""}/>
       </label>
      ):null}
      {isExt&&parent?<p className="inc-hint inc-align">El conteo continúa desde el día {prior+1}.</p>:null}
      {isExt&&!parent?(
       <label>Días previos del mismo caso
        <input type="number" name="prior_days" required min={1} max={3650} step={1} value={v.prior} onChange={e=>set({prior:e.target.value})}/>
       </label>
      ):null}
      {emp?.pay_by_hours?(
       <label>
        <span className="abs-label-row">Salario diario de referencia (₡)<em>Opcional</em></span>
        <input type="number" name="daily_reference" min={0} max={1000000} step="0.01" value={v.ref} onChange={e=>set({ref:e.target.value})}/>
        <small className="inc-hint">Empleado por horas. Sin este monto no se calcula subsidio.</small>
       </label>
      ):null}
      {needsMin?(
       <label>
        <span className="abs-label-row">Salario mínimo diario (₡)<em>Opcional</em></span>
        <input type="number" name="ins_minimum" min={0} max={1000000} step="0.01" value={v.min} onChange={e=>set({min:e.target.value})}/>
       </label>
      ):null}
      <div className="inc-file-field">
       <span className="abs-label-row">Comprobante<em>Opcional · máx. 4 MB</em></span>
       <FileInput/>
      </div>
      <label>Observaciones
       <input name="note" maxLength={1000} value={v.note} onChange={e=>set({note:e.target.value})} placeholder="Evitá incluir diagnósticos"/>
      </label>
      {closedHit?(
       <label className="inc-check inc-wide">
        <input type="checkbox" name="skip_closed" required checked={v.skip} onChange={e=>set({skip:e.target.checked})}/>
        <span>La quincena {range(closedHit.start,closedHit.end)} ya está cerrada. Registrar de todos modos: esos días no se ajustan en planilla, pero cuentan para la continuidad.</span>
       </label>
      ):null}
     </div>
     {emp&&valid&&monthly>0?(
      <div className="inc-preview">
       <Breakdown type={v.type} calc={calcSpan(span)} monthly={monthly}/>
       <SplitTable record={span}/>
      </div>
     ):null}
     <div className="abs-form-foot">
      <p className={`abs-impact${blocked?" is-warn":""}`}>
       {overlap?`Se superpone con la boleta ${overlap.certificate_number} (${range(overlap.start_date,overlap.end_date)}).`
        :days>MAX_INCAPACITY_DAYS?`Una boleta no puede superar ${MAX_INCAPACITY_DAYS} días.`
        :emp&&valid?"El rebajo y el subsidio patronal se aplican al aprobarla. El subsidio no paga CCSS ni cuenta para aguinaldo."
        :"Elegí empleado y fechas para ver el cálculo."}
      </p>
      <div className="abs-form-actions">
       <button type="button" className="secondary" onClick={reset}><X size={14} aria-hidden="true"/>Limpiar</button>
       <button type="submit" disabled={pending||blocked}><Check size={14} aria-hidden="true"/>{pending?"Registrando…":"Registrar"}</button>
      </div>
     </div>
    </form>
   ):null}
  </section>
 );
}

function Detail({record:r,parent,actions,onClose}:{record:IncapacityRecord;parent?:IncapacityRecord;actions:IncapacityActions;onClose:()=>void}){
 const [confirm,setConfirm]=useState(false);
 const [state,act,pending]=useActionState(async(prev:ActionState,f:FormData)=>{
  const res=await (f.get("op")==="approve"?actions.approve:actions.cancel)(prev,f);
  setConfirm(false);
  return res;
 },{} as ActionState);
 const [up,upload,uploading]=useActionState(actions.upload,{} as ActionState);
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose();};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[onClose]);
 return (
  <div className="modal-backdrop" onClick={onClose}>
   <div className="modal modal-lg inc-detail" role="dialog" aria-modal="true" aria-labelledby="inc-detail-title" onClick={e=>e.stopPropagation()}>
    <div className="modal-head">
     <div className="modal-head-copy">
      <p className="eyebrow">Incapacidad {r.incapacity_type} · Boleta {r.certificate_number}</p>
      <h2 id="inc-detail-title">{r.employee_name}</h2>
      <p className="muted small">{range(r.start_date,r.end_date)} · {absenceDaysLabel(r.total_days)}{r.prior_days?` · Prórroga${parent?` de ${parent.certificate_number}`:""}, desde el día ${r.prior_days+1}`:""}</p>
     </div>
     <button type="button" className="btn-icon secondary" aria-label="Cerrar" onClick={onClose} autoFocus><X size={18}/></button>
    </div>
    {r.note?<p className="muted small">{r.note}</p>:null}
    {r.skip_closed_periods?<p className="inc-hint is-warn">Se registró sin ajustar los días que ya estaban en una quincena cerrada.</p>:null}
    {r.monthly_base_cents>0?(
     <div className="inc-preview"><Breakdown type={r.incapacity_type} calc={calcSpan(r)} monthly={r.monthly_base_cents}/><SplitTable record={r}/></div>
    ):<p className="inc-hint">Sin salario de referencia: esta incapacidad no genera montos.</p>}
    <div className="inc-doc">
     {r.document_url?<a className="button secondary" href={r.document_url}><Download size={14} aria-hidden="true"/>Descargar comprobante</a>:<span className="muted small">Sin comprobante adjunto.</span>}
     {r.status!=="cancelled"?(
      <form action={upload} aria-label="Adjuntar comprobante">
       <input type="hidden" name="id" value={r.id}/>
       <FileInput required/>
       <button type="submit" className="secondary" disabled={uploading}><Paperclip size={14} aria-hidden="true"/>{uploading?"Subiendo…":r.document_url?"Reemplazar":"Adjuntar"}</button>
      </form>
     ):null}
    </div>
    {up.error?<p className="alert error" role="alert">{up.error}</p>:null}
    {up.success?<p className="alert success" role="status">{up.success}</p>:null}
    {state.error?<p className="alert error" role="alert">{state.error}</p>:null}
    {state.success?<p className="alert success" role="status">{state.success}</p>:null}
    {r.status!=="cancelled"?(
     <form action={act} className="inc-detail-actions">
      <input type="hidden" name="id" value={r.id}/>
      {confirm?(
       <Fragment key="confirm">
        <span>{r.status==="approved"?"¿Anular y revertir los montos en planilla?":"¿Anular esta incapacidad?"}</span>
        <button type="button" className="secondary" disabled={pending} onClick={()=>setConfirm(false)}>Conservar</button>
        <button type="submit" name="op" value="cancel" className="danger" disabled={pending}>Sí, anular</button>
       </Fragment>
      ):(
       <Fragment key="main">
        <button type="button" className="secondary" disabled={pending} onClick={()=>setConfirm(true)}><Undo2 size={14} aria-hidden="true"/>Anular</button>
        {r.status==="pending"?<button type="submit" name="op" value="approve" disabled={pending}><Check size={14} aria-hidden="true"/>{pending?"Aprobando…":"Aprobar y aplicar"}</button>:null}
       </Fragment>
      )}
     </form>
    ):null}
   </div>
  </div>
 );
}

function MonthlyReport({records,today}:{records:IncapacityRecord[];today:string}){
 const [month,setMonth]=useState(today.slice(0,7));
 const [company,setCompany]=useState("");
 const ok=/^\d{4}-\d{2}$/.test(month);
 const rows=ok?monthlyIncapacityReport(records,month,company||undefined):[];
 const sum=(t:IncapacityType)=>rows.filter(r=>r.record.incapacity_type===t).reduce((s,r)=>s+r.days,0);
 return (
  <section className="abs-panel">
   <div className="abs-history-head inc-head">
    <div><h2>Reporte mensual</h2><p>Incapacidades aprobadas por mes calendario · CCSS: {absenceDaysLabel(sum("CCSS"))} · INS: {absenceDaysLabel(sum("INS"))}</p></div>
    <div className="inc-tools">
     <input type="month" aria-label="Mes del reporte" value={month} onChange={e=>setMonth(e.target.value)}/>
     <select aria-label="Sociedad del reporte" value={company} onChange={e=>setCompany(e.target.value)}>
      <option value="">Todas las sociedades</option>
      {COMPANIES.map(c=><option key={c}>{c}</option>)}
     </select>
     {rows.length?<a className="button secondary" href={`/api/reportes/incapacidades?${new URLSearchParams({mes:month,empresa:company})}`}><Download size={14} aria-hidden="true"/>CSV</a>:null}
    </div>
   </div>
   {rows.length?(
    <div className="abs-table-wrap">
     <table className="abs-table">
      <thead><tr><th>Empleado</th><th>Tipo</th><th>Días del mes</th><th>Salario de referencia</th><th>Subsidio patronal</th><th>Subsidio externo</th></tr></thead>
      <tbody>{rows.map(p=>(
       <tr key={p.record.id}>
        <td><strong>{p.record.employee_name}</strong><small>{p.record.department}</small></td>
        <td><span className={`abs-kind is-${p.record.incapacity_type}`}>{p.record.incapacity_type}</span><small>{p.record.certificate_number}</small></td>
        <td className="abs-num">{p.days}<small>{range(p.start,p.end)}</small></td>
        <td className="abs-num">{money(p.salaryCents)}</td>
        <td className="abs-num">{money(p.employerCents)}</td>
        <td className="abs-num">{money(p.externalCents)}</td>
       </tr>
      ))}</tbody>
     </table>
    </div>
   ):<p className="inc-none">No hay incapacidades aprobadas en este mes.</p>}
  </section>
 );
}

function Simulator(){
 const [open,setOpen]=useState(false);
 const [type,setType]=useState<IncapacityType>("CCSS");
 const [salary,setSalary]=useState("450000");
 const [days,setDays]=useState("5");
 const [min,setMin]=useState("");
 const monthly=toCents(salary);
 const n=Math.min(MAX_INCAPACITY_DAYS,Math.max(0,Math.floor(Number(days)||0)));
 const calc=calcIncapacity(type,monthly,n,1,toCents(min)||null);
 return (
  <section className="abs-panel">
   <button type="button" className="abs-panel-toggle" aria-expanded={open} onClick={()=>setOpen(o=>!o)}>
    <span className="abs-panel-icon"><Calculator size={16} aria-hidden="true"/></span>
    <span><strong>Calculadora de incapacidades</strong><small>Simulación de una incapacidad nueva. No guarda nada.</small></span>
    {open?<ChevronUp size={16} aria-hidden="true"/>:<ChevronDown size={16} aria-hidden="true"/>}
   </button>
   {open?(
    <div className="abs-form">
     <div className="abs-form-grid">
      <label>Régimen<select value={type} onChange={e=>setType(e.target.value as IncapacityType)}><option>CCSS</option><option>INS</option></select></label>
      <label>Salario mensual (₡)<input type="number" min={0} value={salary} onChange={e=>setSalary(e.target.value)}/></label>
      <label>Días de incapacidad<input type="number" min={1} max={MAX_INCAPACITY_DAYS} value={days} onChange={e=>setDays(e.target.value)}/></label>
      {type==="INS"&&n>INS_FIRST_STAGE_DAYS?<label>Mínimo diario para el INS (₡)<input type="number" min={0} value={min} onChange={e=>setMin(e.target.value)}/></label>:null}
     </div>
     <div className="inc-preview">
      <Breakdown type={type} calc={calc} monthly={monthly}/>
      <p className="inc-hint">Total de subsidios: <b>{money(calc.employerCents+calc.externalCents)}</b>. El monto real de la {type==="CCSS"?"CCSS":"aseguradora"} depende de los salarios reportados y de sus requisitos.</p>
     </div>
    </div>
   ):null}
  </section>
 );
}

const FILTERS=[["all","Todas"],["pending","Pendientes"],["CCSS","CCSS"],["INS","INS"]] as const;

export function IncapacityBoard({employees,records,punches,closed,today,prefill={},actions=defaultActions}:{
 employees:IncapacityEmployee[];records:IncapacityRecord[];punches:IncapacityPunch[];closed:ClosedPeriod[];today:string;prefill?:IncapacityPrefill;actions?:IncapacityActions;
}){
 const [filter,setFilter]=useState<(typeof FILTERS)[number][0]>("all");
 const [openId,setOpenId]=useState<string|null>(null);
 const selected=records.find(r=>r.id===openId);
 const list=records.filter(r=>filter==="all"||r.status===filter||r.incapacity_type===filter);
 const pending=records.filter(r=>r.status==="pending").length;
 const activeNow=records.filter(r=>r.status==="approved"&&r.start_date<=today&&r.end_date>=today).length;
 return (
  <div className="abs-board">
   <IncapacityPunchAlert punches={punches} showModuleLink={false}/>
   <section className="abs-toolbar">
    <div className="abs-stats">
     <span>Total: <strong>{records.length}</strong></span>
     <span>Pendientes: <strong className="is-pending">{pending}</strong></span>
     <span>Incapacitados hoy: <strong>{activeNow}</strong></span>
    </div>
    <div className="abs-filters" role="tablist" aria-label="Filtrar incapacidades">
     {FILTERS.map(([id,label])=><button key={id} type="button" role="tab" aria-selected={filter===id} className={`abs-filter${filter===id?" is-on":""}`} onClick={()=>setFilter(id)}>{label}</button>)}
    </div>
   </section>
   <IncapacityForm employees={employees} records={records} closed={closed} prefill={prefill} create={actions.create}/>
   <section className="abs-panel">
    <div className="abs-history-head"><h2>Historial de incapacidades</h2><p>Mostrando {list.length} · Abrí un registro para aprobarlo o anularlo.</p></div>
    {!list.length?(
     <div className="abs-empty">
      <span className="abs-empty-icon"><Stethoscope size={20} aria-hidden="true"/></span>
      <h3>{records.length?"No hay registros en este filtro.":"Todavía no hay incapacidades."}</h3>
     </div>
    ):(
     <div className="abs-table-wrap">
      <table className="abs-table">
       <thead><tr><th>Empleado</th><th>Tipo</th><th>Fechas</th><th>Subsidio patronal</th><th>Estado</th><th>Acciones</th></tr></thead>
       <tbody>{list.map(r=>(
        <tr key={r.id}>
         <td><strong>{r.employee_name}</strong><small>{r.department}</small></td>
         <td><span className={`abs-kind is-${r.incapacity_type}`}>{r.incapacity_type}</span><small>Boleta {r.certificate_number}{r.prior_days?" · prórroga":""}</small></td>
         <td className="abs-num">{range(r.start_date,r.end_date)}<small>{absenceDaysLabel(r.total_days)}</small></td>
         <td className="abs-num">{money(r.employer_subsidy_cents)}</td>
         <td>{r.status==="approved"?<span className="abs-status is-ok"><CheckCircle2 size={14} aria-hidden="true"/>Aprobada</span>
          :r.status==="cancelled"?<span className="abs-status is-no"><X size={14} aria-hidden="true"/>Anulada</span>
          :<span className="abs-status is-pending"><Clock size={14} aria-hidden="true"/>Pendiente</span>}</td>
         <td><button type="button" className="secondary inc-open" aria-label={`${r.status==="pending"?"Revisar":"Ver"} boleta ${r.certificate_number}`} onClick={()=>setOpenId(r.id)}><Eye size={14} aria-hidden="true"/>{r.status==="pending"?"Revisar":"Ver"}</button></td>
        </tr>
       ))}</tbody>
      </table>
     </div>
    )}
   </section>
   <MonthlyReport records={records} today={today}/>
   <Simulator/>
   {selected?<Detail key={selected.id} record={selected} parent={records.find(r=>r.id===selected.parent_incapacity_id)} actions={actions} onClose={()=>setOpenId(null)}/>:null}
  </div>
 );
}
