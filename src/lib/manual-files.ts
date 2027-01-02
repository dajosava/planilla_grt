import path from "node:path";

/** Solo servidor. Rutas literales para que el empaquetado incluya únicamente estos PDF. */
export const MANUAL_FILES:Record<string,string>={
 "manual-operativo":path.join(process.cwd(),"docs","manuales","manual-operativo.pdf"),
 "operaciones":path.join(process.cwd(),"docs","manuales","operaciones.pdf"),
 "incidentes":path.join(process.cwd(),"docs","manuales","incidentes.pdf"),
 "resumen":path.join(process.cwd(),"docs","manuales","resumen.pdf"),
 "empleados":path.join(process.cwd(),"docs","manuales","empleados.pdf"),
 "asistencia":path.join(process.cwd(),"docs","manuales","asistencia.pdf"),
 "ausencias":path.join(process.cwd(),"docs","manuales","ausencias.pdf"),
 "incapacidades":path.join(process.cwd(),"docs","manual-incapacidades","manual-incapacidades.pdf"),
 "planilla":path.join(process.cwd(),"docs","manuales","planilla.pdf"),
 "corte-quincenal":path.join(process.cwd(),"docs","manuales","corte-quincenal.pdf"),
 "recordatorios":path.join(process.cwd(),"docs","manuales","recordatorios.pdf"),
 "documentacion":path.join(process.cwd(),"docs","manuales","documentacion.pdf"),
 "automatizacion":path.join(process.cwd(),"docs","manuales","automatizacion.pdf"),
 "auditoria":path.join(process.cwd(),"docs","manuales","auditoria.pdf"),
};
