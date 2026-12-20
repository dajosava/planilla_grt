import {NextResponse} from "next/server";
import {requireAdminApi} from "@/lib/auth";
import {loadAdminResumen} from "@/lib/admin-resumen";
import {errorDetail,serverError} from "@/lib/server-log";

export const dynamic="force-dynamic";
export const maxDuration=60;

/** Datos del resumen. Van aparte para que /admin entregue el menú aunque las consultas tarden. */
export async function GET(){
 const started=Date.now();
 const auth=await requireAdminApi();
 if("error" in auth&&auth.error){
  return NextResponse.json({error:"No autorizado"},{status:auth.error.status});
 }
 if(!("client" in auth)){
  return NextResponse.json({error:"No autorizado"},{status:401});
 }
 try{
  const data=await loadAdminResumen(auth.client);
  return NextResponse.json(data,{headers:{"cache-control":"no-store"}});
 }catch(error){
  serverError("admin-dashboard","render_failed",{ms:Date.now()-started,...errorDetail(error)});
  const message=error instanceof Error?error.message:"No se pudo cargar el resumen.";
  return NextResponse.json({error:message},{status:500,headers:{"cache-control":"no-store"}});
 }
}
