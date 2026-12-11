import Link from "next/link";
import type {ReactNode} from "react";

export function KpiCard({
 label,value,sub,icon,tone="green",progress,badge,href,title,
}:{
 label:string;value:string|number;sub?:ReactNode;icon?:ReactNode;
 tone?:"green"|"orange"|"amber"|"navy"|"danger";progress?:number;badge?:ReactNode;href?:string;title?:string;
}){
 const valueText=String(value);
 const valueSize=valueText.length>18?" dense":valueText.length>10?" compact":"";
 const displayValue=valueText.startsWith("₡")
  ?<><span className="kpi-currency-symbol">₡</span>{valueText.slice(1)}</>
  :value;
 const body=<>
  <div className="kpi-top">
   <div className="kpi-copy">
    <p className="kpi-label">{label}</p>
    <p className={`kpi-value tabular${valueSize}`}>{displayValue}</p>
   </div>
   {icon&&<div className={`kpi-icon ${tone}`} aria-hidden="true">{icon}</div>}
  </div>
  {sub&&<p className="kpi-sub">{sub}</p>}
  {badge&&<div className="kpi-badge">{badge}</div>}
  {typeof progress==="number"&&<div className="kpi-progress" aria-hidden="true"><span style={{width:`${Math.max(0,Math.min(100,progress))}%`}}/></div>}
 </>;
 const accessibleTitle=title?`${title} · ${valueText}`:`${label}: ${valueText}`;
 if(href)return <Link className="kpi-card" href={href} title={accessibleTitle}>{body}</Link>;
 return <div className="kpi-card" title={accessibleTitle}>{body}</div>;
}
