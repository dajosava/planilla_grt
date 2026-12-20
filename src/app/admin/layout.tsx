import {requireRole} from "@/lib/auth";
import {errorDetail,serverError,serverLog} from "@/lib/server-log";
import {logout} from "@/app/login/actions";
import {AdminShell} from "@/components/layout/admin-shell";
import {parseKioskPresenceList,PRESENCE_STALE_SECONDS,type KioskPresenceList} from "@/lib/kiosk-presence";

export const dynamic="force-dynamic";

/** Evita que un RPC lento (p. ej. alertas de asistencia) tumbe todo el admin. */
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

export default async function Layout({children}:{children:React.ReactNode}){
 const started=Date.now();
 const {client,profile}=await requireRole("admin");
 let late=0,incidents=0,reminders=0,ot=0,attendance=0;
 let kioskPresence:KioskPresenceList|null=null;
 try{
  type RpcFallback={data:unknown};
  const emptyRpc:RpcFallback={data:null};
  const emptyCount={count:0 as number|null};
  const [a,b,c,d,e,f]=await Promise.all([
   withTimeout(Promise.resolve(client.from("tasks").select("id",{count:"exact",head:true}).in("status",["pending","in_progress"]).lt("due_at",new Date().toISOString())) as PromiseLike<{count:number|null}>,2_500,emptyCount),
   withTimeout(Promise.resolve(client.from("incidents").select("id",{count:"exact",head:true}).in("status",["open","assigned"]).eq("severity","critical")) as PromiseLike<{count:number|null}>,2_500,emptyCount),
   withTimeout(Promise.resolve(client.rpc("count_reminder_alerts")) as PromiseLike<RpcFallback>,2_500,emptyRpc),
   withTimeout(Promise.resolve(client.rpc("count_pending_payroll_ot")) as PromiseLike<RpcFallback>,2_500,emptyRpc),
   // Pesado (OT): no bloquear el shell; el badge puede quedar en 0 si tarda.
   withTimeout(Promise.resolve(client.rpc("count_attendance_alerts")) as PromiseLike<RpcFallback>,2_500,{data:0}),
   withTimeout(Promise.resolve(client.rpc("list_kiosk_presence",{p_stale_seconds:PRESENCE_STALE_SECONDS})) as PromiseLike<RpcFallback>,2_500,emptyRpc),
  ]);
  late=a.count??0;incidents=b.count??0;
  reminders=typeof c.data==="number"?c.data:0;
  ot=typeof d.data==="number"?d.data:0;
  attendance=typeof e.data==="number"?e.data:0;
  kioskPresence=parseKioskPresenceList(f.data);
 }catch(error){
  serverError("admin-layout","badges_failed",{ms:Date.now()-started,...errorDetail(error)});
 }
 serverLog("admin-layout","ok",{ms:Date.now()-started});
 return (
  <AdminShell
   displayName={profile.display_name||"Administrador"}
   logoutAction={logout}
   badges={{late,incidents,reminders,ot,attendance}}
   kioskPresence={kioskPresence}
  >
   {children}
  </AdminShell>
 );
}
