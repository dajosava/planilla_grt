import {requireAdminApi} from "@/lib/auth";
import {csvCell} from "@/lib/payroll";
import {z} from "zod";

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
 const auth=await requireAdminApi();
 if("error" in auth)return auth.error;
 const {client}=auth;
 const {id}=await params;
 if(!z.uuid().safeParse(id).success)return new Response("No encontrado",{status:404});
 const {data:run}=await client.from("payroll_runs").select("period_start,period_end,kind").eq("id",id).eq("status","closed").single();
 if(!run)return new Response("No encontrado",{status:404});
 const {data,error}=await client.from("payroll_items").select("*").eq("run_id",id).order("employee_name");
 if(error)return new Response("No se pudo generar el reporte",{status:500});
 const rows=[
  ["Código","Empleado","Adelanto CRC","Valor hora","Horas simples","Monto simples","Horas dobles","Monto dobles","Horas triples","Monto triples","Horas no descanso","Monto no descanso","Horas ordinarias feriado","Recargo/pago feriado","Horas extra feriado","Monto extra feriado 3x","Otros pagos","CCSS","Faltantes","Facturas","Otras deducciones","Neto CRC","Detalle","Días ausencia injustificada","Rebajo ausencias (ya restado del adelanto)","Salario sujeto a cargas","Días incapacidad CCSS","Días incapacidad INS","Rebajo incapacidad (ya restado del adelanto)","Subsidio patronal (no salarial)","Subsidio externo CCSS estimado","Subsidio externo INS estimado"],
  ...(data??[]).map(i=>[
   i.employee_code,i.employee_name,
   (i.base_cents/100).toFixed(2),
   ((i.hourly_rate_cents??0)/100).toFixed(2),
   String(i.ot_hours??0),
   ((i.ot_amount_cents??0)/100).toFixed(2),
   String(i.ot_double_hours??0),
   ((i.ot_double_amount_cents??0)/100).toFixed(2),
   String(i.ot_triple_hours??0),
   ((i.ot_triple_amount_cents??0)/100).toFixed(2),
   String((i as {rest_day_ot_hours?:number}).rest_day_ot_hours??0),
   (((i as {rest_day_ot_amount_cents?:number}).rest_day_ot_amount_cents??0)/100).toFixed(2),
   String(i.double_hours??0),
   ((i.double_amount_cents??0)/100).toFixed(2),
   String(i.holiday_ot_hours??0),
   ((i.holiday_ot_amount_cents??0)/100).toFixed(2),
   ((i.other_pay_cents??0)/100).toFixed(2),
   ((i.ccss_cents??0)/100).toFixed(2),
   ((i.shortage_cents??0)/100).toFixed(2),
   ((i.receipt_cents??0)/100).toFixed(2),
   ((i.other_deduction_cents??0)/100).toFixed(2),
   (i.net_cents/100).toFixed(2),
   i.note,
   String(i.absence_days??0),
   (Number(i.absence_deduction_cents??0)/100).toFixed(2),
   ((Number(i.base_cents)+Number(i.addition_cents??0))/100).toFixed(2),
   String(i.incapacity_ccss_days??0),
   String(i.incapacity_ins_days??0),
   ((Number(i.incapacity_ccss_deduction_cents??0)+Number(i.incapacity_ins_deduction_cents??0))/100).toFixed(2),
   (Number(i.employer_subsidy_cents??0)/100).toFixed(2),
   (Number(i.ccss_subsidy_cents??0)/100).toFixed(2),
   (Number(i.ins_subsidy_cents??0)/100).toFixed(2),
  ]),
 ];
 const name=`planilla-${run.period_start}_${run.period_end}.csv`;
 return new Response("\uFEFF"+rows.map(r=>r.map(csvCell).join(",")).join("\r\n"),{
  headers:{
   "Content-Type":"text/csv; charset=utf-8",
   "Content-Disposition":`attachment; filename="${name}"`,
   "Cache-Control":"private, no-store",
  },
 });
}
