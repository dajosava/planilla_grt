"use client";

import {useActionState,useEffect,useMemo,useState} from "react";
import {useRouter} from "next/navigation";
import {
 CalendarDays,Check,ChevronRight,KeyRound,Moon,Plus,Search,SlidersHorizontal,UserCheck,UserX,X,
} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {DeleteEmployee} from "@/components/delete-employee";
import {EmployeePayFields} from "@/components/employee-pay-fields";
import {EmployeeSelect} from "@/components/employee-select";
import {HolidaysCalendar,type HolidayItem} from "@/components/holidays-calendar";
import {COMPANIES} from "@/lib/companies";
import {cedula,dateOnly,money,titleCaseName} from "@/lib/format";
import {createEmployee,deleteEmployee,resetPin,toggleEmployee,updateEmployee,vacationBalance} from "@/app/admin/actions";
import {VacationSimulator} from "@/components/vacation-simulator";

export type EmployeeListItem={
 id:string;
 code:string;
 full_name:string;
 cedula:string|null;
 email:string|null;
 department:string;
 position:string;
 hired_on:string;
 monthly_salary_cents:number;
 hours_per_month:number|null;
 vacation_balance:number;
 vacation_initial_balance?:number|null;
 vacation_legal_days?:number|null;
 vacation_computable_days?:number|null;
 vacation_accrual_start_date?:string|null;
 vacation_auto_accrual?:boolean|null;
 vacation_settlement_days?:number|null;
 exempt_from_ccss:boolean;
 pay_by_hours:boolean;
 night_shift:boolean;
 hourly_rate_cents:number;
 active:boolean;
};

type Overlay="create"|"pin"|"vacaciones"|"feriados"|null;

function normalizeQuery(value:string){
 return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}

function employeeHref(area:string|null,tab:Overlay,year?:number){
 const q=new URLSearchParams();
 if(area)q.set("area",area);
 if(tab==="create")q.set("tab","registrar");
 else if(tab)q.set("tab",tab);
 if(tab==="feriados"&&year)q.set("year",String(year));
 const s=q.toString();
 return s?`/admin/empleados?${s}`:"/admin/empleados";
}

function OverlayShell({
 title,wide,onClose,children,
}:{
 title:string;
 wide?:boolean;
 onClose:()=>void;
 children:React.ReactNode;
}){
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose()};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[onClose]);

 return (
  <div className="emp-overlay" onClick={onClose}>
   <div
    className={`emp-overlay-card${wide?" is-wide":""}`}
    role="dialog"
    aria-modal="true"
    aria-label={title}
    onClick={e=>e.stopPropagation()}
   >
    <div className="emp-overlay-head">
     <h2>{title}</h2>
     <button type="button" className="emp-icon-btn" onClick={onClose} aria-label="Cerrar">
      <X size={16}/>
     </button>
    </div>
    <div className="emp-overlay-body">{children}</div>
   </div>
  </div>
 );
}

function CreateEmployeeDrawer({
 today,onClose,
}:{
 today:string;
 onClose:()=>void;
}){
 const [state,formAction,pending]=useActionState(createEmployee,{} as ActionState);

 useEffect(()=>{
  if(!state.success)return;
  const t=window.setTimeout(onClose,700);
  return ()=>window.clearTimeout(t);
 },[state.success,onClose]);

 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!pending)onClose()};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[onClose,pending]);

 return (
  <div className="emp-drawer-root" onClick={()=>{if(!pending)onClose()}}>
   <aside className="emp-drawer" role="dialog" aria-modal="true" aria-labelledby="emp-create-title" onClick={e=>e.stopPropagation()}>
    <form id="emp-create-form" action={formAction} className="emp-drawer-form">
     <div className="emp-drawer-head">
      <div>
       <p className="emp-kicker">Registrar empleado</p>
       <h2 id="emp-create-title">Nuevo colaborador</h2>
       <p className="emp-meta">Completá identidad, contrato y opciones de planilla.</p>
      </div>
      <button type="button" className="emp-icon-btn" onClick={onClose} disabled={pending} aria-label="Cerrar">
       <X size={16}/>
      </button>
     </div>
     <div className="emp-drawer-body">
      {(state.error||state.success)&&(
       <div>
        {state.error&&<p role="alert" className="alert error">{state.error}</p>}
        {state.success&&<p role="status" className="alert success">{state.success}</p>}
       </div>
      )}
      <section className="emp-section">
       <h3>Identidad</h3>
       <div className="emp-form-grid">
        <label>Código
         <input name="code" placeholder="1" pattern="[A-Za-z0-9-]{1,12}" required minLength={1} maxLength={12} className="emp-nums"/>
        </label>
        <label>Cédula
         <input name="cedula" inputMode="numeric" pattern="[0-9\-]{9,14}" placeholder="1-2345-6789" required minLength={9} maxLength={14} className="emp-nums"/>
        </label>
        <label className="emp-span-2">Nombre completo
         <input name="full_name" required minLength={3} maxLength={120} placeholder="Ej. Juan Carlos Mora"/>
        </label>
        <label>Sociedad / planilla
         <select name="department" defaultValue="Gasolinera">{COMPANIES.map(v=><option key={v}>{v}</option>)}</select>
        </label>
        <label>Correo electrónico
         <input name="email" type="email" placeholder="empleado@ejemplo.com" required maxLength={254} autoComplete="email"/>
        </label>
       </div>
      </section>
      <section className="emp-section">
       <h3>Contrato y salario</h3>
       <div className="emp-form-grid">
        <label>Puesto<input name="position" required minLength={2} maxLength={80} placeholder="Ej. Cajero Pistero"/></label>
        <label>Fecha de ingreso
         <input name="hired_on" type="date" defaultValue={today} max={today} min="1950-01-01" required/>
        </label>
        <EmployeePayFields vacationMode="create"/>
       </div>
      </section>
      <section className="emp-section">
       <h3>Acceso</h3>
       <div className="emp-form-grid">
        <label className="emp-span-2">PIN inicial (4 dígitos)
         <input name="pin" type="password" inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} autoComplete="new-password" required className="emp-nums"/>
        </label>
       </div>
      </section>
     </div>
    </form>
    <div className="emp-drawer-foot">
     <button type="button" className="secondary" onClick={onClose} disabled={pending}><X size={14} aria-hidden="true"/>Cancelar</button>
     <button type="submit" form="emp-create-form" disabled={pending}>
      <Check size={14} aria-hidden="true"/>{pending?"Registrando…":"Registrar empleado"}
     </button>
    </div>
   </aside>
  </div>
 );
}

function EditEmployeeDrawer({
 employee,today,onClose,onAdjustBalance,
}:{
 employee:EmployeeListItem;
 today:string;
 onClose:()=>void;
 onAdjustBalance:(id:string)=>void;
}){
 const [state,formAction,pending]=useActionState(updateEmployee,{} as ActionState);
 const displayName=titleCaseName(employee.full_name);

 useEffect(()=>{
  if(!state.success)return;
  const t=window.setTimeout(onClose,700);
  return ()=>window.clearTimeout(t);
 },[state.success,onClose]);

 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!pending)onClose()};
  window.addEventListener("keydown",onKey);
  return ()=>window.removeEventListener("keydown",onKey);
 },[onClose,pending]);

 return (
  <div className="emp-drawer-root" onClick={()=>{if(!pending)onClose()}}>
   <aside className="emp-drawer" role="dialog" aria-modal="true" aria-labelledby={`emp-edit-${employee.id}`} onClick={e=>e.stopPropagation()}>
    <form id={`emp-edit-form-${employee.id}`} action={formAction} className="emp-drawer-form">
     <input type="hidden" name="id" value={employee.id}/>
     <div className="emp-drawer-head">
      <div className="emp-drawer-head-copy">
       <p className="emp-kicker">Editar empleado</p>
       <h2 id={`emp-edit-${employee.id}`}>{displayName}</h2>
       <p className="emp-meta emp-nums">
        N.° {employee.code} · {cedula(employee.cedula)} · Ingreso {dateOnly(employee.hired_on)}
       </p>
      </div>
      <div className="emp-drawer-head-actions">
       {employee.pay_by_hours?<span className="emp-pill is-hours">Por horas</span>:null}
       {employee.night_shift?<span className="emp-pill is-night"><Moon size={12} aria-hidden="true"/>Noche</span>:null}
       <span className={`emp-status${employee.active?" is-on":" is-off"}`}>
        <i/>{employee.active?"Activo":"Inactivo"}
       </span>
       <button type="button" className="emp-icon-btn" onClick={onClose} disabled={pending} aria-label="Cerrar">
        <X size={16}/>
       </button>
      </div>
     </div>
     <div className="emp-drawer-body">
      {(state.error||state.success)&&(
       <div>
        {state.error&&<p role="alert" className="alert error">{state.error}</p>}
        {state.success&&<p role="status" className="alert success">{state.success}</p>}
       </div>
      )}
      <section className="emp-section">
       <h3>Identidad</h3>
       <div className="emp-form-grid">
        <label className="emp-span-2">Nombre completo
         <input name="full_name" defaultValue={displayName} required minLength={3} maxLength={120}/>
        </label>
        <label>Cédula
         <input name="cedula" defaultValue={employee.cedula?cedula(employee.cedula):""} inputMode="numeric" pattern="[0-9\-]{9,14}" placeholder="1-2345-6789" required minLength={9} maxLength={14} className="emp-nums"/>
        </label>
        <label>Sociedad / planilla
         <select name="department" defaultValue={employee.department}>
          {COMPANIES.map(v=><option key={v}>{v}</option>)}
         </select>
        </label>
        <label className="emp-span-2">Correo electrónico
         <input name="email" type="email" defaultValue={employee.email??""} placeholder="empleado@ejemplo.com" required maxLength={254} autoComplete="email"/>
        </label>
       </div>
      </section>
      <section className="emp-section">
       <h3>Contrato y salario</h3>
       <div className="emp-form-grid">
        <label>Puesto<input name="position" defaultValue={employee.position} required minLength={2} maxLength={80}/></label>
        <label>Fecha de ingreso
         <input name="hired_on" type="date" defaultValue={employee.hired_on} max={today} min="1950-01-01" required/>
        </label>
        <EmployeePayFields
         payByHours={employee.pay_by_hours}
         salaryDefault={employee.monthly_salary_cents/100}
         hourlyDefault={employee.hourly_rate_cents/100}
         hoursMonthDefault={Number(employee.hours_per_month??243.36)}
         vacationMode="edit"
         vacationBalance={employee.vacation_balance}
         vacationInitialBalance={employee.vacation_initial_balance}
         vacationLegalDays={employee.vacation_legal_days}
         vacationComputableDays={employee.vacation_computable_days}
         vacationAccrualStart={employee.vacation_accrual_start_date}
         vacationAutoAccrual={employee.vacation_auto_accrual}
         vacationSettlementDays={employee.vacation_settlement_days}
         employeeActive={employee.active}
         exemptDefault={employee.exempt_from_ccss}
         nightShiftDefault={employee.night_shift}
         onAdjustBalance={()=>onAdjustBalance(employee.id)}
        />
       </div>
      </section>
     </div>
    </form>
    <div className="emp-drawer-foot">
     <div className="emp-drawer-foot-left">
      <form action={toggleEmployee}>
       <input type="hidden" name="id" value={employee.id}/>
       <input type="hidden" name="active" value={String(!employee.active)}/>
       <button type="submit" className="secondary">
        {employee.active?<UserX size={14} aria-hidden="true"/>:<UserCheck size={14} aria-hidden="true"/>}
        {employee.active?"Desactivar":"Reactivar"}
       </button>
      </form>
      <DeleteEmployee
       id={employee.id}
       name={displayName}
       code={employee.code}
       action={deleteEmployee}
      />
     </div>
     <div className="emp-drawer-foot-right">
      <button type="button" className="secondary" onClick={onClose} disabled={pending}><X size={14} aria-hidden="true"/>Cancelar</button>
      <button type="submit" form={`emp-edit-form-${employee.id}`} disabled={pending}>
       <Check size={14} aria-hidden="true"/>{pending?"Guardando…":"Guardar cambios"}
      </button>
     </div>
    </div>
   </aside>
  </div>
 );
}

export function EmployeesBoard({
 employees,today,initialArea,initialTab,holidayYear,holidays,
}:{
 employees:EmployeeListItem[];
 today:string;
 initialArea:string|null;
 initialTab:Overlay;
 holidayYear:number;
 holidays:HolidayItem[];
}){
 const router=useRouter();
 const [area,setArea]=useState<string|null>(initialArea);
 const [overlay,setOverlay]=useState<Overlay>(initialTab);
 const [openId,setOpenId]=useState<string|null>(null);
 const [query,setQuery]=useState("");
 const [balanceEmployeeId,setBalanceEmployeeId]=useState("");

 useEffect(()=>{setArea(initialArea)},[initialArea]);
 useEffect(()=>{setOverlay(initialTab)},[initialTab]);

 const counts=useMemo(()=>{
  const next:Record<string,number>={};
  for(const company of COMPANIES)next[company]=employees.filter(e=>e.department===company).length;
  return next;
 },[employees]);

 const scoped=useMemo(
  ()=>area?employees.filter(e=>e.department===area):employees,
  [employees,area]
 );

 const q=normalizeQuery(query);
 const filtered=useMemo(()=>{
  if(!q)return scoped;
  return scoped.filter(e=>{
   const name=normalizeQuery(e.full_name);
   const code=normalizeQuery(e.code);
   const id=normalizeQuery(e.cedula??"");
   const role=normalizeQuery(e.position);
   return name.includes(q)||code.includes(q)||id.includes(q)||role.includes(q)||`n.º ${code}`.includes(q)||`nº ${code}`.includes(q);
  });
 },[scoped,q]);

 const selected=employees.find(e=>e.id===openId)??null;
 const namedEmployees=useMemo(
  ()=>employees.map(e=>({id:e.id,code:e.code,full_name:titleCaseName(e.full_name)})),
  [employees]
 );

 function syncUrl(nextArea:string|null,nextTab:Overlay){
  router.replace(employeeHref(nextArea,nextTab,holidayYear),{scroll:false});
 }

 function changeArea(next:string|null){
  setArea(next);
  syncUrl(next,overlay==="feriados"?null:overlay);
 }

 function openOverlay(next:Overlay){
  setOpenId(null);
  if(next!=="vacaciones")setBalanceEmployeeId("");
  setOverlay(next);
  syncUrl(area,next);
 }

 function closeOverlay(){
  setOverlay(null);
  setBalanceEmployeeId("");
  syncUrl(area,null);
 }

 function openEdit(id:string){
  setOverlay(null);
  setOpenId(id);
 }

 function adjustFromDrawer(id:string){
  setOpenId(null);
  setBalanceEmployeeId(id);
  setOverlay("vacaciones");
  syncUrl(area,"vacaciones");
 }

 const pills=[{id:null,label:"Todas",count:employees.length},...COMPANIES.map(c=>({id:c,label:c,count:counts[c]??0}))];

 return (
  <div className="emp-board">
   <section className="emp-toolbar">
    <div className="emp-pills" role="tablist" aria-label="Filtrar por sociedad">
     {pills.map(pill=>{
      const on=(pill.id??null)===area;
      return (
       <button
        key={pill.label}
        type="button"
        role="tab"
        aria-selected={on}
        className={`emp-pill-btn${on?" is-on":""}`}
        onClick={()=>changeArea(pill.id)}
       >
        {pill.label} <span>({pill.count})</span>
       </button>
      );
     })}
    </div>
    <div className="emp-actions">
     <button type="button" className="emp-sec-btn" onClick={()=>openOverlay("pin")}>
      <KeyRound size={14} aria-hidden="true"/>Restablecer PIN
     </button>
     <button type="button" className="emp-sec-btn" onClick={()=>openOverlay("vacaciones")}>
      <SlidersHorizontal size={14} aria-hidden="true"/>Ajustar saldo
     </button>
     <button type="button" className="emp-sec-btn" onClick={()=>openOverlay("feriados")}>
      <CalendarDays size={14} aria-hidden="true"/>Feriados
     </button>
     <button type="button" className="emp-primary-btn" onClick={()=>openOverlay("create")}>
      <Plus size={15} aria-hidden="true"/>Registrar empleado
     </button>
    </div>
   </section>

   <section className="emp-panel">
    <div className="emp-panel-head">
     <label className="emp-search">
      <Search size={14} aria-hidden="true"/>
      <input
       type="search"
       value={query}
       onChange={e=>setQuery(e.target.value)}
       placeholder="Buscar por nombre, N.° o cédula..."
       aria-label="Buscar empleado"
       autoComplete="off"
      />
      {query?(
       <button type="button" className="emp-search-clear" onClick={()=>setQuery("")} aria-label="Limpiar búsqueda">
        <X size={14}/>
       </button>
      ):null}
     </label>
     <p className="emp-count">
      Mostrando <strong>{filtered.length}</strong> {filtered.length===1?"empleado":"empleados"}
      {area?` en ${area}`:""}
     </p>
    </div>

    {!employees.length?(
     <div className="emp-empty">
      <h3>Todavía no hay empleados.</h3>
      <p>Registrá el primer colaborador para comenzar el directorio.</p>
      <button type="button" className="emp-primary-btn" onClick={()=>openOverlay("create")}>
       <Plus size={15} aria-hidden="true"/>Registrar empleado
      </button>
     </div>
    ):!filtered.length?(
     <div className="emp-empty">
      <h3>No se encontraron empleados.</h3>
      <p>{query.trim()?`Ningún colaborador coincide con “${query.trim()}”.`:`No hay empleados${area?` en ${area}`:""}.`}</p>
     </div>
    ):(
     <div className="emp-table-wrap">
      <table className="emp-table">
       <thead>
        <tr>
         <th>N.°</th>
         <th>Empleado</th>
         <th>Sociedad</th>
         <th>Turno</th>
         <th>Estado</th>
         <th>Acción</th>
        </tr>
       </thead>
       <tbody>
        {filtered.map(e=>(
         <tr key={e.id} className="emp-row" onClick={()=>openEdit(e.id)}>
          <td className="emp-code emp-nums">{e.code}</td>
          <td>
           <strong>{titleCaseName(e.full_name)}</strong>
           <small>
            {e.position}
            <span> · </span>
            <span className="emp-nums">{cedula(e.cedula)}</span>
            {e.pay_by_hours?<> · {money(e.hourly_rate_cents)}/h</>:null}
           </small>
          </td>
          <td>{e.department}</td>
          <td>
           <span className="emp-shift-cell">
            {e.pay_by_hours?(
             <span className="emp-pill is-hours">Por horas</span>
            ):null}
            {e.night_shift?(
             <span className="emp-pill is-night"><Moon size={12} aria-hidden="true"/>Turno noche</span>
            ):!e.pay_by_hours?(
             <span className="emp-shift-std">Estándar</span>
            ):null}
           </span>
          </td>
          <td>
           <span className={`emp-status${e.active?" is-on":" is-off"}`}>
            <i/>{e.active?"Activo":"Inactivo"}
           </span>
          </td>
          <td className="emp-row-action">
           <span>Editar</span>
           <ChevronRight size={16} aria-hidden="true"/>
          </td>
         </tr>
        ))}
       </tbody>
      </table>
     </div>
    )}
   </section>

   {overlay==="create"?(
    <CreateEmployeeDrawer today={today} onClose={closeOverlay}/>
   ):null}

   {selected?(
    <EditEmployeeDrawer
     key={selected.id}
     employee={selected}
     today={today}
     onClose={()=>setOpenId(null)}
     onAdjustBalance={adjustFromDrawer}
    />
   ):null}

   {overlay==="pin"?(
    <OverlayShell title="Restablecer PIN" onClose={closeOverlay}>
     {!namedEmployees.length?(
      <p className="muted small">Primero registrá un empleado.</p>
     ):(
      <PinForm employees={namedEmployees}/>
     )}
    </OverlayShell>
   ):null}

   {overlay==="vacaciones"?(
    <OverlayShell title="Vacaciones" wide onClose={closeOverlay}>
     <p className="muted small">Una vez al mes se suman a cada empleado las vacaciones del mes cerrado: 12 días por cada 350 días computables. El ajuste manual queda registrado con motivo, usuario y fecha. El cambio de quincena o de año no reinicia el saldo.</p>
     <VacationSimulator/>
     {!namedEmployees.length?(
      <p className="muted small">Primero registrá un empleado.</p>
     ):(
      <>
       <p className="muted small">Ajuste administrativo del saldo.</p>
       <BalanceForm employees={namedEmployees} defaultEmployeeId={balanceEmployeeId}/>
      </>
     )}
    </OverlayShell>
   ):null}

   {overlay==="feriados"?(
    <OverlayShell title={`Calendario de feriados · ${holidayYear}`} wide onClose={closeOverlay}>
     <HolidaysCalendar year={holidayYear} holidays={holidays}/>
    </OverlayShell>
   ):null}
  </div>
 );
}

function PinForm({employees}:{employees:{id:string;full_name:string;code:string}[]}){
 const [state,action,pending]=useActionState(resetPin,{} as ActionState);
 return (
  <form action={action} className="emp-overlay-form">
   <EmployeeSelect employees={employees}/>
   <label>Nuevo PIN (4 dígitos)
    <input name="pin" type="password" pattern="[0-9]{4}" minLength={4} maxLength={4} inputMode="numeric" required autoComplete="new-password" className="emp-nums"/>
   </label>
   {state.error&&<p role="alert" className="alert error">{state.error}</p>}
   {state.success&&<p role="status" className="alert success">{state.success}</p>}
   <button type="submit" disabled={pending}>{pending?"Procesando…":"Guardar PIN"}</button>
  </form>
 );
}

function BalanceForm({
 employees,defaultEmployeeId,
}:{
 employees:{id:string;full_name:string;code:string}[];
 defaultEmployeeId:string;
}){
 const [state,action,pending]=useActionState(vacationBalance,{} as ActionState);
 return (
  <form action={action} className="emp-overlay-form">
   <EmployeeSelect employees={employees} defaultEmployeeId={defaultEmployeeId||undefined}/>
   <label>Días (+ acreditar / − descontar)
    <input name="days" type="number" min="-365" max="365" step="0.01" required onWheel={e=>e.currentTarget.blur()}/>
   </label>
   <label>Motivo<input name="reason" minLength={5} maxLength={500} required/></label>
   {state.error&&<p role="alert" className="alert error">{state.error}</p>}
   {state.success&&<p role="status" className="alert success">{state.success}</p>}
   <button type="submit" disabled={pending}>{pending?"Procesando…":"Ajustar saldo"}</button>
  </form>
 );
}
