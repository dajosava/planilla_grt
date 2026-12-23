"use client";

import {useState} from "react";
import {SlidersHorizontal} from "lucide-react";
import {money} from "@/lib/format";

const DEFAULT_HOURS_MONTH=243.36;

function ToggleRow({
 name,checked,onChange,label,description,disabled,
}:{
 name:string;
 checked:boolean;
 onChange:(checked:boolean)=>void;
 label:string;
 description?:string;
 disabled?:boolean;
}){
 return (
  <label className={`emp-toggle${disabled?" is-disabled":""}`}>
   <span className="emp-toggle-copy">
    <span>{label}</span>
    {description?<small>{description}</small>:null}
   </span>
   <input
    name={name}
    type="checkbox"
    checked={checked}
    disabled={disabled}
    aria-label={label}
    onChange={e=>onChange(e.target.checked)}
   />
   <i aria-hidden="true"/>
  </label>
 );
}

export function EmployeePayFields({
 payByHours:initialPayByHours=false,
 salaryDefault="",
 hourlyDefault="",
 hoursMonthDefault=DEFAULT_HOURS_MONTH,
 vacationMode="none",
 vacationBalance=0,
 exemptDefault=false,
 nightShiftDefault=false,
 onAdjustBalance,
}:{
 payByHours?:boolean;
 salaryDefault?:string|number;
 hourlyDefault?:string|number;
 hoursMonthDefault?:number;
 /** create = saldo inicial editable; edit = solo lectura; none = no mostrar */
 vacationMode?:"none"|"create"|"edit";
 vacationBalance?:number;
 exemptDefault?:boolean;
 nightShiftDefault?:boolean;
 onAdjustBalance?:()=>void;
}){
 const [payByHours,setPayByHours]=useState(!!initialPayByHours);
 const [exempt,setExempt]=useState(!!initialPayByHours||!!exemptDefault);
 const [nightShift,setNightShift]=useState(!!nightShiftDefault);
 const [salary,setSalary]=useState(
  salaryDefault===""||salaryDefault===0?"":String(salaryDefault)
 );

 function onPayByHoursChange(checked:boolean){
  setPayByHours(checked);
  if(checked)setExempt(true);
 }

 const daysLabel=Number(vacationBalance)===1?"día":"días";

 return (
  <>
   {payByHours?(
    <label>Precio por hora (CRC)
     <input
      name="hourly_rate"
      type="number"
      min="0"
      step="0.01"
      defaultValue={hourlyDefault===""||hourlyDefault===0?undefined:Number(hourlyDefault)}
      required
      placeholder="ej. 1500"
      onWheel={e=>e.currentTarget.blur()}
     />
     <small className="muted">Se paga solo por horas marcadas en el reloj × esta tarifa. Las extras (si aplican) van a 1.5×.</small>
    </label>
   ):(
    <label>
     <span className="emp-label-row">
      Salario mensual (CRC)
      {salary?<em>{money(Math.round(Number(salary)*100))}</em>:null}
     </span>
     <input
      name="salary"
      type="number"
      min="0"
      step="0.01"
      value={salary}
      onChange={e=>setSalary(e.target.value)}
      required
      onWheel={e=>e.currentTarget.blur()}
     />
    </label>
   )}
   {payByHours?(
    <input type="hidden" name="hours_month" value={DEFAULT_HOURS_MONTH}/>
   ):(
    <label>Horas ordinarias / mes
     <input name="hours_month" type="number" min={1} max={400} step="0.01" defaultValue={hoursMonthDefault} required onWheel={e=>e.currentTarget.blur()}/>
     <small className="muted">Default 243.36 (30.42×8). Define el valor hora del salario mensual.</small>
    </label>
   )}
   {vacationMode==="create"?(
    payByHours?(
     <input type="hidden" name="vacation_balance" value="0"/>
    ):(
     <label className="emp-span-2">Saldo inicial de vacaciones (días)
      <input name="vacation_balance" type="number" min="0" max="365" step="0.01" defaultValue="0" required onWheel={e=>e.currentTarget.blur()}/>
     </label>
    )
   ):null}
   {vacationMode==="edit"&&!payByHours?(
    <div className="emp-vac-card emp-span-2">
     <div>
      <p>Días de vacaciones disponibles</p>
      <strong>{Number(vacationBalance)} {daysLabel}</strong>
     </div>
     {onAdjustBalance?(
      <button type="button" className="emp-vac-adjust" onClick={onAdjustBalance}>
       <SlidersHorizontal size={14} aria-hidden="true"/>
       Ajustar saldo
      </button>
     ):(
      <small>Solo consulta. Usá “Ajustar saldo de vacaciones”.</small>
     )}
    </div>
   ):null}

   <div className="emp-toggles emp-span-2">
    <ToggleRow
     name="pay_by_hours"
     checked={payByHours}
     onChange={onPayByHoursChange}
     label="Pago por horas (sin salario mensual fijo)"
     description="Calcula el pago según marcas aprobadas del reloj."
    />
    {payByHours?(
     <>
      <input type="hidden" name="exempt_from_ccss" value="on"/>
      <p className="emp-toggle-note">
       Exento de CCSS (automático en pago por horas: no se rebaja en planilla).
      </p>
     </>
    ):(
     <ToggleRow
      name="exempt_from_ccss"
      checked={exempt}
      onChange={setExempt}
      label="Exento de CCSS"
      description="No aplica deducción obrera ni patronal en planilla."
     />
    )}
    <ToggleRow
     name="night_shift"
     checked={nightShift}
     onChange={setNightShift}
     label="Turno de noche"
     description="6 h ordinarias (1×) por quincena. Editable en planilla."
    />
   </div>
  </>
 );
}
