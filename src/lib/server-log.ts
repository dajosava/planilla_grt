import "server-only";

type LogValue=string|number|boolean|null|undefined;

/** Logs de servidor para Netlify. No incluir correos, claves, tokens ni cookies. */
export function serverLog(scope:string,event:string,detail?:Record<string,LogValue>){
 console.info(`[${scope}] ${event}`,detail??{});
}

export function serverError(scope:string,event:string,detail?:Record<string,LogValue>){
 console.error(`[${scope}] ${event}`,detail??{});
}

export function errorDetail(error:unknown):Record<string,LogValue>{
 if(error&&typeof error==="object"){
  const item=error as {message?:unknown;code?:unknown;status?:unknown;name?:unknown};
  return {
   name:typeof item.name==="string"?item.name:undefined,
   code:typeof item.code==="string"||typeof item.code==="number"?item.code:undefined,
   status:typeof item.status==="number"?item.status:undefined,
   message:typeof item.message==="string"?item.message.slice(0,300):undefined,
  };
 }
 return {message:String(error).slice(0,300)};
}
