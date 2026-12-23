import {requireRole} from "@/lib/auth";
import {Heading} from "@/components/admin-ui";
import {DocumentacionBoard,type DocumentFile,type DocumentFolder} from "@/components/documentacion-board";

export default async function Page({searchParams}:{searchParams:Promise<{carpeta?:string}>}){
 const {client}=await requireRole("admin");
 const params=await searchParams;
 const selectedRaw=typeof params.carpeta==="string"?params.carpeta:"";

 const [{data:folderRows,error:folderError},{data:fileRows,error:fileError}]=await Promise.all([
  client.from("document_folders").select("id,name,created_at").order("name"),
  client.from("document_files").select("id,folder_id,file_name,mime_type,file_size,created_at").order("created_at",{ascending:false}),
 ]);
 if(folderError||fileError){
  return <>
   <Heading
    title="Documentación"
    description="Archivo operativo para certificaciones, patentes, permisos y respaldos del negocio."
   />
   <p className="alert error" role="alert">Aplicá en Supabase la migración <code>supabase/migrations/202612220001_documentacion.sql</code> y recargá esta página.</p>
  </>;
 }

 const files=(fileRows??[]) as DocumentFile[];
 const counts=new Map<string,number>();
 for(const file of files)counts.set(file.folder_id,(counts.get(file.folder_id)??0)+1);
 const folders:DocumentFolder[]=(folderRows??[]).map(folder=>({
  id:folder.id,
  name:folder.name,
  created_at:folder.created_at,
  file_count:counts.get(folder.id)??0,
 }));
 const selectedId=folders.some(folder=>folder.id===selectedRaw)?selectedRaw:(folders[0]?.id??null);
 const selectedFiles=selectedId?files.filter(file=>file.folder_id===selectedId):[];

 return <>
  <Heading
   title="Documentación"
   description="Archivo operativo para certificaciones, patentes, permisos y respaldos del negocio."
  />
  <DocumentacionBoard folders={folders} files={selectedFiles} selectedId={selectedId}/>
 </>;
}
