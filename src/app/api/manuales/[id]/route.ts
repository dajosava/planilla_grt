import {readFile} from "node:fs/promises";
import path from "node:path";
import {requireAdminApi} from "@/lib/auth";
import {findManual} from "@/lib/manuals";
import {MANUAL_FILES} from "@/lib/manual-files";

export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const auth=await requireAdminApi();
 if("error" in auth)return auth.error;
 const manual=findManual((await params).id);
 const file=manual&&MANUAL_FILES[manual.id];
 if(!manual||!file)return new Response("No encontrado",{status:404});
 let bytes:Buffer;
 try{
  bytes=await readFile(file);
 }catch{
  console.error("[manuales] archivo_no_disponible",manual.id);
  return new Response("El manual no está disponible",{status:404});
 }
 const download=new URL(request.url).searchParams.get("descargar")==="1";
 return new Response(new Uint8Array(bytes),{headers:{
  "Content-Type":"application/pdf",
  "Content-Disposition":`${download?"attachment":"inline"}; filename="${path.basename(file)}"`,
  "Cache-Control":"private, no-store",
  "X-Content-Type-Options":"nosniff",
 }});
}
