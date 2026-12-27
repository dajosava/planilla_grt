"use client";
import {useActionState,useEffect,useMemo,useRef,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {
 AlertTriangle,Check,Download,Eye,FileImage,FileText,Folder,FolderOpen,FolderPlus,
 MoreHorizontal,Plus,Search,Trash2,Upload,X,
} from "lucide-react";
import type {ActionState} from "@/components/action-form";
import {
 createDocumentFolder,deleteDocumentFile,deleteDocumentFolder,uploadDocumentFile,
} from "@/app/admin/documentacion/actions";
import {dateTime} from "@/lib/format";

export type DocumentFolder={
 id:string;
 name:string;
 created_at:string;
 file_count:number;
};

export type DocumentFile={
 id:string;
 folder_id:string;
 file_name:string;
 mime_type:string;
 file_size:number;
 created_at:string;
};

type ConfirmTarget={type:"folder"|"file";id:string;name:string;fileCount?:number};

const ACCEPT=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,application/pdf,image/jpeg,image/png,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function complaintsReport(fileName:string){
 const name=fileName.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
 return name.endsWith(".pdf")&&name.includes("queja");
}

function sizeLabel(n:number){
 if(n<1024)return `${n} B`;
 if(n<1024*1024)return `${Math.round(n/1024)} KB`;
 return `${(n/(1024*1024)).toFixed(1)} MB`;
}

function isImage(mime:string,name:string){
 return mime.startsWith("image/")||/\.(jpe?g|png|webp)$/i.test(name);
}

function CreateFolderInline({
 open,onClose,
}:{open:boolean;onClose:()=>void}){
 const router=useRouter();
 const [state,action,pending]=useActionState(createDocumentFolder,{} as ActionState);
 const input=useRef<HTMLInputElement>(null);
 const closeRef=useRef(onClose);
 closeRef.current=onClose;

 useEffect(()=>{
  if(open)input.current?.focus();
 },[open]);

 useEffect(()=>{
  if(!state.id)return;
  closeRef.current();
  router.push(`/admin/documentacion?carpeta=${state.id}`);
 },[state.id,router]);

 if(!open)return null;
 return (
  <form action={action} className="docs-create">
   <input ref={input} name="name" required minLength={2} maxLength={80} placeholder="Ej. Patentes, Permisos" disabled={pending}/>
   <button type="submit" className="docs-icon-btn is-ok" disabled={pending} title="Crear" aria-label="Crear carpeta">
    <Check size={14}/>
   </button>
   <button type="button" className="docs-icon-btn" onClick={onClose} title="Cancelar" aria-label="Cancelar">
    <X size={14}/>
   </button>
   {state.error?<p className="alert error" role="alert">{state.error}</p>:null}
  </form>
 );
}

function UploadZone({folderId}:{folderId:string}){
 const input=useRef<HTMLInputElement>(null);
 const [dragging,setDragging]=useState(false);
 const [pending,setPending]=useState(false);
 const [message,setMessage]=useState<ActionState>({});

 async function uploadFiles(list:FileList|File[]){
  const files=Array.from(list);
  if(!files.length||pending)return;
  setPending(true);
  setMessage({});
  try{
   for(const file of files){
    if(file.size>5*1024*1024)throw new Error(`«${file.name}» supera 5 MB.`);
    const form=new FormData();
    form.set("folder_id",folderId);
    form.set("file",file);
    const result=await uploadDocumentFile({},form);
    if(result.error)throw new Error(result.error);
   }
   setMessage({success:files.length===1?"Documento guardado.":`${files.length} documentos guardados.`});
  }catch(error){
   setMessage({error:error instanceof Error?error.message:"No se pudo subir el archivo."});
  }finally{
   setPending(false);
   if(input.current)input.current.value="";
  }
 }

 return (
  <div className="docs-upload">
   <input
    ref={input}
    id={`docs-file-${folderId}`}
    type="file"
    accept={ACCEPT}
    multiple
    hidden
    disabled={pending}
    onChange={e=>{if(e.target.files?.length)void uploadFiles(e.target.files)}}
   />
   <div
    className={`docs-drop${dragging?" is-drag":""}${pending?" is-busy":""}`}
    role="button"
    tabIndex={0}
    onClick={()=>!pending&&input.current?.click()}
    onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();input.current?.click()}}}
    onDragOver={e=>{e.preventDefault();setDragging(true)}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDragging(false)}}
    onDrop={e=>{
     e.preventDefault();
     setDragging(false);
     if(e.dataTransfer.files.length)void uploadFiles(e.dataTransfer.files);
    }}
   >
    <span className="docs-drop-icon"><Upload size={14} aria-hidden="true"/></span>
    <p>
     <strong>{pending?"Subiendo archivo…":"Arrastra un archivo aquí o haz clic para subir"}</strong>
     <span>PDF, JPG, PNG, WEBP o Word · máx. 5 MB</span>
    </p>
   </div>
   {message.error?<p className="alert error" role="alert">{message.error}</p>:null}
   {message.success?<p className="alert success" role="status">{message.success}</p>:null}
  </div>
 );
}

function ConfirmModal({
 target,pending,error,onCancel,onConfirm,
}:{
 target:ConfirmTarget;
 pending:boolean;
 error?:string;
 onCancel:()=>void;
 onConfirm:()=>void;
}){
 const folder=target.type==="folder";
 const extra=folder&&target.fileCount?` junto con ${target.fileCount===1?"el archivo":`los ${target.fileCount} archivos`} que contiene`:"";
 return (
  <div className="modal-backdrop" role="presentation" onClick={onCancel}>
   <div className="modal docs-confirm" role="dialog" aria-modal="true" aria-labelledby="docs-confirm-title" onClick={e=>e.stopPropagation()}>
    <div className="docs-confirm-icon"><AlertTriangle size={16} aria-hidden="true"/></div>
    <h2 id="docs-confirm-title">{folder?"¿Eliminar carpeta?":"¿Eliminar archivo?"}</h2>
    <p>
     Vas a eliminar <strong>«{target.name}»</strong>{extra}. Esta acción no se puede deshacer.
    </p>
    {error?<p className="alert error" role="alert">{error}</p>:null}
    <div className="modal-actions">
     <button type="button" className="secondary" onClick={onCancel} disabled={pending}><X size={14} aria-hidden="true"/>Cancelar</button>
     <button type="button" className="danger-solid" onClick={onConfirm} disabled={pending}>
      {pending?"Eliminando…":"Eliminar definitivamente"}
     </button>
    </div>
   </div>
  </div>
 );
}

export function DocumentacionBoard({
 folders,
 files,
 selectedId,
}:{
 folders:DocumentFolder[];
 files:DocumentFile[];
 selectedId:string|null;
}){
 const router=useRouter();
 const selected=folders.find(folder=>folder.id===selectedId)??null;
 const [creating,setCreating]=useState(false);
 const [query,setQuery]=useState("");
 const [menuOpen,setMenuOpen]=useState(false);
 const [confirm,setConfirm]=useState<ConfirmTarget|null>(null);
 const [deleting,setDeleting]=useState(false);
 const [deleteError,setDeleteError]=useState<string>();
 const menuRef=useRef<HTMLDivElement>(null);
 const totalFiles=folders.reduce((sum,folder)=>sum+folder.file_count,0);
 const totalBytes=files.reduce((sum,file)=>sum+file.file_size,0);

 const visibleFiles=useMemo(()=>{
  const q=query.trim().toLowerCase();
  if(!q)return files;
  return files.filter(file=>file.file_name.toLowerCase().includes(q));
 },[files,query]);

 useEffect(()=>{
  setQuery("");
  setMenuOpen(false);
 },[selectedId]);

 useEffect(()=>{
  function onKey(e:KeyboardEvent){
   if(e.key==="Escape"){
    setCreating(false);
    setMenuOpen(false);
    setConfirm(null);
   }
  }
  function onClick(e:MouseEvent){
   if(menuRef.current&&!menuRef.current.contains(e.target as Node))setMenuOpen(false);
  }
  window.addEventListener("keydown",onKey);
  document.addEventListener("mousedown",onClick);
  return ()=>{
   window.removeEventListener("keydown",onKey);
   document.removeEventListener("mousedown",onClick);
  };
 },[]);

 async function executeDelete(){
  if(!confirm||deleting)return;
  setDeleting(true);
  setDeleteError(undefined);
  const form=new FormData();
  form.set("id",confirm.id);
  const result=confirm.type==="folder"
   ?await deleteDocumentFolder({},form)
   :await deleteDocumentFile({},form);
  setDeleting(false);
  if(result.error){
   setDeleteError(result.error);
   return;
  }
  setConfirm(null);
  if(confirm.type==="folder")router.push("/admin/documentacion");
  else router.refresh();
 }

 return (
  <div className="docs-vault">
   <aside className="docs-side">
    <div className="docs-side-head">
     <h2>Carpetas</h2>
     <button type="button" className="docs-new" onClick={()=>setCreating(v=>!v)}>
      <Plus size={13} aria-hidden="true"/>Nueva
     </button>
    </div>
    <CreateFolderInline open={creating} onClose={()=>setCreating(false)}/>
    {!folders.length?(
     <div className="docs-empty-side">
      <FolderPlus size={22} aria-hidden="true"/>
      <p>No hay carpetas creadas.</p>
     </div>
    ):(
     <nav className="docs-folder-list" aria-label="Carpetas de documentación">
      {folders.map(folder=>{
       const on=folder.id===selectedId;
       return (
        <Link
         key={folder.id}
         href={`/admin/documentacion?carpeta=${folder.id}`}
         className={`docs-folder${on?" is-on":""}`}
        >
         {on?<FolderOpen size={16} aria-hidden="true"/>:<Folder size={16} aria-hidden="true"/>}
         <span>{folder.name}</span>
         <small>{folder.file_count}</small>
        </Link>
       );
      })}
     </nav>
    )}
    <div className="docs-side-foot">
     <span>Total archivos</span>
     <strong>{totalFiles}</strong>
    </div>
   </aside>

   <section className="docs-main">
    {!selected?(
     <div className="docs-empty">
      <FolderPlus size={28} aria-hidden="true"/>
      <h2>Creá una carpeta para empezar</h2>
      <p>Organizá certificaciones, patentes y permisos en carpetas separadas.</p>
      <button type="button" className="secondary" onClick={()=>setCreating(true)}>
       <Plus size={14} aria-hidden="true"/>Crear primera carpeta
      </button>
     </div>
    ):(
     <>
      <div className="docs-main-head">
       <div>
        <h2>{selected.name}</h2>
        <p>
         {files.length} {files.length===1?"archivo":"archivos"}
         {files.length?<><span> · </span>{sizeLabel(totalBytes)} en total</>:null}
        </p>
       </div>
       <div className="docs-main-tools">
         <label className="docs-search">
         <Search size={14} aria-hidden="true"/>
         <input
          type="search"
          value={query}
          onChange={e=>setQuery(e.target.value)}
          placeholder="Buscar archivo..."
         />
        </label>
        <button type="button" className="docs-upload-btn" onClick={()=>document.getElementById(`docs-file-${selected.id}`)?.click()}>
         <Upload size={14} aria-hidden="true"/>Subir archivo
        </button>
        <div className="docs-menu" ref={menuRef}>
         <button type="button" className="docs-icon-btn" aria-label="Opciones de carpeta" onClick={()=>setMenuOpen(v=>!v)}>
          <MoreHorizontal size={16}/>
         </button>
         {menuOpen?(
          <div className="docs-menu-pop" role="menu">
           <button
            type="button"
            role="menuitem"
            className="danger"
            onClick={()=>{
             setMenuOpen(false);
             setConfirm({type:"folder",id:selected.id,name:selected.name,fileCount:files.length});
            }}
           >
            <Trash2 size={14} aria-hidden="true"/>Eliminar carpeta
           </button>
          </div>
         ):null}
        </div>
       </div>
      </div>

      <UploadZone folderId={selected.id}/>

      {!files.length?(
       <div className="docs-empty">
        <FileText size={22} aria-hidden="true"/>
        <h3>Esta carpeta aún no tiene documentos</h3>
        <p>Subí el primer PDF, imagen o documento para dejarlo respaldado aquí.</p>
       </div>
      ):!visibleFiles.length?(
       <div className="docs-empty">
        <Search size={22} aria-hidden="true"/>
        <h3>Sin resultados para «{query.trim()}»</h3>
        <p>Probá con otro término o limpiá el buscador.</p>
       </div>
      ):(
       <div className="docs-table-wrap">
        <table className="docs-table">
         <thead>
          <tr>
           <th>Archivo</th>
           <th>Tamaño</th>
           <th>Subido el</th>
           <th>Acciones</th>
          </tr>
         </thead>
         <tbody>
          {visibleFiles.map(file=>(
           <tr key={file.id}>
            <td>
             <div className="docs-file-name">
              <span className="docs-file-icon">
               {isImage(file.mime_type,file.file_name)?<FileImage size={15} aria-hidden="true"/>:<FileText size={15} aria-hidden="true"/>}
              </span>
              <a href={`/api/documentacion/${file.id}?vista=1`} target="_blank" rel="noreferrer">{file.file_name}</a>
             </div>
            </td>
            <td className="docs-num">{sizeLabel(file.file_size)}</td>
            <td className="docs-num">{dateTime(file.created_at)}</td>
            <td>
             <div className="docs-row-actions">
              <a className="docs-icon-btn" href={`/api/documentacion/${file.id}?vista=1`} target="_blank" rel="noreferrer" title="Ver archivo" aria-label={`Ver ${file.file_name}`}>
               <Eye size={15}/>
              </a>
              <a className="docs-icon-btn" href={`/api/documentacion/${file.id}`} title="Descargar" aria-label={`Descargar ${file.file_name}`}>
               <Download size={15}/>
              </a>
              {complaintsReport(file.file_name)?(
               <a className="docs-icon-btn" href={`/api/documentacion/${file.id}?generar=1`} title="Descargar con la fecha de hoy" aria-label={`Descargar ${file.file_name} con la fecha de hoy`}>
                <FileText size={15}/>
               </a>
              ):null}
              <button
               type="button"
               className="docs-icon-btn docs-delete"
               title="Eliminar"
               aria-label={`Eliminar ${file.file_name}`}
               onClick={()=>setConfirm({type:"file",id:file.id,name:file.file_name})}
              >
               <Trash2 size={15}/>
              </button>
             </div>
            </td>
           </tr>
          ))}
         </tbody>
        </table>
       </div>
      )}
     </>
    )}
   </section>

   {confirm?(
    <ConfirmModal
     target={confirm}
     pending={deleting}
     error={deleteError}
     onCancel={()=>{if(!deleting){setConfirm(null);setDeleteError(undefined)}}}
     onConfirm={()=>void executeDelete()}
    />
   ):null}
  </div>
 );
}
