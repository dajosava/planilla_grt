import {employees} from "@/lib/data";
import {todayCR} from "@/lib/format";
import {EmployeesBoard,type EmployeeListItem} from "@/components/employees-board";
import {type HolidayItem} from "@/components/holidays-calendar";
import {isCompany} from "@/lib/companies";
import {requireRole} from "@/lib/auth";
import {syncVacationAccrual} from "@/lib/vacation-accrual";

const TABS=["registrar","pin","vacaciones","feriados"] as const;
type TabId=(typeof TABS)[number];

function isTab(v:unknown):v is TabId{
 return typeof v==="string"&&(TABS as readonly string[]).includes(v);
}

export default async function Page({
 searchParams,
}:{
 searchParams:Promise<{area?:string;tab?:string;year?:string}>;
}){
 const {client:accrualClient}=await requireRole("admin");
 await syncVacationAccrual(accrualClient);
 const list=await employees();
 const params=await searchParams;
 const tab=isTab(params.tab)?params.tab:null;
 const area=typeof params.area==="string"&&isCompany(params.area)?params.area:null;
 const today=todayCR();
 const yearRaw=Number(params.year);
 const holidayYear=Number.isFinite(yearRaw)&&yearRaw>=2000&&yearRaw<=2100
  ?Math.trunc(yearRaw)
  :Number(today.slice(0,4));

 let holidays:HolidayItem[]=[];
 try{
  const {client}=await requireRole("admin");
  const {data}=await client.rpc("list_holidays",{p_year:holidayYear});
  if(data&&typeof data==="object"&&Array.isArray((data as {holidays?:unknown}).holidays)){
   holidays=((data as {holidays:Record<string,unknown>[]}).holidays).map(h=>({
    date:String(h.date??"").slice(0,10),
    name:String(h.name??"Feriado"),
   })).filter(h=>/^\d{4}-\d{2}-\d{2}$/.test(h.date));
  }
 }catch{/* RPC aún no migrado */}

 const directory:EmployeeListItem[]=list.map(e=>({
  id:e.id,
  code:e.code,
  full_name:e.full_name,
  cedula:e.cedula??null,
  email:e.email??null,
  department:e.department,
  position:e.position,
  hired_on:e.hired_on,
  monthly_salary_cents:Number(e.monthly_salary_cents),
  hours_per_month:e.hours_per_month==null?null:Number(e.hours_per_month),
  vacation_balance:Number(e.vacation_balance),
  vacation_initial_balance:e.vacation_initial_balance==null?null:Number(e.vacation_initial_balance),
  vacation_legal_days:e.vacation_legal_days==null?null:Number(e.vacation_legal_days),
  vacation_computable_days:e.vacation_computable_days==null?null:Number(e.vacation_computable_days),
  vacation_accrual_start_date:e.vacation_accrual_start_date?String(e.vacation_accrual_start_date).slice(0,10):null,
  vacation_auto_accrual:e.vacation_auto_accrual==null?null:!!e.vacation_auto_accrual,
  vacation_settlement_days:e.vacation_settlement_days==null?null:Number(e.vacation_settlement_days),
  exempt_from_ccss:!!e.exempt_from_ccss,
  pay_by_hours:!!(e as {pay_by_hours?:boolean}).pay_by_hours,
  night_shift:!!(e as {night_shift?:boolean}).night_shift,
  hourly_rate_cents:Number((e as {hourly_rate_cents?:number}).hourly_rate_cents??0),
  active:!!e.active,
 }));

 const initialTab=tab==="registrar"?"create":tab;

 return (
  <EmployeesBoard
   employees={directory}
   today={today}
   initialArea={area}
   initialTab={initialTab}
   holidayYear={holidayYear}
   holidays={holidays}
  />
 );
}
