/** Cabeceras de endurecimiento. CSP permisiva con Next.js, cámara, PWA y Supabase. */

function supabaseConnectSrc(){
 const raw=process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
 if(!raw)return "";
 try{
  const url=new URL(raw);
  const ws=url.protocol==="https:"?"wss:":"ws:";
  return ` ${url.origin} ${ws}//${url.host}`;
 }catch{
  return "";
 }
}

export function contentSecurityPolicy(){
 const dev=process.env.NODE_ENV!=="production";
 const script=dev?"'self' 'unsafe-inline' 'unsafe-eval'":"'self' 'unsafe-inline'";
 const connect=`'self'${supabaseConnectSrc()} https://*.supabase.co wss://*.supabase.co https://api.open-meteo.com${dev?" ws: wss:":""}`;
 return [
  "default-src 'self'",
  `script-src ${script}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src ${connect}`,
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
 ].join("; ");
}

export function securityHeaders(){
 const headers=[
  {key:"X-Content-Type-Options",value:"nosniff"},
  {key:"Referrer-Policy",value:"same-origin"},
  {key:"X-Frame-Options",value:"DENY"},
  {key:"Permissions-Policy",value:"camera=(self), microphone=(), geolocation=()"},
  {key:"Content-Security-Policy",value:contentSecurityPolicy()},
  {key:"Cross-Origin-Opener-Policy",value:"same-origin"},
 ];
 if(process.env.NODE_ENV==="production"){
  headers.push({key:"Strict-Transport-Security",value:"max-age=63072000; includeSubDomains; preload"});
 }
 return headers;
}
