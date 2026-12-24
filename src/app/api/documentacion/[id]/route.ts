import {requireAdminApi} from "@/lib/auth";
import {prepareAutomationDocument} from "@/lib/complaints-report";
import {todayCR} from "@/lib/format";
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

 const stored=Buffer.from(data.content.slice(2),"hex");
 const storedName=String(data.file_name||"documento");
 const mime=String(data.mime_type||"application/octet-stream");
 const generate=new URL(request.url).searchParams.get("generar")==="1";
 let bytes:Buffer=stored;
 let fileName=storedName;
 if(generate){
  try{
   const prepared=await prepareAutomationDocument(stored,storedName,mime,todayCR());
   bytes=prepared.bytes;
   fileName=prepared.fileName;
  }catch{
   return new Response("No se pudo generar el PDF con la fecha de hoy",{status:500});
  }
 }
 const safeName=fileName.replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]+/g,"_");
 const inline=new URL(request.url).searchParams.get("vista")==="1";
 return new Response(new Uint8Array(bytes),{
  headers:{
   "Content-Type":mime,
   "Content-Disposition":`${inline?"inline":"attachment"}; filename="${safeName}"`,
   "Cache-Control":"private, no-store",
   "X-Content-Type-Options":"nosniff",
  },
 });
}
