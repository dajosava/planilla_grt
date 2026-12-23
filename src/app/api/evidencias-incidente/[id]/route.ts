import {requireAdminApi} from "@/lib/auth";
import {z} from "zod";

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
 const auth=await requireAdminApi();
 if("error" in auth)return auth.error;
 const {id}=await params;
 if(!z.uuid().safeParse(id).success)return new Response("No encontrado",{status:404});
 const {data}=await auth.client
  .from("incident_evidence")
  .select("image")
  .eq("id",id)
  .eq("kind","photo")
  .maybeSingle();
 if(typeof data?.image!=="string"||!data.image.startsWith("\\x")){
  return new Response("No encontrado",{status:404});
 }
 return new Response(new Uint8Array(Buffer.from(data.image.slice(2),"hex")),{
  headers:{
   "Content-Type":"image/jpeg",
   "Cache-Control":"private, no-store",
   "X-Content-Type-Options":"nosniff",
  },
 });
}
