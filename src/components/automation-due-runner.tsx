"use client";
import {useEffect} from "react";
import {useRouter} from "next/navigation";

export function AutomationDueRunner(){
 const router=useRouter();
 useEffect(()=>{
  const key=`grt-auto-run-${new Intl.DateTimeFormat("en-CA",{timeZone:"America/Costa_Rica"}).format(new Date())}`;
  if(sessionStorage.getItem(key))return;
  sessionStorage.setItem(key,"1");
  void fetch("/api/admin/automatizacion/correr",{method:"POST"})
   .then(async res=>{
    const body=await res.json().catch(()=>null) as {ok?:boolean;sent?:number}|null;
    if(!res.ok||!body?.ok){
     sessionStorage.removeItem(key);
     return;
    }
    if((body.sent??0)>0)router.refresh();
   })
   .catch(()=>sessionStorage.removeItem(key));
 },[router]);
 return null;
}
