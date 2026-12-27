"use client";

import {useEffect,useState} from "react";
import type {AresepFuelPrices} from "@/lib/aresep-prices";
import {formatColonPrice,formatRecopeDate} from "@/lib/recope-prices";

type FuelPricesState=
 |{status:"loading"}
 |{status:"ready";prices:AresepFuelPrices}
 |{status:"error"};

function readFuelPrice(value:unknown){
 if(!value||typeof value!=="object")return null;
 const precio=(value as {precio?:unknown}).precio;
 const publicado=String((value as {publicado?:unknown}).publicado??"");
 const rige=String((value as {rige?:unknown}).rige??"");
 const resolucion=String((value as {resolucion?:unknown}).resolucion??"");
 if(typeof precio!=="number"||!publicado||!rige||!resolucion)return null;
 return {precio,publicado,rige,resolucion};
}

function useFuelPrices(){
 const [state,setState]=useState<FuelPricesState>({status:"loading"});
 useEffect(()=>{
  let cancelled=false;
  fetch("/api/combustibles/precios")
   .then(r=>r.ok?r.json():Promise.reject())
   .then(data=>{
    if(cancelled)return;
    const superPrice=readFuelPrice(data?.super);
    const regular=readFuelPrice(data?.regular);
    const diesel=readFuelPrice(data?.diesel);
    const gasLP=readFuelPrice(data?.gasLP);
    if(!data?.ok||!superPrice||!regular||!diesel||!gasLP){
     setState({status:"error"});
     return;
    }
    setState({status:"ready",prices:{super:superPrice,regular,diesel,gasLP}});
   })
   .catch(()=>{if(!cancelled)setState({status:"error"});});
  return ()=>{cancelled=true;};
 },[]);
 return state;
}

export function SidebarFuelPrices(){
 const state=useFuelPrices();
 const items=state.status==="ready"
  ?[
    {key:"super",label:"Súper",value:formatColonPrice(state.prices.super.precio)},
    {key:"regular",label:"Regular",value:formatColonPrice(state.prices.regular.precio)},
    {key:"diesel",label:"Diésel",value:formatColonPrice(state.prices.diesel.precio)},
    {key:"gasLP",label:"Gas LP",value:formatColonPrice(state.prices.gasLP.precio)},
   ]
  :[
    {key:"super",label:"Súper",value:"—"},
    {key:"regular",label:"Regular",value:"—"},
    {key:"diesel",label:"Diésel",value:"—"},
    {key:"gasLP",label:"Gas LP",value:"—"},
   ];
 const caption=state.status==="ready"
  ?"ARESEP"
  :state.status==="error"
   ?"Sin datos"
   :"Consultando";
 const title=state.status==="ready"
  ?`Rige desde ${formatRecopeDate(state.prices.super.rige)}. ${state.prices.super.resolucion}. Precio por litro.`
  :caption;

 return (
  <section className="sidebar-fuel" aria-label={`Precios de combustible ARESEP. ${caption}`} aria-live="polite" title={title}>
   <p className="sidebar-fuel-kicker">{caption}</p>
   <ul className="sidebar-fuel-list">
    {items.map(item=>(
     <li key={item.key} className="sidebar-fuel-item">
      <span>{item.label}</span>
      <strong>{item.value}</strong>
     </li>
    ))}
   </ul>
  </section>
 );
}
