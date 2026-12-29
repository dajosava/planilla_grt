import Link from "next/link";
import {ArrowLeft} from "lucide-react";
import {notFound} from "next/navigation";
import {requireRole} from "@/lib/auth";
import {Heading,Panel} from "@/components/admin-ui";
import {PrintButton} from "@/components/print-button";
import {BitacoraPrintSheet} from "@/components/bitacora-print-sheet";
import {BitacoraOfficeForm} from "@/components/bitacora-office-form";
import {catalogOf,type BitacoraKind,type BitacoraPayload} from "@/lib/bitacoras";
import {loadBitacoraCatalog} from "@/lib/bitacora-catalog";

export default async function Page({params}:{params:Promise<{id:string}>}){
 const {client}=await requireRole("admin");
 const {id}=await params;
 const {data,error}=await client.rpc("ops_get_bitacora_admin",{p_id:id});
 if(error||!data||data.error)notFound();
 const entry=data.entry as {
  id:string;kind:BitacoraKind;run_date:string;status:string;
  payload:Partial<BitacoraPayload>|null;
  office_payload:{acciones?:string;estado?:string;resultado?:string}|null;
  signature_employee:string|null;
  signature_supervisor:string|null;
  assigned_employee_id:string;
 };
 const [{data:employee},catalog]=await Promise.all([
  client.from("employees").select("full_name,code").eq("id",entry.assigned_employee_id).maybeSingle(),
  loadBitacoraCatalog(client),
 ]);
 const meta=catalogOf(entry.kind,catalog);
 const photos=(data.photos??{}) as Record<string,string>;

 return <>
  <div className="no-print">
   <Heading
    title={meta?`${meta.number}. ${meta.title}`:"Bitácora"}
    description="Consultá los datos guardados, completá el seguimiento de oficina e imprimí la bitácora."
    actions={<><Link className="button secondary" href="/admin/operaciones/bitacoras"><ArrowLeft size={14} aria-hidden="true"/>Volver</Link><PrintButton label="Imprimir bitácora"/></>}
   />
   <Panel title="Seguimiento de oficina">
    <BitacoraOfficeForm
     id={entry.id}
     estado={entry.office_payload?.estado??"En revisión"}
     acciones={entry.office_payload?.acciones??""}
     resultado={entry.office_payload?.resultado??""}
    />
   </Panel>
  </div>
  <BitacoraPrintSheet
   kind={entry.kind}
   runDate={entry.run_date}
   employeeName={employee?.full_name??"Empleado"}
   employeeCode={employee?.code??""}
   payload={entry.payload}
   office={entry.office_payload}
   signatureEmployee={entry.signature_employee}
   signatureSupervisor={entry.signature_supervisor}
   photos={photos}
   catalog={catalog}
  />
 </>;
}
