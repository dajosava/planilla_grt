import {describe,expect,it} from "vitest";
import {DISPENSERS,EXTINTOR_CHECKS,LAMPARA_CHECKS,SURTIDOR_CHECKS,SURTIDOR_INTERNAL_CHECKS,TANQUE_CHECKS,TANQUE_INTERNO_CHECKS,activeBitacoraCatalog,asTri,emptyPayload,inventoryDiffs,mergeBitacoraCatalog,mergePayload,missingFields,progressOf} from "../src/lib/bitacoras";

describe("validación de bitácoras",()=>{
 it("exige firma, horas, respuesta neutra y medida correctiva si el pozo marca combustible",()=>{
  const payload=emptyPayload("David Salazar","2026-12-20");
  expect(payload.pozos.Diésel.presencia).toBeNull();
  expect(missingFields("control_pozos",payload,false)).toEqual(expect.arrayContaining([
   "Hora de inicio","Hora de fin","Firma del responsable","Presencia pozo Diésel",
  ]));
  payload.horaInicio="06:00";
  payload.horaFin="14:00";
  payload.pozos.Diésel={presencia:"si",correctiva:""};
  payload.pozos.Regular={presencia:"no",correctiva:""};
  payload.pozos.Súper={presencia:"no",correctiva:""};
  expect(missingFields("control_pozos",payload,true)).toContain("Correctiva pozo Diésel");
  payload.pozos.Diésel.correctiva="Contener y avisar";
  expect(missingFields("control_pozos",payload,true)).toEqual([]);
 });

 it("exige la inspección de cada surtidor y el hallazgo cuando hay falla",()=>{
  const payload=emptyPayload("David Salazar","2026-12-21");
  payload.horaInicio="06:00";
  payload.horaFin="07:00";
  expect(missingFields("inspeccion_surtidores",payload,true)).toContain("Revisión surtidor 1");
  for(const d of DISPENSERS){
   const row=payload.inspeccionSurtidores[String(d)];
   for(const c of SURTIDOR_CHECKS)row[c.key]="si";
   row.resultado="si";
  }
  expect(missingFields("inspeccion_surtidores",payload,true)).toEqual([]);
  payload.inspeccionSurtidores["3"].fugas="no";
  expect(missingFields("inspeccion_surtidores",payload,true)).toEqual(["Hallazgo surtidor 3"]);
  payload.inspeccionSurtidores["3"].hallazgo="Cambiar empaque";
  expect(missingFields("inspeccion_surtidores",payload,true)).toEqual([]);
  const legacy=mergePayload(emptyPayload("David","2026-12-21"),{fecha:"2026-12-21"});
  expect(legacy.inspeccionSurtidores["1"].carcasa).toBeNull();
 });

 it("exige la inspección interna de cada surtidor y el hallazgo cuando hay falla",()=>{
  const payload=emptyPayload("David Salazar","2026-12-28");
  payload.horaInicio="06:00";
  payload.horaFin="07:00";
  expect(missingFields("inspeccion_interna_surtidores",payload,true)).toContain("Revisión interna surtidor 1");
  for(const d of DISPENSERS){
   const row=payload.inspeccionInternaSurtidores[String(d)];
   row.componente="Filtro y conexiones";
   row.tecnico="Taller Río";
   row.referencia="OT-120";
   for(const c of SURTIDOR_INTERNAL_CHECKS)row[c.key]="si";
   row.resultado="si";
  }
  expect(missingFields("inspeccion_interna_surtidores",payload,true)).toEqual([]);
  payload.inspeccionInternaSurtidores["2"].filtros="no";
  expect(missingFields("inspeccion_interna_surtidores",payload,true)).toEqual(["Hallazgo interno surtidor 2"]);
  payload.inspeccionInternaSurtidores["2"].hallazgo="Cambiar filtro";
  expect(missingFields("inspeccion_interna_surtidores",payload,true)).toEqual([]);
  const legacy=mergePayload(emptyPayload("David","2026-12-28"),{fecha:"2026-12-28"});
  expect(legacy.inspeccionInternaSurtidores["1"].conexiones).toBeNull();
 });

 it("exige al menos un mantenimiento de dispensador y completa solo los atendidos",()=>{
  const payload=emptyPayload("David Salazar","2026-12-28");
  payload.horaInicio="08:00";
  payload.horaFin="09:00";
  expect(missingFields("mantenimiento_dispensadores",payload,true)).toEqual(["Al menos un dispensador con mantenimiento"]);
  payload.mantenimientoDispensadores["3"].tipo="Correctivo";
  expect(missingFields("mantenimiento_dispensadores",payload,true)).toContain("Trabajo / componente atendido dispensador 3");
  const row=payload.mantenimientoDispensadores["3"];
  row.trabajo="Cambio de filtro";
  row.condicion="Filtro saturado";
  row.tecnico="Taller Río";
  row.horaInicio="08:10";
  row.horaFin="08:40";
  row.orden="OT-88";
  expect(missingFields("mantenimiento_dispensadores",payload,true)).toEqual([]);
  const legacy=mergePayload(emptyPayload("David","2026-12-28"),{fecha:"2026-12-28"});
  expect(legacy.mantenimientoDispensadores["1"].tipo).toBe("");
 });

 it("calcula el progreso con los campos reales y deja en 0 una bitácora vacía",()=>{
  const payload=emptyPayload("David Salazar","2026-12-28");
  expect(progressOf("mantenimiento_dispensadores",payload,false,"pending")).toBe(0);
  expect(progressOf("medicion_dispensadores",payload,false,"pending")).toBe(0);
  expect(progressOf("inspeccion_surtidores",payload,false,"in_progress")).toBe(0);
  payload.horaInicio="08:00";
  expect(progressOf("mantenimiento_dispensadores",payload,false,"in_progress")).toBeGreaterThan(0);
  const row=payload.mantenimientoDispensadores["2"];
  row.tipo="Correctivo";
  row.trabajo="Cambio de filtro";
  row.condicion="Filtro saturado";
  row.tecnico="Taller Río";
  row.horaInicio="08:10";
  row.horaFin="08:40";
  row.orden="OT-88";
  payload.horaFin="09:00";
  expect(missingFields("mantenimiento_dispensadores",payload,true)).toEqual([]);
  expect(progressOf("mantenimiento_dispensadores",payload,true,"in_progress")).toBe(100);
  expect(progressOf("mantenimiento_dispensadores",payload,true,"completed")).toBe(100);
 });

 it("exige la revisión de cada extintor y el hallazgo cuando hay falla",()=>{
  const payload=emptyPayload("David Salazar","2026-12-28");
  expect(progressOf("inspeccion_extintores",payload,false,"pending")).toBe(0);
  payload.horaInicio="08:00";
  payload.horaFin="09:00";
  expect(missingFields("inspeccion_extintores",payload,true)).toContain("Revisión Extintor 1");
  const row=payload.inspeccionExtintores[0];
  row.codigo="EXT-01";
  row.ubicacion="Isla 1";
  row.tipoCapacidad="PQS 10 lb";
  for(const c of EXTINTOR_CHECKS)row[c.key]="si";
  row.resultado="si";
  expect(missingFields("inspeccion_extintores",payload,true)).toEqual([]);
  row.manometro="no";
  expect(missingFields("inspeccion_extintores",payload,true)).toEqual(["Hallazgo EXT-01"]);
  row.hallazgo="Recargar extintor";
  expect(missingFields("inspeccion_extintores",payload,true)).toEqual([]);
  const legacy=mergePayload(emptyPayload("David","2026-12-28"),{fecha:"2026-12-28"});
  expect(legacy.inspeccionExtintores[0].acceso).toBeNull();
 });

 it("exige la revisión de cada lámpara y el hallazgo cuando hay falla",()=>{
  const payload=emptyPayload("David Salazar","2026-12-28");
  expect(progressOf("inspeccion_lamparas",payload,false,"pending")).toBe(0);
  payload.horaInicio="08:00";
  payload.horaFin="09:00";
  expect(missingFields("inspeccion_lamparas",payload,true)).toContain("Revisión Lámpara 1");
  const row=payload.inspeccionLamparas[0];
  row.codigo="LAM-01";
  row.ubicacion="Salida de emergencia";
  for(const c of LAMPARA_CHECKS)row[c.key]="si";
  row.resultado="si";
  expect(missingFields("inspeccion_lamparas",payload,true)).toEqual([]);
  row.encendido="no";
  expect(missingFields("inspeccion_lamparas",payload,true)).toEqual(["Hallazgo LAM-01"]);
  row.hallazgo="Cambiar batería";
  expect(missingFields("inspeccion_lamparas",payload,true)).toEqual([]);
  const legacy=mergePayload(emptyPayload("David","2026-12-28"),{fecha:"2026-12-28"});
  expect(legacy.inspeccionLamparas[0].energia).toBeNull();
  expect(legacy.inspeccionLamparas[0].fecha).toBe("2026-12-28");
 });

 it("exige la inspección exterior de cada tanque y el hallazgo cuando hay falla",()=>{
  const payload=emptyPayload("David Salazar","2026-12-28");
  expect(payload.inspeccionTanques.map(row=>row.producto)).toEqual(["Diésel","Regular","Súper"]);
  expect(progressOf("inspeccion_tanques",payload,false,"pending")).toBe(0);
  payload.horaInicio="08:00";
  payload.horaFin="09:00";
  expect(missingFields("inspeccion_tanques",payload,true)).toContain("Revisión Tanque 1 · Diésel");
  for(const row of payload.inspeccionTanques){
   for(const c of TANQUE_CHECKS)row[c.key]="si";
   row.resultado="si";
  }
  expect(missingFields("inspeccion_tanques",payload,true)).toEqual([]);
  payload.inspeccionTanques[1].contenedor="no";
  expect(missingFields("inspeccion_tanques",payload,true)).toEqual(["Hallazgo Tanque 2 · Regular"]);
  payload.inspeccionTanques[1].hallazgo="Limpiar contenedor de derrames";
  expect(missingFields("inspeccion_tanques",payload,true)).toEqual([]);
  const legacy=mergePayload(emptyPayload("David","2026-12-28"),{fecha:"2026-12-28"});
  expect(legacy.inspeccionTanques.map(row=>row.producto)).toEqual(["Diésel","Regular","Súper"]);
  expect(legacy.inspeccionTanques[0].area).toBeNull();
 });

 it("exige la inspección mensual de componentes internos y el hallazgo cuando hay falla",()=>{
  const payload=emptyPayload("David Salazar","2026-12-28");
  expect(payload.inspeccionInternaTanques.map(row=>row.producto)).toEqual(["Diésel","Regular","Súper"]);
  expect(progressOf("inspeccion_interna_tanques",payload,false,"pending")).toBe(0);
  payload.horaInicio="08:00";
  payload.horaFin="09:00";
  expect(missingFields("inspeccion_interna_tanques",payload,true)).toContain("Revisión Tanque 1 · Diésel");
  for(const row of payload.inspeccionInternaTanques){
   for(const c of TANQUE_INTERNO_CHECKS)row[c.key]="si";
   row.resultado="si";
   row.tecnico="Taller Río";
  }
  expect(missingFields("inspeccion_interna_tanques",payload,true)).toEqual([]);
  payload.inspeccionInternaTanques[2].sump="no";
  expect(missingFields("inspeccion_interna_tanques",payload,true)).toEqual(["Hallazgo Tanque 3 · Súper"]);
  payload.inspeccionInternaTanques[2].hallazgo="Limpiar sump";
  expect(missingFields("inspeccion_interna_tanques",payload,true)).toEqual([]);
  const legacy=mergePayload(emptyPayload("David","2026-12-28"),{fecha:"2026-12-28"});
  expect(legacy.inspeccionInternaTanques.map(row=>row.producto)).toEqual(["Diésel","Regular","Súper"]);
  expect(legacy.inspeccionInternaTanques[0].sump).toBeNull();
 });

 it("exige al menos un mantenimiento de tanque y completa solo los atendidos",()=>{
  const payload=emptyPayload("David Salazar","2026-12-28");
  expect(payload.mantenimientoTanques.map(row=>row.producto)).toEqual(["Diésel","Regular","Súper"]);
  expect(progressOf("mantenimiento_tanques",payload,false,"pending")).toBe(0);
  payload.horaInicio="08:00";
  payload.horaFin="09:00";
  expect(missingFields("mantenimiento_tanques",payload,true)).toEqual(["Al menos un tanque con mantenimiento"]);
  payload.mantenimientoTanques[1].tipo="Correctivo";
  expect(missingFields("mantenimiento_tanques",payload,true)).toContain("Componente intervenido Tanque 2 · Regular");
  const row=payload.mantenimientoTanques[1];
  row.componente="Sump";
  row.trabajo="Limpieza y ajuste";
  row.condicion="Producto acumulado";
  row.tecnico="Taller Río";
  row.horaInicio="08:10";
  row.horaFin="09:00";
  row.orden="OT-41";
  expect(missingFields("mantenimiento_tanques",payload,true)).toEqual([]);
  const legacy=mergePayload(emptyPayload("David","2026-12-28"),{fecha:"2026-12-28"});
  expect(legacy.mantenimientoTanques.map(item=>item.producto)).toEqual(["Diésel","Regular","Súper"]);
  expect(legacy.mantenimientoTanques[0].tipo).toBe("");
 });

 it("aplica el nombre editado y deja fuera de uso las bitácoras quitadas",()=>{
  const catalog=mergeBitacoraCatalog([
   {kind:"limpieza_trampas",title:"Trampas de la estación",frequency:"Cuando se limpia",active:false},
  ]);
  expect(catalog.find(item=>item.kind==="limpieza_trampas")).toMatchObject({
   title:"Trampas de la estación",
   frequency:"Cuando se limpia",
   active:false,
  });
  expect(activeBitacoraCatalog(catalog).some(item=>item.kind==="limpieza_trampas")).toBe(false);
  expect(activeBitacoraCatalog(catalog).some(item=>item.kind==="medicion_dispensadores")).toBe(true);
 });

 it("calcula las diferencias de inventario de la descarga",()=>{
  const payload=emptyPayload("David Salazar","2026-12-20");
  payload.descarga.inventario={inicial:"12500",recibido:"10000",final:"22450",ventaDuranteDescarga:"30"};
  expect(inventoryDiffs(payload)).toEqual({inicialFinal:9950,inventario:-20});
 });

 it("ignora true/false viejos y solo acepta si/no explícitos",()=>{
  expect(asTri(false)).toBeNull();
  expect(asTri(true)).toBeNull();
  expect(asTri("no")).toBe("no");
  expect(asTri("si")).toBe("si");
  const legacy=mergePayload(emptyPayload("David","2026-12-20"),{
   tanques:{Diésel:{agua:false,sedimentos:true,correctiva:"",hora:"13:15"}},
  } as never);
  expect(legacy.tanques.Diésel).toMatchObject({agua:null,sedimentos:null,hora:"13:15"});
  const answered=mergePayload(emptyPayload("David","2026-12-20"),{
   tanques:{Diésel:{agua:"no",sedimentos:"si",correctiva:"x",hora:"13:15"}},
  });
  expect(answered.tanques.Diésel).toMatchObject({agua:"no",sedimentos:"si"});
 });
});
