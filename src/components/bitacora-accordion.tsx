"use client";
import type {ReactNode} from "react";
import {
 ChevronDown,Database,Droplets,Fuel,Gauge,Layers,Lightbulb,MessageSquareWarning,ShieldCheck,Trash2,Truck,Wrench,
} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {BITACORA_FILTERS,type BitacoraCatalogItem,type BitacoraFilter} from "@/lib/bitacoras";

export type BitacoraAction=(state:ActionState,form:FormData)=>Promise<ActionState>;
export type BitacoraCategory=Exclude<BitacoraFilter,"Todas">;

export const BITACORA_CATEGORIES=BITACORA_FILTERS.filter((item):item is BitacoraCategory=>item!=="Todas");

const ICONS={Gauge,Droplets,Wrench,Truck,MessageSquareWarning,Layers,Trash2,ShieldCheck,Fuel,Lightbulb,Database};

export function BitacoraIcon({name}:{name:BitacoraCatalogItem["icon"]}){
 const Icon=ICONS[name]??Gauge;
 return <Icon size={16} aria-hidden="true"/>;
}

export function bitacoraCount(n:number){
 return `${n} bitácora${n===1?"":"s"}`;
}

export function groupByCategory(items:BitacoraCatalogItem[]){
 return BITACORA_CATEGORIES
  .map(category=>({category,items:items.filter(item=>item.category===category)}))
  .filter(group=>group.items.length>0);
}

export function BitacoraAccordion({
 icon,title,subtitle,meta,open,onToggle,children,
}:{
 icon:ReactNode;
 title:string;
 subtitle:string;
 meta?:ReactNode;
 open:boolean;
 onToggle:()=>void;
 children:ReactNode;
}){
 return (
  <details className="bab-item" open={open}>
   <summary className="bab-summary" onClick={event=>{event.preventDefault();onToggle();}}>
    <span className="bab-icon" aria-hidden="true">{icon}</span>
    <span className="bab-heading">
     <strong>{title}</strong>
     <small>{subtitle}</small>
    </span>
    {meta?<span className="bab-meta">{meta}</span>:null}
    <ChevronDown size={18} className="bab-chevron" aria-hidden="true"/>
   </summary>
   <div className="bab-body" hidden={!open}>{children}</div>
  </details>
 );
}
