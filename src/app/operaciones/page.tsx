import {redirect} from "next/navigation";
import {opsToken,type OpsTask} from "@/lib/ops";
import {supabaseAnon} from "@/lib/supabase/anon";
import {configured} from "@/lib/supabase/server";
import {OpsTerminal} from "./terminal";

export default async function Page(){
 if(!configured())redirect("/acceso-tareas");
 const client=supabaseAnon();
 const token=await opsToken();
 if(!token)redirect("/acceso-tareas");

 const {data}=await client.rpc("ops_list_my_tasks",{p_token:token});
 if(!data||data.error)redirect("/acceso-tareas");

 const tasks:OpsTask[]=Array.isArray(data.tasks)?data.tasks:[];
 const employeeName=data.employee?.full_name?`${data.employee.full_name} (${data.employee.code})`:undefined;
 return <OpsTerminal needsLogin={false} tasks={tasks} employeeName={employeeName}/>;
}
