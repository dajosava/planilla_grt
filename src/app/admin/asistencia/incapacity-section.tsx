import {requireRole} from "@/lib/auth";
import {loadIncapacityActivity} from "@/lib/incapacities-data";
import {IncapacityAttendance,IncapacityPunchAlert} from "@/components/incapacity-alerts";

export async function IncapacitySection({from,to,employee,names}:{from:string;to:string;employee:string;names?:Map<string,string>}){
 const {client}=await requireRole("admin");
 const {active,punches}=await loadIncapacityActivity(client,from,to,employee);
 return <>
  <IncapacityPunchAlert punches={punches}/>
  {names?<IncapacityAttendance active={active} names={names}/>:null}
 </>;
}
