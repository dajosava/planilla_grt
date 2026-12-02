"use client";

import {useActionState,useEffect,useMemo,useState} from "react";
import {Gift,Mail,X} from "lucide-react";
import {sendAguinaldo2026Email} from "@/app/admin/actions";
import type {ActionState} from "@/components/action-form";
import {buildAguinaldo2026EmailHtml} from "@/lib/mail/aguinaldo-2026-html";
import {crcToCents} from "@/lib/payroll";

export type Aguinaldo2026Employee={
 id:string;
 code:string;
 full_name:string;
 email:string;
 department:string;
 position:string;
};

export function Aguinaldo2026Email({
 employees,company,mailReady,
}:{
 employees:Aguinaldo2026Employee[];
 company:string;
 mailReady:boolean;
}){
 const [open,setOpen]=useState(false);
 const [employeeId,setEmployeeId]=useState("");
 const [amount,setAmount]=useState("");
 const [state,formAction,pending]=useActionState(sendAguinaldo2026Email,{} as ActionState);
 const selected=employees.find(employee=>employee.id===employeeId)??null;
 const amountCents=useMemo(()=>{
  try{return crcToCents(amount)}catch{return 0}
 },[amount]);
 const preview=selected?buildAguinaldo2026EmailHtml({
  employeeName:selected.full_name,
  employeeCode:selected.code,
  company,
  position:selected.position,
  amountCents,
 }):null;

 const close=()=>{if(!pending)setOpen(false)};
 useEffect(()=>{
  if(!open)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape"&&!pending)setOpen(false)};
  window.addEventListener("keydown",onKey);
  return()=>window.removeEventListener("keydown",onKey);
 },[open,pending]);

 return <>
  <button type="button" onClick={()=>setOpen(true)}>
   <Gift size={16} aria-hidden="true"/> Aguinaldo 2026
  </button>
  {open?(
   <div className="modal-backdrop aguinaldo-email-backdrop">
    <div
     className="modal aguinaldo-email-modal"
     role="dialog"
     aria-modal="true"
     aria-labelledby="aguinaldo-2026-title"
    >
     <header className="modal-head">
      <div className="modal-head-copy">
       <h2 id="aguinaldo-2026-title">Enviar Aguinaldo 2026</h2>
       <p className="muted small">Envío temporal de un comprobante con el monto indicado.</p>
      </div>
      <button type="button" className="secondary small-button" onClick={close} disabled={pending}>
       <X size={16} aria-hidden="true"/> Cerrar
      </button>
     </header>

     <div className="aguinaldo-email-layout">
      <form action={formAction} className="aguinaldo-email-form">
       <input type="hidden" name="company" value={company}/>
       <label>
        Colaborador
        <select
         name="employee_id"
         value={employeeId}
         onChange={event=>setEmployeeId(event.target.value)}
         required
         disabled={pending}
        >
         <option value="">Seleccionar colaborador…</option>
         {employees.map(employee=>(
          <option key={employee.id} value={employee.id}>
           {employee.code} · {employee.full_name}
          </option>
         ))}
        </select>
       </label>
       <label>
        Monto de aguinaldo (CRC)
        <input
         name="amount"
         type="text"
         inputMode="decimal"
         value={amount}
         onChange={event=>setAmount(event.target.value)}
         placeholder="Ej. 350000"
         autoComplete="off"
         required
         disabled={pending}
        />
       </label>
       <div className="aguinaldo-email-recipient">
        <span>Se enviará a</span>
        <strong>{selected?.email||"Elegí un colaborador"}</strong>
       </div>
       {!mailReady?(
        <p className="alert error" role="alert">Falta configurar EmailJS para enviar correos.</p>
       ):null}
       {selected&&!selected.email?(
        <p className="alert error" role="alert">Este colaborador no tiene un correo registrado.</p>
       ):null}
       {state.error?<p className="alert error" role="alert">{state.error}</p>:null}
       {state.success?<p className="alert success" role="status">{state.success}</p>:null}
       <button
        type="submit"
        disabled={pending||!mailReady||!selected||!selected.email||amountCents<=0}
       >
        <Mail size={16} aria-hidden="true"/>
        {pending?"Enviando…":"Enviar comprobante"}
       </button>
      </form>

      <section className="aguinaldo-email-preview" aria-label="Vista previa del correo">
       <p className="aguinaldo-email-preview-title">Vista previa del correo</p>
       {preview?(
        <>
         <p className="small"><strong>Asunto:</strong> {preview.subject}</p>
         <iframe
          title="Vista previa del comprobante de aguinaldo"
          srcDoc={preview.html}
          sandbox=""
         />
        </>
       ):(
        <div className="aguinaldo-email-preview-empty">
         Seleccioná un colaborador para ver el correo.
        </div>
       )}
      </section>
     </div>
    </div>
   </div>
  ):null}
 </>;
}
