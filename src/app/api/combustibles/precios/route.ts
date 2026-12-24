import {NextResponse} from "next/server";
import {obtenerPreciosDelDia} from "@/lib/aresep-prices";

export const dynamic="force-dynamic";

/** Precios del día. ARESEP se consulta en el servidor y se reutiliza hasta el día siguiente. */
export async function GET(){
 try{
  const prices=await obtenerPreciosDelDia();
  return NextResponse.json({ok:true,...prices},{
   headers:{"cache-control":"public, max-age=3600"},
  });
 }catch{
  return NextResponse.json({ok:false,error:"No se pudieron leer los precios"},{status:502});
 }
}
