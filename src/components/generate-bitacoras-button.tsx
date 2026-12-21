"use client";
import {useState,useTransition} from "react";
import {NotebookPen} from "lucide-react";
import {generateTodayBitacoras} from "@/app/admin/bitacora-actions";

export function GenerateBitacorasButton(){
 const [pending,start]=useTransition();
 const [msg,setMsg]=useState<{error?:string;success?:string}>({});
 return <div>
  <button
   type="button"
   disabled={pending}
   onClick={()=>{
    if(!confirm("¿Generar las bitácoras de hoy desde las plantillas activas? Si ya existen, no se duplican."))return;
    start(async()=>{setMsg({});setMsg(await generateTodayBitacoras())});
   }}
  >
   <NotebookPen size={18} aria-hidden="true"/>
   {pending?"Generando…":"Generar bitácoras de hoy"}
  </button>
  {msg.success&&<p className="alert success" role="status">{msg.success}</p>}
  {msg.error&&<p className="alert error" role="alert">{msg.error}</p>}
 </div>;
}
