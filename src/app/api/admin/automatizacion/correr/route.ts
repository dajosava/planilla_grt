import {requireAdminApi} from "@/lib/auth";
import {runDueAutomations} from "@/lib/automation-run";

export async function POST(){
 const auth=await requireAdminApi();
 if("error" in auth)return auth.error;
 try{
  const result=await runDueAutomations(auth.client);
  return Response.json({ok:true,...result});
 }catch(error){
  const message=error instanceof Error?error.message:"No se pudieron ejecutar las automatizaciones.";
  return Response.json({ok:false,error:message},{status:500});
 }
}
