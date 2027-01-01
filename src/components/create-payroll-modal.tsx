"use client";
import {useActionState,useEffect,useState} from "react";
import {createPortal} from "react-dom";
import {CalendarPlus,X} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {createPayroll} from "@/app/admin/actions";

export function CreatePayrollButton({
 company,defaultMonth,defaultHalf,
}:{
 company:string;
 defaultMonth:string;
 defaultHalf:"1"|"2";
}){
 const [open,setOpen]=useState(false);
 return <>
  <button type="button" className="button" onClick={()=>setOpen(true)}>
   <CalendarPlus size={14} aria-hidden="true"/>Crear quincena
  </button>
  {open?<CreatePayrollModal
   company={company}
   defaultMonth={defaultMonth}
   defaultHalf={defaultHalf}
   onClose={()=>setOpen(false)}
  />:null}
 </>;
}

function CreatePayrollModal({
 company,defaultMonth,defaultHalf,onClose,
}:{
 company:string;
 defaultMonth:string;
 defaultHalf:"1"|"2";
 onClose:()=>void;
}){
 const [state,formAction,pending]=useActionState(createPayroll,{} as ActionState);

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

 return createPortal(
  <div className="modal-backdrop" onClick={()=>{if(!pending)onClose()}}>
   <div
    className="modal modal-lg"
    role="dialog"
    aria-modal="true"
    aria-labelledby="payroll-create-title"
    onClick={e=>e.stopPropagation()}
   >
    <div className="modal-head">
     <div className="modal-head-copy">
      <p className="eyebrow">Planilla quincenal</p>
      <h2 id="payroll-create-title">Crear quincena · {company}</h2>
     </div>
     <button type="button" className="btn-icon secondary" onClick={onClose} disabled={pending} aria-label="Cerrar">
      <X size={18}/>
     </button>
    </div>
    <p className="muted small" style={{marginTop:0}}>
     Solo incluye empleados activos de <strong>{company}</strong>. Adelanto = salario/2 y CCSS 10.83%. Las horas extra se calculan desde asistencia y quedan pendientes de aprobar.
    </p>
    <form action={formAction} className="form-grid modal-form-grid template-edit-form">
     <input type="hidden" name="company" value={company}/>
     <label>Mes<input name="month" type="month" defaultValue={defaultMonth} required/></label>
     <label>Quincena<select name="half" defaultValue={defaultHalf} required>
      <option value="1">1ª (último día mes ant. → 14)</option>
      <option value="2">2ª (15 → penúltimo día del mes)</option>
     </select></label>
     <div className="form-footer">
      {state.error&&<p role="alert" className="alert error">{state.error}</p>}
      {state.success&&<p role="status" className="alert success">{state.success}</p>}
      <button type="button" className="secondary" onClick={onClose} disabled={pending}><X size={14} aria-hidden="true"/>Cancelar</button>
      <button disabled={pending}>{pending?"Creando…":`Crear quincena · ${company}`}</button>
     </div>
    </form>
   </div>
  </div>,
  document.body
 );
}
