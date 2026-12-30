import {z} from "zod";

/** Constantes alineadas a xls_actual/LOGICA-PLANILLA.md */
export const CCSS_RATE=0.1083;
export const DAYS_PER_MONTH=30.42;
export const DEFAULT_HOURS_PER_DAY=8;
export const DEFAULT_HOURS_MONTH=Number((DAYS_PER_MONTH*DEFAULT_HOURS_PER_DAY).toFixed(2)); // 243.36
export const OT_FACTOR=1.5;

export const payrollInput=z.object({
 baseCents:z.number().int().min(0).max(100_000_000_00),
 additionCents:z.number().int().min(0).max(100_000_000_00),
 deductionCents:z.number().int().min(0).max(100_000_000_00),
});

export function calculatePayroll(input:z.infer<typeof payrollInput>){
 const v=payrollInput.parse(input);
 const grossCents=v.baseCents+v.additionCents;
 if(v.deductionCents>grossCents)throw new Error("Las deducciones superan el salario bruto.");
 return {grossCents,netCents:grossCents-v.deductionCents};
}

/** CRC string → centavos enteros */
export function crcToCents(value:string):number{
 if(!/^\d{1,9}(\.\d{1,2})?$/.test(value))throw new Error("Usa un monto positivo con hasta dos decimales, sin separadores de miles.");
 const [whole,fraction=""]=value.split(".");
 return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}

/** CRC con signo (ajuste de aguinaldo) → centavos. */
export function crcToCentsSigned(value:string):number{
 const raw=value.trim();
 if(raw===""||raw==="-"||raw==="+")return 0;
 const neg=raw.startsWith("-");
 const digits=raw.replace(/^[-+]/,"");
 if(!/^\d{1,9}(\.\d{1,2})?$/.test(digits))throw new Error("Usa un monto con hasta dos decimales (puede ser negativo).");
 const cents=crcToCents(digits);
 return neg?-cents:cents;
}

export function csvCell(value:unknown):string{
 let text=String(value??"");
 if(/^[=+@\-\t\r\n]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
}

/** Redondeo a colón entero (como usan en quincena: 1724.84 → 1725). */
export function roundColonCents(cents:number):number{
 return Math.round(cents/100)*100;
}

/** Valor hora en centavos: salario_mensual / horas_mes, redondeado a colón. */
export function hourlyRateCents(monthlySalaryCents:number,hoursMonth=DEFAULT_HOURS_MONTH):number{
 if(hoursMonth<=0)throw new Error("Las horas del mes deben ser mayores a cero.");
 return roundColonCents(monthlySalaryCents/hoursMonth);
}

/** Adelanto quincenal = salario / 2 */
export function fortnightAdvanceCents(monthlySalaryCents:number):number{
 return Math.round(monthlySalaryCents/2);
}

/** Jornada diaria = salario / 30.42 */
export function dailyWageCents(monthlySalaryCents:number):number{
 return Math.round(monthlySalaryCents/DAYS_PER_MONTH);
}

/** Rebajo por ausencias injustificadas: días × (salario mensual / 30.42), con tope en el adelanto. */
export function absenceDeductionCents(advanceCents:number,days:number):number{
 if(!(days>0)||!(advanceCents>0))return 0;
 return Math.min(advanceCents,Math.round(advanceCents*2*days/DAYS_PER_MONTH));
}

export function absenceDaysLabel(days:number):string{
 const n=Number(days.toFixed(2));
 return `${n} ${n===1?"día":"días"}`;
}

export function overtimeAmountCents(otHours:number,hourlyCents:number):number{
 if(otHours<0)throw new Error("Las horas extra no pueden ser negativas.");
 return Math.round(otHours*hourlyCents*OT_FACTOR);
}

export function doubleOvertimeAmountCents(hours:number,hourlyCents:number):number{
 if(hours<0)throw new Error("Las horas extra dobles no pueden ser negativas.");
 return Math.round(hours*hourlyCents*2);
}

export function tripleOvertimeAmountCents(hours:number,hourlyCents:number):number{
 if(hours<0)throw new Error("Las horas extra triples no pueden ser negativas.");
 return Math.round(hours*hourlyCents*3);
}

export function doubleAmountCents(doubleHours:number,doubleRateCents:number):number{
 if(doubleHours<0)throw new Error("Las horas doble no pueden ser negativas.");
 return Math.round(doubleHours*doubleRateCents);
}

/** Recargo por horas ordinarias trabajadas en feriado.
 * Mensual: suma 1× (el otro 1× ya está en el salario base).
 * Por horas: suma 2× porque esas horas no están incluidas en un adelanto.
 */
export function holidayRegularAmountCents(
 hours:number,
 hourlyCents:number,
 payByHours=false,
):number{
 if(hours<0)throw new Error("Las horas de feriado no pueden ser negativas.");
 return Math.round(hours*hourlyCents*(payByHours?2:1));
}

/** Hora extraordinaria en feriado: 1.5 × hora doble = 3× valor hora. */
export function holidayOvertimeAmountCents(hours:number,hourlyCents:number):number{
 if(hours<0)throw new Error("Las horas extra de feriado no pueden ser negativas.");
 return Math.round(hours*hourlyCents*3);
}

/** CCSS sobre el total salarial: base + extras + feriados + otros pagos. */
export function ccssCents(grossSalaryCents:number,exempt=false):number{
 if(exempt)return 0;
 return Math.round(grossSalaryCents*CCSS_RATE);
}

export type FortnightInput={
 monthlySalaryCents:number;
 hoursMonth?:number;
 otHours?:number;
 doubleHours?:number;
 /** Compatibilidad: tarifa del recargo ordinario de feriado; por defecto 1×. */
 doubleRateCents?:number;
 holidayOtHours?:number;
 otherPayCents?:number;
 shortageCents?:number;
 receiptCents?:number;
 otherDeductionCents?:number;
 exemptFromCcss?:boolean;
 absenceDays?:number;
};

export type FortnightResult={
 hoursMonth:number;
 hourlyRateCents:number;
 advanceCents:number;
 absenceDeductionCents:number;
 dailyWageCents:number;
 otHours:number;
 otAmountCents:number;
 doubleHours:number;
 doubleRateCents:number;
 doubleAmountCents:number;
 holidayOtHours:number;
 holidayOtAmountCents:number;
 otherPayCents:number;
 additionCents:number;
 ccssCents:number;
 shortageCents:number;
 receiptCents:number;
 otherDeductionCents:number;
 deductionCents:number;
 grossCents:number;
 netCents:number;
};

/** Motor quincenal completo (adelanto + extras + CCSS + deducciones manuales). */
export function calculateFortnight(input:FortnightInput):FortnightResult{
 const hoursMonth=input.hoursMonth??DEFAULT_HOURS_MONTH;
 const hourly=hourlyRateCents(input.monthlySalaryCents,hoursMonth);
 const advance=fortnightAdvanceCents(input.monthlySalaryCents);
 const otHours=input.otHours??0;
 const doubleHours=input.doubleHours??0;
 const doubleRate=input.doubleRateCents??hourly;
 const holidayOtHours=input.holidayOtHours??0;
 const otAmount=overtimeAmountCents(otHours,hourly);
 const doubleAmount=doubleAmountCents(doubleHours,doubleRate);
 const holidayOtAmount=holidayOvertimeAmountCents(holidayOtHours,hourly);
 const otherPay=input.otherPayCents??0;
 const shortage=input.shortageCents??0;
 const receipt=input.receiptCents??0;
 const otherDed=input.otherDeductionCents??0;
 const addition=otAmount+doubleAmount+holidayOtAmount+otherPay;
 const absenceCut=absenceDeductionCents(advance,input.absenceDays??0);
 const base=advance-absenceCut;
 const ccss=ccssCents(base+addition,input.exemptFromCcss??false);
 const deduction=ccss+shortage+receipt+otherDed;
 const {grossCents,netCents}=calculatePayroll({
  baseCents:base,
  additionCents:addition,
  deductionCents:deduction,
 });
 return {
  hoursMonth,
  hourlyRateCents:hourly,
  advanceCents:advance,
  absenceDeductionCents:absenceCut,
  dailyWageCents:dailyWageCents(input.monthlySalaryCents),
  otHours,
  otAmountCents:otAmount,
  doubleHours,
  doubleRateCents:doubleRate,
  doubleAmountCents:doubleAmount,
  holidayOtHours,
  holidayOtAmountCents:holidayOtAmount,
  otherPayCents:otherPay,
  additionCents:addition,
  ccssCents:ccss,
  shortageCents:shortage,
  receiptCents:receipt,
  otherDeductionCents:otherDed,
  deductionCents:deduction,
  grossCents,
  netCents,
 };
}

/**
 * Aguinaldo CR = suma de brutos salariales / 12.
 * Bruto = ordinario + extras (+ otros pagos / comisiones / bonos si se pasan en overtimeAccum o sumados antes).
 * Equivale a round((ordinary + extras + other) / 12).
 */
export function aguinaldoCents(ordinaryAccumCents:number,overtimeAccumCents:number):number{
 return Math.round((ordinaryAccumCents+overtimeAccumCents)/12);
}

/** Período legal: 1 dic (N−1) → 30 nov (N). Etiqueta “Aguinaldo N”. */
export function aguinaldoPeriod(year:number):{start:string;end:string;year:number}{
 if(!Number.isInteger(year)||year<2000||year>2100)throw new Error("Año de aguinaldo inválido.");
 return {
  year,
  start:`${year-1}-12-01`,
  end:`${year}-11-30`,
 };
}

/** Año de aguinaldo sugerido según fecha CR (YYYY-MM-DD). */
export function defaultAguinaldoYear(today=todayLike()):number{
 const y=Number(today.slice(0,4));
 return y;
}

function todayLike():string{
 return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Costa_Rica",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}

export function labelAguinaldo(year:number):string{
 return `Aguinaldo ${year}`;
}

/**
 * Fechas de una quincena en CR a partir de YYYY-MM y half 1|2.
 * 1ª: último día del mes anterior → día 14 (cierre típico el 15).
 * 2ª: día 15 → penúltimo día del mes (el último día abre la 1ª siguiente).
 */
export function fortnightBounds(yearMonth:string,half:1|2):{start:string;end:string}{
 if(!/^\d{4}-\d{2}$/.test(yearMonth))throw new Error("Mes inválido.");
 const [y,m]=yearMonth.split("-").map(Number);
 const lastDay=new Date(Date.UTC(y,m,0)).getUTCDate();
 const pad=(d:number)=>String(d).padStart(2,"0");
 if(half===1){
  const prev=new Date(Date.UTC(y,m-1,0)); // último día del mes anterior
  const py=prev.getUTCFullYear();
  const pm=prev.getUTCMonth()+1;
  const pd=prev.getUTCDate();
  return {
   start:`${py}-${pad(pm)}-${pad(pd)}`,
   end:`${yearMonth}-14`,
  };
 }
 if(lastDay<16)throw new Error("Mes inválido para 2ª quincena.");
 return {
  start:`${yearMonth}-15`,
  end:`${yearMonth}-${pad(lastDay-1)}`,
 };
}

/** Último día de la quincena que contiene una fecha YYYY-MM-DD. */
export function fortnightEndOf(date:string):string{
 const [y,m,d]=date.split("-").map(Number);
 const month=date.slice(0,7);
 if(d<=14)return fortnightBounds(month,1).end;
 const lastDay=new Date(Date.UTC(y,m,0)).getUTCDate();
 if(d<lastDay)return fortnightBounds(month,2).end;
 return new Date(Date.UTC(y,m,14)).toISOString().slice(0,10);
}

export function labelFortnight(periodStart:string,periodEnd:string):string{
 return `${periodStart} → ${periodEnd}`;
}

