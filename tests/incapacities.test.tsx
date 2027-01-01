/** @vitest-environment jsdom */
import {cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {afterEach,describe,expect,it,vi} from "vitest";
import {IncapacityBoard} from "../src/components/incapacity-board";
import {AbsenceBoard} from "../src/components/absence-board";
import {ComprobantePago,linesFromPayrollItem} from "../src/components/comprobante-pago";
import {buildPayslipEmailHtml} from "../src/lib/mail/payslip-html";
import {money} from "../src/lib/format";
import {calcIncapacity,monthlyIncapacityReport,monthlyReportCsv,splitByFortnight,type IncapacityRecord} from "../src/lib/incapacities";

vi.mock("@/app/admin/incapacidades/actions",()=>({createIncapacity:vi.fn(),approveIncapacity:vi.fn(),cancelIncapacity:vi.fn(),uploadIncapacityDocument:vi.fn()}));
vi.mock("@/app/admin/actions",()=>({createAbsence:vi.fn(),reviewAbsence:vi.fn(),cancelUnjustifiedAbsence:vi.fn(),cancelVacationAbsence:vi.fn()}));
afterEach(()=>cleanup());

const salary=45000000;
const rec:IncapacityRecord={id:"c1",employee_id:"e1",employee_name:"Ana Rojas",employee_code:"1",cedula:"501230456",department:"Gasolinera",incapacity_type:"CCSS",certificate_number:"A100",start_date:"2026-11-29",end_date:"2026-12-03",total_days:5,parent_incapacity_id:null,prior_days:0,pay_by_hours:false,monthly_base_cents:salary,ins_minimum_daily_cents:null,employer_subsidy_cents:2250000,external_subsidy_cents:1800000,document_url:null,skip_closed_periods:false,note:"",status:"approved"};
const ok=()=>vi.fn<(s:unknown,f:FormData)=>Promise<{success:string}>>(async()=>({success:"Listo"}));
function setup(records:IncapacityRecord[]=[],closed:{company:string;start:string;end:string}[]=[]){
 const actions={create:ok(),approve:ok(),cancel:ok(),upload:ok()};
 render(<IncapacityBoard actions={actions} records={records} punches={[]} closed={closed} today="2026-12-02" prefill={{employee:"e1"}}
  employees={[{id:"e1",code:"1",full_name:"Ana Rojas",department:"Gasolinera",monthly_salary_cents:salary,pay_by_hours:false}]}/>);
 return {user:userEvent.setup(),...actions};
}
const set=(label:string|RegExp,value:string)=>fireEvent.change(screen.getByLabelText(label),{target:{value}});
const preview=()=>document.querySelector(".inc-preview")!.textContent;

describe("cálculo de incapacidades",()=>{
 it("reproduce los ejemplos CCSS e INS",()=>{
  expect(calcIncapacity("CCSS",salary,5)).toMatchObject({salaryCents:7500000,employerCents:2250000,externalCents:1800000,uncoveredCents:3450000});
  expect(calcIncapacity("INS",salary,5)).toMatchObject({employerCents:0,externalCents:4500000});
  expect(calcIncapacity("INS",salary,50).unestimatedDays).toBe(5);
 });
 it("separa quincenas y meses",()=>{
  expect(splitByFortnight(rec).map(p=>[p.periodEnd,p.days,p.employerDays])).toEqual([["2026-11-29",1,1],["2026-12-14",4,2]]);
  const dec=monthlyIncapacityReport([rec],"2026-12");
  expect(dec[0]).toMatchObject({days:3,first:3,employerDays:1,employerCents:750000});
  expect(monthlyIncapacityReport([rec],"2026-12","Transporte")).toHaveLength(0);
  expect(monthlyReportCsv(dec,"2026-12")).toContain('"7500.00"');
 });
 it("muestra rebajo y subsidio en la colilla",()=>{
  const lines=linesFromPayrollItem({base_cents:15000000,incapacity_ccss_days:5,incapacity_ccss_deduction_cents:7500000,employer_subsidy_days:3,employer_subsidy_cents:2250000,ccss_subsidy_cents:1800000,ccss_cents:1624500});
  const slip={companyName:"GRT",employeeName:"Ana",employeeCode:"1",department:"G",position:"P",section:"G",periodLabel:"x",...lines};
  render(<ComprobantePago {...slip}/>);
  expect(screen.getByText("Rebajo por incapacidad CCSS (5 días)")).toBeInTheDocument();
  expect(screen.getByText("Salario sujeto a cargas sociales").parentElement!.textContent).toContain(money(15000000));
  expect(screen.getByText("Subsidio patronal 50% (3 días)")).toBeInTheDocument();
  const mail=buildPayslipEmailHtml(slip);
  expect(mail.netPay).toBe(money(17250000-1624500));
  expect(mail.html).toContain("Salario sujeto a cargas sociales");
  expect(mail.text).toContain("Subsidio externo estimado");
 });
});

describe("módulo de incapacidades",()=>{
 it("registra una boleta nueva",async()=>{
  const {user,create}=setup();
  set("Fecha inicial","2026-12-07");set(/Fecha final/,"2026-12-11");
  expect(preview()).toContain(money(2250000));
  await user.type(screen.getByLabelText("Número de boleta"),"B7");
  await user.click(screen.getByRole("button",{name:"Registrar"}));
  expect(Object.fromEntries(create.mock.calls[0][1])).toMatchObject({employee_id:"e1",incapacity_type:"CCSS",certificate_number:"B7",start_date:"2026-12-07"});
  await waitFor(()=>expect(screen.getByLabelText("Número de boleta")).toHaveValue(""));
 });
 it("exige decidir continuidad y bloquea superposiciones",async()=>{
  const {user,create}=setup([rec]);
  set("Fecha inicial","2026-12-03");
  expect(screen.getByRole("button",{name:"Registrar"})).toBeDisabled();
  set("Fecha inicial","2026-12-04");
  expect(screen.getByLabelText("Continuidad")).toBeRequired();
  await user.selectOptions(screen.getByLabelText("Continuidad"),"extension");
  expect(screen.getByText(/desde el día 6/)).toBeInTheDocument();
  await user.type(screen.getByLabelText("Número de boleta"),"A101");
  await user.click(screen.getByRole("button",{name:"Registrar"}));
  expect(Object.fromEntries(create.mock.calls[0][1])).toMatchObject({continuity:"extension",parent_id:"c1"});
 });
 it("pide confirmar si toca una quincena cerrada",()=>{
  setup([],[{company:"Gasolinera",start:"2026-10-31",end:"2026-11-14"}]);
  set("Fecha inicial","2026-11-10");
  expect(screen.getByRole("checkbox")).toBeRequired();
 });
 it("aprueba y anula desde el detalle",async()=>{
  const {user,approve,cancel}=setup([{...rec,status:"pending"}]);
  await user.click(screen.getByRole("button",{name:"Revisar boleta A100"}));
  const d=within(screen.getByRole("dialog"));
  await user.click(d.getByRole("button",{name:"Aprobar y aplicar"}));
  expect(approve).toHaveBeenCalledOnce();
  await waitFor(()=>expect(d.getByRole<HTMLButtonElement>("button",{name:"Anular"}).disabled).toBe(false),{timeout:5000});
  await user.click(d.getByRole("button",{name:"Anular"}));
  expect(cancel).not.toHaveBeenCalled();
  await user.click(d.getByRole("button",{name:"Sí, anular"}));
  expect(cancel).toHaveBeenCalledOnce();
 });
 it("enlaza desde ausencias con los datos elegidos",async()=>{
  const a=ok();
  render(<AbsenceBoard actions={{create:a,review:a,cancel:a}} holidays={[]} records={[]} employees={[{id:"e1",code:"1",full_name:"Ana",department:"G",vacation_balance:0,monthly_salary_cents:salary,pay_by_hours:false}]}/>);
  const user=userEvent.setup();
  await user.selectOptions(screen.getByLabelText(/Empleado/),"e1");
  await user.selectOptions(screen.getByLabelText("Tipo"),"INS");
  expect(screen.getByRole("link",{name:"Continuar en Incapacidades"}).getAttribute("href")).toContain("tipo=INS&empleado=e1");
 });
});
