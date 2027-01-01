import {requireAdminApi} from "@/lib/auth";

export async function POST(){
 const auth=await requireAdminApi();
 if("error" in auth)return auth.error;
 const {data,error}=await auth.client.rpc("accrue_vacation_balances");
 if(error){
  return Response.json({ok:false,error:error.message},{status:500});
 }
 return Response.json({ok:true,result:data});
}
