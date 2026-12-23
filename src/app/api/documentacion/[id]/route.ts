import {requireAdminApi} from "@/lib/auth";
import {z} from "zod";

export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const auth=await requireAdminApi();
 if("error" in auth)return auth.error;
 const {id}=await params;
 if(!z.uuid().safeParse(id).success)return new Response("No encontrado",{status:404});

 const {data,error}=await auth.client.from("document_files")
  .select("file_name,mime_type,content")
  .eq("id",id)
  .maybeSingle();
 if(error||!data)return new Response("No encontrado",{status:404});
 if(typeof data.content!=="string"||!data.content.startsWith("\\x")){
  return new Response("No encontrado",{status:404});
 }

 const bytes=new Uint8Array(Buffer.from(data.content.slice(2),"hex"));
 const safeName=String(data.file_name||"documento").replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]+/g,"_");
 const inline=new URL(request.url).searchParams.get("vista")==="1";
 return new Response(bytes,{
  headers:{
   "Content-Type":data.mime_type||"application/octet-stream",
   "Content-Disposition":`${inline?"inline":"attachment"}; filename="${safeName}"`,
   "Cache-Control":"private, no-store",
   "X-Content-Type-Options":"nosniff",
  },
 });
}
