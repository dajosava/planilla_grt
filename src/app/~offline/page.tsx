import Link from "next/link";
import {BrandLockup} from "@/components/brand-lockup";

export const metadata={
 title:"Sin conexión",
};

export default function OfflinePage(){
 return (
  <main className="landing">
   <BrandLockup className="landing-brand"/>
   <p className="eyebrow">Sin conexión</p>
   <h1>No hay internet</h1>
   <p className="muted">
    Revisá la señal o el Wi‑Fi e intentá de nuevo. Algunas pantallas ya abiertas pueden seguir disponibles.
   </p>
   <div className="landing-options" style={{gridTemplateColumns:"1fr"}}>
    <Link className="option" href="/">
     <h2>Reintentar</h2>
     <p>Volver al inicio de la aplicación.</p>
     <span className="text-link">Abrir inicio →</span>
    </Link>
   </div>
  </main>
 );
}
