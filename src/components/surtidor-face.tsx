"use client";
import {useEffect,useState,type CSSProperties} from "react";
import {FUELS} from "@/lib/bitacoras";
import {formatColonPrice} from "@/lib/recope-prices";

type FuelId=typeof FUELS[number];
export type PriceKey="super"|"regular"|"diesel";

const FUEL_STYLE:Record<FuelId,{short:string;color:string;price:PriceKey}>={
 "Súper":{short:"SÚP",color:"#10B981",price:"super"},
 "Plus 91":{short:"P91",color:"#F59E0B",price:"regular"},
 "Diésel":{short:"DSL",color:"#38BDF8",price:"diesel"},
};
const DISPLAY_FUELS:FuelId[]=["Súper","Plus 91","Diésel"];

export function fuelVars(value:string){
 const fuel=FUEL_STYLE[value as FuelId]??FUEL_STYLE["Plus 91"];
 return {"--fuel":fuel.color} as CSSProperties;
}

export function useDispenserPrices(){
 const [prices,setPrices]=useState<Partial<Record<PriceKey,number>>>({});
 useEffect(()=>{
  let cancelled=false;
  fetch("/api/combustibles/precios")
   .then(r=>r.ok?r.json():null)
   .then(data=>{
    if(cancelled||!data?.ok)return;
    const next:Partial<Record<PriceKey,number>>={};
    for(const key of ["super","regular","diesel"] as const){
     const value=data[key]?.precio;
     if(typeof value==="number")next[key]=value;
    }
    setPrices(next);
   })
   .catch(()=>{});
  return ()=>{cancelled=true;};
 },[]);
 return prices;
}

export function FuelKeys({prices}:{prices:Partial<Record<PriceKey,number>>}){
 return (
  <div className="dsp-keys">
   {DISPLAY_FUELS.map(id=>{
    const fuel=FUEL_STYLE[id];
    const price=prices[fuel.price];
    return (
     <span key={id} className="dsp-key" style={fuelVars(id)} title={id}>
      <i/>
      <b>{fuel.short}</b>
      <small>{price!=null?formatColonPrice(price):"—"}</small>
     </span>
    );
   })}
  </div>
 );
}

/** Cara estándar del surtidor: pantalla, precios y recibo. */
export function SurtidorFace({
 label,value,total,status,prices,className,
}:{
 label:string;
 value:number|string;
 total:number|string;
 status:string;
 prices:Partial<Record<PriceKey,number>>;
 className?:string;
}){
 return (
  <div className={`dsp-tower${className?` ${className}`:""}`}>
   <div className="dsp-lcd">
    <div className="dsp-lcd-top"><small>{label}</small><i/></div>
    <strong>{value}<em>/{total}</em></strong>
    <div className="dsp-lcd-foot"><span>ESTADO</span><b>{status}</b></div>
   </div>
   <FuelKeys prices={prices}/>
   <div className="dsp-receipt" aria-hidden="true">
    <span><i/>Recibo</span>
    <b/>
   </div>
  </div>
 );
}
