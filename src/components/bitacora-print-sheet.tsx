import {
 DISPENSERS,FUELS,HOSES,STATION_PROFILE,TANK_FUELS,catalogOf,emptyPayload,inventoryDiffs,mergePayload,triLabel,
 type BitacoraKind,type BitacoraPayload,
} from "@/lib/bitacoras";

type Office={acciones?:string;estado?:string;resultado?:string};

export function BitacoraPrintSheet({
 kind,
 runDate,
 employeeName,
 employeeCode,
 payload,
 office,
 signatureEmployee,
 signatureSupervisor,
 photos,
}:{
 kind:BitacoraKind;
 runDate:string;
 employeeName:string;
 employeeCode:string;
 payload:Partial<BitacoraPayload>|null;
 office:Office|null;
 signatureEmployee:string|null;
 signatureSupervisor:string|null;
 photos:Record<string,string>;
}){
 const meta=catalogOf(kind);
 const data=mergePayload(emptyPayload(employeeName,runDate),payload);
 const diffs=inventoryDiffs(data);
 return (
  <article className="bit-print">
   <header>
    <p>Bitácora obligatoria · {meta?`${meta.number}. ${meta.title}`:kind}</p>
    <h1>{STATION_PROFILE.nombre}</h1>
    <p>{STATION_PROFILE.ubicacion}</p>
   </header>
   <dl className="bit-print-meta">
    <div><dt>Razón social</dt><dd>{STATION_PROFILE.razonSocial}</dd></div>
    <div><dt>Cédula jurídica</dt><dd>{STATION_PROFILE.cedulaJuridica}</dd></div>
    <div><dt>Fecha</dt><dd>{data.fecha||runDate}</dd></div>
    <div><dt>Hora inicio / fin</dt><dd>{data.horaInicio||"—"} / {data.horaFin||"—"}</dd></div>
    <div><dt>Responsable</dt><dd>{data.responsable||employeeName} ({employeeCode})</dd></div>
    {kind==="medicion_dispensadores"?<div><dt>Aforador / vigencia</dt><dd>{data.aforador||"—"} / {data.vigenciaAforador||"—"}</dd></div>:null}
   </dl>

   {kind==="medicion_dispensadores"?(
    <table>
     <thead><tr><th>Disp.</th><th>Mang.</th><th>Combustible</th><th>M1</th><th>M2</th><th>M3</th><th>Agua/sed.</th></tr></thead>
     <tbody>
      {DISPENSERS.flatMap(d=>HOSES.map(h=>{
       const row=data.mediciones[`${d}-${h}`];
       return <tr key={`${d}-${h}`}><td>{d}</td><td>{h}</td><td>{row.fuel}</td><td>{row.m1}</td><td>{row.m2}</td><td>{row.m3}</td><td>{triLabel(row.agua)}</td></tr>;
      }))}
     </tbody>
    </table>
   ):null}

   {kind==="reporte_operacional"?(
    <table>
     <tbody>
      <tr><th>Sólidos</th><td>{data.reporte.solidos}</td><th>pH</th><td>{data.reporte.ph}</td><th>Temperatura</th><td>{data.reporte.temperatura} °C</td></tr>
      <tr><th>Observaciones</th><td colSpan={5}>{data.reporte.observaciones||"—"}</td></tr>
     </tbody>
    </table>
   ):null}

   {kind==="calibracion_dispensadores"?(
    <table>
     <thead><tr><th>Disp.</th><th>Mang.</th><th>Descalibración</th><th>Marchamo ant.</th><th>Calibración</th><th>Nuevo marchamo</th></tr></thead>
     <tbody>
      {DISPENSERS.flatMap(d=>HOSES.map(h=>{
       const row=data.calibraciones[`${d}-${h}`];
       if(!row.descal&&!row.marchamoAnt&&!row.calActual&&!row.marchamoNuevo)return [];
       return [<tr key={`${d}-${h}`}><td>{d}</td><td>{h}</td><td>{row.descal}</td><td>{row.marchamoAnt}</td><td>{row.calActual}</td><td>{row.marchamoNuevo}</td></tr>];
      }))}
     </tbody>
    </table>
   ):null}

   {kind==="descarga_combustible"?(
    <>
     <table>
      <tbody>
       <tr><th>Extintores</th><td>{triLabel(data.descarga.seguridad.extintores,"OK","Observación")}</td><th>Conos</th><td>{triLabel(data.descarga.seguridad.conos,"OK","Observación")}</td></tr>
       <tr><th>Tierra</th><td>{triLabel(data.descarga.seguridad.tierra,"OK","Observación")}</td><th>Cisterna</th><td>{triLabel(data.descarga.seguridad.cisternaOk,"OK","Observación")}</td></tr>
      </tbody>
     </table>
     <table>
      <thead><tr><th>Producto</th><th>Sedimentos</th><th>Agua</th><th>Color</th></tr></thead>
      <tbody>{FUELS.map(fuel=>{
       const row=data.descarga.muestras[fuel];
       return <tr key={fuel}><td>{fuel}</td><td>{triLabel(row.sedimentos)}</td><td>{triLabel(row.agua)}</td><td>{row.color}</td></tr>;
      })}</tbody>
     </table>
     <table>
      <thead><tr><th>Tanque</th><th>Producto</th><th>Inicial</th><th>Final</th></tr></thead>
      <tbody>{[1,2,3,4,5,6].map(n=>{
       const row=data.descarga.tanques[String(n)];
       return <tr key={n}><td>{n}</td><td>{row.producto}</td><td>{row.inicial}</td><td>{row.final}</td></tr>;
      })}</tbody>
     </table>
     <p>Inicial {data.descarga.inventario.inicial} L · RECOPE {data.descarga.inventario.recibido} L · Final {data.descarga.inventario.final} L · Venta {data.descarga.inventario.ventaDuranteDescarga} L</p>
     <p>Diferencia inicial-final: {diffs.inicialFinal} L · Diferencia inventario: {diffs.inventario} L</p>
    </>
   ):null}

   {kind==="quejas_denuncias"?(
    <>
     <p>Boleta {data.queja.boleta||"—"}</p>
     <p><strong>Motivo:</strong> {data.queja.motivo||"—"}</p>
     <p><strong>Solución esperada:</strong> {data.queja.solucion||"—"}</p>
     <p><strong>Contacto:</strong> {data.queja.contacto||"—"}</p>
     <p><strong>Oficina:</strong> {office?.estado||"—"} · {office?.acciones||"Sin acciones"} · {office?.resultado||""}</p>
    </>
   ):null}

   {kind==="limpieza_tanques"?(
    <table>
     <thead><tr><th>Tanque</th><th>Hora</th><th>Agua</th><th>Sedimentos</th><th>Correctiva</th></tr></thead>
     <tbody>{TANK_FUELS.map(fuel=>{
      const row=data.tanques[fuel];
      return <tr key={fuel}><td>{fuel}</td><td>{row.hora}</td><td>{triLabel(row.agua)}</td><td>{triLabel(row.sedimentos)}</td><td>{row.correctiva||"—"}</td></tr>;
     })}</tbody>
    </table>
   ):null}

   {kind==="limpieza_trampas"?(
    <p>Empresa {data.trampas.empresa||"—"} · Técnico {data.trampas.tecnico||"—"} · Reciclaje {data.trampas.reciclaje||"—"} · Visto bueno {triLabel(data.trampas.vistoBueno)} · Certificación {data.trampas.certificado?"Adjunta":"Pendiente"}</p>
   ):null}

   {kind==="control_pozos"?(
    <table>
     <thead><tr><th>Pozo</th><th>Combustible</th><th>Medida correctiva</th></tr></thead>
     <tbody>{TANK_FUELS.map(fuel=>{
      const row=data.pozos[fuel];
      return <tr key={fuel}><td>{fuel}</td><td>{triLabel(row.presencia)}</td><td>{row.correctiva||"—"}</td></tr>;
     })}</tbody>
    </table>
   ):null}

   {Object.keys(photos).length?(
    <div className="bit-print-photos">
     {Object.entries(photos).map(([slot,b64])=>(
      // eslint-disable-next-line @next/next/no-img-element
      <figure key={slot}><img src={`data:image/jpeg;base64,${b64}`} alt={slot}/><figcaption>{slot}</figcaption></figure>
     ))}
    </div>
   ):null}

   <div className="bit-print-signs">
    <figure>
     {signatureEmployee?/* eslint-disable-next-line @next/next/no-img-element */<img src={signatureEmployee} alt="Firma del responsable"/>:<span>Sin firma</span>}
     <figcaption>Realizado / Responsable</figcaption>
    </figure>
    <figure>
     {signatureSupervisor?/* eslint-disable-next-line @next/next/no-img-element */<img src={signatureSupervisor} alt="Firma del supervisor"/>:<span>Sin firma</span>}
     <figcaption>Revisado / Supervisor</figcaption>
    </figure>
   </div>
  </article>
 );
}
