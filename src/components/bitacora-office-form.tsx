"use client";
import {useState} from "react";
import {ActionForm} from "@/components/action-form";
import {BitacoraSignature} from "@/components/bitacora-signature";
import {saveBitacoraOffice} from "@/app/admin/bitacora-actions";

export function BitacoraOfficeForm({
 id,
 estado,
 acciones,
 resultado,
 signature,
}:{
 id:string;
 estado:string;
 acciones:string;
 resultado:string;
 signature:string|null;
}){
 const [sign,setSign]=useState<string|null>(signature);
 return (
  <ActionForm action={saveBitacoraOffice} submit="Guardar seguimiento">
   <input type="hidden" name="id" value={id}/>
   <input type="hidden" name="signature" value={sign??""}/>
   <label>Estado
    <select name="estado" defaultValue={estado}>
     <option>En revisión</option>
     <option>En seguimiento</option>
     <option>Cerrada</option>
    </select>
   </label>
   <label>Acciones<textarea name="acciones" rows={3} defaultValue={acciones} maxLength={2000}/></label>
   <label>Resultado<textarea name="resultado" rows={3} defaultValue={resultado} maxLength={2000}/></label>
   <BitacoraSignature label="Firma del supervisor" value={sign} onChange={setSign}/>
  </ActionForm>
 );
}
