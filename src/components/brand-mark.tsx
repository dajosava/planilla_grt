"use client";

import {useId} from "react";

export function BridgeMark({className}:{className?:string}){
 const uid=useId().replace(/[^a-zA-Z0-9]/g,"");
 return (
  <svg viewBox="0 0 68 48" className={className} aria-hidden="true">
   <defs>
    <linearGradient id={`bridge-emerald-${uid}`} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0%" stopColor="#34D399"/>
     <stop offset="100%" stopColor="#059669"/>
    </linearGradient>
    <linearGradient id={`bridge-amber-${uid}`} x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#FBBF24"/>
     <stop offset="100%" stopColor="#D97706"/>
    </linearGradient>
   </defs>
   <path d="M32 7L64 38L44 33Z" fill={`url(#bridge-amber-${uid})`} opacity="0.92"/>
   <path d="M33 14L53 34M34 21L46 33" stroke="#090B0E" strokeWidth="1.6" strokeLinecap="round"/>
   <path d="M27 44V10C27 7.5 29 6 31.5 6H35.5C37.5 6 39 7.5 39 10V44H34.5V22H31.5V44H27Z" fill={`url(#bridge-emerald-${uid})`}/>
   <path d="M6 27L66 39.5L64 41.5L10 33.5L14 37.5L4 30.5Z" fill={`url(#bridge-emerald-${uid})`}/>
  </svg>
 );
}
