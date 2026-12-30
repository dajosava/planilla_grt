import {notFound} from "next/navigation";
import {z} from "zod";
import {requireRole} from "@/lib/auth";
import {PrintButton} from "@/components/print-button";
import {mailConfigured} from "@/lib/mail/emailjs";
import {
 formatSlipPeriod,
 linesFromPayrollItem,
} from "@/components/comprobante-pago";
import {
 ComprobantesPreview,
 type ComprobantePreviewItem,
} from "@/components/comprobantes-preview";

export default async function Report({params}:{params:Promise<{id:string}>}){
 const {client}=await requireRole("admin");
 const {id}=await params;
 if(!z.uuid().safeParse(id).success)notFound();
 const {data:run}=await client.from("payroll_runs").select("*").eq("id",id).in("status",["draft","closed"]).single();
 if(!run)notFound();
 const isDraft=run.status==="draft";

 const {data,error}=await client
  .from("payroll_items")
  .select("*,employees:employee_id(position,department,email)")
  .eq("run_id",id)
  .order("employee_name");
 if(error)throw new Error("No se pudo generar el reporte");

 const company=String(run.company??"Gasolinera");
 const companyTitle=`GASOLINERA RÍO TEMPISQUE · ${company.toUpperCase()}`;
 const periodo=formatSlipPeriod(run.period_start,run.period_end);
 const raw=data??[];

 const items:ComprobantePreviewItem[]=raw.map(i=>{
  const emp=Array.isArray(i.employees)?i.employees[0]:i.employees;
  const position=String((emp as {position?:string}|null)?.position??"");
  const department=String((emp as {department?:string}|null)?.department??company);
  const employeeEmail=(
   String(i.employee_email||"").trim()
   ||String((emp as {email?:string}|null)?.email||"").trim()
  ).toLowerCase();
  const {income,deductions,info}=linesFromPayrollItem(i);
  const extras=Number(i.ot_amount_cents??0)
   +Number(i.ot_double_amount_cents??0)
   +Number(i.ot_triple_amount_cents??0)
   +Number((i as {rest_day_ot_amount_cents?:number|null}).rest_day_ot_amount_cents??0)
   +Number(i.double_amount_cents??0)
   +Number(i.holiday_ot_amount_cents??0)
   +Number(i.other_pay_cents??0);
  const otherDed=Number(i.shortage_cents??0)+Number(i.receipt_cents??0)+Number(i.other_deduction_cents??0);
  return {
   id:i.id,
   employee_code:i.employee_code,
   employee_name:i.employee_name,
   employee_email:employeeEmail,
   email_status:i.email_status==null?null:String(i.email_status),
   base_cents:Number(i.base_cents),
   extras_cents:extras,subsidy_cents:Number(i.employer_subsidy_cents??0),
   ccss_cents:Number(i.ccss_cents??0),
   other_ded_cents:otherDed,
   net_cents:Number(i.net_cents),
   slip:{
    companyName:companyTitle,
    employeeName:i.employee_name,
    employeeCode:i.employee_code,
    department,
    position,
    section:company,
    periodLabel:periodo,
    income,
    deductions,info,
    note:i.note,
   },
  };
 });

 const totalNet=items.reduce((s,i)=>s+i.net_cents,0);

 return <article className="report">
  <div className="report-toolbar no-print">
   <div>
    <p className="eyebrow">{isDraft?"VISTA PREVIA DE COMPROBANTES":"REPORTE CERRADO"} · RÍO TEMPISQUE</p>
    <h2 className="report-context-title">{company}</h2>
    <p>Período: {periodo} · Moneda: CRC{isDraft?" · Borrador (aún no cerrado)":""}</p>
   </div>
   <div className="button-row" style={{margin:0}}>
    <PrintButton mode="bank" label="Imprimir lista para banco"/>
    <PrintButton mode="slips" label="Imprimir / guardar PDF"/>
   </div>
  </div>
  {isDraft&&(
   <p className="alert no-print" role="status">
    Esta quincena sigue en borrador. Los montos pueden cambiar si editás extras o deducciones antes de cerrar.
   </p>
  )}

  <ComprobantesPreview
   items={items}
   totalNet={totalNet}
   isDraft={isDraft}
   mailReady={mailConfigured()}
   company={company}
   periodLabel={periodo}
  />
 </article>;
}
