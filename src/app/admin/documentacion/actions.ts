"use server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {requireRole} from "@/lib/auth";
import type {ActionState} from "@/components/action-form";

function failure(error:unknown):ActionState{
 if(error instanceof z.ZodError)return {error:"Revisa los campos del formulario."};
 return {error:error instanceof Error?error.message:"No se pudo guardar."};
}
function dbError(error:{message:string;code?:string}|null){
 if(!error)return;
 if(error.code==="P0001"||/carpeta|archivo|documento|autorizado|inválido|grande|permitido|válido/i.test(error.message)){
  throw new Error(error.message);
 }
 throw new Error("No se pudo guardar. Revisa los datos.");
}

const ALLOWED_MIME=new Set([
 "application/pdf",
 "image/jpeg",
 "image/png",
 "image/webp",
 "application/msword",
 "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

function guessMime(name:string,reported:string){
 if(ALLOWED_MIME.has(reported))return reported;
 const lower=name.toLowerCase();
 if(lower.endsWith(".pdf"))return "application/pdf";
 if(lower.endsWith(".jpg")||lower.endsWith(".jpeg"))return "image/jpeg";
 if(lower.endsWith(".png"))return "image/png";
 if(lower.endsWith(".webp"))return "image/webp";
 if(lower.endsWith(".doc"))return "application/msword";
 if(lower.endsWith(".docx"))return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
 return reported;
}

export async function createDocumentFolder(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const name=z.string().trim().min(2).max(80).parse(form.get("name"));
  const {data,error}=await client.rpc("create_document_folder",{p_name:name});
  dbError(error);
  revalidatePath("/admin/documentacion");
  return {success:"Carpeta creada. Ya podés subir archivos.",id:typeof data==="string"?data:undefined};
 }catch(e){return failure(e)}
}

export async function deleteDocumentFolder(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const {error}=await client.rpc("delete_document_folder",{p_id:id});
  dbError(error);
  revalidatePath("/admin/documentacion");
  return {success:"Carpeta eliminada."};
 }catch(e){return failure(e)}
}

export async function uploadDocumentFile(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const folderId=z.uuid().parse(form.get("folder_id"));
  const file=form.get("file");
  if(!(file instanceof File)||file.size===0)throw new Error("Seleccioná un archivo.");
  if(file.size>5*1024*1024)throw new Error("El archivo supera 5 MB.");
  const fileName=z.string().trim().min(1).max(180).parse(file.name);
  const mime=guessMime(fileName,file.type||"");
  if(!ALLOWED_MIME.has(mime))throw new Error("Tipo no permitido. Usá PDF, JPG, PNG, WEBP o Word.");
  const buf=Buffer.from(await file.arrayBuffer());
  const {error}=await client.rpc("upload_document_file",{
   p_folder_id:folderId,
   p_file_name:fileName,
   p_mime:mime,
   p_content_b64:buf.toString("base64"),
  });
  dbError(error);
  revalidatePath("/admin/documentacion");
  return {success:"Documento guardado."};
 }catch(e){return failure(e)}
}

export async function deleteDocumentFile(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireRole("admin");
 try{
  const id=z.uuid().parse(form.get("id"));
  const {error}=await client.rpc("delete_document_file",{p_id:id});
  dbError(error);
  revalidatePath("/admin/documentacion");
  return {success:"Documento eliminado."};
 }catch(e){return failure(e)}
}
