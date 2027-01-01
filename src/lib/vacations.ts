export const VACATION_POLICY={
 daysPerPeriod:12,
 qualifyingDays:350,
 timezone:"America/Costa_Rica",
 automationStart:"2027-01-01",
} as const;

export function vacationDaysEarned(qualifyingDays:number){
 if(!Number.isInteger(qualifyingDays)||qualifyingDays<0){
  throw new Error("Días computables inválidos");
 }
 return qualifyingDays*VACATION_POLICY.daysPerPeriod/VACATION_POLICY.qualifyingDays;
}

export function projectedVacationBalance(
 initialBalance:number,
 qualifyingDays:number,
 enjoyedDays:number,
){
 if(!Number.isFinite(initialBalance)||!Number.isFinite(enjoyedDays)||enjoyedDays<0){
  throw new Error("Saldo o días disfrutados inválidos");
 }
 return initialBalance+vacationDaysEarned(qualifyingDays)-enjoyedDays;
}

/** Saldo visible: dos decimales. La precisión interna se conserva en la base. */
export function formatVacationDays(value:number){
 return Number(value||0).toFixed(2);
}

export function legalVacationDays(qualifyingDays:number){
 if(!Number.isInteger(qualifyingDays)||qualifyingDays<0){
  throw new Error("Días computables inválidos");
 }
 return Math.floor(qualifyingDays/VACATION_POLICY.qualifyingDays)*VACATION_POLICY.daysPerPeriod;
}
