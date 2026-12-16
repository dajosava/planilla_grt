import Link from "next/link";
import type {ReactNode} from "react";

function KpiSpark({points,tone="orange"}:{points:number[];tone?:"orange"|"danger"|"green"}){
 const series=points.length>=2?points:[0,0];
 const max=Math.max(...series,0.01);
 const min=Math.min(...series,0);
 const span=max-min||1;
 const w=68;
 const h=28;
 const path=series.map((p,i)=>{
  const x=(i/(series.length-1))*w;
  const y=h-((p-min)/span)*(h-2)-1;
  return `${i===0?"M":"L"}${x.toFixed(1)} ${y.toFixed(1)}`;
 }).join(" ");
 return (
  <svg className={`kpi-spark tone-${tone}`} viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
   <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
 );
}

export function KpiCard({
 label,value,sub,icon,tone="green",progress,badge,href,title,trend,trendTone="orange",subTone,
}:{
 label:string;value:string|number;sub?:ReactNode;icon?:ReactNode;
 tone?:"green"|"orange"|"amber"|"navy"|"danger";progress?:number;badge?:ReactNode;href?:string;title?:string;
 trend?:number[];trendTone?:"orange"|"danger"|"green";subTone?:"muted"|"green"|"orange";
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
    <div className="kpi-value-row">
     <p className={`kpi-value tabular${valueSize}`}>{displayValue}</p>
     {trend&&trend.length>0?<KpiSpark points={trend} tone={trendTone}/>:null}
    </div>
   </div>
   {icon&&!trend?<div className={`kpi-icon ${tone}`} aria-hidden="true">{icon}</div>:null}
  </div>
  {sub&&<p className={`kpi-sub${subTone?` tone-${subTone}`:""}`}>{sub}</p>}
  {badge&&<div className="kpi-badge">{badge}</div>}
  {typeof progress==="number"&&<div className="kpi-progress" aria-hidden="true"><span style={{width:`${Math.max(0,Math.min(100,progress))}%`}}/></div>}
 </>;
 const accessibleTitle=title?`${title} · ${valueText}`:`${label}: ${valueText}`;
 if(href)return <Link className="kpi-card" href={href} title={accessibleTitle}>{body}</Link>;
 return <div className="kpi-card" title={accessibleTitle}>{body}</div>;
}
