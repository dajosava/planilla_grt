/** Precios al consumidor publicados por ARESEP. El histórico completo no debe llegar al navegador. */

export const ARESEP_HISTORY_URL="https://datos.aresep.go.cr/ws.datosabiertos/Services/IE/TarifaCombustible.svc/ObtenerHistoricoTarifasHidrocarburos";

const PRODUCTOS={
 super:"Gasolina RON 95",
 regular:"Gasolina RON 91",
 diesel:"Diésel para uso automotriz de 50 ppm de azufre",
 gasLP:"LPG (70-30)",
} as const;

export type AresepFuelKey=keyof typeof PRODUCTOS;

export type AresepFuelPrice={
 precio:number;
 publicado:string;
 rige:string;
 resolucion:string;
};

export type AresepFuelPrices=Record<AresepFuelKey,AresepFuelPrice>;

type AresepRow={
 producto?:unknown;
 precioFinal?:unknown;
 fechaPublicacion?:unknown;
 fechaRige?:unknown;
 numeroResolucion?:unknown;
 rige?:unknown;
};

function costaRicaToday(now=new Date()){
 return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Costa_Rica"}).format(now);
}

function isoDate(raw:unknown){
 const value=String(raw??"").trim();
 return /^\d{4}-\d{2}-\d{2}$/.test(value)?value:null;
}

function nextDay(iso:string){
 const [year,month,day]=iso.split("-").map(Number);
 const date=new Date(Date.UTC(year,month-1,day+1));
 return date.toISOString().slice(0,10);
}

function effectiveDate(row:AresepRow){
 const rige=isoDate(row.fechaRige);
 if(rige)return rige;
 const publicado=isoDate(row.fechaPublicacion);
 return publicado?nextDay(publicado):null;
}

function isCurrent(row:AresepRow){
 return String(row.rige??"").trim().toLowerCase()!=="false";
}

function compareRows(a:AresepRow,b:AresepRow){
 const dateA=effectiveDate(a)??"";
 const dateB=effectiveDate(b)??"";
 return dateA.localeCompare(dateB)
  ||String(a.fechaPublicacion??"").localeCompare(String(b.fechaPublicacion??""))
  ||String(a.numeroResolucion??"").localeCompare(String(b.numeroResolucion??""),"es",{numeric:true});
}

export function extraerPrecios(payload:unknown,hoy=costaRicaToday()):AresepFuelPrices{
 const rows=payload&&typeof payload==="object"&&Array.isArray((payload as {value?:unknown}).value)
  ?(payload as {value:unknown[]}).value
  :null;
 if(!rows)throw new Error("ARESEP no devolvió el histórico");

 const salida={} as AresepFuelPrices;
 for(const [clave,nombre] of Object.entries(PRODUCTOS) as [AresepFuelKey,string][]){
  const ultimo=rows
   .filter((row):row is AresepRow=>!!row&&typeof row==="object")
   .filter(row=>String(row.producto??"").trim()===nombre)
   .filter(row=>Number(row.precioFinal)>0&&isCurrent(row))
   .filter(row=>{
    const vigente=effectiveDate(row);
    return !!vigente&&vigente<=hoy;
   })
   .sort(compareRows)
   .at(-1);
  if(!ultimo)throw new Error(`Sin datos para ${nombre}`);
  const publicado=isoDate(ultimo.fechaPublicacion);
  const rige=effectiveDate(ultimo);
  const resolucion=String(ultimo.numeroResolucion??"").trim();
  if(!publicado||!rige||!resolucion)throw new Error(`Datos incompletos para ${nombre}`);
  salida[clave]={
   precio:Math.round(Number(ultimo.precioFinal)),
   publicado,
   rige,
   resolucion,
  };
 }
 return salida;
}

export function costaRicaDate(now=new Date()){
 return costaRicaToday(now);
}

let dailyCache:{day:string;prices:AresepFuelPrices}|null=null;

export function resetAresepPriceCache(){
 dailyCache=null;
}

export async function obtenerPreciosDelDia(fetcher:typeof fetch=fetch){
 const day=costaRicaToday();
 if(dailyCache?.day===day)return dailyCache.prices;

 const upstream=await fetcher(ARESEP_HISTORY_URL,{
  headers:{accept:"application/json"},
  cache:"no-store",
  signal:AbortSignal.timeout(60_000),
 });
 if(!upstream.ok)throw new Error(`ARESEP respondió ${upstream.status}`);
 const text=(await upstream.text()).replace(/^\uFEFF/,"");
 const prices=extraerPrecios(JSON.parse(text),day);
 dailyCache={day,prices};
 return prices;
}
