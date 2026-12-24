/** Precios al consumidor de RECOPE. `preciototal` ya incluye impuesto y margen. */

export const RECOPE_CONSUMER_URL="https://api.recope.go.cr/ventas/precio/consumidor";

const PRODUCT_IDS={
 super:"000000000000080018",
 regular:"000000000000080019",
 diesel:"000000000000080067",
} as const;

export type RecopeFuelKey=keyof typeof PRODUCT_IDS;

export type RecopeConsumerPrices={
 super:number;
 regular:number;
 diesel:number;
 effectiveFrom:string;
 updatedAt:string;
};

type RecopeRow={
 fecha?:unknown;
 fechaupd?:unknown;
 id?:unknown;
 nomprod?:unknown;
 preciototal?:unknown;
};

function asRow(value:unknown):RecopeRow|null{
 return value&&typeof value==="object"?value as RecopeRow:null;
}

function parseMoney(raw:unknown){
 const n=Number(String(raw??"").trim().replace(",","."));
 if(!Number.isFinite(n)||n<=0||n>5000)return null;
 return Math.round(n);
}

function parseYmd(raw:unknown){
 const value=String(raw??"").trim();
 if(/^\d{8}$/.test(value))return `${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6,8)}`;
 if(/^\d{4}\/\d{2}\/\d{2}$/.test(value))return value.replaceAll("/","-");
 if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
 return null;
}

function productName(row:RecopeRow){
 return String(row.nomprod??"").toUpperCase();
}

function matchesProduct(row:RecopeRow,key:RecopeFuelKey){
 const id=String(row.id??"").trim();
 if(id===PRODUCT_IDS[key])return true;
 const name=productName(row);
 if(key==="super")return name.includes("SUPER")||name.includes("SUPERIOR");
 if(key==="regular")return name.includes("REGULAR")||name.includes("PLUS 91");
 return name.includes("DIESEL");
}

function findPrice(rows:RecopeRow[],key:RecopeFuelKey){
 const byId=rows.find(row=>String(row.id??"").trim()===PRODUCT_IDS[key]);
 const row=byId??rows.find(item=>matchesProduct(item,key));
 return row?parseMoney(row.preciototal):null;
}

export function parseRecopeConsumerPrices(payload:unknown):RecopeConsumerPrices|null{
 if(!Array.isArray(payload))return null;
 const rows=payload.map(asRow).filter((row):row is RecopeRow=>row!==null);
 if(!rows.length)return null;

 const superPrice=findPrice(rows,"super");
 const regular=findPrice(rows,"regular");
 const diesel=findPrice(rows,"diesel");
 if(superPrice==null||regular==null||diesel==null)return null;

 const dated=rows.find(row=>matchesProduct(row,"super")||matchesProduct(row,"regular")||matchesProduct(row,"diesel"))??rows[0];
 const effectiveFrom=parseYmd(dated.fecha);
 const updatedAt=parseYmd(dated.fechaupd);
 if(!effectiveFrom||!updatedAt)return null;

 return {super:superPrice,regular,diesel,effectiveFrom,updatedAt};
}

export function formatColonPrice(value:number){
 return new Intl.NumberFormat("es-CR",{
  style:"currency",
  currency:"CRC",
  maximumFractionDigits:0,
 }).format(value);
}

export function formatRecopeDate(isoDate:string){
 const [year,month,day]=isoDate.split("-").map(Number);
 if(!year||!month||!day)return isoDate;
 return new Intl.DateTimeFormat("es-CR",{
  day:"numeric",
  month:"short",
  year:"numeric",
  timeZone:"UTC",
 }).format(new Date(Date.UTC(year,month-1,day)));
}
