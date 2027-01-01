"use client";
import {useActionState,useEffect,useMemo,useState} from "react";
import {Search,X} from "lucide-react";
import {externalSubsidyNote,incapacitySummary,type PayrollIncapacity} from "@/lib/incapacities";
import type {ActionState} from "@/components/action-form";
import {ActionForm} from "@/components/action-form";
import {Badge} from "@/components/ui/badge";
import {money,dateOnly,titleCaseName} from "@/lib/format";
import {absenceDaysLabel,doubleOvertimeAmountCents,overtimeAmountCents,tripleOvertimeAmountCents} from "@/lib/payroll";
import {
 updatePayroll,syncPayrollOt,approvePayrollOt,rejectPayrollOt,
} from "@/app/admin/actions";

export type PayrollOtDay={work_date:string;worked_hours:number;ot_hours:number};

export type PayrollListItem=PayrollIncapacity&{
 id:string;
 employee_name:string;
 employee_code:string;
 base_cents:number;
 absence_days?:number;
 absence_deduction_cents?:number;
 hourly_rate_cents:number|null;
 ot_hours:number|null;
 ot_amount_cents:number|null;
 ot_double_hours:number|null;
 ot_double_amount_cents:number|null;
 ot_triple_hours:number|null;
 ot_triple_amount_cents:number|null;
 double_hours:number|null;
 double_amount_cents:number|null;
 holiday_ot_hours:number|null;
 holiday_ot_amount_cents:number|null;
 rest_day_ot_hours:number|null;
 rest_day_ot_amount_cents:number|null;
 other_pay_cents:number|null;
 ccss_cents:number|null;
 shortage_cents:number|null;
 receipt_cents:number|null;
 other_deduction_cents:number|null;
 net_cents:number;
 note:string|null;
 reviewed:boolean;
 exempt_from_ccss:boolean;
 ot_status:string|null;
 suggested_ot_hours:number|null;
 payroll_ot_days:PayrollOtDay[]|null;
 pay_by_hours?:boolean;
 ordinary_hours?:number|null;
};

function normalizeQuery(value:string){
 return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}

function extrasCents(i:PayrollListItem){
 return Number(i.ot_amount_cents??0)
  +Number(i.ot_double_amount_cents??0)
  +Number(i.ot_triple_amount_cents??0)
  +Number(i.rest_day_ot_amount_cents??0)
  +Number(i.double_amount_cents??0)
  +Number(i.holiday_ot_amount_cents??0)
  +Number(i.other_pay_cents??0);
}

function otherDedCents(i:PayrollListItem){
 return Number(i.shortage_cents??0)+Number(i.receipt_cents??0)+Number(i.other_deduction_cents??0);
}

function StatusBadge({item,plain}:{item:PayrollListItem;plain?:boolean}){
 if(item.ot_status==="pending"){
  return <Badge tone="danger">Extra {Number(item.suggested_ot_hours??0).toFixed(2)} h</Badge>;
 }
 if(item.ot_status==="approved"){
  return plain?<span className="payroll-status-ok">OT aprobadas</span>:<Badge tone="approved">OT aprobadas</Badge>;
 }
 if(item.ot_status==="rejected")return <Badge tone="pending">OT rechazadas</Badge>;
 if(plain&&item.reviewed)return <span className="payroll-status-ok">Revisado</span>;
 return <Badge tone={item.reviewed?"approved":"pending"}>{item.reviewed?"Revisado":"Pendiente"}</Badge>;
}

function otPayCents(hours:number,hourlyCents:number){
 if(!(hours>0)||!(hourlyCents>0))return 0;
 try{return overtimeAmountCents(hours,hourlyCents)}catch{return 0}
}

const NIGHT_SHIFT_REST_HOURS=6;

function NightShiftRestDayFields({
 item,hourlyCents,
}:{
 item:PayrollListItem;
 hourlyCents:number;
}){
 const initialHours=Number(item.rest_day_ot_hours??0);
 const [on,setOn]=useState(initialHours>0);
 const [hours,setHours]=useState(initialHours>0?initialHours:NIGHT_SHIFT_REST_HOURS);
 const h=on?Math.max(0,Number.isFinite(hours)?hours:0):0;
 const pay=h>0&&hourlyCents>0?Math.round(h*hourlyCents):0;

 function toggle(checked:boolean){
  setOn(checked);
  if(checked&&(!(hours>0)||!Number.isFinite(hours)))setHours(NIGHT_SHIFT_REST_HOURS);
 }

 return (
  <div className="night-shift-rest">
   <label className="ot-typed-check night-shift-rest-check">
    <input type="checkbox" checked={on} onChange={e=>toggle(e.target.checked)}/>
    <span>Turno de noche</span>
   </label>
   <label className="night-shift-rest-hours">
    <span>Horas por no descanso (1×)</span>
    <input
     name="rest_day_ot_hours"
     type="number"
     min="0"
     max="400"
     step="0.01"
     disabled={!on}
     value={on?(Number.isFinite(hours)?hours:"") : 0}
     onChange={e=>setHours(e.target.value===""?NaN:Number(e.target.value))}
    />
   </label>
   <p className="muted small" style={{margin:0}}>
    {on
     ?<>Acredita {h||0} h ordinarias · <strong className="tabular">{money(pay)}</strong></>
     :"Sin recargo. Al marcar se cargan 6 h a valor hora normal."}
   </p>
  </div>
 );
}

function OtTypedHoursFields({
 item,hourlyCents,
}:{
 item:PayrollListItem;
 hourlyCents:number;
}){
 const [simpleOn,setSimpleOn]=useState(Number(item.ot_hours??0)>0);
 const [doubleOn,setDoubleOn]=useState(Number(item.ot_double_hours??0)>0);
 const [tripleOn,setTripleOn]=useState(Number(item.ot_triple_hours??0)>0);
 const [simpleH,setSimpleH]=useState(Number(item.ot_hours??0));
 const [doubleH,setDoubleH]=useState(Number(item.ot_double_hours??0));
 const [tripleH,setTripleH]=useState(Number(item.ot_triple_hours??0));
 const s=simpleOn?Math.max(0,Number.isFinite(simpleH)?simpleH:0):0;
 const d=doubleOn?Math.max(0,Number.isFinite(doubleH)?doubleH:0):0;
 const t=tripleOn?Math.max(0,Number.isFinite(tripleH)?tripleH:0):0;
 let pay=0;
 try{
  if(s>0&&hourlyCents>0)pay+=overtimeAmountCents(s,hourlyCents);
  if(d>0&&hourlyCents>0)pay+=doubleOvertimeAmountCents(d,hourlyCents);
  if(t>0&&hourlyCents>0)pay+=tripleOvertimeAmountCents(t,hourlyCents);
 }catch{/* ignore */}
 return <div className="ot-typed-hours">
  <p className="ot-typed-hours-title">Horas extras</p>
  <div className="ot-typed-hours-grid">
   <label className="ot-typed-row">
    <span className="ot-typed-check">
     <input type="checkbox" checked={simpleOn} onChange={e=>{
      setSimpleOn(e.target.checked);
     }}/>
     <span>Simples (1.5×)</span>
    </span>
    <input
     name="ot_hours"
     type="number"
     min="0"
     max="400"
     step="0.01"
     disabled={!simpleOn}
     value={simpleOn?(Number.isFinite(simpleH)?simpleH:"") : 0}
     onChange={e=>setSimpleH(e.target.value===""?NaN:Number(e.target.value))}
    />
   </label>
   <label className="ot-typed-row">
    <span className="ot-typed-check">
     <input type="checkbox" checked={doubleOn} onChange={e=>setDoubleOn(e.target.checked)}/>
     <span>Dobles (2×)</span>
    </span>
    <input
     name="ot_double_hours"
     type="number"
     min="0"
     max="400"
     step="0.01"
     disabled={!doubleOn}
     value={doubleOn?(Number.isFinite(doubleH)?doubleH:"") : 0}
     onChange={e=>setDoubleH(e.target.value===""?NaN:Number(e.target.value))}
    />
   </label>
   <label className="ot-typed-row">
    <span className="ot-typed-check">
     <input type="checkbox" checked={tripleOn} onChange={e=>setTripleOn(e.target.checked)}/>
     <span>Triples (3×)</span>
    </span>
    <input
     name="ot_triple_hours"
     type="number"
     min="0"
     max="400"
     step="0.01"
     disabled={!tripleOn}
     value={tripleOn?(Number.isFinite(tripleH)?tripleH:"") : 0}
     onChange={e=>setTripleH(e.target.value===""?NaN:Number(e.target.value))}
    />
   </label>
  </div>
  <p className="muted small ot-typed-hours-total">
   Total extras tipificadas: <strong className="tabular">{money(pay)}</strong>
   {" "}· valor hora {money(hourlyCents)}
  </p>
  <small className="muted">Marcá el tipo y la cantidad. Si las editás manualmente se consideran aprobadas.</small>
 </div>;
}

/** Aprobar OT con horas editables y total a pagar en vivo (1.5×). */
function ApproveOtAdjustForm({
 itemId,defaultHours,hourlyCents,
}:{
 itemId:string;
 defaultHours:number;
 hourlyCents:number;
}){
 const [hours,setHours]=useState(defaultHours);
 const pay=otPayCents(Number.isFinite(hours)?hours:0,hourlyCents);
 return (
  <ActionForm
   action={approvePayrollOt}
   submit={pay>0?`Aprobar con ajuste · ${money(pay)}`:"Aprobar con ajuste"}
  >
   <input type="hidden" name="id" value={itemId}/>
   <label>Horas a pagar
    <input
     name="hours"
     type="number"
     min="0"
     max="400"
     step="0.01"
     required
     value={Number.isFinite(hours)?hours:""}
     onChange={e=>{
      const v=e.target.value===""?NaN:Number(e.target.value);
      setHours(v);
     }}
    />
   </label>
   <p className="muted small" style={{margin:0,gridColumn:"1 / -1"}}>
    Total a pagar: <strong className="tabular">{money(pay)}</strong>
    {" "}(1.5× · valor hora {money(hourlyCents)})
   </p>
  </ActionForm>
 );
}

function EditPayrollItemModal({
 item,isDraft,onClose,
}:{
 item:PayrollListItem;
 isDraft:boolean;
 onClose:()=>void;
}){
 const [state,formAction,pending]=useActionState(updatePayroll,{} as ActionState);
 const days=(item.payroll_ot_days??[]).slice().sort((a,b)=>a.work_date.localeCompare(b.work_date));
 const otPending=item.ot_status==="pending";
 const otApproved=item.ot_status==="approved";
 const otRejected=item.ot_status==="rejected";
 const extras=extrasCents(item);
 const otherDed=otherDedCents(item);
 const suggestedOt=Number(item.suggested_ot_hours??0);
 const hourlyCents=Number(item.hourly_rate_cents??0);
 const suggestedPay=otPayCents(suggestedOt,hourlyCents);
 const absenceCut=Number(item.absence_deduction_cents??0);
 const inc=incapacitySummary(item);
 const external=externalSubsidyNote(item,money);

 useEffect(()=>{
  if(state.success){
   const t=window.setTimeout(onClose,700);
   return ()=>window.clearTimeout(t);
  }
 },[state.success,onClose]);

 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!pending)onClose()};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[onClose,pending]);

 return (
  <div className="modal-backdrop" onClick={()=>{if(!pending)onClose()}}>
   <div
    className="modal modal-lg"
    role="dialog"
    aria-modal="true"
    aria-labelledby={`pay-edit-${item.id}`}
    onClick={e=>e.stopPropagation()}
   >
    <div className="modal-head">
     <div className="modal-head-copy">
      <p className="eyebrow">{isDraft?"Extras y deducciones":"Detalle de nómina"}</p>
      <h2 id={`pay-edit-${item.id}`}>{titleCaseName(item.employee_name)}</h2>
      <p className="muted small" style={{margin:"4px 0 0"}}>
       {item.employee_code}
       {item.pay_by_hours
        ?` · Por horas ${Number(item.ordinary_hours??0).toFixed(2)} h × ${money(item.hourly_rate_cents??0)} = ${money(item.base_cents)}`
        :` · Adelanto ${money(item.base_cents+absenceCut+inc.cut)} · Valor hora ${money(item.hourly_rate_cents??0)}`}
       {item.exempt_from_ccss?" · Exento CCSS":""}
      </p>
     </div>
     <div className="modal-head-actions">
      {item.pay_by_hours?<Badge tone="pending">Por horas</Badge>:null}
      <StatusBadge item={item}/>
      <button
       type="button"
       className="btn-icon secondary"
       onClick={onClose}
       disabled={pending}
       aria-label="Cerrar"
      >
       <X size={18}/>
      </button>
     </div>
    </div>

    <div className="payroll-modal-summary">
     <div><span className="muted small">Extras</span><strong className="tabular">{money(extras)}</strong></div>
     <div><span className="muted small">CCSS</span><strong className="tabular">{money(item.ccss_cents??0)}</strong></div>
     <div><span className="muted small">Otras ded.</span><strong className="tabular">{money(otherDed)}</strong></div>
     <div><span className="muted small">Neto</span><strong className="tabular">{money(item.net_cents)}</strong></div>
    </div>

    {absenceCut>0&&(
     <p className="alert" role="status" style={{marginTop:14,textAlign:"left"}}>
      <strong>Ausencia injustificada ({absenceDaysLabel(Number(item.absence_days??0))}):</strong>{" "}
      rebajo de <strong className="tabular">{money(absenceCut)}</strong> · adelanto a pagar {money(item.base_cents)}.
      Se administra en Vacaciones y ausencias.
     </p>
    )}

    {inc.days>0&&(
     <div className="alert inc-alert" role="status" style={{marginTop:14}}>
      <strong>Incapacidad {[inc.incapacity_ccss_days?`CCSS (${absenceDaysLabel(inc.incapacity_ccss_days)})`:"",inc.incapacity_ins_days?`INS (${absenceDaysLabel(inc.incapacity_ins_days)})`:""].filter(Boolean).join(" e ")}</strong>
      <ul>
       {!item.pay_by_hours&&<li>Rebajo de salario: {money(inc.cut)} · salario sujeto a cargas: {money(item.base_cents+extras)}</li>}
       <li>Subsidio patronal: {money(inc.employer_subsidy_cents)}{inc.employer_subsidy_cents>0?" (no paga CCSS ni cuenta para aguinaldo)":""}</li>
       {external&&<li>{external}</li>}
       {isDraft&&Number(item.rest_day_ot_hours??0)>0&&<li>Revisá si corresponden las {Number(item.rest_day_ot_hours)} h por no descanso.</li>}
       {isDraft&&otApproved&&<li>Hay horas extra ya aprobadas. Confirmá que no incluyan días de incapacidad.</li>}
      </ul>
     </div>
    )}

    {otPending&&isDraft&&(
     <div className="alert" role="status" style={{marginTop:14,textAlign:"left"}}>
      <strong>Sugerido desde asistencia:</strong> {suggestedOt.toFixed(2)} h extra
      {suggestedPay>0?(
       <> · total a pagar <strong className="tabular">{money(suggestedPay)}</strong> (1.5×)</>
      ):null}
      {days.length>0&&(
       <ul className="ot-day-list">
        {days.map(d=>{
         const dayOt=Number(d.ot_hours);
         const dayPay=otPayCents(dayOt,hourlyCents);
         return (
          <li key={d.work_date}>
           {dateOnly(d.work_date)}: trabajó {Number(d.worked_hours).toFixed(2)} h → extra {dayOt.toFixed(2)} h
           {dayPay>0?` · ${money(dayPay)}`:""}
          </li>
         );
        })}
       </ul>
      )}
      <p className="muted small" style={{margin:"8px 0 0"}}>
       Valor hora {money(hourlyCents)} × 1.5 = {money(Math.round(hourlyCents*1.5))} / h extra
      </p>
      <div className="row-actions payroll-modal-ot-actions">
       <ActionForm
        action={approvePayrollOt}
        submit={suggestedPay>0
         ?`Aprobar ${suggestedOt.toFixed(2)} h · ${money(suggestedPay)}`
         :`Aprobar ${suggestedOt.toFixed(2)} h`}
       >
        <input type="hidden" name="id" value={item.id}/>
       </ActionForm>
       <ApproveOtAdjustForm
        itemId={item.id}
        defaultHours={suggestedOt}
        hourlyCents={hourlyCents}
       />
       <ActionForm action={rejectPayrollOt} submit="Rechazar extras">
        <input type="hidden" name="id" value={item.id}/>
       </ActionForm>
      </div>
     </div>
    )}

    {(otApproved||otRejected)&&days.length>0&&(
     <p className="muted small" style={{marginTop:12,textAlign:"left"}}>
      Detalle asistencia: {days.map(d=>`${dateOnly(d.work_date)} ${Number(d.ot_hours).toFixed(2)}h`).join(" · ")}
     </p>
    )}

    {isDraft?(
     <form
      id={`pay-edit-form-${item.id}`}
      action={formAction}
      className="template-modal-form"
      key={`${item.id}-${item.ot_status}-${item.net_cents}`}
     >
      <input type="hidden" name="id" value={item.id}/>
      <div className="form-grid modal-form-grid template-edit-form" style={{marginTop:14}}>
       <OtTypedHoursFields item={item} hourlyCents={hourlyCents}/>
       <NightShiftRestDayFields item={item} hourlyCents={hourlyCents}/>
       <label>Horas ordinarias en feriado
        <input name="double_hours" type="number" min="0" max="400" step="0.01" defaultValue={Number(item.double_hours??0)}/>
        <small className="muted">
         {item.pay_by_hours
          ?"Pago total 2× (no están incluidas en adelanto)."
          :"Recargo 1×; el salario base ya cubre el otro 1×."}
        </small>
       </label>
       <label>Horas extra en feriado (3×)
        <input type="number" value={Number(item.holiday_ot_hours??0)} readOnly disabled/>
        <small className="muted">Automáticas según asistencia y tipo de jornada.</small>
       </label>
       <label>Otros pagos (CRC)
        <input name="other_pay" type="number" min="0" step="0.01" defaultValue={(Number(item.other_pay_cents??0))/100}/>
       </label>
       <label>Faltantes pista (CRC)
        <input name="shortage" type="number" min="0" step="0.01" defaultValue={(Number(item.shortage_cents??0))/100}/>
       </label>
       <label>Facturas / recibos (CRC)
        <input name="receipt" type="number" min="0" step="0.01" defaultValue={(Number(item.receipt_cents??0))/100}/>
       </label>
       <label>Otras deducciones (CRC)
        <input name="other_deduction" type="number" min="0" step="0.01" defaultValue={(Number(item.other_deduction_cents??0))/100}/>
       </label>
       <label className="payroll-modal-note">Notas
        <textarea name="note" maxLength={2000} defaultValue={item.note??""}/>
       </label>
       <label className="template-active-check" style={{alignSelf:"center"}}>
        <input name="reviewed" type="checkbox" defaultChecked={!!item.reviewed}/>
        <span>Marcar como revisado</span>
       </label>
       {(state.error||state.success)&&(
        <div className="form-footer" style={{justifyContent:"flex-start"}}>
         {state.error&&<p role="alert" className="alert error">{state.error}</p>}
         {state.success&&<p role="status" className="alert success">{state.success}</p>}
        </div>
       )}
      </div>
     </form>
    ):item.note?(
     <p className="muted small" style={{marginTop:12,textAlign:"left"}}>Nota: {item.note}</p>
    ):null}

    <div className="employee-modal-footer">
     <div className="employee-modal-footer-right" style={{marginLeft:"auto"}}>
      <button type="button" className="secondary" onClick={onClose} disabled={pending}>
       <X size={14} aria-hidden="true"/>{isDraft?"Cancelar":"Cerrar"}
      </button>
      {isDraft&&(
       <button type="submit" form={`pay-edit-form-${item.id}`} disabled={pending}>
        {pending?"Guardando…":"Guardar cambios"}
       </button>
      )}
     </div>
    </div>
   </div>
  </div>
 );
}

export function PayrollItemsDirectory({
 items,isDraft,runId,
}:{
 items:PayrollListItem[];
 isDraft:boolean;
 runId:string;
}){
 const [openId,setOpenId]=useState<string|null>(null);
 const [query,setQuery]=useState("");
 const q=normalizeQuery(query);

 const filtered=useMemo(()=>{
  if(!q)return items;
  return items.filter(i=>{
   const name=normalizeQuery(i.employee_name);
   const code=normalizeQuery(i.employee_code);
   return name.includes(q)||code.includes(q);
  });
 },[items,q]);

 const selected=items.find(i=>i.id===openId)??null;

 return (
  <>
   {isDraft&&(
    <div className="button-row button-row-hint" style={{marginBottom:14}}>
     <ActionForm action={syncPayrollOt} submit="Actualizar extras desde asistencia">
      <input type="hidden" name="id" value={runId}/>
     </ActionForm>
     <p className="muted small">
      Tocá un empleado para capturar extras y deducciones. Las horas &gt;8/día se proponen desde asistencia.
     </p>
    </div>
   )}

   <div className="directory-box">
    <div className="directory-box-head">
     <label className="directory-search">
      <Search size={16} aria-hidden="true"/>
      <input
       type="search"
       value={query}
       onChange={e=>setQuery(e.target.value)}
       placeholder="Buscar por nombre o N.º…"
       aria-label="Buscar empleado en la quincena"
       autoComplete="off"
      />
      {query?(
       <button
        type="button"
        className="directory-search-clear"
        onClick={()=>setQuery("")}
        aria-label="Limpiar búsqueda"
       >
        <X size={14}/>
       </button>
      ):null}
     </label>
     {q?(
      <span className="muted small directory-search-meta">
       {filtered.length}/{items.length}
      </span>
     ):null}
    </div>

    <div className="directory-scroll directory-scroll-in-box">
     {!items.length?(
      <p className="muted small" style={{margin:0,padding:"12px 4px"}}>Sin empleados en esta quincena.</p>
     ):!filtered.length?(
      <p className="muted small" style={{margin:0,padding:"12px 4px"}}>Ningún empleado coincide con “{query.trim()}”.</p>
     ):filtered.map(i=>{
      const extras=extrasCents(i);
      const otherDed=otherDedCents(i);
      const otPending=i.ot_status==="pending";
      return (
       <button
        key={i.id}
        type="button"
        className={`employee-dir-row template-dir-row employee-dir-row-compact payroll-dir-row${otPending?" ot-pending":""}`}
        onClick={()=>setOpenId(i.id)}
       >
        <span className="employee-dir-main">
         <strong>{titleCaseName(i.employee_name)}</strong>
         <small>· N.º {i.employee_code}{i.pay_by_hours?` · ${Number(i.ordinary_hours??0).toFixed(2)} h`:""}</small>
        </span>
        <span className="employee-dir-meta muted small payroll-dir-meta">
         {i.pay_by_hours?"Ordinario":"Extras"} {i.pay_by_hours?money(i.base_cents):money(extras)} · Ded {money(otherDed)} · Neto {money(i.net_cents)}
        </span>
        <span className="employee-dir-badges">
         {i.pay_by_hours?<Badge tone="pending">Por horas</Badge>:null}
         {Number(i.absence_deduction_cents??0)>0?<Badge tone="danger">Ausencia {absenceDaysLabel(Number(i.absence_days??0))}</Badge>:null}
         {incapacitySummary(i).days>0?<Badge tone="pending">Incapacidad {absenceDaysLabel(incapacitySummary(i).days)}</Badge>:null}
         <StatusBadge item={i} plain/>
        </span>
       </button>
      );
     })}
    </div>
   </div>

   {selected&&(
    <EditPayrollItemModal
     key={selected.id}
     item={selected}
     isDraft={isDraft}
     onClose={()=>setOpenId(null)}
    />
   )}
  </>
 );
}
