const SUPABASE_FETCH_MS=25_000;

/** Corta llamadas a Supabase que no responden. El resumen corre en API, no en el HTML. */
export function fetchWithTimeout(input:RequestInfo|URL,init?:RequestInit,ms=SUPABASE_FETCH_MS){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),ms);
 const parent=init?.signal;
 if(parent){
  if(parent.aborted)controller.abort();
  else parent.addEventListener("abort",()=>controller.abort(),{once:true});
 }
 return fetch(input,{...init,signal:controller.signal}).finally(()=>clearTimeout(timer));
}
