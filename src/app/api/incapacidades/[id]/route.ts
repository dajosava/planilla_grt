import {z} from "zod";
import {requireAdminApi} from "@/lib/auth";

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
 const auth=await requireAdminApi();
 if("error" in auth)return auth.error;
 const {id}=await params;
 if(!z.uuid().safeParse(id).success)return new Response("No encontrado",{status:404});
 const {data,error}=await auth.client.from("incapacity_documents").select("file_name,mime_type,content").eq("incapacity_id",id).maybeSingle();
 if(error||!data||typeof data.content!=="string"||!data.content.startsWith("\\x"))return new Response("No encontrado",{status:404});
 const name=String(data.file_name).replace(/[^\w.\- ()]+/g,"_");
 return new Response(new Uint8Array(Buffer.from(data.content.slice(2),"hex")),{headers:{
  "Content-Type":data.mime_type,
  "Content-Disposition":`attachment; filename="${name}"`,
  "Cache-Control":"private, no-store",
  "X-Content-Type-Options":"nosniff",
 }});
}
