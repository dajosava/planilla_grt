import "server-only";
import {serverError,serverLog} from "@/lib/server-log";

type RpcClient={
 rpc:(name:string,args?:Record<string,unknown>)=>PromiseLike<{error:{message:string;code?:string}|null}>;
};

/** Acredita meses cerrados pendientes, una vez por empleado. Si la migración aún no está aplicada, no interrumpe la pantalla. */
export async function syncVacationAccrual(client:RpcClient){
 const {error}=await client.rpc("accrue_vacation_balances");
 if(!error)return;
 const text=`${error.code??""} ${error.message}`;
 if(error.code==="PGRST202"||error.code==="42883"||/accrue_vacation_balances|could not find/i.test(text)){
  serverLog("vacation-accrual","rpc_missing");
  return;
 }
 serverError("vacation-accrual","failed",{message:error.message.slice(0,300),code:error.code});
}
