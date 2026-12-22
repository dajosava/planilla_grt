import {describe,expect,it} from "vitest";
import {asTri,emptyPayload,inventoryDiffs,mergePayload,missingFields} from "../src/lib/bitacoras";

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
