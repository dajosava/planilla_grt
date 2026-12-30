import Link from "next/link";
import {Users,Wallet,Shield,Receipt,CheckCircle2,AlarmClock,Download,Eye,Gift,History,Printer} from "lucide-react";
import {requireRole} from "@/lib/auth";
import {Heading,Panel,CollapsiblePanel,Empty} from "@/components/admin-ui";
import {ActionForm} from "@/components/action-form";
import {KpiCard} from "@/components/ui/kpi-card";
import {Badge} from "@/components/ui/badge";
import {PayrollFlow,payrollActiveIndex} from "@/components/payroll-flow";
import {PayrollItemsDirectory,type PayrollListItem} from "@/components/payroll-items-directory";
import {SendPayslips} from "@/components/send-payslips";
import {createPayroll,closePayroll,deletePayroll} from "../actions";
import {DeletePayroll} from "@/components/delete-payroll";
import {mailConfigured} from "@/lib/mail/emailjs";
import {COMPANIES,parseCompany} from "@/lib/companies";
import {money,labels,todayCR} from "@/lib/format";
import {labelFortnight} from "@/lib/payroll";
import {pickPayrollIncapacity} from "@/lib/incapacities";
import {loadIncapacityActivity} from "@/lib/incapacities-data";
import {IncapacityPunchAlert} from "@/components/incapacity-alerts";
import {ManualLink} from "@/components/manuals";

function periodLabel(run:{period_start:string;period_end:string;kind?:string|null;status:string}){
 if(run.kind==="fortnight")return `${labelFortnight(run.period_start,run.period_end)} · ${labels[run.status]}`;
 return `${run.period_start.slice(0,7)} · ${labels[run.status]}`;
}

export default async function Page({searchParams}:{searchParams:Promise<{run?:string;empresa?:string}>}){
 const {client}=await requireRole("admin");
 const params=await searchParams;
 const company=parseCompany(params.empresa);
 const {data:runs,error}=await client.from("payroll_runs").select("*").eq("company",company).order("period_start",{ascending:false});
 if(error)throw new Error("No se pudo cargar la planilla");
 const selected=runs?.find(r=>r.id===params.run)??runs?.[0];
 const {data:items,error:itemError}=selected
  ?await client.from("payroll_items").select("*,payroll_ot_days(work_date,worked_hours,ot_hours)").eq("run_id",selected.id).order("employee_name")
  :{data:[],error:null};
 if(itemError)throw new Error("No se pudieron cargar los conceptos. Si acabás de migrar OT, recargá la página.");

 const list=items??[];
 const count=list.length;
 const reviewed=list.filter(i=>i.reviewed).length;
 const reviewPct=count?Math.round(reviewed*100/count):0;
 const totalNet=list.reduce((s,i)=>s+Number(i.net_cents),0);
 const totalSubsidy=list.reduce((s,i)=>s+Number(i.employer_subsidy_cents??0),0);
 const inRun=new Set(list.map(i=>i.employee_id));
 const activity=selected?.status==="draft"&&selected.kind==="fortnight"
  ?await loadIncapacityActivity(client,selected.period_start,selected.period_end)
  :{active:[],punches:[]};
 const pendingInc=activity.active.filter(c=>c.status==="pending"&&inRun.has(c.employee_id)).length;
 const totalAdvance=list.reduce((s,i)=>s+Number(i.base_cents),0);
 const totalExtras=list.reduce((s,i)=>
  s+Number(i.ot_amount_cents??0)
   +Number(i.ot_double_amount_cents??0)
   +Number(i.ot_triple_amount_cents??0)
   +Number((i as {rest_day_ot_amount_cents?:number|null}).rest_day_ot_amount_cents??0)
   +Number(i.double_amount_cents??0)
   +Number(i.holiday_ot_amount_cents??0)
   +Number(i.other_pay_cents??0),0);
 const totalCcss=list.reduce((s,i)=>s+Number(i.ccss_cents??0),0);
 const totalOtherDed=list.reduce((s,i)=>s+Number(i.shortage_cents??0)+Number(i.receipt_cents??0)+Number(i.other_deduction_cents??0),0);
 const pendingOt=list.filter(i=>i.ot_status==="pending");
 const pendingOtHours=pendingOt.reduce((s,i)=>s+Number(i.suggested_ot_hours??0),0);
 const hasExtras=totalExtras>0||pendingOt.length>0;
 const hasManualDeductions=totalOtherDed>0;
 const isDraft=selected?.status==="draft";
 const isClosed=selected?.status==="closed";

 const activeIndex=payrollActiveIndex({
  hasRun:!!selected,
  isDraft:!!isDraft,
  reviewed,
  total:count,
  hasExtras,
  hasManualDeductions,
 });

 return <>
  <Heading
   title="Planilla quincenal"
   leading={
    <nav className="company-tabs" aria-label="Sociedades">
     {COMPANIES.map(c=>(
      <Link key={c} className={c===company?"active":""} href={`/admin/planilla?empresa=${encodeURIComponent(c)}`}>{c}</Link>
     ))}
    </nav>
   }
   actions={<>
    <Link className="button secondary" href="/admin/planilla/aguinaldo"><Gift size={14} aria-hidden="true"/>Aguinaldo</Link>
    <Link className="button secondary" href="/admin/planilla/historial"><History size={14} aria-hidden="true"/>Historial de pagos</Link>
    <Link className="button secondary" href="/admin/empleados"><Users size={14} aria-hidden="true"/>Ver empleados</Link>
    <ManualLink id="corte-quincenal" label="Guía de cortes"/>
   </>}
  />

  <PayrollFlow activeIndex={activeIndex}/>

  <CollapsiblePanel title={`1 · Crear quincena · ${company}`} open={!selected}>
   <p className="muted small">Solo incluye empleados activos de <strong>{company}</strong>. Adelanto = salario/2 y CCSS 10.83%. Las horas extra se calculan desde asistencia y quedan pendientes de aprobar.</p>
   <ActionForm action={createPayroll} submit={`Crear quincena · ${company}`}>
    <input type="hidden" name="company" value={company}/>
    <label>Mes<input name="month" type="month" defaultValue={todayCR().slice(0,7)} required/></label>
    <label>Quincena<select name="half" defaultValue={Number(todayCR().slice(8,10))<=14?"1":"2"} required>
     <option value="1">1ª (último día mes ant. → 14)</option>
     <option value="2">2ª (15 → penúltimo día del mes)</option>
    </select></label>
   </ActionForm>
  </CollapsiblePanel>

  {!selected?<Empty text={`Todavía no hay quincenas de ${company}. Creá la primera arriba.`}/>:<>
   <div className="period-tabs" role="tablist" aria-label={`Quincenas de ${company}`}>
    {runs?.map(r=><Link key={r.id} className={r.id===selected.id?"active":""} href={`/admin/planilla?empresa=${encodeURIComponent(company)}&run=${r.id}`}>{periodLabel(r)}</Link>)}
   </div>

   <p className="payroll-period-banner">
    <strong>{company} · {labelFortnight(selected.period_start,selected.period_end)}</strong>
    <Badge tone={isClosed?"approved":"pending"}>{labels[selected.status]}</Badge>
   </p>

   {isDraft&&pendingOt.length>0&&(
    <div className="alert error" role="alert">
     <strong>⚠ Horas extra pendientes de aprobar:</strong>{" "}
     {pendingOt.length} empleado(s) · {pendingOtHours.toFixed(2)} h sugeridas desde asistencia (límites 8/7/6 h según jornada).
     No podés cerrar la quincena hasta aprobarlas o rechazarlas.
    </div>
   )}

   {pendingInc>0&&(
    <p className="alert error inc-alert" role="alert">
     <strong>⚠ {pendingInc===1?"1 incapacidad pendiente":`${pendingInc} incapacidades pendientes`} en esta quincena.</strong>{" "}
     <Link className="text-link" href="/admin/incapacidades">Revisar en Incapacidades</Link> antes de cerrar.
    </p>
   )}
   <IncapacityPunchAlert punches={activity.punches.filter(p=>inRun.has(p.employee_id))}/>

   <div className="stats payroll-stats">
    <KpiCard
     label="Empleados en nómina" value={count} tone="navy" icon={<Users size={18}/>}
     sub={<>{reviewed} de {count} revisados · {reviewPct}%</>}
     progress={reviewPct}
    />
    <KpiCard
     label="Extras por aprobar" value={pendingOt.length} tone={pendingOt.length?"danger":"navy"} icon={<AlarmClock size={18}/>}
     sub={pendingOt.length?`${pendingOtHours.toFixed(2)} h sugeridas`:"Sin pendientes"}
    />
    <KpiCard
     label="Neto a pagar" value={money(totalNet)} tone="green" icon={<Wallet size={18}/>}
     sub={<>Adelantos {money(totalAdvance)}{totalExtras>0?<> · extras {money(totalExtras)}</>:null}{totalSubsidy>0?<> · subsidios {money(totalSubsidy)}</>:null}</>}
     title="Total a depositar en esta quincena"
    />
    <KpiCard
     label="CCSS (10.83%)" value={money(totalCcss)} tone="amber" icon={<Shield size={18}/>}
     sub="Sobre adelanto + extras + feriados + otros pagos"
    />
    <KpiCard
     label="Otras deducciones" value={money(totalOtherDed)} tone={totalOtherDed>0?"danger":"navy"} icon={<Receipt size={18}/>}
     sub="Faltantes, facturas y otras"
    />
   </div>

   <Panel
    title="2 · Empleados · extras y deducciones"
    action={isClosed?<Badge tone="approved"><CheckCircle2 size={12}/> Cerrada</Badge>:undefined}
   >
    {!list.length?<Empty text="Sin empleados en esta quincena."/>:(
     <PayrollItemsDirectory
      items={list.map((i):PayrollListItem=>({
       ...pickPayrollIncapacity(i),
       id:i.id,
       employee_name:i.employee_name,
       employee_code:i.employee_code,
       base_cents:Number(i.base_cents),
       absence_days:Number(i.absence_days??0),
       absence_deduction_cents:Number(i.absence_deduction_cents??0),
       hourly_rate_cents:i.hourly_rate_cents==null?null:Number(i.hourly_rate_cents),
       ot_hours:i.ot_hours==null?null:Number(i.ot_hours),
       ot_amount_cents:i.ot_amount_cents==null?null:Number(i.ot_amount_cents),
       ot_double_hours:i.ot_double_hours==null?null:Number(i.ot_double_hours),
       ot_double_amount_cents:i.ot_double_amount_cents==null?null:Number(i.ot_double_amount_cents),
       ot_triple_hours:i.ot_triple_hours==null?null:Number(i.ot_triple_hours),
       ot_triple_amount_cents:i.ot_triple_amount_cents==null?null:Number(i.ot_triple_amount_cents),
       double_hours:i.double_hours==null?null:Number(i.double_hours),
       double_amount_cents:i.double_amount_cents==null?null:Number(i.double_amount_cents),
       holiday_ot_hours:i.holiday_ot_hours==null?null:Number(i.holiday_ot_hours),
       holiday_ot_amount_cents:i.holiday_ot_amount_cents==null?null:Number(i.holiday_ot_amount_cents),
       rest_day_ot_hours:(i as {rest_day_ot_hours?:number|null}).rest_day_ot_hours==null
        ?null
        :Number((i as {rest_day_ot_hours?:number|null}).rest_day_ot_hours),
       rest_day_ot_amount_cents:(i as {rest_day_ot_amount_cents?:number|null}).rest_day_ot_amount_cents==null
        ?null
        :Number((i as {rest_day_ot_amount_cents?:number|null}).rest_day_ot_amount_cents),
       other_pay_cents:i.other_pay_cents==null?null:Number(i.other_pay_cents),
       ccss_cents:i.ccss_cents==null?null:Number(i.ccss_cents),
       shortage_cents:i.shortage_cents==null?null:Number(i.shortage_cents),
       receipt_cents:i.receipt_cents==null?null:Number(i.receipt_cents),
       other_deduction_cents:i.other_deduction_cents==null?null:Number(i.other_deduction_cents),
       net_cents:Number(i.net_cents),
       note:i.note??null,
       reviewed:!!i.reviewed,
       exempt_from_ccss:!!i.exempt_from_ccss,
       ot_status:i.ot_status??null,
       suggested_ot_hours:i.suggested_ot_hours==null?null:Number(i.suggested_ot_hours),
       payroll_ot_days:(i.payroll_ot_days??[]) as PayrollListItem["payroll_ot_days"],
       pay_by_hours:!!(i as {pay_by_hours?:boolean}).pay_by_hours,
       ordinary_hours:(i as {ordinary_hours?:number|null}).ordinary_hours==null
        ?null
        :Number((i as {ordinary_hours?:number|null}).ordinary_hours),
      }))}
      isDraft={!!isDraft}
      runId={selected.id}
     />
    )}
   </Panel>

   {isDraft?(
    <CollapsiblePanel title="3 · Cerrar y pagar" open={reviewed===count&&count>0&&pendingOt.length===0}>
     {pendingOt.length>0?(
      <p className="alert error">Hay {pendingOt.length} empleado(s) con horas extra pendientes de aprobar.</p>
     ):reviewed<count?(
      <p className="alert">Faltan {count-reviewed} empleado(s) por revisar antes de cerrar.</p>
     ):(
      <p className="muted">Todo revisado. Al cerrar se bloquea la quincena de {company} y podés descargar el reporte.</p>
     )}
     <p className="payroll-close-total">Neto a depositar ({company}): <strong className="amount">{money(totalNet)}</strong></p>
     <div className="button-row" style={{marginBottom:14}}>
      <a className="button secondary" href={"/admin/planilla/"+selected.id+"/reporte"}>
       <Eye size={14} aria-hidden="true"/>Vista previa de comprobantes
      </a>
     </div>
     <ActionForm action={closePayroll} submit="Cerrar quincena y habilitar pago">
      <input type="hidden" name="id" value={selected.id}/>
     </ActionForm>
     <div className="button-row" style={{marginTop:14}}>
      <DeletePayroll
       id={selected.id}
       company={company}
       periodLabel={labelFortnight(selected.period_start,selected.period_end)}
       status={selected.status}
       action={deletePayroll}
      />
     </div>
    </CollapsiblePanel>
   ):(
    <Panel title="3 · Pago y comprobantes">
     <p className="muted">Quincena de {company} cerrada. Podés imprimir comprobantes, descargar CSV o enviar cada colilla al correo del empleado (vía EmailJS / Gmail).</p>
     <SendPayslips
      runId={selected.id}
      mailReady={mailConfigured()}
      stats={{
       total:list.length,
       sent:list.filter(i=>i.email_status==="sent").length,
       pending:list.filter(i=>!i.email_status||i.email_status==="pending").length,
       failed:list.filter(i=>i.email_status==="failed").length,
       skipped:list.filter(i=>i.email_status==="skipped").length,
      }}
     />
     <div className="button-row">
      <a className="button" href={"/admin/planilla/"+selected.id+"/reporte"}>Comprobantes / PDF</a>
      <a className="button secondary" href={"/admin/planilla/"+selected.id+"/reporte"}><Printer size={14} aria-hidden="true"/>Lista para banco (imprimir)</a>
      <a className="button secondary" href={"/api/reportes/"+selected.id}><Download size={14} aria-hidden="true"/>CSV para Excel / banco</a>
      <DeletePayroll
       id={selected.id}
       company={company}
       periodLabel={labelFortnight(selected.period_start,selected.period_end)}
       status={selected.status}
       action={deletePayroll}
      />
     </div>
    </Panel>
   )}
  </>}
 </>;
}
