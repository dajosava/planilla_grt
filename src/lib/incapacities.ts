import {csvCell,fortnightBounds,fortnightEndOf} from "@/lib/payroll";

/** Reglas espejo de 202612290002_incapacities.sql. El cálculo oficial ocurre en la base. */
export type IncapacityType="CCSS"|"INS";
export type IncapacityStatus="pending"|"approved"|"cancelled";

export const EMPLOYER_SUBSIDY_DAYS=3;
export const INS_FIRST_STAGE_DAYS=45;
/** Ventana en la que se exige indicar si la boleta es nueva o prórroga. */
export const CONTINUITY_WINDOW_DAYS=30;
export const MAX_INCAPACITY_DAYS=730;
export const MAX_DOCUMENT_BYTES=4*1024*1024;
export const DOCUMENT_MIMES=["application/pdf","image/jpeg","image/png","image/webp"] as const;
export const INCAPACITY_MIGRATION="202612290002_incapacities.sql";

export type IncapacityRecord={
 id:string;
 employee_id:string;
 employee_name:string;
 employee_code:string;
 cedula:string;
 department:string;
 incapacity_type:IncapacityType;
 certificate_number:string;
 start_date:string;
 end_date:string;
 total_days:number;
 parent_incapacity_id:string|null;
 prior_days:number;
 pay_by_hours:boolean;
 monthly_base_cents:number;
 ins_minimum_daily_cents:number|null;
 employer_subsidy_cents:number;
 external_subsidy_cents:number;
 document_url:string|null;
 skip_closed_periods:boolean;
 note:string;
 status:IncapacityStatus;
};

export type IncapacityPunch={
 session_id:string;
 employee_id:string;
 full_name:string;
 code:string;
 started_at:string;
 ended_at:string|null;
 work_date:string;
 incapacity_id:string;
 incapacity_type:IncapacityType;
 certificate_number:string;
 status:IncapacityStatus;
};

export function addDays(date:string,days:number){
 return new Date(Date.parse(date+"T00:00:00Z")+days*86400000).toISOString().slice(0,10);
}
export function calendarDays(start:string,end:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||end<start)return 0;
 return Math.round((Date.parse(end)-Date.parse(start))/86400000)+1;
}
export function shortDate(date:string){
 const [y,m,d]=date.split("-");
 return `${d}/${m}/${y}`;
}
export const incapacityDailyCents=(monthly:number)=>Math.round(monthly/30);

export type IncapacityCalc={
 days:number;
 salaryCents:number;
 employerDays:number;
 employerCents:number;
 externalCents:number;
 uncoveredCents:number;
 /** Días INS desde el 46 que no se estiman por faltar el salario mínimo. */
 unestimatedDays:number;
};

/** firstDay = posición del primer día del tramo dentro de la cadena de prórrogas. */
export function calcIncapacity(type:IncapacityType,monthly:number,days:number,firstDay=1,insMinimum:number|null=null):IncapacityCalc{
 const n=Math.max(0,Math.floor(days)||0);
 const base=Math.max(0,monthly||0);
 const salaryCents=Math.round(base*n/30);
 let employerDays=0,employerCents=0,externalCents=0,unestimatedDays=0;
 if(type==="CCSS"){
  const early=Math.min(n,Math.max(0,EMPLOYER_SUBSIDY_DAYS+1-firstDay));
  employerDays=base>0?early:0;
  employerCents=Math.round(base*early*50/3000);
  externalCents=Math.round(base*(n-early)*60/3000);
 }else{
  const early=Math.min(n,Math.max(0,INS_FIRST_STAGE_DAYS+1-firstDay));
  const late=n-early;
  const daily=base/30;
  let raw=base*early*60/3000;
  if(insMinimum&&insMinimum>0&&base>0)raw+=late*(Math.min(daily,insMinimum)+Math.max(daily-insMinimum,0)*0.67);
  else unestimatedDays=late;
  externalCents=Math.round(raw);
 }
 return {days:n,salaryCents,employerDays,employerCents,externalCents,unestimatedDays,
  uncoveredCents:Math.max(0,salaryCents-employerCents-externalCents)};
}

type Span=Pick<IncapacityRecord,"incapacity_type"|"start_date"|"end_date"|"prior_days"|"monthly_base_cents"|"ins_minimum_daily_cents">;

export function calcSpan(r:Span,from=r.start_date,to=r.end_date){
 const start=from>r.start_date?from:r.start_date;
 const end=to<r.end_date?to:r.end_date;
 const days=calendarDays(start,end);
 const first=r.prior_days+(days?calendarDays(r.start_date,start):1);
 return {start,end,first,...calcIncapacity(r.incapacity_type,r.monthly_base_cents,days,first,r.ins_minimum_daily_cents)};
}

function fortnightStartOf(end:string){
 return fortnightBounds(end.slice(0,7),end.endsWith("-14")?1:2).start;
}

/** Reparte una incapacidad entre las quincenas de planilla. */
export function splitByFortnight(r:Span){
 const out:(ReturnType<typeof calcSpan>&{periodStart:string;periodEnd:string;deductionCents:number})[]=[];
 const total=calendarDays(r.start_date,r.end_date);
 if(!total||total>MAX_INCAPACITY_DAYS)return out;
 const advance=Math.round(r.monthly_base_cents/2);
 for(let cursor=r.start_date;cursor<=r.end_date;){
  const periodEnd=fortnightEndOf(cursor);
  const periodStart=fortnightStartOf(periodEnd);
  const part=calcSpan(r,periodStart,periodEnd);
  const deductionCents=part.days>=calendarDays(periodStart,periodEnd)?advance:Math.min(advance,Math.round(advance*2*part.days/30));
  out.push({...part,periodStart,periodEnd,deductionCents});
  cursor=addDays(periodEnd,1);
 }
 return out;
}

/** Boletas que pueden prorrogarse: mismo empleado y tipo, anteriores y sin otra prórroga. */
export function extensionCandidates(records:IncapacityRecord[],employeeId:string,type:IncapacityType,start:string){
 const extended=new Set(records.filter(r=>r.status!=="cancelled"&&r.parent_incapacity_id).map(r=>r.parent_incapacity_id));
 return records
  .filter(r=>r.employee_id===employeeId&&r.incapacity_type===type&&r.status!=="cancelled"&&!extended.has(r.id)&&(!start||r.end_date<start))
  .sort((a,b)=>b.end_date.localeCompare(a.end_date));
}

export function recentIncapacity(records:IncapacityRecord[],employeeId:string,type:IncapacityType,start:string){
 if(!calendarDays(start,start))return null;
 const limit=addDays(start,-CONTINUITY_WINDOW_DAYS);
 return records
  .filter(r=>r.employee_id===employeeId&&r.incapacity_type===type&&r.status!=="cancelled"&&r.end_date>=limit&&r.end_date<start)
  .sort((a,b)=>b.end_date.localeCompare(a.end_date))[0]??null;
}

export function monthRange(month:string){
 const [y,m]=month.split("-").map(Number);
 const last=new Date(Date.UTC(y,m,0)).getUTCDate();
 return {start:`${month}-01`,end:`${month}-${String(last).padStart(2,"0")}`};
}

/** Incapacidades aprobadas recortadas al mes calendario. */
export function monthlyIncapacityReport(records:IncapacityRecord[],month:string,company?:string){
 const {start,end}=monthRange(month);
 return records
  .filter(r=>r.status==="approved"&&r.start_date<=end&&r.end_date>=start&&(!company||r.department===company))
  .map(r=>({record:r,...calcSpan(r,start,end)}))
  .sort((a,b)=>a.record.employee_name.localeCompare(b.record.employee_name)||a.start.localeCompare(b.start));
}

export function monthlyReportCsv(rows:ReturnType<typeof monthlyIncapacityReport>,month:string){
 const crc=(c:number)=>(c/100).toFixed(2);
 const table=[
  ["Mes","Sociedad","Código","Cédula","Empleado","Tipo","Boleta","Desde","Hasta","Días en el mes","Día inicial del caso","Días con subsidio patronal","Salario de referencia de esos días","Subsidio patronal (no salarial)","Subsidio externo estimado","Observación"],
  ...rows.map(({record:r,...p})=>[
   month,r.department,r.employee_code,r.cedula,r.employee_name,r.incapacity_type,r.certificate_number,p.start,p.end,
   p.days,p.first,p.employerDays,crc(p.salaryCents),crc(p.employerCents),crc(p.externalCents),
   [p.unestimatedDays?`${p.unestimatedDays} día(s) INS sin estimar`:"",r.skip_closed_periods?"Incluye días de una quincena cerrada sin ajustar":""].filter(Boolean).join(". "),
  ]),
 ];
 return "\uFEFF"+table.map(row=>row.map(csvCell).join(",")).join("\r\n");
}

/* ---- Campos de incapacidad en payroll_items ---- */
export const PAYROLL_INCAPACITY_FIELDS=[
 "incapacity_ccss_days","incapacity_ins_days","incapacity_ccss_deduction_cents","incapacity_ins_deduction_cents",
 "employer_subsidy_days","employer_subsidy_cents","ccss_subsidy_cents","ins_subsidy_cents",
] as const;
export type PayrollIncapacity=Partial<Record<(typeof PAYROLL_INCAPACITY_FIELDS)[number],number|null>>;

export function pickPayrollIncapacity(row:PayrollIncapacity):Record<(typeof PAYROLL_INCAPACITY_FIELDS)[number],number>{
 return Object.fromEntries(PAYROLL_INCAPACITY_FIELDS.map(k=>[k,Number(row[k]??0)])) as Record<(typeof PAYROLL_INCAPACITY_FIELDS)[number],number>;
}

export function incapacitySummary(row:PayrollIncapacity){
 const v=pickPayrollIncapacity(row);
 return {...v,days:v.incapacity_ccss_days+v.incapacity_ins_days,cut:v.incapacity_ccss_deduction_cents+v.incapacity_ins_deduction_cents};
}

export function externalSubsidyNote(row:PayrollIncapacity,fmt:(c:number)=>string){
 const v=pickPayrollIncapacity(row);
 const parts=[v.ccss_subsidy_cents?`CCSS ${fmt(v.ccss_subsidy_cents)}`:"",v.ins_subsidy_cents?`INS ${fmt(v.ins_subsidy_cents)}`:""].filter(Boolean);
 return parts.length?`Subsidio externo estimado por incapacidad: ${parts.join(" · ")}. Lo paga directamente la institución y no está incluido en este pago.`:"";
}
