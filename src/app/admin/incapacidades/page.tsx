import {requireRole} from "@/lib/auth";
import {employees} from "@/lib/data";
import {titleCaseName,todayCR} from "@/lib/format";
import {dateSchema} from "@/lib/schemas";
import {addDays,INCAPACITY_MIGRATION,type IncapacityPunch} from "@/lib/incapacities";
import {loadIncapacities} from "@/lib/incapacities-data";
import {Heading} from "@/components/admin-ui";
import {IncapacityBoard} from "@/components/incapacity-board";
import {ManualLink} from "@/components/manuals";

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {client}=await requireRole("admin");
 const q=await searchParams;
 const one=(k:string)=>typeof q[k]==="string"?q[k] as string:"";
 const date=(k:string)=>dateSchema.safeParse(one(k)).success?one(k):"";
 const today=todayCR();
 const [list,loaded,punches,runs]=await Promise.all([
  employees(),
  loadIncapacities(client),
  client.rpc("list_incapacity_punches",{p_from:addDays(today,-60),p_to:today}),
  client.from("payroll_runs").select("company,period_start,period_end").eq("kind","fortnight").eq("status","closed").order("period_start",{ascending:false}).limit(150),
 ]);
 if(loaded.missing)return <p className="alert error" role="alert">Para usar Incapacidades, aplicá en Supabase las migraciones 202612290001_unjustified_absences.sql y {INCAPACITY_MIGRATION}.</p>;
 if(loaded.error)throw new Error("No se pudieron cargar las incapacidades");
 const type=one("tipo");
 return <>
  <Heading title="Incapacidades" leading={<p className="muted page-heading-desc">Registrá boletas de la CCSS y del INS. Al aprobarlas, la quincena rebaja esos días del salario y suma el subsidio patronal que corresponda.</p>} actions={<ManualLink id="incapacidades"/>}/>
  <IncapacityBoard
   today={today}
   employees={list.filter(e=>e.active).map(e=>({id:e.id,code:e.code,full_name:titleCaseName(e.full_name),department:e.department,monthly_salary_cents:Number(e.monthly_salary_cents??0),pay_by_hours:!!e.pay_by_hours}))}
   records={loaded.records}
   punches={(Array.isArray(punches.data)?punches.data:[]) as IncapacityPunch[]}
   closed={(runs.data??[]).map(r=>({company:r.company,start:r.period_start,end:r.period_end}))}
   prefill={{type:type==="INS"||type==="CCSS"?type:undefined,employee:one("empleado"),from:date("desde"),to:date("hasta")}}
  />
 </>;
}
