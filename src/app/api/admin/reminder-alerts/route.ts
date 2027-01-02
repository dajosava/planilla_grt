import {NextResponse} from "next/server";
import {requireAdminApi} from "@/lib/auth";
import {todayCR} from "@/lib/format";
import {daysUntilDue,reminderInAlertWindow,reminderUrgency} from "@/lib/reminders";
import {errorDetail,serverError,serverLog} from "@/lib/server-log";

export const dynamic="force-dynamic";

export async function GET(){
 const started=Date.now();
 const auth=await requireAdminApi();
 if("error" in auth&&auth.error){
  return NextResponse.json({error:"No autorizado"},{status:auth.error.status});
 }
 if(!("client" in auth)){
  return NextResponse.json({error:"No autorizado"},{status:401});
 }
 try{
  const today=todayCR();
  const {data,error}=await auth.client.from("business_reminders")
   .select("id,title,due_on,alert_days,status,company")
   .eq("status","open")
   .order("due_on",{ascending:true});
  if(error)throw error;
  const items=(data??[])
   .filter(r=>reminderInAlertWindow({...r,alert_days:Number(r.alert_days),today}))
   .map(r=>({
    id:r.id as string,
    title:r.title as string,
    due_on:r.due_on as string,
    company:(r.company as string|null)??null,
    days:daysUntilDue(r.due_on as string,today),
    urgency:reminderUrgency({due_on:r.due_on as string,alert_days:Number(r.alert_days),status:r.status as string,today}),
   }));
  serverLog("admin-reminder-alerts","ok",{ms:Date.now()-started,count:items.length});
  return NextResponse.json({items},{headers:{"cache-control":"no-store"}});
 }catch(error){
  serverError("admin-reminder-alerts","failed",{ms:Date.now()-started,...errorDetail(error)});
  return NextResponse.json({items:[]},{headers:{"cache-control":"no-store"}});
 }
}
