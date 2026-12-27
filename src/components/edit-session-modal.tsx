"use client";

import {useActionState,useEffect,useState} from "react";
import {Pencil,X} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {correctSession} from "@/app/admin/actions";
import {dateTime,toDatetimeLocalCR} from "@/lib/format";

type Props={
 sessionId:string;
 employeeLabel:string;
 startedAt:string;
 endedAt:string|null;
 breakMinutes:number;
};

/**
 * Ajuste rápido de jornada desde la vista de alertas (cerrar sin salida / corregir horas).
 */
export function EditSessionModal({
 sessionId,
 employeeLabel,
 startedAt,
 endedAt,
 breakMinutes,
}:Props){
 const [open,setOpen]=useState(false);
 const [state,formAction,pending]=useActionState(correctSession,{} as ActionState);

 useEffect(()=>{
  if(state.success)setOpen(false);
 },[state.success]);

 useEffect(()=>{
  if(!open)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!pending)setOpen(false)};
  window.addEventListener("keydown",onKey);
  return()=>window.removeEventListener("keydown",onKey);
 },[open,pending]);

 const startLocal=toDatetimeLocalCR(startedAt);
 const endLocal=endedAt?toDatetimeLocalCR(endedAt):"";

 return <>
  <button type="button" className="secondary small-button" onClick={()=>setOpen(true)}>
   <Pencil size={13}/>{endedAt?"Editar jornada":"Cerrar / ajustar"}
  </button>
  {open&&(
   <div className="modal-backdrop" onClick={()=>{if(!pending)setOpen(false)}}>
    <div
     className="modal"
     role="dialog"
     aria-modal="true"
     aria-labelledby={`edit-ses-${sessionId}`}
     onClick={e=>e.stopPropagation()}
    >
     <h2 id={`edit-ses-${sessionId}`}>{endedAt?"Editar jornada":"Cerrar jornada"}</h2>
     <p><strong>{employeeLabel}</strong></p>
     <p className="muted small">
      Actual: {dateTime(startedAt)}
      {endedAt?` → ${dateTime(endedAt)}`:" · sin salida"}
      {" · "}descanso {breakMinutes} min
     </p>
     <p className="muted small">
      Se guarda como ajuste. Las marcaciones originales se conservan.
     </p>
     <form action={formAction} className="form-grid" style={{textAlign:"left"}}>
      <input type="hidden" name="session_id" value={sessionId}/>
      <label>Entrada correcta
       <input name="started_at" type="datetime-local" required defaultValue={startLocal} disabled={pending}/>
      </label>
      <label>Salida correcta
       <input
        name="ended_at"
        type="datetime-local"
        required
        defaultValue={endLocal}
        disabled={pending}
       />
      </label>
      <label>Descanso total (minutos)
       <input
        name="break_minutes"
        type="number"
        min={0}
        max={1440}
        required
        defaultValue={breakMinutes}
        disabled={pending}
       />
      </label>
      <label>Motivo
       <input
        name="reason"
        minLength={5}
        maxLength={500}
        required
        disabled={pending}
        placeholder={endedAt?"Ajuste verificado":"Cierre de jornada · olvidó marcar salida"}
        autoFocus
       />
      </label>
      {state.error&&<p role="alert" className="alert error">{state.error}</p>}
      {state.success&&<p role="status" className="alert success">{state.success}</p>}
      <div className="modal-actions">
       <button type="button" className="secondary" onClick={()=>setOpen(false)} disabled={pending}>
        <X size={14} aria-hidden="true"/>Cancelar
       </button>
       <button className="primary" disabled={pending}>
        {pending?"Guardando…":"Guardar ajuste"}
       </button>
      </div>
     </form>
    </div>
   </div>
  )}
 </>;
}
