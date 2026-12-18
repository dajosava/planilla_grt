"use client";

import {useEffect,useState,type ReactNode} from "react";
import {
 Clock3,
 CloudSun,
 Droplets,
 MapPin,
 ShieldCheck,
 Sun,
 Wind,
} from "lucide-react";

type Weather={
 temp:number;
 humidity:number;
 wind:number;
 label:string;
};

function weatherLabel(code:number){
 if(code===0)return "Despejado";
 if(code<=3)return "Soleado / Nublado";
 if(code<=48)return "Neblina";
 if(code<=67)return "Lluvia";
 if(code<=77)return "Llovizna";
 if(code<=82)return "Chubascos";
 if(code<=99)return "Tormenta";
 return "Nicoya";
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
 const [clock,setClock]=useState<{time:string;date:string}|null>(null);
 useEffect(()=>{
  const tick=()=>{
   const now=new Date();
   setClock({time:formatCrTime(now),date:formatCrDate(now)});
  };
  tick();
  const id=window.setInterval(tick,1000);
  return ()=>window.clearInterval(id);
 },[]);
 return clock??{time:"--:-- --",date:"Costa Rica"};
}

function useNicoyaWeather(){
 const [weather,setWeather]=useState<Weather>({
  temp:29,
  wind:14,
  humidity:68,
  label:"Soleado / Nublado",
 });
 useEffect(()=>{
  let cancelled=false;
  const url="https://api.open-meteo.com/v1/forecast?latitude=10.1483&longitude=-85.4520&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=America%2FCosta_Rica";
  fetch(url)
   .then(r=>r.ok?r.json():Promise.reject())
   .then(data=>{
    if(cancelled||!data?.current)return;
    setWeather({
     temp:Math.round(Number(data.current.temperature_2m)),
     humidity:Math.round(Number(data.current.relative_humidity_2m)),
     wind:Math.round(Number(data.current.wind_speed_10m)),
     label:weatherLabel(Number(data.current.weather_code)),
    });
   })
   .catch(()=>{/* conserva defaults */});
  return ()=>{cancelled=true};
 },[]);
 return weather;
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
 const {time,date}=useCostaRicaClock();
 const weather=useNicoyaWeather();

 return (
  <main className="admin-login" aria-label="Ingreso al panel administrativo">
   <LoginBackdrop/>

   <div className="admin-login-shell">
    <header className="admin-login-topbar">
     <div className="admin-login-top-stack">
      <div className="admin-login-telemetry">
       <div className="admin-login-chip">
        <Sun className="admin-login-sun-icon" size={18} aria-hidden="true"/>
        <div>
         <strong>{weather.temp}°C</strong>
         <span>{weather.label}</span>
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
         <img
          src="/images/logo-rio-tempisque.png"
          alt="Gasolinera Río Tempisque"
          className="admin-login-logo"
          width={200}
          height={112}
          decoding="async"
         />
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
       <div className="admin-login-place-pill">
        <CloudSun size={14} aria-hidden="true"/>
        Nicoya, Guanacaste · {weather.temp}°C
       </div>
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
