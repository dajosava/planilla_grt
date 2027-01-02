/**
 * Manuales visibles para administración en /admin/manuales.
 * Solo se publican los de esta lista. Al agregar uno, registrá su PDF en
 * manual-files.ts y en outputFileTracingIncludes de next.config.ts.
 */
export type Manual={
 id:string;
 title:string;
 description:string;
 category:string;
 module?:{href:string;label:string};
};

export const MANUALS:Manual[]=[
 {
  id:"manual-operativo",
  title:"Manual operativo del sistema",
  description:"Cómo entrar al sistema, usar el menú y trabajar en la tablet de marcación y tareas.",
  category:"General",
 },
 {
  id:"operaciones",
  title:"Manual del módulo de Operaciones",
  description:"Tablero, plantillas, tareas, bitácoras y el trabajo del personal en la tablet.",
  category:"Operaciones",
  module:{href:"/admin/operaciones",label:"Ir a Operaciones"},
 },
 {
  id:"incidentes",
  title:"Manual del módulo de Incidentes",
  description:"Cómo reportar un incidente en la tablet y darle seguimiento hasta cerrarlo.",
  category:"Operaciones",
  module:{href:"/admin/incidentes",label:"Ir a Incidentes"},
 },
 {
  id:"resumen",
  title:"Manual del módulo de Resumen",
  description:"Indicadores del día, jornadas, cierre de planilla y avisos de recordatorios.",
  category:"Administración",
  module:{href:"/admin",label:"Ir a Resumen"},
 },
 {
  id:"empleados",
  title:"Manual del módulo de Empleados",
  description:"Alta, edición, PIN, saldo de vacaciones y calendario de feriados.",
  category:"Administración",
  module:{href:"/admin/empleados",label:"Ir a Empleados"},
 },
 {
  id:"asistencia",
  title:"Manual del módulo de Asistencia",
  description:"Jornadas, alertas, ajustes de marcación y conteo de horas extra.",
  category:"Administración",
  module:{href:"/admin/asistencia",label:"Ir a Asistencia"},
 },
 {
  id:"ausencias",
  title:"Manual de Vacaciones y ausencias",
  description:"Vacaciones, permisos y ausencias injustificadas, y su efecto en el saldo o la quincena.",
  category:"Administración",
  module:{href:"/admin/ausencias",label:"Ir a Vacaciones y ausencias"},
 },
 {
  id:"incapacidades",
  title:"Manual del módulo de Incapacidades",
  description:"Paso a paso con capturas para registrar, aprobar y revisar incapacidades de la CCSS y del INS.",
  category:"Planilla",
  module:{href:"/admin/incapacidades",label:"Ir a Incapacidades"},
 },
 {
  id:"planilla",
  title:"Manual del módulo de Planilla",
  description:"Crear y revisar la quincena, cerrar, pagar, aguinaldo e historial de pagos.",
  category:"Planilla",
  module:{href:"/admin/planilla",label:"Ir a Planilla"},
 },
 {
  id:"corte-quincenal",
  title:"Guía del corte quincenal",
  description:"Qué días entran en cada quincena, cuándo cerrar y el calendario de cortes de 2027.",
  category:"Planilla",
  module:{href:"/admin/planilla",label:"Ir a Planilla"},
 },
 {
  id:"recordatorios",
  title:"Manual del módulo de Recordatorios",
  description:"Vencimientos del negocio, alarmas tempranas y cómo marcar un trámite como atendido.",
  category:"Administración",
  module:{href:"/admin/recordatorios",label:"Ir a Recordatorios"},
 },
 {
  id:"documentacion",
  title:"Manual del módulo de Documentación",
  description:"Carpetas y archivos de certificaciones, patentes, permisos y respaldos.",
  category:"Administración",
  module:{href:"/admin/documentacion",label:"Ir a Documentación"},
 },
 {
  id:"automatizacion",
  title:"Manual del módulo de Automatización",
  description:"Envíos programados por correo de documentos guardados en Documentación.",
  category:"Administración",
  module:{href:"/admin/automatizacion",label:"Ir a Automatización"},
 },
 {
  id:"auditoria",
  title:"Manual del módulo de Auditoría",
  description:"Historial de cambios administrativos y cómo ver el antes y el después.",
  category:"Administración",
  module:{href:"/admin/auditoria",label:"Ir a Auditoría"},
 },
];

export const findManual=(id:string)=>MANUALS.find(m=>m.id===id);
export const manualUrl=(id:string,download=false)=>`/api/manuales/${id}${download?"?descargar=1":""}`;
