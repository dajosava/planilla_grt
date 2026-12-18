import type {Metadata} from "next";
import {redirect} from "next/navigation";
import {opsToken} from "@/lib/ops";
import {supabaseAnon} from "@/lib/supabase/anon";
import {configured} from "@/lib/supabase/server";
import {OpsTerminal} from "@/app/operaciones/terminal";

export const metadata:Metadata={
 title:"Acceso al panel de tareas",
 robots:{index:false,follow:false},
};

export default async function OpsAccessPage(){
 if(configured()){
  const token=await opsToken();
  if(token){
   const client=supabaseAnon();
   const {data}=await client.rpc("ops_list_my_tasks",{p_token:token});
   if(data&&!data.error)redirect("/operaciones");
  }
 }

 return <OpsTerminal needsLogin tasks={[]}/>;
}
