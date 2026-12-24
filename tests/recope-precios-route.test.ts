import {afterEach,describe,expect,it,vi} from "vitest";
import {GET} from "../src/app/api/recope/precios/route";

const SAMPLE=[
 {fecha:"20261209",fechaupd:"2026/12/23",id:"000000000000080018",nomprod:"GASOLINA SUPER ( SUPERIOR )",preciototal:"777.0000 "},
 {fecha:"20261209",fechaupd:"2026/12/23",id:"000000000000080019",nomprod:"GASOLINA PLUS 91 ( REGULAR )",preciototal:"704.0000 "},
 {fecha:"20261209",fechaupd:"2026/12/23",id:"000000000000080024",nomprod:"KEROSENE",preciototal:"709.0000 "},
 {fecha:"20261209",fechaupd:"2026/12/23",id:"000000000000080067",nomprod:"DIESEL 50",preciototal:"798.0000 "},
];

afterEach(()=>{
 vi.unstubAllGlobals();
 vi.restoreAllMocks();
});

describe("GET /api/recope/precios",()=>{
 it("devuelve Súper, Regular y Diésel desde RECOPE",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify(SAMPLE),{status:200})));
  const res=await GET();
  expect(res.status).toBe(200);
  await expect(res.json()).resolves.toMatchObject({
   ok:true,
   super:777,
   regular:704,
   diesel:798,
   effectiveFrom:"2026-12-09",
   updatedAt:"2026-12-23",
  });
 });

 it("responde 502 si RECOPE falla",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>new Response("no",{status:503})));
  const res=await GET();
  expect(res.status).toBe(502);
  await expect(res.json()).resolves.toMatchObject({ok:false});
 });
});
