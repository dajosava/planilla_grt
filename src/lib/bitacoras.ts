export const BITACORA_KINDS=[
 "medicion_dispensadores",
 "reporte_operacional",
 "calibracion_dispensadores",
 "descarga_combustible",
 "quejas_denuncias",
 "limpieza_tanques",
 "limpieza_trampas",
 "control_pozos",
 "inspeccion_surtidores",
 "inspeccion_interna_surtidores",
 "mantenimiento_dispensadores",
 "inspeccion_extintores",
 "inspeccion_lamparas",
 "inspeccion_tanques",
 "inspeccion_interna_tanques",
 "mantenimiento_tanques",
] as const;

export type BitacoraKind=typeof BITACORA_KINDS[number];
export type BitacoraStatus="pending"|"in_progress"|"completed";
export type BitacoraFilter="Todas"|"Diarias"|"Semanales"|"Quincenales"|"Mensuales"|"Eventos";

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
 icon:"Gauge"|"Droplets"|"Wrench"|"Truck"|"MessageSquareWarning"|"Layers"|"Trash2"|"ShieldCheck"|"Fuel"|"Lightbulb"|"Database";
 active?:boolean;
};

export type BitacoraCatalogOverride={
 kind:string;
 number?:number|null;
 title?:string|null;
 category?:string|null;
 frequency?:string|null;
 description?:string|null;
 active?:boolean|null;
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
 {kind:"inspeccion_surtidores",number:9,title:"Inspección visual externa de surtidores",category:"Semanales",frequency:"Semanal",description:"Inspección visual externa de cada surtidor: carcasa, mangueras, válvulas, pistolas, display y fugas.",icon:"Fuel"},
 {kind:"inspeccion_interna_surtidores",number:10,title:"Inspección interna de surtidores",category:"Mensuales",frequency:"Mensual",description:"Inspección interna de cada surtidor: componente, conexiones, filtros, sellos, sensores y limpieza.",icon:"Wrench"},
 {kind:"mantenimiento_dispensadores",number:11,title:"Mantenimiento de dispensadores",category:"Eventos",frequency:"Evento",description:"Registro del mantenimiento de cada dispensador: trabajo, condición, repuesto, técnico, horas, costo y orden.",icon:"Wrench"},
 {kind:"inspeccion_extintores",number:12,title:"Revisión mensual de extintores",category:"Mensuales",frequency:"Mensual",description:"Inspección mensual de cada extintor: ubicación, tipo, acceso, manómetro, pasador, manguera, cilindro y carga.",icon:"ShieldCheck"},
 {kind:"inspeccion_lamparas",number:13,title:"Revisión mensual de lámparas de emergencia",category:"Mensuales",frequency:"Mensual",description:"Prueba mensual de cada lámpara: carga, encendido, iluminación, batería y carcasa.",icon:"Lightbulb"},
 {kind:"inspeccion_tanques",number:14,title:"Inspección visual exterior del sistema de tanques",category:"Semanales",frequency:"Semanal",description:"Inspección visual exterior de cada tanque: accesos, tapa, contenedor de derrames, tuberías, venteo e indicios de fuga.",icon:"Database"},
 {kind:"inspeccion_interna_tanques",number:15,title:"Inspección mensual de componentes internos y sistemas accesibles",category:"Mensuales",frequency:"Mensual",description:"Inspección mensual de sump, conexiones, monitoreo intersticial, detección de fugas, válvulas y humedad.",icon:"Database"},
 {kind:"mantenimiento_tanques",number:16,title:"Mantenimiento de tanques y componentes asociados",category:"Eventos",frequency:"Evento",description:"Registro ocasional del mantenimiento de cada tanque: tipo, componente, trabajo, condición, técnico, horas, costo y orden.",icon:"Database"},
];

export const BITACORA_FILTERS:BitacoraFilter[]=["Todas","Diarias","Semanales","Quincenales","Mensuales","Eventos"];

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

const CATALOG_CATEGORIES=BITACORA_FILTERS.filter((item):item is Exclude<BitacoraFilter,"Todas">=>item!=="Todas");

export function mergeBitacoraCatalog(overrides?:BitacoraCatalogOverride[]|null):BitacoraCatalogItem[]{
 const byKind=new Map((overrides??[]).map(row=>[row.kind,row]));
 return BITACORA_CATALOG.map(base=>{
  const row=byKind.get(base.kind);
  const category=CATALOG_CATEGORIES.includes(row?.category as Exclude<BitacoraFilter,"Todas">)
   ?row!.category as Exclude<BitacoraFilter,"Todas">
   :base.category;
  return {
   ...base,
   number:typeof row?.number==="number"&&row.number>0?row.number:base.number,
   title:row?.title?.trim()||base.title,
   category,
   frequency:row?.frequency?.trim()||base.frequency,
   description:row?.description?.trim()||base.description,
   active:row?.active??true,
  };
 }).sort((a,b)=>a.number-b.number||a.title.localeCompare(b.title,"es"));
}

export function catalogOf(kind:string,catalog:readonly BitacoraCatalogItem[]=BITACORA_CATALOG){
 return catalog.find(item=>item.kind===kind)??BITACORA_CATALOG.find(item=>item.kind===kind)??null;
}

export function activeBitacoraCatalog(catalog:readonly BitacoraCatalogItem[]=BITACORA_CATALOG){
 return catalog.filter(item=>item.active!==false);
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

export const SURTIDOR_CHECKS=[
 {key:"carcasa",label:"Carcasa y estructura"},
 {key:"mangueras",label:"Mangueras y acoples"},
 {key:"breakaway",label:"Break-away / válvula de corte"},
 {key:"pistola",label:"Pistola y soporte"},
 {key:"display",label:"Display / teclado"},
 {key:"identificacion",label:"Identificación de producto"},
 {key:"fugas",label:"Fugas / goteos visibles"},
] as const;
export type SurtidorCheckKey=typeof SURTIDOR_CHECKS[number]["key"];
/** En cada revisión "si" = OK y "no" = falla. En resultado "si" = conforme y "no" = no conforme. */
export type SurtidorInspection=Record<SurtidorCheckKey,TriBool>&{isla:string;resultado:TriBool;hallazgo:string};

function emptyInspection():SurtidorInspection{
 const checks=Object.fromEntries(SURTIDOR_CHECKS.map(c=>[c.key,null])) as Record<SurtidorCheckKey,TriBool>;
 return {...checks,isla:"",resultado:null,hallazgo:""};
}

export function inspectionHasIssue(row:SurtidorInspection|undefined){
 if(!row)return false;
 return row.resultado==="no"||SURTIDOR_CHECKS.some(c=>row[c.key]==="no");
}

export function inspectionDone(row:SurtidorInspection|undefined){
 if(!row)return false;
 return SURTIDOR_CHECKS.every(c=>row[c.key]!=null)&&row.resultado!=null
  &&(!inspectionHasIssue(row)||Boolean(row.hallazgo?.trim()));
}

export const SURTIDOR_INTERNAL_CHECKS=[
 {key:"conexiones",label:"Conexiones y tuberías"},
 {key:"filtros",label:"Filtros / elementos internos"},
 {key:"sellos",label:"Sellos y cajas eléctricas"},
 {key:"sensores",label:"Sensores / alarmas"},
 {key:"limpieza",label:"Limpieza / humedad"},
] as const;
export type SurtidorInternalCheckKey=typeof SURTIDOR_INTERNAL_CHECKS[number]["key"];
/** En cada revisión "si" = OK y "no" = falla. En resultado "si" = conforme y "no" = no conforme. */
export type SurtidorInternalInspection=Record<SurtidorInternalCheckKey,TriBool>&{
 isla:string;componente:string;resultado:TriBool;hallazgo:string;tecnico:string;referencia:string;
};

function emptyInternalInspection():SurtidorInternalInspection{
 const checks=Object.fromEntries(SURTIDOR_INTERNAL_CHECKS.map(c=>[c.key,null])) as Record<SurtidorInternalCheckKey,TriBool>;
 return {...checks,isla:"",componente:"",resultado:null,hallazgo:"",tecnico:"",referencia:""};
}

export function internalInspectionHasIssue(row:SurtidorInternalInspection|undefined){
 if(!row)return false;
 return row.resultado==="no"||SURTIDOR_INTERNAL_CHECKS.some(c=>row[c.key]==="no");
}

export function internalInspectionDone(row:SurtidorInternalInspection|undefined){
 if(!row)return false;
 return Boolean(row.componente?.trim())&&Boolean(row.tecnico?.trim())&&Boolean(row.referencia?.trim())
  &&SURTIDOR_INTERNAL_CHECKS.every(c=>row[c.key]!=null)&&row.resultado!=null
  &&(!internalInspectionHasIssue(row)||Boolean(row.hallazgo?.trim()));
}

export type DispenserMaintenance={
 isla:string;
 tipo:string;
 trabajo:string;
 condicion:string;
 repuesto:string;
 tecnico:string;
 horaInicio:string;
 horaFin:string;
 costo:string;
 orden:string;
};

export const MAINTENANCE_REQUIRED=[
 {key:"tipo",label:"Tipo de mantenimiento"},
 {key:"trabajo",label:"Trabajo / componente atendido"},
 {key:"condicion",label:"Condición detectada"},
 {key:"tecnico",label:"Técnico / empresa"},
 {key:"horaInicio",label:"Hora inicio"},
 {key:"horaFin",label:"Hora final"},
 {key:"orden",label:"Orden / comprobante"},
] as const;

function emptyMaintenance():DispenserMaintenance{
 return {isla:"",tipo:"",trabajo:"",condicion:"",repuesto:"",tecnico:"",horaInicio:"",horaFin:"",costo:"",orden:""};
}

export function maintenanceTouched(row:DispenserMaintenance|undefined){
 if(!row)return false;
 return [row.isla,row.tipo,row.trabajo,row.condicion,row.repuesto,row.tecnico,row.horaInicio,row.horaFin,row.costo,row.orden]
  .some(value=>Boolean(value?.trim()));
}

export function maintenanceFilledCount(row:DispenserMaintenance|undefined){
 if(!row)return 0;
 return MAINTENANCE_REQUIRED.filter(field=>Boolean(row[field.key]?.trim())).length;
}

export function maintenanceDone(row:DispenserMaintenance|undefined){
 return maintenanceTouched(row)&&maintenanceFilledCount(row)===MAINTENANCE_REQUIRED.length;
}

export const EXTINTOR_CHECKS=[
 {key:"acceso",label:"Acceso y señalización"},
 {key:"manometro",label:"Manómetro / presión"},
 {key:"pasador",label:"Pasador y sello"},
 {key:"manguera",label:"Manguera y boquilla"},
 {key:"cilindro",label:"Cilindro y soporte"},
 {key:"carga",label:"Carga / recarga vigente"},
] as const;
export type ExtintorCheckKey=typeof EXTINTOR_CHECKS[number]["key"];
/** En cada revisión "si" = OK y "no" = falla. En resultado "si" = conforme y "no" = no conforme. */
export type ExtintorInspection=Record<ExtintorCheckKey,TriBool>&{
 codigo:string;ubicacion:string;tipoCapacidad:string;resultado:TriBool;hallazgo:string;
};

export function emptyExtintor():ExtintorInspection{
 const checks=Object.fromEntries(EXTINTOR_CHECKS.map(c=>[c.key,null])) as Record<ExtintorCheckKey,TriBool>;
 return {...checks,codigo:"",ubicacion:"",tipoCapacidad:"",resultado:null,hallazgo:""};
}

export function extintorHasIssue(row:ExtintorInspection|undefined){
 if(!row)return false;
 return row.resultado==="no"||EXTINTOR_CHECKS.some(c=>row[c.key]==="no");
}

export function extintorDone(row:ExtintorInspection|undefined){
 if(!row)return false;
 return Boolean(row.codigo?.trim())&&Boolean(row.ubicacion?.trim())&&Boolean(row.tipoCapacidad?.trim())
  &&EXTINTOR_CHECKS.every(c=>row[c.key]!=null)&&row.resultado!=null
  &&(!extintorHasIssue(row)||Boolean(row.hallazgo?.trim()));
}

export const LAMPARA_CHECKS=[
 {key:"energia",label:"Energía / indicador de carga"},
 {key:"encendido",label:"Encendido en prueba"},
 {key:"iluminacion",label:"Iluminación suficiente"},
 {key:"bateria",label:"Batería / autonomía"},
 {key:"carcasa",label:"Carcasa y difusor"},
] as const;
export type LamparaCheckKey=typeof LAMPARA_CHECKS[number]["key"];
/** En cada revisión "si" = OK y "no" = falla. En resultado "si" = conforme y "no" = no conforme. */
export type LamparaInspection=Record<LamparaCheckKey,TriBool>&{
 fecha:string;codigo:string;ubicacion:string;resultado:TriBool;hallazgo:string;responsable:string;
};

export function emptyLampara(fecha=""):LamparaInspection{
 const checks=Object.fromEntries(LAMPARA_CHECKS.map(c=>[c.key,null])) as Record<LamparaCheckKey,TriBool>;
 return {...checks,fecha,codigo:"",ubicacion:"",resultado:null,hallazgo:"",responsable:""};
}

export function lamparaHasIssue(row:LamparaInspection|undefined){
 if(!row)return false;
 return row.resultado==="no"||LAMPARA_CHECKS.some(c=>row[c.key]==="no");
}

export function lamparaDone(row:LamparaInspection|undefined,fecha=""){
 if(!row)return false;
 return Boolean((row.fecha||fecha).trim())&&Boolean(row.codigo?.trim())&&Boolean(row.ubicacion?.trim())
  &&LAMPARA_CHECKS.every(c=>row[c.key]!=null)&&row.resultado!=null
  &&(!lamparaHasIssue(row)||Boolean(row.hallazgo?.trim()));
}

export const TANQUE_CHECKS=[
 {key:"area",label:"Área y accesos"},
 {key:"tapa",label:"Tapa / registro / brocal"},
 {key:"contenedor",label:"Contenedor de derrames"},
 {key:"tuberias",label:"Tuberías y conexiones"},
 {key:"ventilacion",label:"Ventilación / venteo"},
 {key:"fuga",label:"Indicios de fuga / olor"},
] as const;
export type TanqueCheckKey=typeof TANQUE_CHECKS[number]["key"];
/** En cada revisión "si" = OK y "no" = falla. En resultado "si" = conforme y "no" = no conforme. */
export type TanqueInspection=Record<TanqueCheckKey,TriBool>&{
 fecha:string;numero:string;producto:string;resultado:TriBool;hallazgo:string;responsable:string;observaciones:string;
};

/** Un tanque por producto, en el mismo orden que la limpieza diaria. */
export const TANQUES_ESTACION=[
 {numero:"1",producto:"Diésel"},
 {numero:"2",producto:"Regular"},
 {numero:"3",producto:"Súper"},
] as const;

export function emptyTanque(fecha="",numero="",producto=""):TanqueInspection{
 const checks=Object.fromEntries(TANQUE_CHECKS.map(c=>[c.key,null])) as Record<TanqueCheckKey,TriBool>;
 return {...checks,fecha,numero,producto,resultado:null,hallazgo:"",responsable:"",observaciones:""};
}

export function tanqueLabel(row:{numero?:string;producto?:string}|undefined,index=0){
 const numero=row?.numero?.trim()||String(index+1);
 const producto=row?.producto?.trim();
 return producto?`Tanque ${numero} · ${producto}`:`Tanque ${numero}`;
}

export function tanqueHasIssue(row:TanqueInspection|undefined){
 if(!row)return false;
 return row.resultado==="no"||TANQUE_CHECKS.some(c=>row[c.key]==="no");
}

export function tanqueDone(row:TanqueInspection|undefined,fecha=""){
 if(!row)return false;
 return Boolean((row.fecha||fecha).trim())&&Boolean(row.numero?.trim())&&Boolean(row.producto?.trim())
  &&TANQUE_CHECKS.every(c=>row[c.key]!=null)&&row.resultado!=null
  &&(!tanqueHasIssue(row)||Boolean(row.hallazgo?.trim()));
}

export const TANQUE_INTERNO_CHECKS=[
 {key:"sump",label:"Sump / cámara accesible"},
 {key:"conexiones",label:"Conexiones y uniones"},
 {key:"detector",label:"Detector / monitoreo intersticial"},
 {key:"fugas",label:"Sistema de detección de fugas"},
 {key:"valvulas",label:"Válvulas / accesorios accesibles"},
 {key:"humedad",label:"Humedad / producto acumulado"},
] as const;
export type TanqueInternoCheckKey=typeof TANQUE_INTERNO_CHECKS[number]["key"];
/** En cada revisión "si" = OK y "no" = falla. En resultado "si" = conforme y "no" = no conforme. */
export type TanqueInternoInspection=Record<TanqueInternoCheckKey,TriBool>&{
 fecha:string;numero:string;producto:string;resultado:TriBool;hallazgo:string;tecnico:string;firmaInforme:string;
};

export function emptyTanqueInterno(fecha="",numero="",producto=""):TanqueInternoInspection{
 const checks=Object.fromEntries(TANQUE_INTERNO_CHECKS.map(c=>[c.key,null])) as Record<TanqueInternoCheckKey,TriBool>;
 return {...checks,fecha,numero,producto,resultado:null,hallazgo:"",tecnico:"",firmaInforme:""};
}

export function tanqueInternoHasIssue(row:TanqueInternoInspection|undefined){
 if(!row)return false;
 return row.resultado==="no"||TANQUE_INTERNO_CHECKS.some(c=>row[c.key]==="no");
}

export function tanqueInternoDone(row:TanqueInternoInspection|undefined,fecha=""){
 if(!row)return false;
 return Boolean((row.fecha||fecha).trim())&&Boolean(row.numero?.trim())&&Boolean(row.producto?.trim())
  &&Boolean(row.tecnico?.trim())&&TANQUE_INTERNO_CHECKS.every(c=>row[c.key]!=null)&&row.resultado!=null
  &&(!tanqueInternoHasIssue(row)||Boolean(row.hallazgo?.trim()));
}

export type TanqueMaintenance={
 fecha:string;numero:string;producto:string;tipo:string;componente:string;trabajo:string;condicion:string;
 repuesto:string;tecnico:string;horaInicio:string;horaFin:string;costo:string;orden:string;responsable:string;
};

export const TANK_MAINTENANCE_REQUIRED=[
 {key:"tipo",label:"Tipo de mantenimiento"},
 {key:"componente",label:"Componente intervenido"},
 {key:"trabajo",label:"Trabajo realizado"},
 {key:"condicion",label:"Condición detectada"},
 {key:"tecnico",label:"Técnico / empresa"},
 {key:"horaInicio",label:"Hora inicio"},
 {key:"horaFin",label:"Hora final"},
 {key:"orden",label:"Orden / informe"},
] as const;

export function emptyTanqueMantenimiento(fecha="",numero="",producto=""):TanqueMaintenance{
 return {
  fecha,numero,producto,tipo:"",componente:"",trabajo:"",condicion:"",
  repuesto:"",tecnico:"",horaInicio:"",horaFin:"",costo:"",orden:"",responsable:"",
 };
}

export function tankMaintenanceTouched(row:TanqueMaintenance|undefined){
 if(!row)return false;
 return [row.tipo,row.componente,row.trabajo,row.condicion,row.repuesto,row.tecnico,row.horaInicio,row.horaFin,row.costo,row.orden,row.responsable]
  .some(value=>Boolean(value?.trim()));
}

export function tankMaintenanceFilledCount(row:TanqueMaintenance|undefined){
 if(!row)return 0;
 return TANK_MAINTENANCE_REQUIRED.filter(field=>Boolean(row[field.key]?.trim())).length;
}

export function tankMaintenanceDone(row:TanqueMaintenance|undefined,fecha=""){
 if(!row||!tankMaintenanceTouched(row))return false;
 return Boolean((row.fecha||fecha).trim())&&Boolean(row.numero?.trim())&&Boolean(row.producto?.trim())
  &&tankMaintenanceFilledCount(row)===TANK_MAINTENANCE_REQUIRED.length;
}

export type TankReading={producto:string;inicial:string;final:string};

export const DESCARGA_SAFETY=[
 {key:"extintores",label:"Extintores posicionados"},
 {key:"conos",label:"Área acordonada con conos"},
 {key:"tierra",label:"Conexión a tierra verificada"},
 {key:"cisternaOk",label:"Marchamos de cisterna OK"},
] as const;
/** Diferencia de inventario tolerada en litros. */
export const DESCARGA_TOLERANCIA=50;

type DescargaSample={sedimentos:TriBool;color:string;agua:TriBool};

/** Las muestras conservan la clave histórica "Plus 91" para el producto Regular. */
export function descargaSampleKey(producto:string){
 return producto==="Regular"?"Plus 91":producto;
}

function descargaDefaults(){
 return Object.fromEntries(TANQUES_ESTACION.map(tank=>[tank.numero,{producto:tank.producto,inicial:"",final:""} as TankReading]));
}

function legacyDescargaDefaults(){
 const rows:Record<string,TankReading>={};
 for(let n=1;n<=6;n++)rows[String(n)]={producto:n<=2?"Diésel":n<=4?"Regular":"Súper",inicial:"",final:""};
 return rows;
}

/** Los registros anteriores guardaban 6 tanques; se conservan si ya tienen lecturas. */
function mergedDescargaTanks(
 base:Record<string,TankReading>,
 saved:Partial<{tanques:Record<string,TankReading>;inventario:Record<string,string>;muestras:Record<string,DescargaSample>}>|undefined,
){
 const tanks=saved?.tanques??{};
 const has=(value:unknown)=>value!=null&&String(value).trim()!=="";
 const legacy=Object.keys(tanks).some(key=>Number(key)>TANQUES_ESTACION.length);
 const samples=Object.values(saved?.muestras??{});
 const used=Object.values(tanks).some(tank=>has(tank?.inicial)||has(tank?.final))
  ||Object.values(saved?.inventario??{}).some(has)
  ||samples.some(s=>Boolean(asTri(s?.sedimentos)??asTri(s?.agua)));
 if(legacy)return used?{...legacyDescargaDefaults(),...tanks}:descargaDefaults();
 return {...base,...tanks};
}

export function descargaTankKeys(payload:BitacoraPayload){
 return Object.keys(payload.descarga.tanques).sort((a,b)=>Number(a)-Number(b));
}

export function parseLitros(value:string|undefined):number|null{
 if(value==null||String(value).trim()==="")return null;
 const n=Number(value);
 return Number.isFinite(n)?n:null;
}

export function formatLitros(value:number,signed=false){
 const [whole,dec]=String(Math.round(Math.abs(value)*100)/100).split(".");
 const body=whole.replace(/\B(?=(\d{3})+(?!\d))/g,"\u00a0")+(dec?`,${dec}`:"");
 if(body==="0")return "0";
 return `${value<0?"-":signed?"+":""}${body}`;
}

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
 inspeccionSurtidores:Record<string,SurtidorInspection>;
 inspeccionInternaSurtidores:Record<string,SurtidorInternalInspection>;
 mantenimientoDispensadores:Record<string,DispenserMaintenance>;
 inspeccionExtintores:ExtintorInspection[];
 inspeccionLamparas:LamparaInspection[];
 inspeccionTanques:TanqueInspection[];
 inspeccionInternaTanques:TanqueInternoInspection[];
 mantenimientoTanques:TanqueMaintenance[];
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
 for(const fuel of TANK_FUELS){
  tanques[fuel]={agua:null,sedimentos:null,correctiva:"",hora:""};
  pozos[fuel]={presencia:null,correctiva:""};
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
   tanques:descargaDefaults(),
   inventario:{inicial:"",recibido:"",final:"",ventaDuranteDescarga:""},
  },
  queja:{boleta:"",motivo:"",solucion:"",contacto:""},
  tanques,
  trampas:{empresa:"",tecnico:"",reciclaje:"",vistoBueno:null,certificado:false},
  pozos,
  inspeccionSurtidores:Object.fromEntries(DISPENSERS.map(d=>[String(d),emptyInspection()])),
  inspeccionInternaSurtidores:Object.fromEntries(DISPENSERS.map(d=>[String(d),emptyInternalInspection()])),
  mantenimientoDispensadores:Object.fromEntries(DISPENSERS.map(d=>[String(d),emptyMaintenance()])),
  inspeccionExtintores:[emptyExtintor()],
  inspeccionLamparas:[emptyLampara(fecha)],
  inspeccionTanques:TANQUES_ESTACION.map(tank=>emptyTanque(fecha,tank.numero,tank.producto)),
  inspeccionInternaTanques:TANQUES_ESTACION.map(tank=>emptyTanqueInterno(fecha,tank.numero,tank.producto)),
  mantenimientoTanques:TANQUES_ESTACION.map(tank=>emptyTanqueMantenimiento(fecha,tank.numero,tank.producto)),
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
   tanques:mergedDescargaTanks(base.descarga.tanques,saved.descarga),
   inventario:{...base.descarga.inventario,...(saved.descarga?.inventario??{})},
  },
  queja:{...base.queja,...(saved.queja??{})},
  tanques:{...base.tanques,...(saved.tanques??{})},
  trampas:{...base.trampas,...(saved.trampas??{})},
  pozos:{...base.pozos,...(saved.pozos??{})},
  inspeccionSurtidores:{...base.inspeccionSurtidores,...(saved.inspeccionSurtidores??{})},
  inspeccionInternaSurtidores:{...base.inspeccionInternaSurtidores,...(saved.inspeccionInternaSurtidores??{})},
  mantenimientoDispensadores:{...base.mantenimientoDispensadores,...(saved.mantenimientoDispensadores??{})},
  inspeccionExtintores:Array.isArray(saved.inspeccionExtintores)?saved.inspeccionExtintores:base.inspeccionExtintores,
  inspeccionLamparas:Array.isArray(saved.inspeccionLamparas)?saved.inspeccionLamparas:base.inspeccionLamparas,
  inspeccionTanques:Array.isArray(saved.inspeccionTanques)?saved.inspeccionTanques:base.inspeccionTanques,
  inspeccionInternaTanques:Array.isArray(saved.inspeccionInternaTanques)?saved.inspeccionInternaTanques:base.inspeccionInternaTanques,
  mantenimientoTanques:Array.isArray(saved.mantenimientoTanques)?saved.mantenimientoTanques:base.mantenimientoTanques,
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
 const inspeccionSurtidores:Record<string,SurtidorInspection>={};
 for(const d of DISPENSERS){
  const raw={...emptyInspection(),...(payload.inspeccionSurtidores?.[String(d)]??{})};
  for(const c of SURTIDOR_CHECKS)raw[c.key]=asTri(raw[c.key]);
  raw.resultado=asTri(raw.resultado);
  inspeccionSurtidores[String(d)]=raw;
 }
 const inspeccionInternaSurtidores:Record<string,SurtidorInternalInspection>={};
 for(const d of DISPENSERS){
  const raw={...emptyInternalInspection(),...(payload.inspeccionInternaSurtidores?.[String(d)]??{})};
  for(const c of SURTIDOR_INTERNAL_CHECKS)raw[c.key]=asTri(raw[c.key]);
  raw.resultado=asTri(raw.resultado);
  inspeccionInternaSurtidores[String(d)]=raw;
 }
 const mantenimientoDispensadores:Record<string,DispenserMaintenance>={};
 for(const d of DISPENSERS){
  mantenimientoDispensadores[String(d)]={...emptyMaintenance(),...(payload.mantenimientoDispensadores?.[String(d)]??{})};
 }
 const sourceExtintores=Array.isArray(payload.inspeccionExtintores)&&payload.inspeccionExtintores.length
  ?payload.inspeccionExtintores
  :[emptyExtintor()];
 const inspeccionExtintores=sourceExtintores.map(item=>{
  const raw={...emptyExtintor(),...item};
  for(const c of EXTINTOR_CHECKS)raw[c.key]=asTri(raw[c.key]);
  raw.resultado=asTri(raw.resultado);
  return raw;
 });
 const sourceLamparas=Array.isArray(payload.inspeccionLamparas)&&payload.inspeccionLamparas.length
  ?payload.inspeccionLamparas
  :[emptyLampara(payload.fecha)];
 const inspeccionLamparas=sourceLamparas.map(item=>{
  const raw={...emptyLampara(payload.fecha),...item};
  for(const c of LAMPARA_CHECKS)raw[c.key]=asTri(raw[c.key]);
  raw.resultado=asTri(raw.resultado);
  if(!raw.fecha)raw.fecha=payload.fecha||"";
  return raw;
 });
 const sourceTanques=Array.isArray(payload.inspeccionTanques)&&payload.inspeccionTanques.length
  ?payload.inspeccionTanques
  :TANQUES_ESTACION.map(tank=>emptyTanque(payload.fecha,tank.numero,tank.producto));
 const inspeccionTanques=sourceTanques.map((item,index)=>{
  const fallback=TANQUES_ESTACION[index];
  const raw={...emptyTanque(payload.fecha,fallback?.numero??String(index+1),fallback?.producto??""),...item};
  for(const c of TANQUE_CHECKS)raw[c.key]=asTri(raw[c.key]);
  raw.resultado=asTri(raw.resultado);
  if(!raw.fecha)raw.fecha=payload.fecha||"";
  if(!raw.numero)raw.numero=fallback?.numero??String(index+1);
  return raw;
 });
 const sourceInternos=Array.isArray(payload.inspeccionInternaTanques)&&payload.inspeccionInternaTanques.length
  ?payload.inspeccionInternaTanques
  :TANQUES_ESTACION.map(tank=>emptyTanqueInterno(payload.fecha,tank.numero,tank.producto));
 const inspeccionInternaTanques=sourceInternos.map((item,index)=>{
  const fallback=TANQUES_ESTACION[index];
  const raw={...emptyTanqueInterno(payload.fecha,fallback?.numero??String(index+1),fallback?.producto??""),...item};
  for(const c of TANQUE_INTERNO_CHECKS)raw[c.key]=asTri(raw[c.key]);
  raw.resultado=asTri(raw.resultado);
  if(!raw.fecha)raw.fecha=payload.fecha||"";
  if(!raw.numero)raw.numero=fallback?.numero??String(index+1);
  return raw;
 });
 const sourceMantenimientos=Array.isArray(payload.mantenimientoTanques)&&payload.mantenimientoTanques.length
  ?payload.mantenimientoTanques
  :TANQUES_ESTACION.map(tank=>emptyTanqueMantenimiento(payload.fecha,tank.numero,tank.producto));
 const mantenimientoTanques=sourceMantenimientos.map((item,index)=>{
  const fallback=TANQUES_ESTACION[index];
  const raw={...emptyTanqueMantenimiento(payload.fecha,fallback?.numero??String(index+1),fallback?.producto??""),...item};
  if(!raw.fecha)raw.fecha=payload.fecha||"";
  if(!raw.numero)raw.numero=fallback?.numero??String(index+1);
  return raw;
 });
 const safety=payload.descarga.seguridad;
 return {
  ...payload,
  inspeccionSurtidores,
  inspeccionInternaSurtidores,
  mantenimientoDispensadores,
  inspeccionExtintores,
  inspeccionLamparas,
  inspeccionTanques,
  inspeccionInternaTanques,
  mantenimientoTanques,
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
  for(const n of descargaTankKeys(payload)){
   const tank=payload.descarga.tanques[n];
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
 if(kind==="inspeccion_surtidores"){
  for(const d of DISPENSERS){
   const row=payload.inspeccionSurtidores[String(d)];
   if(SURTIDOR_CHECKS.some(c=>row?.[c.key]==null))missing.push(`Revisión surtidor ${d}`);
   if(row?.resultado==null)missing.push(`Resultado surtidor ${d}`);
   if(inspectionHasIssue(row)&&!filled(row?.hallazgo))missing.push(`Hallazgo surtidor ${d}`);
  }
 }
 if(kind==="inspeccion_interna_surtidores"){
  for(const d of DISPENSERS){
   const row=payload.inspeccionInternaSurtidores[String(d)];
   if(!filled(row?.componente))missing.push(`Componente surtidor ${d}`);
   if(SURTIDOR_INTERNAL_CHECKS.some(c=>row?.[c.key]==null))missing.push(`Revisión interna surtidor ${d}`);
   if(row?.resultado==null)missing.push(`Resultado interno surtidor ${d}`);
   if(internalInspectionHasIssue(row)&&!filled(row?.hallazgo))missing.push(`Hallazgo interno surtidor ${d}`);
   if(!filled(row?.tecnico))missing.push(`Técnico surtidor ${d}`);
   if(!filled(row?.referencia))missing.push(`Referencia surtidor ${d}`);
  }
 }
 if(kind==="mantenimiento_dispensadores"){
  const touched=DISPENSERS.filter(d=>maintenanceTouched(payload.mantenimientoDispensadores[String(d)]));
  if(!touched.length)missing.push("Al menos un dispensador con mantenimiento");
  for(const d of touched){
   const row=payload.mantenimientoDispensadores[String(d)];
   for(const field of MAINTENANCE_REQUIRED){
    if(!filled(row?.[field.key]))missing.push(`${field.label} dispensador ${d}`);
   }
  }
 }
 if(kind==="inspeccion_extintores"){
  const rows=payload.inspeccionExtintores??[];
  if(!rows.length)missing.push("Al menos un extintor");
  rows.forEach((row,index)=>{
   const label=row.codigo?.trim()||`Extintor ${index+1}`;
   if(!filled(row.codigo))missing.push(`Código ${label}`);
   if(!filled(row.ubicacion))missing.push(`Ubicación ${label}`);
   if(!filled(row.tipoCapacidad))missing.push(`Tipo y capacidad ${label}`);
   if(EXTINTOR_CHECKS.some(c=>row[c.key]==null))missing.push(`Revisión ${label}`);
   if(row.resultado==null)missing.push(`Resultado ${label}`);
   if(extintorHasIssue(row)&&!filled(row.hallazgo))missing.push(`Hallazgo ${label}`);
  });
 }
 if(kind==="inspeccion_lamparas"){
  const rows=payload.inspeccionLamparas??[];
  if(!rows.length)missing.push("Al menos una lámpara");
  rows.forEach((row,index)=>{
   const label=row.codigo?.trim()||`Lámpara ${index+1}`;
   if(!filled(row.fecha)&&!filled(payload.fecha))missing.push(`Fecha ${label}`);
   if(!filled(row.codigo))missing.push(`Código ${label}`);
   if(!filled(row.ubicacion))missing.push(`Ubicación ${label}`);
   if(LAMPARA_CHECKS.some(c=>row[c.key]==null))missing.push(`Revisión ${label}`);
   if(row.resultado==null)missing.push(`Resultado ${label}`);
   if(lamparaHasIssue(row)&&!filled(row.hallazgo))missing.push(`Hallazgo ${label}`);
  });
 }
 if(kind==="inspeccion_tanques"){
  const rows=payload.inspeccionTanques??[];
  if(!rows.length)missing.push("Al menos un tanque");
  rows.forEach((row,index)=>{
   const label=tanqueLabel(row,index);
   if(!filled(row.fecha)&&!filled(payload.fecha))missing.push(`Fecha ${label}`);
   if(!filled(row.numero))missing.push(`Número ${label}`);
   if(!filled(row.producto))missing.push(`Producto ${label}`);
   if(TANQUE_CHECKS.some(c=>row[c.key]==null))missing.push(`Revisión ${label}`);
   if(row.resultado==null)missing.push(`Resultado ${label}`);
   if(tanqueHasIssue(row)&&!filled(row.hallazgo))missing.push(`Hallazgo ${label}`);
  });
 }
 if(kind==="inspeccion_interna_tanques"){
  const rows=payload.inspeccionInternaTanques??[];
  if(!rows.length)missing.push("Al menos un tanque");
  rows.forEach((row,index)=>{
   const label=tanqueLabel(row,index);
   if(!filled(row.fecha)&&!filled(payload.fecha))missing.push(`Fecha ${label}`);
   if(!filled(row.numero))missing.push(`Número ${label}`);
   if(!filled(row.producto))missing.push(`Producto ${label}`);
   if(TANQUE_INTERNO_CHECKS.some(c=>row[c.key]==null))missing.push(`Revisión ${label}`);
   if(row.resultado==null)missing.push(`Resultado ${label}`);
   if(!filled(row.tecnico))missing.push(`Técnico / empresa ${label}`);
   if(tanqueInternoHasIssue(row)&&!filled(row.hallazgo))missing.push(`Hallazgo ${label}`);
  });
 }
 if(kind==="mantenimiento_tanques"){
  const rows=payload.mantenimientoTanques??[];
  const touched=rows.filter(tankMaintenanceTouched);
  if(!touched.length)missing.push("Al menos un tanque con mantenimiento");
  rows.forEach((row,index)=>{
   if(!tankMaintenanceTouched(row))return;
   const label=tanqueLabel(row,index);
   if(!filled(row.fecha)&&!filled(payload.fecha))missing.push(`Fecha ${label}`);
   if(!filled(row.numero))missing.push(`Número ${label}`);
   if(!filled(row.producto))missing.push(`Producto ${label}`);
   for(const field of TANK_MAINTENANCE_REQUIRED){
    if(!filled(row[field.key]))missing.push(`${field.label} ${label}`);
   }
  });
 }
 return missing;
}

function progressUnits(kind:BitacoraKind,payload:BitacoraPayload,hasSignature:boolean){
 let done=0;
 let total=0;
 const add=(ok:boolean)=>{total+=1;if(ok)done+=1;};

 add(filled(payload.horaInicio));
 add(filled(payload.horaFin));
 add(hasSignature);

 if(kind==="medicion_dispensadores"){
  add(filled(payload.aforador));
  add(filled(payload.vigenciaAforador));
  for(const d of DISPENSERS){
   for(const h of HOSES){
    const row=payload.mediciones[hoseKey(d,h)];
    add(filled(row?.m1)&&filled(row?.m2)&&filled(row?.m3));
   }
  }
 }
 if(kind==="reporte_operacional"){
  add(filled(payload.reporte.solidos));
  add(filled(payload.reporte.ph));
  add(filled(payload.reporte.temperatura));
 }
 if(kind==="calibracion_dispensadores"){
  const touched=DISPENSERS.flatMap(d=>HOSES.map(h=>({d,h,row:payload.calibraciones[hoseKey(d,h)]})))
   .filter(item=>filled(item.row?.descal)||filled(item.row?.marchamoAnt)||filled(item.row?.calActual)||filled(item.row?.marchamoNuevo));
  if(!touched.length)add(false);
  for(const item of touched)add(filled(item.row?.marchamoNuevo));
 }
 if(kind==="descarga_combustible"){
  const inv=payload.descarga.inventario;
  const safety=payload.descarga.seguridad;
  add(safety.extintores!=null);
  add(safety.conos!=null);
  add(safety.tierra!=null);
  add(safety.cisternaOk!=null);
  for(const fuel of FUELS){
   const sample=payload.descarga.muestras[fuel];
   add(sample?.sedimentos!=null);
   add(sample?.agua!=null);
  }
  add(filled(inv.inicial));
  add(filled(inv.recibido));
  add(filled(inv.final));
  add(filled(inv.ventaDuranteDescarga));
  for(const n of descargaTankKeys(payload)){
   const tank=payload.descarga.tanques[n];
   add(filled(tank?.inicial)&&filled(tank?.final));
  }
 }
 if(kind==="quejas_denuncias"){
  add(filled(payload.queja.motivo));
  add(filled(payload.queja.contacto));
 }
 if(kind==="limpieza_tanques"){
  for(const fuel of TANK_FUELS){
   const row=payload.tanques[fuel];
   add(filled(row?.hora));
   add(row?.agua!=null);
   add(row?.sedimentos!=null);
   if(isTriYes(row?.agua)||isTriYes(row?.sedimentos))add(filled(row?.correctiva));
  }
 }
 if(kind==="limpieza_trampas"){
  add(filled(payload.trampas.empresa));
  add(filled(payload.trampas.tecnico));
  add(payload.trampas.vistoBueno!=null);
  add(Boolean(payload.trampas.certificado));
 }
 if(kind==="control_pozos"){
  for(const fuel of TANK_FUELS){
   const row=payload.pozos[fuel];
   add(row?.presencia!=null);
   if(isTriYes(row?.presencia))add(filled(row.correctiva));
  }
 }
 if(kind==="inspeccion_surtidores"){
  for(const d of DISPENSERS){
   const row=payload.inspeccionSurtidores[String(d)];
   for(const c of SURTIDOR_CHECKS)add(row?.[c.key]!=null);
   add(row?.resultado!=null);
   if(inspectionHasIssue(row))add(filled(row?.hallazgo));
  }
 }
 if(kind==="inspeccion_interna_surtidores"){
  for(const d of DISPENSERS){
   const row=payload.inspeccionInternaSurtidores[String(d)];
   add(filled(row?.componente));
   for(const c of SURTIDOR_INTERNAL_CHECKS)add(row?.[c.key]!=null);
   add(row?.resultado!=null);
   if(internalInspectionHasIssue(row))add(filled(row?.hallazgo));
   add(filled(row?.tecnico));
   add(filled(row?.referencia));
  }
 }
 if(kind==="mantenimiento_dispensadores"){
  const touched=DISPENSERS.filter(d=>maintenanceTouched(payload.mantenimientoDispensadores[String(d)]));
  if(!touched.length)add(false);
  for(const d of touched){
   const row=payload.mantenimientoDispensadores[String(d)];
   for(const field of MAINTENANCE_REQUIRED)add(filled(row?.[field.key]));
  }
 }
 if(kind==="inspeccion_extintores"){
  const rows=payload.inspeccionExtintores?.length?payload.inspeccionExtintores:[emptyExtintor()];
  for(const row of rows){
   add(filled(row.codigo));
   add(filled(row.ubicacion));
   add(filled(row.tipoCapacidad));
   for(const c of EXTINTOR_CHECKS)add(row[c.key]!=null);
   add(row.resultado!=null);
   if(extintorHasIssue(row))add(filled(row.hallazgo));
  }
 }
 if(kind==="inspeccion_lamparas"){
  const rows=payload.inspeccionLamparas?.length?payload.inspeccionLamparas:[emptyLampara(payload.fecha)];
  for(const row of rows){
   add(filled(row.codigo));
   add(filled(row.ubicacion));
   for(const c of LAMPARA_CHECKS)add(row[c.key]!=null);
   add(row.resultado!=null);
   if(lamparaHasIssue(row))add(filled(row.hallazgo));
  }
 }
 if(kind==="inspeccion_tanques"){
  const rows=payload.inspeccionTanques?.length
   ?payload.inspeccionTanques
   :TANQUES_ESTACION.map(tank=>emptyTanque(payload.fecha,tank.numero,tank.producto));
  for(const row of rows){
   for(const c of TANQUE_CHECKS)add(row[c.key]!=null);
   add(row.resultado!=null);
   if(tanqueHasIssue(row))add(filled(row.hallazgo));
  }
 }
 if(kind==="inspeccion_interna_tanques"){
  const rows=payload.inspeccionInternaTanques?.length
   ?payload.inspeccionInternaTanques
   :TANQUES_ESTACION.map(tank=>emptyTanqueInterno(payload.fecha,tank.numero,tank.producto));
  for(const row of rows){
   for(const c of TANQUE_INTERNO_CHECKS)add(row[c.key]!=null);
   add(row.resultado!=null);
   add(filled(row.tecnico));
   if(tanqueInternoHasIssue(row))add(filled(row.hallazgo));
  }
 }
 if(kind==="mantenimiento_tanques"){
  const rows=payload.mantenimientoTanques?.length
   ?payload.mantenimientoTanques
   :TANQUES_ESTACION.map(tank=>emptyTanqueMantenimiento(payload.fecha,tank.numero,tank.producto));
  const touched=rows.filter(tankMaintenanceTouched);
  if(!touched.length)add(false);
  for(const row of touched){
   for(const field of TANK_MAINTENANCE_REQUIRED)add(filled(row[field.key]));
  }
 }
 return {done,total};
}

export function progressOf(kind:BitacoraKind,payload:BitacoraPayload,hasSignature:boolean,status:BitacoraStatus){
 if(status==="completed")return 100;
 const {done,total}=progressUnits(kind,payload,hasSignature);
 if(!total||done<=0)return 0;
 if(done>=total)return 100;
 return Math.min(99,Math.max(1,Math.round(done*100/total)));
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
