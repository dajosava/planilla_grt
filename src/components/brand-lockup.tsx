"use client";

import {BridgeMark} from "@/components/brand-mark";

export function BrandLockup({className}:{className?:string}){
 return (
  <div className={`brand-lockup${className?` ${className}`:""}`} role="img" aria-label="Gasolinera Río Tempisque">
   <BridgeMark className="brand-lockup-bridge"/>
   <div className="brand-lockup-copy">
    <span className="brand-lockup-kicker">Gasolinera</span>
    <strong className="brand-lockup-name"><span>Río</span> <span>Tempisque</span></strong>
   </div>
  </div>
 );
}
