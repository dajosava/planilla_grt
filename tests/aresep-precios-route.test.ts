import {afterEach,describe,expect,it,vi} from "vitest";
import {GET} from "../src/app/api/combustibles/precios/route";
import {resetAresepPriceCache} from "../src/lib/aresep-prices";

const HISTORY={
 value:[
  {producto:"Gasolina RON 95",precioFinal:777,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0067-IE-2026",rige:"True"},
  {producto:"Gasolina RON 91",precioFinal:704,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0067-IE-2026",rige:"True"},
  {producto:"Diésel para uso automotriz de 50 ppm de azufre",precioFinal:798,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0067-IE-2026",rige:"True"},
  {producto:"LPG (70-30)",precioFinal:327,fechaPublicacion:"2026-12-08",fechaRige:"2026-12-09",numeroResolucion:"RE-0067-IE-2026",rige:"True"},
 ],
};

afterEach(()=>{
 resetAresepPriceCache();
 vi.unstubAllGlobals();
 vi.restoreAllMocks();
});

describe("GET /api/combustibles/precios",()=>{
 it("devuelve los cuatro precios y no vuelve a pedir ARESEP el mismo día",async()=>{
  const fetchMock=vi.fn(async()=>new Response(JSON.stringify(HISTORY),{status:200}));
  vi.stubGlobal("fetch",fetchMock);
  const first=await GET();
  const second=await GET();
  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await expect(second.json()).resolves.toMatchObject({
   ok:true,
   super:{precio:777},
   regular:{precio:704},
   diesel:{precio:798},
   gasLP:{precio:327},
  });
 });

 it("responde 502 si ARESEP falla",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>new Response("no",{status:503})));
  const res=await GET();
  expect(res.status).toBe(502);
  await expect(res.json()).resolves.toMatchObject({ok:false});
 });
});
