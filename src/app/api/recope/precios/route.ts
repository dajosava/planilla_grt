import {NextResponse} from "next/server";
import {fetchWithTimeout} from "@/lib/fetch-timeout";
import {parseRecopeConsumerPrices,RECOPE_CONSUMER_URL} from "@/lib/recope-prices";

export const dynamic="force-dynamic";

const RECOPE_FETCH_MS=8_000;

/** Precios públicos al consumidor. El login no puede llamar a RECOPE por CSP. */
export async function GET(){
 try{
  const upstream=await fetchWithTimeout(RECOPE_CONSUMER_URL,{
   headers:{accept:"application/json"},
   cache:"no-store",
  },RECOPE_FETCH_MS);
  if(!upstream.ok){
   return NextResponse.json({ok:false,error:"RECOPE no respondió"},{status:502});
  }
  const prices=parseRecopeConsumerPrices(await upstream.json());
  if(!prices){
   return NextResponse.json({ok:false,error:"Precios incompletos"},{status:502});
  }
  return NextResponse.json({ok:true,...prices},{
   headers:{"cache-control":"public, max-age=300"},
  });
 }catch{
  return NextResponse.json({ok:false,error:"No se pudieron leer los precios"},{status:502});
 }
}
