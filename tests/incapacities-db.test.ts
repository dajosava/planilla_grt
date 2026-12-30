import {PGlite} from "@electric-sql/pglite";
import {pgcrypto} from "@electric-sql/pglite/contrib/pgcrypto";
import {readFileSync,readdirSync} from "node:fs";
import {afterAll,beforeAll,describe,expect,it} from "vitest";
import {calcIncapacity,splitByFortnight,type IncapacityType} from "../src/lib/incapacities";

const admin="11111111-1111-4111-8111-111111111111";
const kiosk="22222222-2222-4222-8222-222222222222";
let db:PGlite;
let seq=0;
const asUser=(id:string)=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`);
async function rpc<T=string>(name:string,args:unknown[]){
 const marks=args.map((_,i)=>`$${i+1}`).join(",");
 return (await db.query<{v:T}>(`select public.${name}(${marks}) v`,args)).rows[0].v;
}
async function employee(extra:unknown[]=[]){
 seq++;
 return rpc("create_employee",[`I${seq}`,"Empleado incapacidad","Transporte","Chofer",45000000,"1234",10,"2025-01-15",`5012345${String(seq).padStart(2,"0")}`,`i${seq}@grt.com`,...extra]);
}
type Opts={cont?:string;parent?:string;prior?:number;ref?:number;min?:number;skip?:boolean;cert?:string};
const add=(e:string,type:IncapacityType,from:string,to:string,o:Opts={})=>
 rpc("create_incapacity",[e,type,o.cert??`B${++seq}`,from,to,o.cont??null,o.parent??null,o.prior??0,o.ref??null,o.min??null,o.skip??false]);
async function approved(...args:Parameters<typeof add>){const id=await add(...args);await rpc("approve_incapacity",[id]);return id;}
const run=(month:string,half:number)=>rpc("create_payroll_fortnight",[month,half,"Transporte"]);
async function item(r:string,e:string){
 const row=(await db.query<Record<string,unknown>>("select * from public.payroll_items where run_id=$1 and employee_id=$2",[r,e])).rows[0];
 return new Proxy(row,{get:(t,k:string)=>["id","reviewed","ot_status"].includes(k)?t[k]:Number(t[k])}) as Record<string,number>&{id:string};
}
async function close(r:string){
 for(const {id} of (await db.query<{id:string}>("select id from public.payroll_items where run_id=$1",[r])).rows)
  await rpc("update_payroll_item",[id,0,0,0,0,0,0,"Revisado",true]);
 await rpc("close_payroll",[r]);
}
const ccss=(b:number)=>Math.round(b*0.1083);

beforeAll(async()=>{
 db=new PGlite({extensions:{pgcrypto}});
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,public to authenticated,anon;grant execute on function auth.uid() to authenticated;
 insert into auth.users values ('${admin}'),('${kiosk}');`);
 for(const f of readdirSync("supabase/migrations").sort())await db.exec(readFileSync("supabase/migrations/"+f,"utf8"));
 await db.exec(`insert into public.profiles values('${admin}','Admin','admin'),('${kiosk}','Tablet','kiosk');`);
 await asUser(admin);
},30000);
afterAll(async()=>{await db?.close()});

describe("incapacidades en base de datos",()=>{
 it("coincide con el cálculo de la interfaz",async()=>{
  await db.exec("reset role");
  for(const [type,m,first,days,min] of [["CCSS",45000000,1,5,null],["CCSS",41975593,3,7,null],["CCSS",41975593,9,2,null],["INS",45000000,1,5,null],["INS",45000000,40,20,1200000],["INS",30000000,50,4,1200000],["INS",45000000,44,6,null]] as const){
   const k=(await db.query<Record<string,number>>("select * from public._incapacity_calc($1,$2,$3,$4,$5)",[type,m,first,days,min])).rows[0];
   const c=calcIncapacity(type,m,days,first,min);
   expect([Number(k.employer_days),Number(k.employer_cents),Number(k.external_cents)]).toEqual([c.employerDays,c.employerCents,c.externalCents]);
  }
  await asUser(admin);
 });

 it("CCSS: rebaja salario, excluye el subsidio de CCSS y aguinaldo",async()=>{
  const e=await employee();
  await approved(e,"CCSS","2026-03-02","2026-03-06");
  const r=await run("2026-03-01",1);
  const i=await item(r,e);
  expect(i.base_cents).toBe(15000000);
  expect(i.gross_cents).toBe(15000000);
  expect(i.incapacity_ccss_deduction_cents).toBe(7500000);
  expect(i.employer_subsidy_cents).toBe(2250000);
  expect(i.ccss_subsidy_cents).toBe(1800000);
  expect(i.ccss_cents).toBe(ccss(15000000));
  expect(i.net_cents).toBe(17250000-ccss(15000000));
  await close(r);
  const ag=await rpc("create_aguinaldo_run",[2026,"Transporte"]);
  expect(Number((await db.query<{o:string}>("select ordinary_cents o from public.aguinaldo_items where run_id=$1 and employee_id=$2",[ag,e])).rows[0].o)).toBe(15000000);
  // Quincena cerrada: solo se registra si se acepta no ajustarla.
  await expect(add(e,"INS","2026-03-13","2026-03-16")).rejects.toThrow(/cerrada/);
  const late=await approved(e,"INS","2026-03-13","2026-03-16",{skip:true});
  expect((await item(r,e)).base_cents).toBe(15000000);
  const r2=await run("2026-03-01",2);
  expect((await item(r2,e)).incapacity_ins_days).toBe(2);
  await rpc("cancel_incapacity",[late]);
  expect((await item(r2,e)).base_cents).toBe(22500000);
 });

 it("reparte entre quincenas y mantiene continuidad en prórrogas",async()=>{
  const e=await employee();
  const a=await run("2026-04-01",1),b=await run("2026-04-01",2);
  const first=await add(e,"CCSS","2026-04-14","2026-04-14",{cert:"X1"});
  await expect(add(e,"INS","2026-04-14","2026-04-15")).rejects.toThrow(/superponen/);
  await expect(add(e,"CCSS","2026-04-20","2026-04-20",{cert:"x1"})).rejects.toThrow(/ya está registrada/);
  await expect(add(e,"CCSS","2026-04-15","2026-04-18")).rejects.toThrow(/prórroga/);
  const ext=await add(e,"CCSS","2026-04-15","2026-04-18",{cont:"extension",parent:first});
  await expect(rpc("approve_incapacity",[ext])).rejects.toThrow(/anterior/);
  await expect(close(a)).rejects.toThrow(/incapacidades pendientes/);
  await rpc("approve_incapacity",[first]);
  await rpc("approve_incapacity",[ext]);
  expect((await item(a,e)).employer_subsidy_cents).toBe(750000);
  const second=await item(b,e);
  expect(second.employer_subsidy_days).toBe(2);
  expect(second.employer_subsidy_cents).toBe(1500000);
  expect(second.ccss_subsidy_cents).toBe(1800000);
  expect(second.reviewed).toBe(false);
  // Convive con una ausencia injustificada.
  const abs=(await db.query<{id:string}>("insert into public.absences(employee_id,kind,starts_on,ends_on,unpaid_days) values($1,'unjustified','2026-04-22','2026-04-22',1) returning id",[e])).rows[0].id;
  await rpc("review_absence",[abs,"approved"]);
  const both=await item(b,e);
  expect(both.base_cents).toBe(22500000-6000000-both.absence_deduction_cents);
  await expect(rpc("cancel_incapacity",[first])).rejects.toThrow(/prórroga/);
  await rpc("cancel_incapacity",[ext]);
  expect((await item(b,e)).base_cents).toBe(22500000-both.absence_deduction_cents);
  expect((await item(b,e)).employer_subsidy_cents).toBe(0);
  const vac=(await db.query<{id:string}>("insert into public.absences(employee_id,kind,starts_on,ends_on,vacation_days) values($1,'vacation','2026-04-14','2026-04-14',1) returning id",[e])).rows[0].id;
  await expect(rpc("review_absence",[vac,"approved"])).rejects.toThrow(/incapacidad/);
 });

 it("INS en quincena completa de febrero y marcas durante la incapacidad",async()=>{
  const e=await employee([243.36,false,false,0,true]);
  const h=await employee([243.36,true,true,150000]);
  await rpc("create_manual_session",[h,"2026-02-17 06:00-06","2026-02-17 17:00-06",0,"Prueba de marca"]);
  const r=await run("2026-02-01",2);
  expect((await item(r,e)).rest_day_ot_hours).toBe(6);
  expect((await item(r,h)).base_cents).toBeGreaterThan(0);
  const full=await approved(e,"INS","2026-02-10","2026-03-05");
  const i=await item(r,e);
  expect([i.base_cents,i.incapacity_ins_deduction_cents,i.rest_day_ot_hours,i.net_cents]).toEqual([0,22500000,0,0]);
  const part=splitByFortnight({incapacity_type:"INS",start_date:"2026-02-10",end_date:"2026-03-05",prior_days:0,monthly_base_cents:45000000,ins_minimum_daily_cents:null})[1];
  expect([part.days,part.deductionCents,part.externalCents]).toEqual([13,22500000,i.ins_subsidy_cents]);
  await rpc("cancel_incapacity",[full]);
  expect((await item(r,e)).rest_day_ot_hours).toBe(6);

  const hc=await approved(h,"CCSS","2026-02-17","2026-02-18",{ref:1000000});
  const hi=await item(r,h);
  expect([hi.base_cents,hi.suggested_ot_hours,hi.employer_subsidy_cents,hi.net_cents]).toEqual([0,0,1000000,1000000]);
  const punches=await rpc<{employee_id:string}[]>("list_incapacity_punches",["2026-02-01","2026-02-28"]);
  expect(punches.map(p=>p.employee_id)).toEqual([h]);
  await rpc("cancel_incapacity",[hc]);
  expect((await item(r,h)).base_cents).toBeGreaterThan(0);
 });

 it("protege comprobantes y datos",async()=>{
  const e=await employee();
  const pdf=Buffer.from("%PDF-1.4 prueba").toString("base64");
  const args=[e,"CCSS","D1","2026-05-04","2026-05-05",null,null,0,null,null,false,""];
  await expect(rpc("create_incapacity",[...args,"x.pdf","application/pdf",Buffer.from("no es pdf").toString("base64")])).rejects.toThrow(/comprobante/);
  const id=await rpc("create_incapacity",[...args,"x.pdf","application/pdf",pdf]);
  expect((await db.query("select 1 from public.incapacity_documents")).rows).toHaveLength(1);
  await asUser(kiosk);
  expect((await db.query("select 1 from public.incapacities")).rows).toHaveLength(0);
  expect((await db.query("select 1 from public.incapacity_documents")).rows).toHaveLength(0);
  await expect(rpc("approve_incapacity",[id])).rejects.toThrow(/autorizado/);
  await expect(rpc("list_incapacity_punches",["2026-01-01","2026-12-31"])).rejects.toThrow(/autorizado/);
  await asUser(admin);
  await expect(db.query("update public.incapacities set status='approved'")).rejects.toThrow();
  const code=(await db.query<{code:string}>("select code from public.employees where id=$1",[e])).rows[0].code;
  await approved(e,"CCSS","2026-05-20","2026-05-21",{cont:"new"});
  await rpc("delete_employee",[e,code]);
 });

 it("la migración se puede volver a ejecutar",async()=>{
  await db.exec("reset role");
  await db.exec(readFileSync("supabase/migrations/202612290002_incapacities.sql","utf8"));
 });
});
