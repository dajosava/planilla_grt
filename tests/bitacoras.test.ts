import {describe,expect,it} from "vitest";
import {emptyPayload,inventoryDiffs,missingFields} from "../src/lib/bitacoras";

describe("validación de bitácoras",()=>{
 it("exige firma, horas y medida correctiva si el pozo marca combustible",()=>{
  const payload=emptyPayload("David Salazar","2026-12-20");
  expect(missingFields("control_pozos",payload,false)).toEqual(expect.arrayContaining(["Hora de inicio","Hora de fin","Firma del responsable"]));
  payload.horaInicio="06:00";
  payload.horaFin="14:00";
  payload.pozos.Diésel={presencia:true,correctiva:""};
  expect(missingFields("control_pozos",payload,true)).toContain("Correctiva pozo Diésel");
  payload.pozos.Diésel.correctiva="Contener y avisar";
  expect(missingFields("control_pozos",payload,true)).toEqual([]);
 });

 it("calcula las diferencias de inventario de la descarga",()=>{
  const payload=emptyPayload("David Salazar","2026-12-20");
  payload.descarga.inventario={inicial:"12500",recibido:"10000",final:"22450",ventaDuranteDescarga:"30"};
  expect(inventoryDiffs(payload)).toEqual({inicialFinal:9950,inventario:-20});
 });
});
