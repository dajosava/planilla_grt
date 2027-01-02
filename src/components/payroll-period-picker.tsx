"use client";

import Link from "next/link";
import {useRouter} from "next/navigation";
import {ChevronLeft,ChevronRight} from "lucide-react";

export type PayrollPeriodOption={id:string;label:string};

export function PayrollPeriodPicker({
 company,selectedId,runs,
}:{
 company:string;
 selectedId:string;
 runs:PayrollPeriodOption[];
}){
 const router=useRouter();
 const index=runs.findIndex(r=>r.id===selectedId);
 const newer=index>0?runs[index-1]:null;
 const older=index>=0&&index<runs.length-1?runs[index+1]:null;
 const href=(id:string)=>`/admin/planilla?empresa=${encodeURIComponent(company)}&run=${id}`;

 return (
  <div className="payroll-period-picker">
   {older?(
    <Link className="payroll-period-step" href={href(older.id)} aria-label="Quincena anterior">
     <ChevronLeft size={16} aria-hidden="true"/>
    </Link>
   ):(
    <span className="payroll-period-step is-disabled" aria-hidden="true"><ChevronLeft size={16}/></span>
   )}
   <label className="payroll-period-select">
    <span className="sr-only">Elegir quincena</span>
    <select
     value={selectedId}
     onChange={e=>router.push(href(e.target.value))}
    >
     {runs.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}
    </select>
   </label>
   {newer?(
    <Link className="payroll-period-step" href={href(newer.id)} aria-label="Quincena siguiente">
     <ChevronRight size={16} aria-hidden="true"/>
    </Link>
   ):(
    <span className="payroll-period-step is-disabled" aria-hidden="true"><ChevronRight size={16}/></span>
   )}
   <span className="payroll-period-count">{runs.length} {runs.length===1?"quincena":"quincenas"}</span>
  </div>
 );
}
