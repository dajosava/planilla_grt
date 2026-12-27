"use client";

import {Printer} from "lucide-react";

type PrintMode="slips"|"bank";

/** Imprime comprobantes o solo la lista de pagos para el banco. */
export function PrintButton({
 mode="slips",
 label,
}:{
 mode?:PrintMode;
 label?:string;
}){
 function onPrint(){
  const root=document.documentElement;
  root.classList.remove("print-mode-bank","print-mode-slips");
  root.classList.add(mode==="bank"?"print-mode-bank":"print-mode-slips");
  const cleanup=()=>{
   root.classList.remove("print-mode-bank","print-mode-slips");
   window.removeEventListener("afterprint",cleanup);
  };
  window.addEventListener("afterprint",cleanup);
  // Fallback si afterprint no dispara (algunos WebViews).
  window.setTimeout(cleanup,60_000);
  window.print();
 }

 const text=label??(mode==="bank"?"Imprimir lista para banco":"Imprimir / guardar PDF");
 return (
  <button type="button" className={`no-print${mode==="bank"?" secondary":""}`} onClick={onPrint}>
   <Printer size={14} aria-hidden="true"/>{text}
  </button>
 );
}
