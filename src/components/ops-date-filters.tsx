import Link from "next/link";
import {Filter} from "lucide-react";
import {todayCR} from "@/lib/format";

function addDays(iso:string,n:number){
 const d=new Date(iso+"T12:00:00Z");
 d.setUTCDate(d.getUTCDate()+n);
 return d.toISOString().slice(0,10);
}
function monthBounds(ym:string){
 const start=`${ym}-01`;
 const next=addDays(start,32).slice(0,8)+"01";
 return {start,end:addDays(next,-1)};
}
function yearBounds(year:string){
 return {start:`${year}-01-01`,end:`${year}-12-31`};
}
function qs(basePath:string,desde:string,hasta:string){
 return `${basePath}?${new URLSearchParams({desde,hasta})}`;
}

export function OpsDateFilters({basePath,from,to}:{basePath:string;from:string;to:string}){
 const today=todayCR();
 const year=today.slice(0,4);
 const monthRange=monthBounds(today.slice(0,7));
 const yearRange=yearBounds(year);
 const isToday=from===today&&to===today;
 const isMonth=from===monthRange.start&&to===monthRange.end;
 const isYear=from===yearRange.start&&to===yearRange.end;

 return (
  <div className="ops-toolbar-filters">
   <form className="filters ops-dash-filters" method="get">
    <label>Desde<input type="date" name="desde" defaultValue={from} required/></label>
    <label>Hasta<input type="date" name="hasta" defaultValue={to} required/></label>
    <button type="submit" className="secondary"><Filter size={14} aria-hidden="true"/>Aplicar</button>
   </form>
   <div className="ops-dash-presets" role="group" aria-label="Filtros rápidos">
    <Link href={qs(basePath,today,today)} className={`chip${isToday?" active":""}`}>Hoy</Link>
    <Link href={qs(basePath,monthRange.start,monthRange.end)} className={`chip${isMonth?" active":""}`}>Mes completo</Link>
    <Link href={qs(basePath,yearRange.start,yearRange.end)} className={`chip${isYear?" active":""}`}>Año {year}</Link>
   </div>
  </div>
 );
}
