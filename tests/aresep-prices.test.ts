import {describe,expect,it} from "vitest";
import {extraerPrecios} from "../src/lib/aresep-prices";

const row=(overrides:Record<string,unknown>)=>({
 producto:"Gasolina RON 95",
 precioFinal:700,
 fechaPublicacion:"2026-11-09",
 fechaRige:"2026-11-10",
 numeroResolucion:"RE-0059-IE-2026",
 rige:"True",
 ...overrides,
});

const HISTORY={
 value:[
  row({producto:"Gasolina RON 95 ",precioFinal:805}),
  row({producto:"Gasolina RON 91",precioFinal:807}),
  row({producto:"Diésel para uso automotriz de 50 ppm de azufre",precioFinal:807}),
  row({producto:"LPG (70-30)",precioFinal:289}),
  row({producto:"Gasolina RON 95",precioFinal:777,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0067-IE-2026"}),
  row({producto:"Gasolina RON 91",precioFinal:704,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0067-IE-2026"}),
  row({producto:"Diésel para uso automotriz de 50 ppm de azufre",precioFinal:798,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0067-IE-2026"}),
  row({producto:"LPG (70-30)",precioFinal:327,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0067-IE-2026"}),
  row({producto:"LPG (70-30)",precioFinal:0,fechaPublicacion:"2008-02-22",fechaRige:"",numeroResolucion:"RRG-7941-2008"}),
  row({producto:"LPG -mezcla 70-30",precioFinal:999,fechaPublicacion:"2026-12-20",fechaRige:"2026-12-21",numeroResolucion:"RE-0999-IE-2026"}),
  row({producto:"Gasolina RON 95",precioFinal:756,fechaPublicacion:"2026-09-09",fechaRige:"2026-09-10",numeroResolucion:"RE-0044-IE-2026",rige:"False"}),
  row({producto:"Gasolina RON 95",precioFinal:900,fechaPublicacion:"2026-12-23",fechaRige:"2026-12-24",numeroResolucion:"RE-0070-IE-2026"}),
 ],
};

describe("extraerPrecios",()=>{
 it("toma el precio vigente de Súper, Regular, Diésel y Gas LP",()=>{
  expect(extraerPrecios(HISTORY,"2026-12-23")).toEqual({
   super:{precio:777,publicado:"2026-12-08",rige:"2026-12-09",resolucion:"RE-0067-IE-2026"},
   regular:{precio:704,publicado:"2026-12-08",rige:"2026-12-09",resolucion:"RE-0067-IE-2026"},
   diesel:{precio:798,publicado:"2026-12-08",rige:"2026-12-09",resolucion:"RE-0067-IE-2026"},
   gasLP:{precio:327,publicado:"2026-12-08",rige:"2026-12-09",resolucion:"RE-0067-IE-2026"},
  });
 });

 it("no usa una tarifa que todavía no rige ni un producto parecido",()=>{
  const precios=extraerPrecios(HISTORY,"2026-12-23");
  expect(precios.super.precio).not.toBe(900);
  expect(precios.gasLP.precio).not.toBe(999);
 });

 it("desempata dos resoluciones del mismo día por número",()=>{
  const mismoDia={
   value:[
    ...HISTORY.value,
    row({producto:"Gasolina RON 95",precioFinal:770,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0066-IE-2026"}),
    row({producto:"Gasolina RON 95",precioFinal:777,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0067-IE-2026"}),
   ],
  };
  expect(extraerPrecios(mismoDia,"2026-12-23").super.resolucion).toBe("RE-0067-IE-2026");
 });
});
