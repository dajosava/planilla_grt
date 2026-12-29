import {redirect} from "next/navigation";
import {opsToken,type OpsActiveIncident,type OpsTask} from "@/lib/ops";
import {BITACORA_KINDS,type BitacoraEntry,type BitacoraKind,type BitacoraStatus} from "@/lib/bitacoras";
import {loadBitacoraCatalog} from "@/lib/bitacora-catalog";
import {supabaseAnon} from "@/lib/supabase/anon";
import {configured} from "@/lib/supabase/server";
import {OpsTerminal} from "./terminal";

function asBitacoras(raw:unknown):BitacoraEntry[]{
 if(!Array.isArray(raw))return [];
 return raw.flatMap(item=>{
  if(!item||typeof item!=="object")return [];
  const row=item as Record<string,unknown>;
  const kind=String(row.kind??"");
  const status=String(row.status??"pending");
  if(!BITACORA_KINDS.includes(kind as BitacoraKind))return [];
  return [{
   id:String(row.id??""),
   kind:kind as BitacoraKind,
   run_date:String(row.run_date??""),
   due_at:row.due_at?String(row.due_at):null,
   status:(["pending","in_progress","completed"].includes(status)?status:"pending") as BitacoraStatus,
   payload:(row.payload&&typeof row.payload==="object"?row.payload:null) as BitacoraEntry["payload"],
   has_signature:Boolean(row.has_signature),
   updated_at:row.updated_at?String(row.updated_at):undefined,
  }];
 });
}

export default async function Page(){
 if(!configured())redirect("/acceso-tareas");
 const client=supabaseAnon();
 const token=await opsToken();
 if(!token)redirect("/acceso-tareas");

 const [{data},{data:incData},{data:bitData,error:bitError},catalog]=await Promise.all([
  client.rpc("ops_list_my_tasks",{p_token:token}),
  client.rpc("ops_list_active_incidents",{p_token:token}),
  client.rpc("ops_list_my_bitacoras",{p_token:token}),
  loadBitacoraCatalog(client),
 ]);
 if(!data||data.error)redirect("/acceso-tareas");

 const tasks:OpsTask[]=Array.isArray(data.tasks)?data.tasks:[];
 const activeIncidents:OpsActiveIncident[]=
  !incData?.error&&Array.isArray(incData?.incidents)?incData.incidents:[];
 const bitacorasReady=!bitError&&Boolean(bitData)&&!bitData.error;
 const bitacoras=bitacorasReady?asBitacoras(bitData.entries):[];

 return (
  <OpsTerminal
   needsLogin={false}
   tasks={tasks}
   employeeName={data.employee?.full_name?String(data.employee.full_name):undefined}
   employeeCode={data.employee?.code?String(data.employee.code):undefined}
   activeIncidents={activeIncidents}
   bitacoras={bitacoras}
   bitacorasReady={bitacorasReady}
   bitacoraCatalog={catalog}
  />
 );
}
