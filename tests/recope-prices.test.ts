import {describe,expect,it} from "vitest";
import {formatColonPrice,formatRecopeDate,parseRecopeConsumerPrices} from "../src/lib/recope-prices";

const SAMPLE=[
 {fecha:"20261209",fechaupd:"2026/12/23",id:"000000000000080018",impuesto:"270.7500 ",margenpromedio:"71.1145 ",nomprod:"GASOLINA SUPER ( SUPERIOR )",preciototal:"777.0000 ",precsinimp:"434.9200 ",tipo:"CF"},
 {fecha:"20261209",fechaupd:"2026/12/23",id:"000000000000080019",impuesto:"258.5000 ",margenpromedio:"71.1145 ",nomprod:"GASOLINA PLUS 91 ( REGULAR )",preciototal:"704.0000 ",precsinimp:"374.5400 ",tipo:"CF"},
 {fecha:"20261209",fechaupd:"2026/12/23",id:"000000000000080024",impuesto:"73.7500 ",margenpromedio:"71.1145 ",nomprod:"KEROSENE",preciototal:"709.0000 ",precsinimp:"564.2000 ",tipo:"CF"},
 {fecha:"20261209",fechaupd:"2026/12/23",id:"000000000000080067",impuesto:"153.2500 ",margenpromedio:"71.1145 ",nomprod:"DIESEL 50",preciototal:"798.0000 ",precsinimp:"573.4000 ",tipo:"CF"},
];

describe("parseRecopeConsumerPrices",()=>{
 it("lee Súper, Regular y Diésel desde preciototal e ignora kerosene",()=>{
  expect(parseRecopeConsumerPrices(SAMPLE)).toEqual({
   super:777,
   regular:704,
   diesel:798,
   effectiveFrom:"2026-12-09",
   updatedAt:"2026-12-23",
  });
 });

 it("acepta el nombre del producto si el id cambia",()=>{
  const renamed=SAMPLE.map(row=>row.nomprod==="DIESEL 50"?{...row,id:"nuevo"}:row);
  expect(parseRecopeConsumerPrices(renamed)?.diesel).toBe(798);
 });

 it("rechaza respuestas incompletas o precios inválidos",()=>{
  expect(parseRecopeConsumerPrices(null)).toBeNull();
  expect(parseRecopeConsumerPrices(SAMPLE.filter(row=>row.nomprod!=="DIESEL 50"))).toBeNull();
  expect(parseRecopeConsumerPrices(SAMPLE.map(row=>row.nomprod.startsWith("GASOLINA SUPER")?{...row,preciototal:"0"}:row))).toBeNull();
 });
});

describe("formato de precios RECOPE",()=>{
 it("muestra colones enteros y fechas de vigencia",()=>{
  expect(formatColonPrice(777)).toMatch(/777/);
  expect(formatRecopeDate("2026-12-09")).toMatch(/2026/);
 });
});
