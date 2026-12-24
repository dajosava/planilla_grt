"use client";

import {useEffect,useState,type ReactNode} from "react";
import {
 Clock3,
 CloudMoon,
 CloudSun,
 Droplets,
 MapPin,
 Moon,
 ShieldCheck,
 Sun,
 Wind,
} from "lucide-react";
import {BridgeMark} from "@/components/brand-mark";
import type {AresepFuelPrices} from "@/lib/aresep-prices";
import {formatColonPrice,formatRecopeDate} from "@/lib/recope-prices";

type Weather={
 temp:number;
 humidity:number;
 wind:number;
 code:number;
 isDay:boolean|null;
};

function weatherLabel(code:number,isDay:boolean){
 if(code===0)return isDay?"Despejado":"Noche despejada";
 if(code<=3)return isDay?"Soleado / Nublado":"Nublado";
 if(code<=48)return "Neblina";
 if(code<=67)return "Lluvia";
 if(code<=77)return "Llovizna";
 if(code<=82)return "Chubascos";
 if(code<=99)return "Tormenta";
 return "Nicoya";
}

function costaRicaHour(d:Date){
 return Number(new Intl.DateTimeFormat("en-US",{
  timeZone:"America/Costa_Rica",
  hour:"numeric",
  hourCycle:"h23",
 }).format(d));
}

/** Respaldo si el servicio de clima no responde: en Nicoya anochece cerca de las 6 p. m. */
function localNightFallback(d:Date){
 const hour=costaRicaHour(d);
 return hour<6||hour>=18;
}

function formatCrTime(d:Date){
 return new Intl.DateTimeFormat("es-CR",{
  timeZone:"America/Costa_Rica",
  hour:"2-digit",
  minute:"2-digit",
  hour12:true,
 }).format(d);
}
function formatCrDate(d:Date){
 return new Intl.DateTimeFormat("es-CR",{
  timeZone:"America/Costa_Rica",
  weekday:"short",
  day:"numeric",
  month:"short",
 }).format(d);
}

/** Solo client: evita mismatch de hidratación por locale/hora. */
function useCostaRicaClock(){
 const [clock,setClock]=useState<{time:string;date:string;night:boolean}|null>(null);
 useEffect(()=>{
  const tick=()=>{
   const now=new Date();
   setClock({time:formatCrTime(now),date:formatCrDate(now),night:localNightFallback(now)});
  };
  tick();
  const id=window.setInterval(tick,1000);
  return ()=>window.clearInterval(id);
 },[]);
 return clock??{time:"--:-- --",date:"Costa Rica",night:localNightFallback(new Date())};
}

function useNicoyaWeather(){
 const [weather,setWeather]=useState<Weather>({
  temp:29,
  wind:14,
  humidity:68,
  code:2,
  isDay:null,
 });
 useEffect(()=>{
  let cancelled=false;
  const url="https://api.open-meteo.com/v1/forecast?latitude=10.1483&longitude=-85.4520&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day&timezone=America%2FCosta_Rica";
  const load=()=>{
   fetch(url)
    .then(r=>r.ok?r.json():Promise.reject())
    .then(data=>{
     if(cancelled||!data?.current)return;
     setWeather({
      temp:Math.round(Number(data.current.temperature_2m)),
      humidity:Math.round(Number(data.current.relative_humidity_2m)),
      wind:Math.round(Number(data.current.wind_speed_10m)),
      code:Number(data.current.weather_code),
      isDay:Number(data.current.is_day)===1,
     });
    })
    .catch(()=>{/* conserva defaults y el reloj local marca día o noche */});
  };
  load();
  const id=window.setInterval(load,15*60*1000);
  return ()=>{cancelled=true;window.clearInterval(id);};
 },[]);
  return weather;
}

type FuelPricesState=
 |{status:"loading"}
 |{status:"ready";prices:AresepFuelPrices}
 |{status:"error"};

function readFuelPrice(value:unknown){
 if(!value||typeof value!=="object")return null;
 const precio=(value as {precio?:unknown}).precio;
 const publicado=String((value as {publicado?:unknown}).publicado??"");
 const rige=String((value as {rige?:unknown}).rige??"");
 const resolucion=String((value as {resolucion?:unknown}).resolucion??"");
 if(typeof precio!=="number"||!publicado||!rige||!resolucion)return null;
 return {precio,publicado,rige,resolucion};
}

function useFuelPrices(){
 const [state,setState]=useState<FuelPricesState>({status:"loading"});
 useEffect(()=>{
  let cancelled=false;
  fetch("/api/combustibles/precios")
   .then(r=>r.ok?r.json():Promise.reject())
   .then(data=>{
    if(cancelled)return;
    const superPrice=readFuelPrice(data?.super);
    const regular=readFuelPrice(data?.regular);
    const diesel=readFuelPrice(data?.diesel);
    const gasLP=readFuelPrice(data?.gasLP);
    if(!data?.ok||!superPrice||!regular||!diesel||!gasLP){
     setState({status:"error"});
     return;
    }
    setState({status:"ready",prices:{super:superPrice,regular,diesel,gasLP}});
   })
   .catch(()=>{if(!cancelled)setState({status:"error"});});
  return ()=>{cancelled=true;};
 },[]);
 return state;
}

function FuelPriceWidget({state}:{state:FuelPricesState}){
 const items=state.status==="ready"
  ?[
    {key:"super",label:"Súper",value:formatColonPrice(state.prices.super.precio)},
    {key:"regular",label:"Regular",value:formatColonPrice(state.prices.regular.precio)},
    {key:"diesel",label:"Diésel",value:formatColonPrice(state.prices.diesel.precio)},
    {key:"gasLP",label:"Gas LP",value:formatColonPrice(state.prices.gasLP.precio)},
   ]
  :[
    {key:"super",label:"Súper",value:"—"},
    {key:"regular",label:"Regular",value:"—"},
    {key:"diesel",label:"Diésel",value:"—"},
    {key:"gasLP",label:"Gas LP",value:"—"},
   ];
 const caption=state.status==="ready"
  ?"ARESEP"
  :state.status==="error"
   ?"ARESEP no disponible"
   :"Consultando ARESEP";
 const title=state.status==="ready"
  ?`Rige desde ${formatRecopeDate(state.prices.super.rige)}. ${state.prices.super.resolucion}. Precio por litro.`
  :caption;

 return (
  <section className="admin-login-fuel" aria-label={`Precios de combustible ARESEP. ${caption}`} aria-live="polite" title={title}>
   <ul className="admin-login-fuel-list">
    {items.map(item=>(
     <li key={item.key} className={`admin-login-fuel-item admin-login-fuel-${item.key}`}>
      <span>{item.label}</span>
      <strong>{item.value}</strong>
     </li>
    ))}
   </ul>
  </section>
 );
}

function WeatherGlyph({code,isDay,size,className}:{code:number;isDay:boolean;size:number;className?:string}){
 if(!isDay){
  if(code>=1&&code<=3)return <CloudMoon className={className} size={size} aria-hidden="true"/>;
  return <Moon className={className} size={size} aria-hidden="true"/>;
 }
 if(code>=1&&code<=3)return <CloudSun className={className} size={size} aria-hidden="true"/>;
 return <Sun className={className} size={size} aria-hidden="true"/>;
}

function LoginBackdrop(){
 return (
  <div className="admin-login-scene" aria-hidden="true">
   <img
    className="admin-login-photo"
    src="/images/fondologin.jpeg"
    alt=""
    width={1920}
    height={1080}
    decoding="async"
   />
   <div className="admin-login-scene-vignette"/>
  </div>
 );
}

function LiveHub({temp,wind,humidity}:{temp:number;wind:number;humidity:number}){
 return (
  <div className="admin-login-hub" aria-label="Monitoreo en vivo">
   <div className="admin-login-hub-card">
    <p className="admin-login-hub-title">
     Gasolinera Río Tempisque<br/>
     Hub
    </p>
    <div className="admin-login-hub-metrics">
     <p className="admin-login-hub-ok">Zona: Pueblo Viejo</p>
     <p>Temperatura: {temp}°C</p>
     <p><Wind size={12} aria-hidden="true"/> Viento: {wind} km/h</p>
     <p><Droplets size={12} aria-hidden="true"/> Humedad: {humidity}%</p>
    </div>
   </div>
   <div className="admin-login-hub-radar" aria-hidden="true">
    <span className="admin-login-radar-face"/>
    <span className="admin-login-radar-rings"/>
    <span className="admin-login-radar-cross"/>
    <span className="admin-login-radar-sweep"/>
    <span className="admin-login-radar-blip admin-login-radar-blip-a"/>
    <span className="admin-login-radar-blip admin-login-radar-blip-b"/>
    <span className="admin-login-radar-core"/>
   </div>
  </div>
 );
}

export function AdminLoginShell({
 ready,
 children,
}:{
 ready:boolean;
 children:ReactNode;
}){
 const {time,date,night}=useCostaRicaClock();
 const weather=useNicoyaWeather();
 const fuel=useFuelPrices();
 const isDay=weather.isDay??!night;
 const label=weatherLabel(weather.code,isDay);

 return (
  <main className="admin-login" aria-label="Ingreso al panel administrativo">
   <LoginBackdrop/>

   <div className="admin-login-shell">
    <header className="admin-login-topbar">
     <div className="admin-login-top-stack">
      <div className="admin-login-telemetry">
       <div className="admin-login-chip">
        <WeatherGlyph
         code={weather.code}
         isDay={isDay}
         size={18}
         className={isDay?"admin-login-sun-icon":"admin-login-moon-icon"}
        />
        <div>
         <strong>{weather.temp}°C</strong>
         <span>{label}</span>
        </div>
       </div>
       <div className="admin-login-chip">
        <Clock3 size={16} aria-hidden="true"/>
        <div>
         <strong className="admin-login-time">{time}</strong>
         <span>{date} · Hora local (CR)</span>
        </div>
       </div>
       <div className="admin-login-chip admin-login-chip-live">
        <span className="admin-login-live-dot" aria-hidden="true"/>
        <div>
         <strong>Sistema en línea</strong>
         <span>Operando</span>
        </div>
       </div>
      </div>
      <LiveHub temp={weather.temp} wind={weather.wind} humidity={weather.humidity}/>
     </div>
    </header>

    <div className="admin-login-main">
     <div className="admin-login-form-col">
      <div className="admin-login-form-center">
       <section className="admin-login-card">
        <div className="admin-login-intro">
         <div className="admin-login-brand">
          <BridgeMark className="admin-login-bridge"/>
          <div className="admin-login-brand-copy">
           <span className="admin-login-kicker">Gasolinera</span>
           <p className="admin-login-name"><span>Río</span> <span>Tempisque</span></p>
          </div>
         </div>
         <div className="admin-login-accent" aria-hidden="true"/>
         <h1>Panel administrativo</h1>
         <p>Ingrese con su cuenta autorizada.</p>
        </div>

        {ready?children:(
         <p className="alert error" role="alert">
          Configura `.env.local` con la URL y la clave pública de Supabase.
         </p>
        )}

        <p className="admin-login-secure">
         <ShieldCheck size={14} aria-hidden="true"/>
         Conexión segura · TLS 1.3
        </p>
       </section>
      </div>
     </div>

     <aside className="admin-login-hero">
      <div className="admin-login-hero-center">
       <span className="admin-login-place">Nicoya · Guanacaste</span>
       <h2>Su estación,<br/>en un solo lugar.</h2>
       <p>Asistencia, operaciones y planilla al alcance de la administración.</p>
       <FuelPriceWidget state={fuel}/>
      </div>
     </aside>
    </div>

    <footer className="admin-login-footer">
     <span><MapPin size={13} aria-hidden="true"/> Pueblo Viejo, Nicoya, Guanacaste</span>
     <a
      href="https://manakinlabs.com/"
      target="_blank"
      rel="noopener noreferrer"
      className="admin-login-support"
     >
      Soporte: Manakin Labs · Sistema activo
     </a>
    </footer>
   </div>
  </main>
 );
}
