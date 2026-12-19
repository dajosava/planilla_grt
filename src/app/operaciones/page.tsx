import {redirect} from "next/navigation";
import {opsToken,type OpsActiveIncident,type OpsTask} from "@/lib/ops";
import {supabaseAnon} from "@/lib/supabase/anon";
import {configured} from "@/lib/supabase/server";
import {OpsTerminal} from "./terminal";

export default async function Page(){
 if(!configured())redirect("/acceso-tareas");
 const client=supabaseAnon();
 const token=await opsToken();
 if(!token)redirect("/acceso-tareas");

 const [{data},{data:incData}]=await Promise.all([
  client.rpc("ops_list_my_tasks",{p_token:token}),
  client.rpc("ops_list_active_incidents",{p_token:token}),
 ]);
 if(!data||data.error)redirect("/acceso-tareas");

 const tasks:OpsTask[]=Array.isArray(data.tasks)?data.tasks:[];
 const activeIncidents:OpsActiveIncident[]=
  !incData?.error&&Array.isArray(incData?.incidents)?incData.incidents:[];

 return (
  <OpsTerminal
   needsLogin={false}
   tasks={tasks}
   employeeName={data.employee?.full_name?String(data.employee.full_name):undefined}
   employeeCode={data.employee?.code?String(data.employee.code):undefined}
   activeIncidents={activeIncidents}
  />
 );
}
