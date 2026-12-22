"use client";
import {ActionForm} from "@/components/action-form";
import {saveBitacoraOffice} from "@/app/admin/bitacora-actions";

export function BitacoraOfficeForm({
 id,
 estado,
 acciones,
 resultado,
}:{
 id:string;
 estado:string;
 acciones:string;
 resultado:string;
}){
 return (
  <ActionForm action={saveBitacoraOffice} submit="Guardar seguimiento" className="bit-office-form">
   <input type="hidden" name="id" value={id}/>
   <label className="bit-office-estado">Estado
    <select name="estado" defaultValue={estado}>
     <option>En revisión</option>
     <option>En seguimiento</option>
     <option>Cerrada</option>
    </select>
   </label>
   <label>Acciones
    <textarea name="acciones" rows={5} defaultValue={acciones} maxLength={2000} placeholder="Acciones tomadas o pendientes"/>
   </label>
   <label>Resultado
    <textarea name="resultado" rows={5} defaultValue={resultado} maxLength={2000} placeholder="Resultado u observación de oficina"/>
   </label>
  </ActionForm>
 );
}
