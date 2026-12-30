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
  description:"Guía general de marcación, empleados, asistencia, ausencias, planilla, operaciones y rutinas de trabajo.",
  category:"General",
 },
 {
  id:"incapacidades",
  title:"Manual del módulo de Incapacidades",
  description:"Paso a paso con capturas para registrar, aprobar y revisar incapacidades de la CCSS y del INS.",
  category:"Planilla",
  module:{href:"/admin/incapacidades",label:"Ir a Incapacidades"},
 },
 {
  id:"corte-quincenal",
  title:"Guía del corte quincenal",
  description:"Qué días entran en cada quincena, cuándo cerrar y el calendario de cortes de 2027.",
  category:"Planilla",
  module:{href:"/admin/planilla",label:"Ir a Planilla"},
 },
];

export const findManual=(id:string)=>MANUALS.find(m=>m.id===id);
export const manualUrl=(id:string,download=false)=>`/api/manuales/${id}${download?"?descargar=1":""}`;
