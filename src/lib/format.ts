export const money = (cents: number) => new Intl.NumberFormat("es-CR", { style: "currency", currency: "CRC" }).format(cents / 100);
/** Fecha y hora en America/Costa_Rica. Espacios ASCII para evitar mismatch de hidratación. */
export function dateTime(date: string) {
  const parts = new Intl.DateTimeFormat("es-CR", {
    timeZone: "America/Costa_Rica",
    dateStyle: "short",
    timeStyle: "short",
  }).formatToParts(new Date(date));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const suffix = /^a/i.test(get("dayPeriod")) ? "a. m." : "p. m.";
  return `${get("day")}/${get("month")}/${get("year")}, ${get("hour")}:${get("minute")} ${suffix}`;
}
export const todayCR = () => new Intl.DateTimeFormat("en-CA", {timeZone:"America/Costa_Rica",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export const dateOnly = (date: string) => new Intl.DateTimeFormat("es-CR", {timeZone:"UTC", dateStyle:"medium"}).format(new Date(date+"T00:00:00Z"));

/** Title Case para nombres en UI (es-CR). */
export function titleCaseName(name:string){
 return name.trim().split(/\s+/).filter(Boolean).map(part=>
  part.charAt(0).toLocaleUpperCase("es-CR")+part.slice(1).toLocaleLowerCase("es-CR")
 ).join(" ");
}

/** Hora fija America/Costa_Rica — evita mismatch de hidratación (NBSP vs espacio en "a. m."). */
export function timeOnly(iso: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Costa_Rica",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(new Date(iso));
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const period = parts.find((p) => p.type === "dayPeriod")?.value ?? "AM";
  const suffix = /^a/i.test(period) ? "a. m." : "p. m.";
  return `${hour}:${minute} ${suffix}`;
}

/** Fecha calendario en Costa Rica (YYYY-MM-DD). */
export function dateCR(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

/** Valor para `<input type="datetime-local">` en hora de Costa Rica. */
export function toDatetimeLocalCR(iso: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
export const cedula = (value: string | null | undefined) => {
 if(!value) return "Sin cédula";
 const digits=value.replace(/\D/g,"");
 return digits.length===9?`${digits[0]}-${digits.slice(1,5)}-${digits.slice(5)}`:digits;
};
export const labels: Record<string,string> = {entry:"Entrada",exit:"Salida",break_start:"Inicio de descanso",break_end:"Fin de descanso",vacation:"Vacaciones",sick:"Incapacidad (sin clasificar)",permission:"Permiso",unjustified:"Ausencia injustificada",pending:"Pendiente",approved:"Aprobada",rejected:"Rechazada",draft:"Borrador",closed:"Cerrada"};
