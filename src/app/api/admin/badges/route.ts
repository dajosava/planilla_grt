import {NextResponse} from "next/server";
import {requireAdminApi} from "@/lib/auth";
import {errorDetail,serverError,serverLog} from "@/lib/server-log";

export const dynamic="force-dynamic";

function withTimeout<T>(promise:PromiseLike<T>,ms:number,fallback:T):Promise<T>{
 return new Promise(resolve=>{
  let done=false;
  const timer=setTimeout(()=>{
   if(done)return;
   done=true;
   resolve(fallback);
  },ms);
  Promise.resolve(promise).then(
   v=>{if(done)return;done=true;clearTimeout(timer);resolve(v)},
   ()=>{if(done)return;done=true;clearTimeout(timer);resolve(fallback)},
  );
 });
}

/** Contadores del menú admin. Van aparte para que /admin responda aunque un RPC tarde. */
export async function GET(){
 const started=Date.now();
 const auth=await requireAdminApi();
 if("error" in auth&&auth.error){
  return NextResponse.json({error:"No autorizado"},{status:auth.error.status});
 }
 if(!("client" in auth)){
  return NextResponse.json({error:"No autorizado"},{status:401});
 }
 const {client}=auth;
 const emptyRpc={data:null as unknown};
 const emptyCount={count:0 as number|null};
 try{
  const [late,incidents,reminders,ot,attendance]=await Promise.all([
   withTimeout(Promise.resolve(client.from("tasks").select("id",{count:"exact",head:true}).in("status",["pending","in_progress"]).lt("due_at",new Date().toISOString())) as PromiseLike<{count:number|null}>,2_500,emptyCount),
   withTimeout(Promise.resolve(client.from("incidents").select("id",{count:"exact",head:true}).in("status",["open","assigned"]).eq("severity","critical")) as PromiseLike<{count:number|null}>,2_500,emptyCount),
   withTimeout(Promise.resolve(client.rpc("count_reminder_alerts")) as PromiseLike<typeof emptyRpc>,2_500,emptyRpc),
   withTimeout(Promise.resolve(client.rpc("count_pending_payroll_ot")) as PromiseLike<typeof emptyRpc>,2_500,emptyRpc),
   withTimeout(Promise.resolve(client.rpc("count_attendance_alerts")) as PromiseLike<typeof emptyRpc>,2_500,{data:0}),
  ]);
  const badges={
   late:late.count??0,
   incidents:incidents.count??0,
   reminders:typeof reminders.data==="number"?reminders.data:0,
   ot:typeof ot.data==="number"?ot.data:0,
   attendance:typeof attendance.data==="number"?attendance.data:0,
  };
  serverLog("admin-badges","ok",{ms:Date.now()-started});
  return NextResponse.json(badges,{headers:{"cache-control":"no-store"}});
 }catch(error){
  serverError("admin-badges","failed",{ms:Date.now()-started,...errorDetail(error)});
  return NextResponse.json({late:0,incidents:0,reminders:0,ot:0,attendance:0},{headers:{"cache-control":"no-store"}});
 }
}
