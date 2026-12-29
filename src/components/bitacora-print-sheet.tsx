import {
 DISPENSERS,EXTINTOR_CHECKS,FUELS,HOSES,LAMPARA_CHECKS,STATION_PROFILE,SURTIDOR_CHECKS,SURTIDOR_INTERNAL_CHECKS,TANQUE_CHECKS,TANQUE_INTERNO_CHECKS,TANK_FUELS,catalogOf,descargaTankKeys,emptyPayload,inventoryDiffs,maintenanceTouched,mergePayload,tankMaintenanceTouched,tanqueLabel,triLabel,
 type BitacoraCatalogItem,type BitacoraKind,type BitacoraPayload,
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
 catalog,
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
 catalog?:BitacoraCatalogItem[];
}){
 const meta=catalogOf(kind,catalog);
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
      <tbody>{descargaTankKeys(data).map(n=>{
       const row=data.descarga.tanques[n];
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

   {kind==="inspeccion_surtidores"?(
    <>
     <p><strong>Inspección visual externa de surtidores</strong></p>
     <table className="bit-print-inspect">
      <thead><tr>
       <th>Fecha</th><th>N.º surtidor / isla</th>
       {SURTIDOR_CHECKS.map(c=><th key={c.key}>{c.label}</th>)}
       <th>Resultado</th><th>Hallazgo / acción correctiva</th><th>Responsable / firma</th>
      </tr></thead>
      <tbody>{DISPENSERS.map(d=>{
       const row=data.inspeccionSurtidores[String(d)];
       return <tr key={d}>
        <td>{data.fecha||runDate}</td>
        <td>{d}{row.isla?` / ${row.isla}`:""}</td>
        {SURTIDOR_CHECKS.map(c=><td key={c.key}>{triLabel(row[c.key],"OK","Falla")}</td>)}
        <td>{triLabel(row.resultado,"Conforme","No conforme")}</td>
        <td>{row.hallazgo||"—"}</td>
        <td>{data.responsable||employeeName}</td>
       </tr>;
      })}</tbody>
     </table>
    </>
   ):null}

   {kind==="inspeccion_interna_surtidores"?(
    <>
     <p><strong>Inspección interna del surtidor — Mensual</strong></p>
     <table className="bit-print-inspect">
      <thead><tr>
       <th>Fecha</th><th>N.º surtidor / isla</th><th>Componente revisado</th>
       {SURTIDOR_INTERNAL_CHECKS.map(c=><th key={c.key}>{c.label}</th>)}
       <th>Resultado</th><th>Hallazgo / acción correctiva</th><th>Técnico / empresa</th><th>Firma / referencia de orden</th>
      </tr></thead>
      <tbody>{DISPENSERS.map(d=>{
       const row=data.inspeccionInternaSurtidores[String(d)];
       return <tr key={d}>
        <td>{data.fecha||runDate}</td>
        <td>{d}{row.isla?` / ${row.isla}`:""}</td>
        <td>{row.componente||"—"}</td>
        {SURTIDOR_INTERNAL_CHECKS.map(c=><td key={c.key}>{triLabel(row[c.key],"OK","Falla")}</td>)}
        <td>{triLabel(row.resultado,"Conforme","No conforme")}</td>
        <td>{row.hallazgo||"—"}</td>
        <td>{row.tecnico||"—"}</td>
        <td>{row.referencia||"—"}</td>
       </tr>;
      })}</tbody>
     </table>
    </>
   ):null}

   {kind==="mantenimiento_dispensadores"?(
    <>
     <p><strong>Mantenimiento de dispensadores</strong></p>
     <table className="bit-print-inspect">
      <thead><tr>
       <th>Fecha</th><th>N.º surtidor / isla</th><th>Tipo de mantenimiento</th><th>Trabajo / componente atendido</th>
       <th>Condición detectada</th><th>Repuesto / material</th><th>Técnico / empresa</th>
       <th>Hora inicio</th><th>Hora final</th><th>Costo (₡)</th><th>Orden / comprobante</th><th>Responsable / firma</th>
      </tr></thead>
      <tbody>{DISPENSERS.filter(d=>maintenanceTouched(data.mantenimientoDispensadores[String(d)])).map(d=>{
       const row=data.mantenimientoDispensadores[String(d)];
       return <tr key={d}>
        <td>{data.fecha||runDate}</td>
        <td>{d}{row.isla?` / ${row.isla}`:""}</td>
        <td>{row.tipo||"—"}</td>
        <td>{row.trabajo||"—"}</td>
        <td>{row.condicion||"—"}</td>
        <td>{row.repuesto||"—"}</td>
        <td>{row.tecnico||"—"}</td>
        <td>{row.horaInicio||"—"}</td>
        <td>{row.horaFin||"—"}</td>
        <td>{row.costo||"—"}</td>
        <td>{row.orden||"—"}</td>
        <td>{data.responsable||employeeName}</td>
       </tr>;
      })}</tbody>
     </table>
    </>
   ):null}

   {kind==="inspeccion_extintores"?(
    <>
     <p><strong>Bitácora de revisión mensual de extintores</strong></p>
     <p>Frecuencia mensual. Registrar cada extintor individualmente; usar una fila por equipo. Marcar el estado observado y documentar de inmediato cualquier desviación.</p>
     <p>Estación de servicio: {STATION_PROFILE.nombre} · Cédula jurídica: {STATION_PROFILE.cedulaJuridica} · Responsable: {data.responsable||employeeName}</p>
     <table className="bit-print-inspect">
      <thead><tr>
       <th>Fecha</th><th>Código / N.º de extintor</th><th>Ubicación</th><th>Tipo y capacidad</th>
       {EXTINTOR_CHECKS.map(c=><th key={c.key}>{c.label}</th>)}
       <th>Resultado</th><th>Hallazgo / acción correctiva</th><th>Responsable / firma</th>
      </tr></thead>
      <tbody>{data.inspeccionExtintores.map((row,index)=>(
       <tr key={`${row.codigo}-${index}`}>
        <td>{data.fecha||runDate}</td>
        <td>{row.codigo||"—"}</td>
        <td>{row.ubicacion||"—"}</td>
        <td>{row.tipoCapacidad||"—"}</td>
        {EXTINTOR_CHECKS.map(c=><td key={c.key}>{triLabel(row[c.key],"OK","Falla")}</td>)}
        <td>{triLabel(row.resultado,"Conforme","No conforme")}</td>
        <td>{row.hallazgo||"—"}</td>
        <td>{data.responsable||employeeName}</td>
       </tr>
      ))}</tbody>
     </table>
    </>
   ):null}

   {kind==="inspeccion_lamparas"?(
    <>
     <p><strong>Bitácora de revisión de lámparas de emergencia</strong></p>
     <p>Frecuencia mensual. Registrar cada lámpara individualmente. Realizar la prueba funcional conforme a las instrucciones del fabricante y sin comprometer la seguridad de las personas.</p>
     <p>Estación de servicio: {STATION_PROFILE.nombre} · Cédula jurídica: {STATION_PROFILE.cedulaJuridica} · Responsable: {data.responsable||employeeName}</p>
     <table className="bit-print-inspect">
      <thead><tr>
       <th>Fecha</th><th>Código / N.º de lámpara</th><th>Ubicación</th>
       {LAMPARA_CHECKS.map(c=><th key={c.key}>{c.label}</th>)}
       <th>Resultado</th><th>Hallazgo / acción correctiva</th><th>Responsable / firma</th>
      </tr></thead>
      <tbody>{data.inspeccionLamparas.map((row,index)=>(
       <tr key={`${row.codigo}-${index}`}>
        <td>{row.fecha||data.fecha||runDate}</td>
        <td>{row.codigo||"—"}</td>
        <td>{row.ubicacion||"—"}</td>
        {LAMPARA_CHECKS.map(c=><td key={c.key}>{triLabel(row[c.key],"OK","Falla")}</td>)}
        <td>{triLabel(row.resultado,"Conforme","No conforme")}</td>
        <td>{row.hallazgo||"—"}</td>
        <td>{row.responsable||data.responsable||employeeName}</td>
       </tr>
      ))}</tbody>
     </table>
    </>
   ):null}

   {kind==="inspeccion_tanques"?(
    <>
     <p><strong>Inspección visual exterior del sistema de tanques</strong></p>
     <p>Frecuencia semanal. Registrar la inspección visual exterior de cada tanque. No realizar ingreso al tanque como parte de estas inspecciones rutinarias.</p>
     <p>Estación de servicio: {STATION_PROFILE.nombre} · Cédula jurídica: {STATION_PROFILE.cedulaJuridica} · Responsable: {data.responsable||employeeName}</p>
     <table className="bit-print-inspect">
      <thead><tr>
       <th>Fecha</th><th>Tanque / producto</th>
       {TANQUE_CHECKS.map(c=><th key={c.key}>{c.label}</th>)}
       <th>Resultado</th><th>Hallazgo / acción correctiva</th><th>Responsable / firma</th><th>Observaciones</th>
      </tr></thead>
      <tbody>{data.inspeccionTanques.map((row,index)=>(
       <tr key={`${row.numero}-${index}`}>
        <td>{row.fecha||data.fecha||runDate}</td>
        <td>{tanqueLabel(row,index)}</td>
        {TANQUE_CHECKS.map(c=><td key={c.key}>{triLabel(row[c.key],"OK","Falla")}</td>)}
        <td>{triLabel(row.resultado,"Conforme","No conforme")}</td>
        <td>{row.hallazgo||"—"}</td>
        <td>{row.responsable||data.responsable||employeeName}</td>
        <td>{row.observaciones||"—"}</td>
       </tr>
      ))}</tbody>
     </table>
    </>
   ):null}

   {kind==="inspeccion_interna_tanques"?(
    <>
     <p><strong>Inspección mensual de componentes internos y sistemas accesibles</strong></p>
     <p>Frecuencia mensual. Registrar la inspección de componentes internos y sistemas accesibles de cada tanque.</p>
     <p>Estación de servicio: {STATION_PROFILE.nombre} · Cédula jurídica: {STATION_PROFILE.cedulaJuridica} · Responsable: {data.responsable||employeeName}</p>
     <table className="bit-print-inspect">
      <thead><tr>
       <th>Fecha</th><th>Tanque / producto</th>
       {TANQUE_INTERNO_CHECKS.map(c=><th key={c.key}>{c.label}</th>)}
       <th>Resultado</th><th>Hallazgo / acción correctiva</th><th>Técnico / empresa</th><th>Firma / informe</th>
      </tr></thead>
      <tbody>{data.inspeccionInternaTanques.map((row,index)=>(
       <tr key={`${row.numero}-${index}`}>
        <td>{row.fecha||data.fecha||runDate}</td>
        <td>{tanqueLabel(row,index)}</td>
        {TANQUE_INTERNO_CHECKS.map(c=><td key={c.key}>{triLabel(row[c.key],"OK","Falla")}</td>)}
        <td>{triLabel(row.resultado,"Conforme","No conforme")}</td>
        <td>{row.hallazgo||"—"}</td>
        <td>{row.tecnico||"—"}</td>
        <td>{row.firmaInforme||data.responsable||employeeName}</td>
       </tr>
      ))}</tbody>
     </table>
    </>
   ):null}

   {kind==="mantenimiento_tanques"?(
    <>
     <p><strong>Mantenimiento de tanques y componentes asociados</strong></p>
     <p>Registro ocasional. Completar una fila por cada tanque o componente intervenido.</p>
     <p>Estación de servicio: {STATION_PROFILE.nombre} · Cédula jurídica: {STATION_PROFILE.cedulaJuridica} · Responsable: {data.responsable||employeeName}</p>
     <table className="bit-print-inspect">
      <thead><tr>
       <th>Fecha</th><th>Tanque / producto</th><th>Tipo de mantenimiento</th><th>Componente intervenido</th>
       <th>Trabajo realizado</th><th>Condición detectada</th><th>Repuesto / material</th><th>Técnico / empresa</th>
       <th>Hora inicio / final</th><th>Costo (₡)</th><th>Orden / informe</th><th>Responsable / firma</th>
      </tr></thead>
      <tbody>{data.mantenimientoTanques.flatMap((row,index)=>tankMaintenanceTouched(row)?[(
       <tr key={`${row.numero}-${index}`}>
        <td>{row.fecha||data.fecha||runDate}</td>
        <td>{tanqueLabel(row,index)}</td>
        <td>{row.tipo||"—"}</td>
        <td>{row.componente||"—"}</td>
        <td>{row.trabajo||"—"}</td>
        <td>{row.condicion||"—"}</td>
        <td>{row.repuesto||"—"}</td>
        <td>{row.tecnico||"—"}</td>
        <td>{row.horaInicio||"—"} / {row.horaFin||"—"}</td>
        <td>{row.costo||"—"}</td>
        <td>{row.orden||"—"}</td>
        <td>{row.responsable||data.responsable||employeeName}</td>
       </tr>
      )]:[])}</tbody>
     </table>
    </>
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
