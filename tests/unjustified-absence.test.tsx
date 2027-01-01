/** @vitest-environment jsdom */
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {afterEach,describe,expect,it,vi} from "vitest";
import {AbsenceBoard,type AbsenceRecord} from "../src/components/absence-board";
import {ComprobantePago,linesFromPayrollItem} from "../src/components/comprobante-pago";
import {buildPayslipEmailHtml} from "../src/lib/mail/payslip-html";
import {money} from "../src/lib/format";
import {absenceDeductionCents,calculateFortnight,fortnightEndOf} from "../src/lib/payroll";

vi.mock("@/app/admin/actions",()=>({createAbsence:vi.fn(),reviewAbsence:vi.fn(),cancelUnjustifiedAbsence:vi.fn(),cancelVacationAbsence:vi.fn()}));
afterEach(()=>cleanup());

const salary=60840000;
const ok=()=>vi.fn<(s:unknown,f:FormData)=>Promise<{success:string}>>(async()=>({success:"Listo"}));
const record:AbsenceRecord={id:"a1",employee_id:"e1",employee_name:"Ana Rojas",department:"Gasolinera",kind:"unjustified",starts_on:"2026-12-05",ends_on:"2026-12-06",vacation_days:0,unpaid_days:2,note:"",status:"approved"};

function setup(records:AbsenceRecord[]=[]){
 const actions={create:ok(),review:ok(),cancel:ok()};
 render(<AbsenceBoard actions={actions} holidays={[]} records={records} employees={[
  {id:"e1",code:"1",full_name:"Ana Rojas",department:"Gasolinera",vacation_balance:5,monthly_salary_cents:salary,pay_by_hours:false},
  {id:"e2",code:"2",full_name:"Luis Mora",department:"Gasolinera",vacation_balance:0,monthly_salary_cents:0,pay_by_hours:true},
 ]}/>);
 return {user:userEvent.setup(),...actions};
}
const setDate=(label:string,value:string)=>fireEvent.change(screen.getByLabelText(label),{target:{value}});
const text=()=>document.querySelector(".abs-impact")!.textContent;

describe("ausencia injustificada",()=>{
 it("calcula el rebajo y la CCSS sobre lo devengado",()=>{
  const r=calculateFortnight({monthlySalaryCents:salary,absenceDays:2});
  expect(r.absenceDeductionCents).toBe(4000000);
  expect(r.grossCents).toBe(26420000);
  expect(r.ccssCents).toBe(Math.round(26420000*0.1083));
  expect(absenceDeductionCents(1000,40)).toBe(1000);
 });

 it("ubica el fin de quincena",()=>{
  expect(fortnightEndOf("2026-12-14")).toBe("2026-12-14");
  expect(fortnightEndOf("2026-12-15")).toBe("2026-12-30");
  expect(fortnightEndOf("2026-12-31")).toBe("2027-01-14");
  expect(fortnightEndOf("2027-02-28")).toBe("2027-03-14");
 });

 it("muestra el rebajo en la colilla y en el correo",()=>{
  const r=calculateFortnight({monthlySalaryCents:salary,absenceDays:2});
  const lines=linesFromPayrollItem({base_cents:r.grossCents,absence_days:2,absence_deduction_cents:r.absenceDeductionCents,ccss_cents:r.ccssCents});
  expect(lines.income[0].amountCents).toBe(r.advanceCents);
  expect(lines.income.reduce((s,l)=>s+l.amountCents,0)).toBe(r.grossCents);
  const slip={companyName:"GRT",employeeName:"Ana",employeeCode:"1",department:"Gasolinera",position:"Pistera",section:"Gasolinera",periodLabel:"x",...lines};
  render(<ComprobantePago {...slip}/>);
  expect(screen.getByText("Rebajo por ausencia injustificada (2 días)")).toBeInTheDocument();
  const mail=buildPayslipEmailHtml(slip);
  expect(mail.html).toContain("ausencia injustificada (2 días)");
  expect(mail.text).toContain("ausencia injustificada (2 días)");
  expect(mail.netPay).toBe(money(r.netCents));
  expect(linesFromPayrollItem({base_cents:100}).income).toHaveLength(1);
 });

 it("registra los días a rebajar contando fines de semana",async()=>{
  const {user,create}=setup();
  await user.selectOptions(screen.getByLabelText(/Empleado/),"e1");
  await user.selectOptions(screen.getByLabelText("Tipo"),"unjustified");
  setDate("Desde","2026-12-05");
  expect(screen.getByLabelText("Hasta")).toHaveValue("2026-12-05");
  setDate("Hasta","2026-12-06");
  expect(text()).toContain(money(4000000));
  await user.click(document.querySelector("form button[type=submit]")!);
  expect(Object.fromEntries(create.mock.calls[0][1])).toMatchObject({kind:"unjustified",unpaid_days:"2",vacation_days:"0"});
  await waitFor(()=>expect(screen.getByLabelText("Desde")).toHaveValue(""));
  await user.selectOptions(screen.getByLabelText(/Empleado/),"e1");
  setDate("Desde","2026-12-07");
  setDate("Hasta","2026-12-08");
  expect(screen.getByLabelText(/Días laborables/)).toHaveValue(2);
  await user.click(document.querySelector("form button[type=submit]")!);
  expect(Object.fromEntries(create.mock.calls[1][1])).toMatchObject({kind:"vacation",vacation_days:"2"});
  await waitFor(()=>expect(screen.getByLabelText("Desde")).toHaveValue(""));
 });

 it("avisa si cruza quincenas o si el pago es por horas",async()=>{
  const {user}=setup();
  await user.selectOptions(screen.getByLabelText(/Empleado/),"e2");
  setDate("Desde","2026-12-13");
  setDate("Hasta","2026-12-16");
  await user.selectOptions(screen.getByLabelText("Tipo"),"unjustified");
  expect(text()).toContain("cruza dos quincenas");
  setDate("Hasta","2026-12-14");
  expect(text()).toContain("sin rebajo adicional");
 });

 it("anula una ausencia aprobada tras confirmar",async()=>{
  const {user,cancel}=setup([record]);
  await user.click(screen.getByRole("tab",{name:"Injustificada"}));
  await user.click(screen.getByRole("button",{name:"Anular ausencia y rebajo"}));
  expect(cancel).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button",{name:"Confirmar anulación"}));
  expect(cancel.mock.calls[0][1].get("id")).toBe("a1");
 });
});
