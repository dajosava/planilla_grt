export const BITACORA_KINDS=[
 "medicion_dispensadores",
 "reporte_operacional",
 "calibracion_dispensadores",
 "descarga_combustible",
 "quejas_denuncias",
 "limpieza_tanques",
 "limpieza_trampas",
 "control_pozos",
] as const;

export type BitacoraKind=typeof BITACORA_KINDS[number];
export type BitacoraStatus="pending"|"in_progress"|"completed";
export type BitacoraFilter="Todas"|"Diarias"|"Quincenales"|"Mensuales"|"Eventos";

export const STATION_PROFILE={
 nombre:"Gasolinera Río Tempisque",
 ubicacion:"Pueblo Viejo, Nicoya, Guanacaste",
 razonSocial:"Gasolinera Río Tempisque",
 cedulaJuridica:"Pendiente de registrar",
};

export const FUELS=["Plus 91","Súper","Diésel"] as const;
export const TANK_FUELS=["Diésel","Regular","Súper"] as const;
export const DISPENSERS=[1,2,3,4,5,6] as const;
export const HOSES=[1,2,3,4,5,6] as const;

export type BitacoraCatalogItem={
 kind:BitacoraKind;
 number:number;
 title:string;
 category:Exclude<BitacoraFilter,"Todas">;
 frequency:string;
 description:string;
 icon:"Gauge"|"Droplets"|"Wrench"|"Truck"|"MessageSquareWarning"|"Layers"|"Trash2"|"ShieldCheck";
};

export const BITACORA_CATALOG:BitacoraCatalogItem[]=[
 {kind:"medicion_dispensadores",number:1,title:"Medición Dispensadores",category:"Diarias",frequency:"Diaria",description:"Control diario de volumen y calidad por dispensador y manguera.",icon:"Gauge"},
 {kind:"reporte_operacional",number:2,title:"Reporte Operacional",category:"Mensuales",frequency:"Mensual",description:"Lectura de sólidos sedimentables, pH y temperatura °C.",icon:"Droplets"},
 {kind:"calibracion_dispensadores",number:3,title:"Calibración Dispensadores",category:"Eventos",frequency:"Evento",description:"Registro de grado de descalibración y cambio de marchamos.",icon:"Wrench"},
 {kind:"descarga_combustible",number:4,title:"Descarga de Combustible",category:"Diarias",frequency:"Diaria / Evento",description:"Seguridad, muestras de calidad y balance de tanques RECOPE.",icon:"Truck"},
 {kind:"quejas_denuncias",number:5,title:"Quejas y Denuncias",category:"Eventos",frequency:"Evento",description:"Boleta de atención al cliente y seguimiento de oficina.",icon:"MessageSquareWarning"},
 {kind:"limpieza_tanques",number:6,title:"Limpieza de Tanques",category:"Diarias",frequency:"Diaria",description:"Inspección de agua y sedimentos en Diésel, Regular y Súper.",icon:"Layers"},
 {kind:"limpieza_trampas",number:7,title:"Limpieza de Trampas",category:"Eventos",frequency:"Evento",description:"Control de empresa gestora, reciclaje y certificación.",icon:"Trash2"},
 {kind:"control_pozos",number:8,title:"Control de Pozos",category:"Quincenales",frequency:"Quincenal",description:"Monitoreo de presencia de combustible en pozos de observación.",icon:"ShieldCheck"},
];

export const BITACORA_FILTERS:BitacoraFilter[]=["Todas","Diarias","Quincenales","Mensuales","Eventos"];

export const BITACORA_RECURRENCES=["daily","weekdays","weekly","biweekly","monthly","yearly","once"] as const;
export type BitacoraRecurrence=typeof BITACORA_RECURRENCES[number];
export const BITACORA_RECURRENCE_LABEL:Record<BitacoraRecurrence,string>={
 daily:"Diaria",
 weekdays:"Lunes a viernes",
 weekly:"Semanal",
 biweekly:"Quincenal",
 monthly:"Mensual",
 yearly:"Anual",
 once:"Cuando sea necesario",
};

/** Etiqueta de período para listados (la fecha ancla viene de SQL). */
export function periodLabel(recurrence:string|null|undefined,runDate:string){
 const label=BITACORA_RECURRENCE_LABEL[recurrence as BitacoraRecurrence];
 if(!label)return dateOnlySafe(runDate);
 if(recurrence==="monthly")return `Mes ${runDate.slice(0,7)}`;
 if(recurrence==="yearly")return `Año ${runDate.slice(0,4)}`;
 if(recurrence==="weekly"||recurrence==="biweekly")return `${label} · desde ${dateOnlySafe(runDate)}`;
 return `${label} · ${dateOnlySafe(runDate)}`;
}

function dateOnlySafe(date:string){
 try{
  return new Intl.DateTimeFormat("es-CR",{timeZone:"UTC",dateStyle:"medium"}).format(new Date(date+"T00:00:00Z"));
 }catch{
  return date;
 }
}

export function catalogOf(kind:string){
 return BITACORA_CATALOG.find(item=>item.kind===kind)??null;
}

/** null = neutro; "si" / "no" = respuesta explícita del usuario */
export type TriBool="si"|"no"|null;

/** Solo "si"/"no" cuentan; true/false viejos se ignoran (eran defaults). */
export function asTri(value:unknown):TriBool{
 if(value==="si"||value==="yes"||value==="OK")return "si";
 if(value==="no"||value==="Observación")return "no";
 return null;
}

export function isTriYes(value:TriBool|undefined){
 return value==="si";
}

export function triLabel(value:TriBool,yes="SÍ",no="NO",empty="—"){
 if(value==="si")return yes;
 if(value==="no")return no;
 return empty;
}

export function statusLabel(status:BitacoraStatus){
 if(status==="completed")return "Al día";
 if(status==="in_progress")return "En progreso";
 return "Pendiente";
}

export type HoseMeasure={m1:string;m2:string;m3:string;fuel:string;agua:TriBool};
export type HoseCalibration={descal:string;marchamoAnt:string;calActual:string;marchamoNuevo:string};
export type TankCheck={agua:TriBool;sedimentos:TriBool;correctiva:string;hora:string};
export type WellCheck={presencia:TriBool;correctiva:string};

export type TankReading={producto:string;inicial:string;final:string};

export type BitacoraPayload={
 fecha:string;
 horaInicio:string;
 horaFin:string;
 responsable:string;
 aforador:string;
 vigenciaAforador:string;
 mediciones:Record<string,HoseMeasure>;
 reporte:{solidos:string;ph:string;temperatura:string;observaciones:string};
 calibraciones:Record<string,HoseCalibration>;
 descarga:{
  seguridad:{extintores:TriBool;conos:TriBool;tierra:TriBool;cisternaOk:TriBool};
  muestras:Record<string,{sedimentos:TriBool;color:string;agua:TriBool}>;
  tanques:Record<string,TankReading>;
  inventario:{inicial:string;recibido:string;final:string;ventaDuranteDescarga:string};
 };
 queja:{boleta:string;motivo:string;solucion:string;contacto:string};
 tanques:Record<string,TankCheck>;
 trampas:{empresa:string;tecnico:string;reciclaje:string;vistoBueno:TriBool;certificado:boolean};
 pozos:Record<string,WellCheck>;
 photos:Record<string,boolean>;
};

export type BitacoraEntry={
 id:string;
 kind:BitacoraKind;
 run_date:string;
 due_at:string|null;
 status:BitacoraStatus;
 payload:Partial<BitacoraPayload>|null;
 has_signature:boolean;
 updated_at?:string;
 assigned_name?:string;
 assigned_code?:string;
};

function hoseKey(dispenser:number,hose:number){
 return `${dispenser}-${hose}`;
}

export function emptyPayload(responsable:string,fecha:string):BitacoraPayload{
 const mediciones:Record<string,HoseMeasure>={};
 const calibraciones:Record<string,HoseCalibration>={};
 for(const d of DISPENSERS){
  for(const h of HOSES){
   mediciones[hoseKey(d,h)]={m1:"",m2:"",m3:"",fuel:"Plus 91",agua:null};
   calibraciones[hoseKey(d,h)]={descal:"",marchamoAnt:"",calActual:"",marchamoNuevo:""};
  }
 }
 const tanques:Record<string,TankCheck>={};
 const pozos:Record<string,WellCheck>={};
 const descargaTanques:Record<string,TankReading>={};
 for(const fuel of TANK_FUELS){
  tanques[fuel]={agua:null,sedimentos:null,correctiva:"",hora:""};
  pozos[fuel]={presencia:null,correctiva:""};
 }
 for(let n=1;n<=6;n++){
  descargaTanques[String(n)]={producto:n<=2?"Diésel":n<=4?"Regular":"Súper",inicial:"",final:""};
 }
 return {
  fecha,
  horaInicio:"",
  horaFin:"",
  responsable,
  aforador:"",
  vigenciaAforador:"",
  mediciones,
  reporte:{solidos:"",ph:"",temperatura:"",observaciones:""},
  calibraciones,
  descarga:{
   seguridad:{extintores:null,conos:null,tierra:null,cisternaOk:null},
   muestras:{
    "Plus 91":{sedimentos:null,color:"OK",agua:null},
    Súper:{sedimentos:null,color:"OK",agua:null},
    Diésel:{sedimentos:null,color:"OK",agua:null},
   },
   tanques:descargaTanques,
   inventario:{inicial:"",recibido:"",final:"",ventaDuranteDescarga:""},
  },
  queja:{boleta:"",motivo:"",solucion:"",contacto:""},
  tanques,
  trampas:{empresa:"",tecnico:"",reciclaje:"",vistoBueno:null,certificado:false},
  pozos,
  photos:{},
 };
}

export function mergePayload(base:BitacoraPayload,saved:Partial<BitacoraPayload>|null|undefined):BitacoraPayload{
 if(!saved)return normalizeTriFields(base);
 const merged:BitacoraPayload={
  ...base,
  ...saved,
  mediciones:{...base.mediciones,...(saved.mediciones??{})},
  reporte:{...base.reporte,...(saved.reporte??{})},
  calibraciones:{...base.calibraciones,...(saved.calibraciones??{})},
  descarga:{
   seguridad:{...base.descarga.seguridad,...(saved.descarga?.seguridad??{})},
   muestras:{...base.descarga.muestras,...(saved.descarga?.muestras??{})},
   tanques:{...base.descarga.tanques,...(saved.descarga?.tanques??{})},
   inventario:{...base.descarga.inventario,...(saved.descarga?.inventario??{})},
  },
  queja:{...base.queja,...(saved.queja??{})},
  tanques:{...base.tanques,...(saved.tanques??{})},
  trampas:{...base.trampas,...(saved.trampas??{})},
  pozos:{...base.pozos,...(saved.pozos??{})},
  photos:{...base.photos,...(saved.photos??{})},
 };
 return normalizeTriFields(merged);
}

/** Normaliza SÍ/NO: solo "si"/"no" valen; booleanos viejos quedan neutros. */
export function normalizeTriFields(payload:BitacoraPayload):BitacoraPayload{
 const mediciones={...payload.mediciones};
 for(const key of Object.keys(mediciones)){
  mediciones[key]={...mediciones[key],agua:asTri(mediciones[key]?.agua)};
 }
 const tanques={...payload.tanques};
 for(const key of Object.keys(tanques)){
  tanques[key]={
   ...tanques[key],
   agua:asTri(tanques[key]?.agua),
   sedimentos:asTri(tanques[key]?.sedimentos),
  };
 }
 const pozos={...payload.pozos};
 for(const key of Object.keys(pozos)){
  pozos[key]={...pozos[key],presencia:asTri(pozos[key]?.presencia)};
 }
 const muestras={...payload.descarga.muestras};
 for(const key of Object.keys(muestras)){
  muestras[key]={
   ...muestras[key],
   agua:asTri(muestras[key]?.agua),
   sedimentos:asTri(muestras[key]?.sedimentos),
  };
 }
 const safety=payload.descarga.seguridad;
 return {
  ...payload,
  mediciones,
  tanques,
  pozos,
  descarga:{
   ...payload.descarga,
   seguridad:{
    extintores:asTri(safety.extintores),
    conos:asTri(safety.conos),
    tierra:asTri(safety.tierra),
    cisternaOk:asTri(safety.cisternaOk),
   },
   muestras,
  },
  trampas:{...payload.trampas,vistoBueno:asTri(payload.trampas.vistoBueno)},
 };
}

function filled(value:string|undefined){
 return Boolean(value&&String(value).trim());
}

export function missingFields(kind:BitacoraKind,payload:BitacoraPayload,hasSignature:boolean){
 const missing:string[]=[];
 if(!filled(payload.horaInicio))missing.push("Hora de inicio");
 if(!filled(payload.horaFin))missing.push("Hora de fin");
 if(!hasSignature)missing.push("Firma del responsable");

 if(kind==="medicion_dispensadores"){
  if(!filled(payload.aforador))missing.push("Aforador");
  if(!filled(payload.vigenciaAforador))missing.push("Vigencia del aforador");
  for(const d of DISPENSERS){
   for(const h of HOSES){
    const row=payload.mediciones[hoseKey(d,h)];
    if(!filled(row?.m1)||!filled(row?.m2)||!filled(row?.m3))missing.push(`Disp. ${d} manguera ${h}`);
   }
  }
 }
 if(kind==="reporte_operacional"){
  if(!filled(payload.reporte.solidos))missing.push("Sólidos");
  if(!filled(payload.reporte.ph))missing.push("pH");
  if(!filled(payload.reporte.temperatura))missing.push("Temperatura");
 }
 if(kind==="calibracion_dispensadores"){
  const touched=DISPENSERS.flatMap(d=>HOSES.map(h=>({d,h,row:payload.calibraciones[hoseKey(d,h)]})))
   .filter(item=>filled(item.row?.descal)||filled(item.row?.marchamoAnt)||filled(item.row?.calActual)||filled(item.row?.marchamoNuevo));
  if(!touched.length)missing.push("Al menos una manguera calibrada");
  for(const item of touched){
   if(!filled(item.row?.marchamoNuevo))missing.push(`Nuevo marchamo Disp. ${item.d} manguera ${item.h}`);
  }
 }
 if(kind==="descarga_combustible"){
  const inv=payload.descarga.inventario;
  const safety=payload.descarga.seguridad;
  if(safety.extintores==null)missing.push("Extintores");
  if(safety.conos==null)missing.push("Conos");
  if(safety.tierra==null)missing.push("Conexión a tierra");
  if(safety.cisternaOk==null)missing.push("Marchamos de cisterna");
  for(const fuel of FUELS){
   const sample=payload.descarga.muestras[fuel];
   if(sample?.sedimentos==null)missing.push(`Sedimentos ${fuel}`);
   if(sample?.agua==null)missing.push(`Agua muestra ${fuel}`);
  }
  if(!filled(inv.inicial))missing.push("Lectura inicial");
  if(!filled(inv.recibido))missing.push("Recibido RECOPE");
  if(!filled(inv.final))missing.push("Lectura final");
  if(!filled(inv.ventaDuranteDescarga))missing.push("Venta en descarga");
  for(let n=1;n<=6;n++){
   const tank=payload.descarga.tanques[String(n)];
   if(!filled(tank?.inicial)||!filled(tank?.final))missing.push(`Tanque ${n}`);
  }
 }
 if(kind==="quejas_denuncias"){
  if(!filled(payload.queja.motivo))missing.push("Motivo");
  if(!filled(payload.queja.contacto))missing.push("Contacto");
 }
 if(kind==="limpieza_tanques"){
  for(const fuel of TANK_FUELS){
   const row=payload.tanques[fuel];
   if(!filled(row?.hora))missing.push(`Hora tanque ${fuel}`);
   if(row?.agua==null)missing.push(`Agua tanque ${fuel}`);
   if(row?.sedimentos==null)missing.push(`Sedimentos tanque ${fuel}`);
   if((isTriYes(row?.agua)||isTriYes(row?.sedimentos))&&!filled(row?.correctiva))missing.push(`Correctiva ${fuel}`);
  }
 }
 if(kind==="limpieza_trampas"){
  if(!filled(payload.trampas.empresa))missing.push("Empresa gestora");
  if(!filled(payload.trampas.tecnico))missing.push("Técnico");
  if(payload.trampas.vistoBueno==null)missing.push("Visto bueno del supervisor");
  if(!payload.trampas.certificado)missing.push("Certificación");
 }
 if(kind==="control_pozos"){
  for(const fuel of TANK_FUELS){
   const row=payload.pozos[fuel];
   if(row?.presencia==null)missing.push(`Presencia pozo ${fuel}`);
   if(isTriYes(row?.presencia)&&!filled(row.correctiva))missing.push(`Correctiva pozo ${fuel}`);
  }
 }
 return missing;
}

export function progressOf(kind:BitacoraKind,payload:BitacoraPayload,hasSignature:boolean,status:BitacoraStatus){
 if(status==="completed")return 100;
 const missing=missingFields(kind,payload,hasSignature).length;
 const total=Math.max(missing+1,8);
 return Math.max(8,Math.min(95,Math.round(((total-missing)/total)*100)));
}

export function dueLabel(dueAt:string|null,runDate:string){
 if(!dueAt)return runDate;
 const when=new Date(dueAt);
 if(Number.isNaN(when.getTime()))return runDate;
 return new Intl.DateTimeFormat("es-CR",{
  timeZone:"America/Costa_Rica",
  day:"2-digit",
  month:"short",
  hour:"2-digit",
  minute:"2-digit",
 }).format(when);
}

export function inventoryDiffs(payload:BitacoraPayload){
 const inicial=Number(payload.descarga.inventario.inicial)||0;
 const recibido=Number(payload.descarga.inventario.recibido)||0;
 const final=Number(payload.descarga.inventario.final)||0;
 const venta=Number(payload.descarga.inventario.ventaDuranteDescarga)||0;
 return {
  inicialFinal:final-inicial,
  inventario:final-(inicial+recibido-venta),
 };
}
