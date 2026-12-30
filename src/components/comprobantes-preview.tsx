"use client";

import {useActionState,useEffect,useState} from "react";
import {Mail,X} from "lucide-react";
import {money} from "@/lib/format";
import {Table} from "@/components/admin-ui";
import type {ActionState} from "@/components/action-form";
import {sendOnePayslip} from "@/app/admin/actions";
import {
 ComprobantePago,
 type ComprobantePagoProps,
} from "@/components/comprobante-pago";

export type ComprobantePreviewItem={
 id:string;
 employee_code:string;
 employee_name:string;
 employee_email:string;
 email_status:string|null;
 base_cents:number;
 extras_cents:number;subsidy_cents?:number;
 ccss_cents:number;
 other_ded_cents:number;
 net_cents:number;
 slip:ComprobantePagoProps;
};

function SendOnePayslipForm({
 itemId,
 defaultEmail,
 isDraft,
 mailReady,
 emailStatus,
}:{
 itemId:string;
 defaultEmail:string;
 isDraft:boolean;
 mailReady:boolean;
 emailStatus:string|null;
}){
 const [state,formAction,pending]=useActionState(sendOnePayslip,{} as ActionState);
 const [to,setTo]=useState(defaultEmail);

 useEffect(()=>{
  setTo(defaultEmail);
 },[defaultEmail,itemId]);

 return (
  <div className="comprobante-mail-box no-print">
   {isDraft?(
    <p className="muted small" style={{margin:"0 0 8px"}}>
     Quincena en borrador: los montos pueden cambiar después de este envío.
    </p>
   ):null}
   {!mailReady?(
    <p className="alert error" role="alert" style={{margin:"0 0 8px"}}>
     Falta configurar EmailJS para enviar correos.
    </p>
   ):null}
   <form action={formAction} className="comprobante-mail-form">
    <input type="hidden" name="item_id" value={itemId}/>
    <label className="comprobante-mail-to">
     Enviar a
     <input
      type="email"
      name="to_email"
      value={to}
      onChange={e=>setTo(e.target.value)}
      placeholder="empleado@ejemplo.com"
      required
      maxLength={254}
      disabled={pending||!mailReady}
      autoComplete="email"
     />
    </label>
    <button type="submit" disabled={pending||!mailReady}>
     <Mail size={16} aria-hidden="true"/>
     {pending?"Enviando…":emailStatus==="sent"?"Reenviar colilla":"Enviar por correo"}
    </button>
   </form>
   {emailStatus==="sent"?(
    <p className="muted small" style={{margin:"6px 0 0"}}>Ya se marcó como enviada antes.</p>
   ):null}
   {emailStatus==="failed"?(
    <p className="muted small text-danger" style={{margin:"6px 0 0"}}>El último intento falló; podés reintentar.</p>
   ):null}
   {state.error?<p role="alert" className="alert error" style={{marginTop:8}}>{state.error}</p>:null}
   {state.success?<p role="status" className="alert success" style={{marginTop:8}}>{state.success}</p>:null}
  </div>
 );
}

export function ComprobantesPreview({
 items,
 totalNet,
 isDraft=false,
 mailReady=false,
 company="",
 periodLabel="",
}:{
 items:ComprobantePreviewItem[];
 totalNet:number;
 isDraft?:boolean;
 mailReady?:boolean;
 company?:string;
 periodLabel?:string;
}){
 const [openId,setOpenId]=useState<string|null>(null);
 const selected=items.find(i=>i.id===openId)??null;

 useEffect(()=>{
  if(!openId)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpenId(null);};
  window.addEventListener("keydown",onKey);
  return()=>window.removeEventListener("keydown",onKey);
 },[openId]);

 const hasSubsidy=items.some(i=>(i.subsidy_cents??0)>0);const bankHeaders=["Código","Empleado","Adelanto","Extras",...(hasSubsidy?["Subsidio"]:[]),"CCSS","Otras ded.","Neto"];

 return (
  <>
   <div className="no-print report-summary">
    <Table headers={bankHeaders}>
     {items.map(i=>(
      <tr
       key={i.id}
       className="comprobante-row-click"
       tabIndex={0}
       role="button"
       aria-label={`Ver comprobante de ${i.employee_name}`}
       onClick={()=>setOpenId(i.id)}
       onKeyDown={e=>{
        if(e.key==="Enter"||e.key===" "){e.preventDefault();setOpenId(i.id);}
       }}
      >
       <td>{i.employee_code}</td>
       <td><strong>{i.employee_name}</strong></td>
       <td>{money(i.base_cents)}</td>
       <td>{money(i.extras_cents)}</td>{hasSubsidy?<td>{money(i.subsidy_cents??0)}</td>:null}
       <td>{money(i.ccss_cents)}</td>
       <td>{money(i.other_ded_cents)}</td>
       <td>{money(i.net_cents)}</td>
      </tr>
     ))}
    </Table>
    <h2>Total neto: {money(totalNet)}</h2>
    <p className="small muted">
     Tocá un empleado para ver su comprobante y enviarlo por correo.
     Usá <strong>Imprimir lista para banco</strong> para el listado de depósitos, o{" "}
     <strong>Imprimir / guardar PDF</strong> para las colillas.
    </p>
   </div>

   {/* Impresión lista banco: solo esta tabla */}
   <div className="bank-list-print print-only" aria-hidden="true">
    <header className="bank-list-print-head">
     <img className="bank-list-print-logo" src="/logo2.png" alt="Gasolinera Río Tempisque"/>
     <div>
      <p className="bank-list-print-eyebrow">GASOLINERA RÍO TEMPISQUE · PUEBLO VIEJO, NICOYA</p>
      <h1>Lista de pagos para el banco{company?` · ${company}`:""}</h1>
      {periodLabel?<p>Período: {periodLabel} · Moneda: CRC</p>:null}
     </div>
    </header>
    <table className="bank-list-table">
     <thead>
      <tr>{bankHeaders.map(h=><th key={h}>{h}</th>)}</tr>
     </thead>
     <tbody>
      {items.map(i=>(
       <tr key={`bank-${i.id}`}>
        <td>{i.employee_code}</td>
        <td>{i.employee_name}</td>
        <td className="num">{money(i.base_cents)}</td>
        <td className="num">{money(i.extras_cents)}</td>{hasSubsidy?<td className="num">{money(i.subsidy_cents??0)}</td>:null}
        <td className="num">{money(i.ccss_cents)}</td>
        <td className="num">{money(i.other_ded_cents)}</td>
        <td className="num"><strong>{money(i.net_cents)}</strong></td>
       </tr>
      ))}
     </tbody>
     <tfoot>
      <tr>
       <td colSpan={bankHeaders.length-1}><strong>Total neto a depositar</strong></td>
       <td className="num"><strong>{money(totalNet)}</strong></td>
      </tr>
     </tfoot>
    </table>
   </div>

   {/* Impresión colillas individuales */}
   <div className="comprobante-stack print-only" aria-hidden="true">
    {items.map(i=>(
     <ComprobantePago key={i.id} {...i.slip}/>
    ))}
   </div>

   {selected?(
    <div
     className="modal-backdrop comprobante-modal-backdrop no-print"
     onClick={()=>setOpenId(null)}
     role="presentation"
    >
     <div
      className="comprobante-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="comprobante-modal-title"
      onClick={e=>e.stopPropagation()}
     >
      <div className="comprobante-modal-bar">
       <h2 id="comprobante-modal-title" className="comprobante-modal-heading">
        Comprobante · {selected.employee_name}
       </h2>
       <button
        type="button"
        className="secondary small-button comprobante-modal-close"
        onClick={()=>setOpenId(null)}
        autoFocus
       >
        <X size={16} aria-hidden="true"/>
        Cerrar
       </button>
      </div>
      <SendOnePayslipForm
       key={selected.id}
       itemId={selected.id}
       defaultEmail={selected.employee_email}
       isDraft={isDraft}
       mailReady={mailReady}
       emailStatus={selected.email_status}
      />
      <div className="comprobante-modal-body">
       <ComprobantePago {...selected.slip}/>
      </div>
     </div>
    </div>
   ):null}
  </>
 );
}
