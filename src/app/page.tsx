import Link from "next/link";
import {ClipboardCheck,Clock3} from "lucide-react";

export default function Home(){
 return (
  <main className="landing">
   <div className="landing-inner">
    <img src="/logo-grt.png" alt="Gasolinera Río Tempisque" className="landing-logo" width={220} height={124} decoding="async"/>
    <p className="eyebrow">Pueblo Viejo · Nicoya</p>
    <h1>Gasolinera Río Tempisque</h1>
    <p className="muted">Marcación de asistencia y tareas del turno.</p>
    <div className="landing-options">
     <Link className="option" href="/acceso-reloj">
      <span className="option-icon" aria-hidden="true"><Clock3 size={22}/></span>
      <h2>Marcación</h2>
      <p>Marca asistencia en el reloj de la estación.</p>
      <span className="text-link">Abrir reloj →</span>
     </Link>
     <Link className="option" href="/acceso-tareas">
      <span className="option-icon" aria-hidden="true"><ClipboardCheck size={22}/></span>
      <h2>Tareas del turno</h2>
      <p>Panel de empleados para ver y completar tareas.</p>
      <span className="text-link">Abrir panel →</span>
     </Link>
    </div>
    <p className="small muted">Acceso autorizado · Zona horaria de Costa Rica</p>
   </div>
  </main>
 );
}
