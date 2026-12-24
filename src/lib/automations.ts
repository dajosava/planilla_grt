export const AUTOMATION_FREQUENCIES=[
 {id:"once",label:"Una sola vez"},
 {id:"monthly",label:"Cada mes"},
 {id:"quarterly",label:"Cada 3 meses"},
 {id:"semiannual",label:"2 veces al año"},
 {id:"yearly",label:"Cada año"},
] as const;

export type AutomationFrequency=(typeof AUTOMATION_FREQUENCIES)[number]["id"];

export type AutomationSchedule={
 frequency:AutomationFrequency;
 runOn:string|null;
 month:number|null;
 day:number|null;
 monthB:number|null;
 dayB:number|null;
};

export type AutomationDocumentOption={
 id:string;
 file_name:string;
 folder_name:string;
};

export type AutomationFormValue={
 id?:string;
 name:string;
 document_file_id:string;
 recipient_email:string;
 recipient_name:string;
 subject:string;
 message:string;
 frequency:AutomationFrequency;
 run_on:string;
 schedule_month:string;
 schedule_day:string;
 schedule_month_b:string;
 schedule_day_b:string;
 enabled:boolean;
};

export function emptyAutomationForm(today:string):AutomationFormValue{
 return {
  name:"",
  document_file_id:"",
  recipient_email:"",
  recipient_name:"",
  subject:"",
  message:"",
  frequency:"semiannual",
  run_on:today,
  schedule_month:"1",
  schedule_day:"15",
  schedule_month_b:"7",
  schedule_day_b:"15",
  enabled:true,
 };
}

export function frequencyLabel(id:string){
 return AUTOMATION_FREQUENCIES.find(item=>item.id===id)?.label??id;
}

function pad(n:number){
 return String(n).padStart(2,"0");
}

function parts(iso:string){
 const [year,month,day]=iso.split("-").map(Number);
 return {year,month,day};
}

function iso(year:number,month:number,day:number){
 return `${year}-${pad(month)}-${pad(day)}`;
}

export function daysInMonth(year:number,month:number){
 return new Date(Date.UTC(year,month,0)).getUTCDate();
}

export function clampDay(year:number,month:number,day:number){
 return Math.min(Math.max(1,day),daysInMonth(year,month));
}

function addMonths(isoDate:string,count:number){
 const {year,month,day}=parts(isoDate);
 const index=year*12+(month-1)+count;
 const nextYear=Math.floor(index/12);
 const nextMonth=(index%12)+1;
 return iso(nextYear,nextMonth,clampDay(nextYear,nextMonth,day));
}

function nextMonthDay(today:string,month:number,day:number,after:boolean){
 const {year}=parts(today);
 for(let offset=0;offset<3;offset++){
  const candidate=iso(year+offset,month,clampDay(year+offset,month,day));
  if(after?candidate>today:candidate>=today)return candidate;
 }
 return iso(year+3,month,clampDay(year+3,month,day));
}

function nextSemiannual(today:string,month:number,day:number,monthB:number,dayB:number,after:boolean){
 const first=nextMonthDay(today,month,day,after);
 const second=nextMonthDay(today,monthB,dayB,after);
 return first<second?first:second;
}

function nextFromAnchor(today:string,anchor:string,stepMonths:number,after:boolean){
 let cursor=anchor;
 for(let i=0;i<240;i++){
  if(after?cursor>today:cursor>=today)return cursor;
  cursor=addMonths(cursor,stepMonths);
 }
 return cursor;
}

function nextMonthly(today:string,day:number,after:boolean){
 const {year,month}=parts(today);
 for(let offset=0;offset<3;offset++){
  const index=year*12+(month-1)+offset;
  const nextYear=Math.floor(index/12);
  const nextMonth=(index%12)+1;
  const candidate=iso(nextYear,nextMonth,clampDay(nextYear,nextMonth,day));
  if(after?candidate>today:candidate>=today)return candidate;
 }
 return null;
}

/** Próxima fecha de envío. `after` pide la siguiente estrictamente posterior a `today`. */
export function nextAutomationDate(schedule:AutomationSchedule,today:string,after=false):string|null{
 if(schedule.frequency==="once"){
  if(!schedule.runOn)return null;
  if(after)return null;
  return schedule.runOn>=today?schedule.runOn:null;
 }
 if(schedule.frequency==="monthly"){
  if(!schedule.day)return null;
  return nextMonthly(today,schedule.day,after);
 }
 if(schedule.frequency==="quarterly"){
  if(!schedule.runOn)return null;
  return nextFromAnchor(today,schedule.runOn,3,after);
 }
 if(schedule.frequency==="yearly"){
  if(!schedule.month||!schedule.day)return null;
  return nextMonthDay(today,schedule.month,schedule.day,after);
 }
 if(!schedule.month||!schedule.day||!schedule.monthB||!schedule.dayB)return null;
 return nextSemiannual(today,schedule.month,schedule.day,schedule.monthB,schedule.dayB,after);
}

export function scheduleSummary(schedule:AutomationSchedule){
 const months=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
 const dayMonth=(month:number|null,day:number|null)=>month&&day?`${day} de ${months[month-1]}`:"";
 if(schedule.frequency==="once")return schedule.runOn?`Una vez, el ${schedule.runOn}`:"Una sola vez";
 if(schedule.frequency==="monthly")return schedule.day?`Cada mes, el día ${schedule.day}`:"Cada mes";
 if(schedule.frequency==="quarterly")return schedule.runOn?`Cada 3 meses, desde el ${schedule.runOn}`:"Cada 3 meses";
 if(schedule.frequency==="yearly")return `Cada año, el ${dayMonth(schedule.month,schedule.day)}`;
 return `2 veces al año: ${dayMonth(schedule.month,schedule.day)} y ${dayMonth(schedule.monthB,schedule.dayB)}`;
}
