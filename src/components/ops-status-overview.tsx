"use client";

import {useMemo,useState} from "react";
import Link from "next/link";
import {usePathname,useRouter,useSearchParams} from "next/navigation";
import {ChevronDown,ChevronUp,ClipboardList,FileText,FilterX,Fuel,Store} from "lucide-react";
import {Empty} from "@/components/admin-ui";
import {titleCaseName} from "@/lib/format";

export type OpsAreaRow={
 area:string;
 pending:number;
 late:number;
 in_progress:number;
 done:number;
 total:number;
 responsable?:string;
};

type SortKey="area"|"late"|"in_progress"|"done"|"total"|"pct";

const SEGMENTS=[
 {id:"late",label:"Atrasadas",className:"is-late",estado:"late"},
 {id:"open",label:"En curso",className:"is-open",estado:"in_progress"},
 {id:"review",label:"Por aprobar",className:"is-review",estado:"completed"},
 {id:"done",label:"Aprobadas",className:"is-done",estado:"approved"},
 {id:"reject",label:"Rechazadas",className:"is-reject",estado:"rejected"},
] as const;

const FILTER_LABEL:Record<string,string>={
 late:"Atrasadas",
 in_progress:"En curso",
 completed:"Por aprobar",
 approved:"Aprobadas",
 rejected:"Rechazadas",
};

function AreaIcon({area}:{area:string}){
 const n=area.toLocaleLowerCase("es-CR");
 if(n.includes("bit"))return <FileText size={14} strokeWidth={1.6}/>;
 if(n.includes("pista"))return <Fuel size={14} strokeWidth={1.6}/>;
 if(n.includes("tienda")||n.includes("super"))return <Store size={14} strokeWidth={1.6}/>;
 return <ClipboardList size={14} strokeWidth={1.6}/>;
}

function pctTone(pct:number){
 if(pct===100)return "is-full";
 if(pct>=50)return "is-mid";
 return "is-low";
}

export function OpsStatusOverview({
 areas,counts,total,periodLabel,
}:{
 areas:OpsAreaRow[];
 counts:{late:number;open:number;review:number;done:number;reject:number};
 total:number;
 periodLabel:string;
}){
 const router=useRouter();
 const path=usePathname();
 const params=useSearchParams();
 const estado=params.get("estado")??"all";
 const areaFilter=params.get("area");
 const [sort,setSort]=useState<{key:SortKey;dir:"asc"|"desc"}>({key:"pct",dir:"asc"});

 function pushQuery(next:{estado?:string|null;area?:string|null}){
  const q=new URLSearchParams(params.toString());
  if("estado" in next){
   if(!next.estado||next.estado==="all")q.delete("estado");
   else q.set("estado",next.estado);
  }
  if("area" in next){
   if(!next.area)q.delete("area");
   else q.set("area",next.area);
  }
  const qs=q.toString();
  router.push(qs?`${path}?${qs}`:path);
 }

 function filterBy(next:string){
  pushQuery({estado:!next||next==="all"||estado===next?null:next});
 }

 const segments=SEGMENTS.map(seg=>{
  const count=counts[seg.id];
  const pct=total?Math.round(count*100/total):0;
  return {...seg,count,pct};
 }).filter(seg=>seg.count>0||seg.id!=="reject");

 const rows=useMemo(()=>{
  let list=areas.map(a=>({...a,pct:a.total?Math.round(a.done*100/a.total):0}));
  if(estado==="late")list=list.filter(a=>a.late>0);
  if(estado==="approved")list=list.filter(a=>a.pct===100);
  if(estado==="in_progress")list=list.filter(a=>a.in_progress>0);
  if(estado==="completed")list=list.filter(a=>a.done>0&&a.pct<100);
  if(areaFilter)list=list.filter(a=>a.area===areaFilter);
  list.sort((a,b)=>{
   const av=sort.key==="area"?a.area:sort.key==="pct"?a.pct:a[sort.key];
   const bv=sort.key==="area"?b.area:sort.key==="pct"?b.pct:b[sort.key];
   if(av<bv)return sort.dir==="asc"?-1:1;
   if(av>bv)return sort.dir==="asc"?1:-1;
   return 0;
  });
  return list;
 },[areas,estado,areaFilter,sort]);

 function toggleSort(key:SortKey){
  setSort(prev=>prev.key===key?{key,dir:prev.dir==="asc"?"desc":"asc"}:{key,dir:key==="area"?"asc":"desc"});
 }

 const SortBtn=({id,label}:{id:SortKey;label:string})=>(
  <button type="button" className="ops-sort" onClick={()=>toggleSort(id)}>
   {label}
   {sort.key===id?(sort.dir==="asc"?<ChevronUp size={12}/>:<ChevronDown size={12}/>):null}
  </button>
 );

 return <div className="ops-status-layout">
  <section className="panel">
   <div className="panel-head">
    <div>
     <h2>Estado del turno</h2>
     <p className="muted small" style={{margin:"4px 0 0"}}>Distribución unificada. Clic para filtrar la tabla.</p>
    </div>
    <span className="muted small tabular">{total} ítems</span>
   </div>
   {!total?<Empty text="Sin ítems en el periodo."/>:<>
    <div className="ops-stack" role="img" aria-label="Distribución por estado">
     {segments.map(seg=>seg.count>0?(
      <button
       key={seg.id}
       type="button"
       className={seg.className}
       style={{flex:seg.count,opacity:(estado!=="all"&&estado!==seg.estado)?0.35:1}}
       title={`${seg.label}: ${seg.count} (${seg.pct}%)`}
       onClick={()=>filterBy(seg.estado)}
      />
     ):null)}
    </div>
    <div className="ops-legend">
     {segments.map(seg=>(
      <button key={seg.id} type="button" className={estado===seg.estado?"is-on":undefined} onClick={()=>filterBy(seg.estado)}>
       <span style={{display:"inline-flex",alignItems:"center",gap:8}}>
        <i className={`ops-legend-dot ${seg.className}`}/>
        {seg.label}
       </span>
       <span className="tabular" style={{display:"inline-flex",gap:10}}>
        <span className="muted">{seg.pct}%</span>
        <strong>{seg.count}</strong>
       </span>
      </button>
     ))}
    </div>
    {estado!=="all"?(
     <button type="button" className="secondary" style={{marginTop:12,width:"100%"}} onClick={()=>filterBy("all")}>
      <FilterX size={14} aria-hidden="true"/>Limpiar filtro
     </button>
    ):null}
   </>}
  </section>

  <section className="panel" style={{padding:0,overflow:"hidden"}}>
   <div className="panel-head" style={{padding:"18px 20px 12px",margin:0}}>
    <div>
     <h2>Resumen por área</h2>
     <p className="muted small" style={{margin:"4px 0 0"}}>{periodLabel}</p>
    </div>
    {estado!=="all"||areaFilter?(
     <span className="ops-filter-chip">
      Filtro: {areaFilter??FILTER_LABEL[estado]??estado}
     </span>
    ):null}
   </div>
   {!rows.length?<div style={{padding:20}}><Empty text="No hay áreas que coincidan con el filtro."/></div>:(
    <div className="table-scroll" style={{border:0,borderRadius:0}}>
     <table>
      <thead>
       <tr>
        <th><SortBtn id="area" label="Área"/></th>
        <th style={{textAlign:"right"}}><SortBtn id="late" label="Pend. / Atras."/></th>
        <th style={{textAlign:"right"}}><SortBtn id="in_progress" label="Proceso"/></th>
        <th style={{textAlign:"right"}}><SortBtn id="done" label="Hechas"/></th>
        <th style={{textAlign:"right"}}><SortBtn id="total" label="Total"/></th>
        <th><SortBtn id="pct" label="Avance"/></th>
       </tr>
      </thead>
      <tbody>
       {rows.map(row=>{
        const selected=areaFilter===row.area;
        const tone=pctTone(row.pct);
        return (
         <tr
          key={row.area}
          className={selected?"is-selected":undefined}
          onClick={()=>pushQuery({area:selected?null:row.area})}
         >
          <td>
           <span className="ops-area-name">
            <i className="ops-area-icon"><AreaIcon area={row.area}/></i>
            <span>
             <strong>{row.area}</strong>
             {row.responsable?<small>{titleCaseName(row.responsable)}</small>:null}
            </span>
           </span>
          </td>
          <td className="tabular" style={{textAlign:"right"}}>
           {row.late?<span className="text-danger">{row.late}</span>:row.pending}
           {row.late&&row.pending?<span className="muted"> · {row.pending}</span>:null}
          </td>
          <td className="tabular" style={{textAlign:"right"}}>{row.in_progress}</td>
          <td className="tabular" style={{textAlign:"right"}}>{row.done}</td>
          <td className="tabular" style={{textAlign:"right"}}>{row.total}</td>
          <td>
           <div className="ops-area-bar">
            <span className="ops-area-track"><i className={`ops-area-fill ${tone}`} style={{width:`${row.pct}%`}}/></span>
            <span className={`ops-pct-pill ${tone}`}>{row.pct}%</span>
           </div>
          </td>
         </tr>
        );
       })}
      </tbody>
     </table>
    </div>
   )}
   <p className="muted small" style={{margin:0,padding:"10px 20px 16px"}}>
    <Link className="text-link" href="/admin/operaciones/tareas" style={{marginTop:0}}>Ver todas las tareas →</Link>
   </p>
  </section>
 </div>;
}
