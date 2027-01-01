"use client";

import {useMemo,useState} from "react";
import {formatVacationDays,projectedVacationBalance,vacationDaysEarned,VACATION_POLICY} from "@/lib/vacations";

export function VacationSimulator({initialBalance=8}:{initialBalance?:number}){
 const [balance,setBalance]=useState(String(initialBalance));
 const [computable,setComputable]=useState(90);
 const [enjoyed,setEnjoyed]=useState("0");

 const result=useMemo(()=>{
  const initial=Number(balance);
  const taken=Number(enjoyed);
  if(!Number.isFinite(initial)||!Number.isFinite(taken)||taken<0)return null;
  try{
   const earned=vacationDaysEarned(computable);
   return {
    earned,
    projected:projectedVacationBalance(initial,computable,taken),
    initial,
    taken,
   };
  }catch{
   return null;
  }
 },[balance,computable,enjoyed]);

 return (
  <section className="vac-sim" aria-labelledby="vac-sim-title">
   <h3 id="vac-sim-title">Simulador de acumulación</h3>
   <p className="muted small">
    El crédito se aplica una vez al mes, al cerrar el mes. Saldo proyectado = saldo inicial + (días computables × {VACATION_POLICY.daysPerPeriod} / {VACATION_POLICY.qualifyingDays}) − vacaciones disfrutadas.
    El derecho legal se acredita aparte, al completar cada período de {VACATION_POLICY.qualifyingDays} días.
   </p>
   <div className="vac-sim-grid">
    <label>Saldo actual
     <input type="number" min="0" step="0.01" value={balance} onChange={e=>setBalance(e.target.value)} onWheel={e=>e.currentTarget.blur()}/>
    </label>
    <label>Días computables desde el inicio
     <input type="range" min={0} max={700} step={1} value={computable} onChange={e=>setComputable(Number(e.target.value))}/>
     <span className="vac-sim-days">{computable} días</span>
    </label>
    <label>Vacaciones disfrutadas
     <input type="number" min="0" step="0.01" value={enjoyed} onChange={e=>setEnjoyed(e.target.value)} onWheel={e=>e.currentTarget.blur()}/>
    </label>
   </div>
   {result?(
    <dl className="vac-sim-result">
     <div><dt>Saldo inicial</dt><dd>{formatVacationDays(result.initial)} días</dd></div>
     <div><dt>Vacaciones generadas</dt><dd>+{formatVacationDays(result.earned)} días</dd></div>
     <div><dt>Vacaciones disfrutadas</dt><dd>−{formatVacationDays(result.taken)} días</dd></div>
     <div className="is-total"><dt>Nuevo saldo proyectado</dt><dd>{formatVacationDays(result.projected)} días</dd></div>
    </dl>
   ):(
    <p className="alert error" role="alert">Revisá el saldo y los días disfrutados.</p>
   )}
  </section>
 );
}
