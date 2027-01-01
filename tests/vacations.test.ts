import {describe,expect,it} from "vitest";
import {formatVacationDays,legalVacationDays,projectedVacationBalance,vacationDaysEarned} from "../src/lib/vacations";

describe("acumulación de vacaciones",()=>{
 it("genera 12 días cada 350 días computables",()=>{
  expect(vacationDaysEarned(0)).toBe(0);
  expect(vacationDaysEarned(15)).toBeCloseTo(0.514285714,9);
  expect(vacationDaysEarned(30)).toBeCloseTo(1.028571429,9);
  expect(vacationDaysEarned(90)).toBeCloseTo(3.085714286,9);
  expect(vacationDaysEarned(350)).toBe(12);
 });

 it("conserva el saldo inicial y descuenta lo disfrutado",()=>{
  expect(projectedVacationBalance(8,0,0)).toBe(8);
  expect(projectedVacationBalance(8,15,0)).toBeCloseTo(8.514285714,9);
  expect(projectedVacationBalance(8,90,0)).toBeCloseTo(11.085714286,9);
  expect(projectedVacationBalance(8,350,0)).toBe(20);
  expect(projectedVacationBalance(8,90,2)).toBeCloseTo(9.085714286,9);
 });

 it("muestra dos decimales y separa el derecho legal",()=>{
  expect(formatVacationDays(8.514285714)).toBe("8.51");
  expect(formatVacationDays(11.085714286)).toBe("11.09");
  expect(legalVacationDays(349)).toBe(0);
  expect(legalVacationDays(350)).toBe(12);
  expect(legalVacationDays(700)).toBe(24);
 });

 it("rechaza días computables inválidos",()=>{
  expect(()=>vacationDaysEarned(-1)).toThrow(/inválidos/);
  expect(()=>vacationDaysEarned(1.5)).toThrow(/inválidos/);
 });
});
