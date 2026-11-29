"use client";

import {useActionState,useCallback,useEffect,useMemo,useState} from "react";
import {AckAttendanceAlert} from "@/components/ack-attendance-alert";
import {EditSessionModal} from "@/components/edit-session-modal";
import {DeleteAttendance} from "@/components/delete-attendance";
import {Table,Empty} from "@/components/admin-ui";
import {Badge} from "@/components/ui/badge";
import type {ActionState} from "@/components/action-form";
import {ackAttendanceAlertBulk,deleteAttendanceSession} from "@/app/admin/actions";
import {dateTime} from "@/lib/format";

export type AlertOtRow={
 id:string;
 employeeLabel:string;
 startedAt:string;
 endedAt:string|null;
 hours:number|null;
 isOt:boolean;
 isMissing:boolean;
 otPending:boolean;
 otRef:string;
 breakMinutes:number;
};

/** Tabla de avisos con selección múltiple para aceptar extras. */
export function AlertsOtBulkTable({rows}:{rows:AlertOtRow[]}){
 const pendingRefs=useMemo(()=>rows.filter(r=>r.otPending).map(r=>r.otRef),[rows]);
 const uniquePending=useMemo(()=>[...new Set(pendingRefs)],[pendingRefs]);
 const [selected,setSelected]=useState<Set<string>>(()=>new Set());

 const allSelected=uniquePending.length>0&&uniquePending.every(r=>selected.has(r));
 const selectedRefs=useMemo(()=>uniquePending.filter(r=>selected.has(r)),[uniquePending,selected]);
 const clearSelection=useCallback(()=>setSelected(new Set()),[]);

 const [bulkState,bulkAction,bulkPending]=useActionState(ackAttendanceAlertBulk,{} as ActionState);
 useEffect(()=>{
  if(bulkState.success)clearSelection();
 },[bulkState.success,clearSelection]);

 function toggleAll(){
  setSelected(allSelected?new Set():new Set(uniquePending));
 }
 function toggleRef(ref:string){
  setSelected(prev=>{
   const next=new Set(prev);
   if(next.has(ref))next.delete(ref);else next.add(ref);
   return next;
  });
 }

 if(!rows.length)return <Empty text="No hay jornadas con aviso en esta ventana."/>;

 return (
  <div className="alerts-ot-bulk">
   {uniquePending.length>0?(
    <div className="ot-bulk-bar">
     <label className="ot-check-label ot-check-all">
      <input
       type="checkbox"
       checked={allSelected}
       onChange={toggleAll}
       disabled={!uniquePending.length||bulkPending}
      />
      <span>Seleccionar extras ({uniquePending.length})</span>
     </label>
     {selectedRefs.length>0?(
      <span className="muted small">
       {selectedRefs.length} seleccionado{selectedRefs.length===1?"":"s"}
      </span>
     ):null}
     <form action={bulkAction} className="ot-bulk-form">
      <input type="hidden" name="kind" value="ot_day"/>
      <input type="hidden" name="ref_ids" value={selectedRefs.join("\n")}/>
      <button className="primary" disabled={bulkPending||!selectedRefs.length} type="submit">
       {bulkPending?"Aceptando…":"Aceptar extras seleccionadas"}
      </button>
     </form>
     {bulkState.error?(
      <p role="alert" className="alert error">{bulkState.error}</p>
     ):null}
     {bulkState.success?(
      <p role="status" className="alert success">{bulkState.success}</p>
     ):null}
    </div>
   ):null}

   <Table headers={["","Empleado","Entrada","Salida","Horas","Estado","Acciones"]}>
    {rows.map(s=>{
     const canSelect=s.otPending;
     return (
      <tr
       key={s.id}
       className={[
        s.isOt?"ot-row":"",
        canSelect&&selected.has(s.otRef)?"ot-row-selected":"",
       ].filter(Boolean).join(" ")||undefined}
      >
       <td>
        {canSelect?(
         <label className="ot-check-label">
          <input
           type="checkbox"
           checked={selected.has(s.otRef)}
           onChange={()=>toggleRef(s.otRef)}
           aria-label={`Seleccionar extras de ${s.employeeLabel}`}
           disabled={bulkPending}
          />
         </label>
        ):(
         <span className="muted">—</span>
        )}
       </td>
       <td>{s.employeeLabel}</td>
       <td>
        <div className="punch-cell">
         <span>{dateTime(s.startedAt)}</span>
         <DeleteAttendance
          sessionId={s.id}
          employeeLabel={s.employeeLabel}
          timeLabel={dateTime(s.startedAt)}
          mode="entry"
          action={deleteAttendanceSession}
         />
        </div>
       </td>
       <td>
        <div className="punch-cell">
         {s.endedAt?(
          <>
           <span>{dateTime(s.endedAt)}</span>
           <DeleteAttendance
            sessionId={s.id}
            employeeLabel={s.employeeLabel}
            timeLabel={dateTime(s.endedAt)}
            mode="exit"
            action={deleteAttendanceSession}
           />
          </>
         ):(
          <span className="text-attention">Sin salida</span>
         )}
        </div>
       </td>
       <td>
        {s.hours===null?"—":s.hours.toFixed(2)}
        {s.isOt&&s.hours!=null?(
         <small className="text-attention"> · +{(s.hours-8).toFixed(2)} h (≈)</small>
        ):null}
       </td>
       <td>
        {s.isMissing?<Badge tone="pending">Falta salida</Badge>:
         s.otPending?<Badge tone="pending">Con extras</Badge>:
         s.isOt?<Badge tone="approved">Extras aceptadas</Badge>:
         <Badge tone="pending">Aviso</Badge>}
       </td>
       <td>
        <div className="row-actions alert-row-actions">
         {s.otPending?(
          <AckAttendanceAlert kind="ot_day" refId={s.otRef} label="Aceptar extras"/>
         ):null}
         <EditSessionModal
          sessionId={s.id}
          employeeLabel={s.employeeLabel}
          startedAt={s.startedAt}
          endedAt={s.endedAt}
          breakMinutes={s.breakMinutes}
         />
        </div>
       </td>
      </tr>
     );
    })}
   </Table>
  </div>
 );
}
