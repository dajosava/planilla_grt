/** Borradores de bitácora en IndexedDB para captura con señal débil. */

const DB_NAME="grt-bitacoras";
const DB_VERSION=3;
const STORE="drafts";

export type BitacoraDraft={
 id:string;
 payload:unknown;
 signature:string|null;
 photos:Record<string,string>;
 updatedAt:string;
 pendingSync:boolean;
 schemaVersion?:number;
};

function openDb(){
 return new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open(DB_NAME,DB_VERSION);
  req.onupgradeneeded=()=>{
   const db=req.result;
   // v3: borradores con booleans viejos (false=NO) se descartan
   if(db.objectStoreNames.contains(STORE))db.deleteObjectStore(STORE);
   db.createObjectStore(STORE,{keyPath:"id"});
  };
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error??new Error("No se pudo abrir el almacenamiento local."));
 });
}

export async function readBitacoraDraft(id:string){
 const db=await openDb();
 return new Promise<BitacoraDraft|null>((resolve,reject)=>{
  const tx=db.transaction(STORE,"readonly");
  const req=tx.objectStore(STORE).get(id);
  req.onsuccess=()=>resolve((req.result as BitacoraDraft|undefined)??null);
  req.onerror=()=>reject(req.error??new Error("No se pudo leer el borrador."));
 });
}

export async function writeBitacoraDraft(draft:BitacoraDraft){
 const db=await openDb();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction(STORE,"readwrite");
  tx.objectStore(STORE).put(draft);
  tx.oncomplete=()=>resolve();
  tx.onerror=()=>reject(tx.error??new Error("No se pudo guardar el borrador."));
 });
}

export async function clearBitacoraDraft(id:string){
 const db=await openDb();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction(STORE,"readwrite");
  tx.objectStore(STORE).delete(id);
  tx.oncomplete=()=>resolve();
  tx.onerror=()=>reject(tx.error??new Error("No se pudo limpiar el borrador."));
 });
}

export async function listPendingBitacoraDrafts(){
 const db=await openDb();
 return new Promise<BitacoraDraft[]>((resolve,reject)=>{
  const tx=db.transaction(STORE,"readonly");
  const req=tx.objectStore(STORE).getAll();
  req.onsuccess=()=>resolve(((req.result as BitacoraDraft[])??[]).filter(item=>item.pendingSync));
  req.onerror=()=>reject(req.error??new Error("No se pudo leer la cola local."));
 });
}
