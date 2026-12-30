import {beforeEach,describe,expect,it,vi} from "vitest";
import {GET} from "../src/app/api/manuales/[id]/route";
import {MANUALS,manualUrl} from "../src/lib/manuals";
import {requireAdminApi} from "@/lib/auth";

vi.mock("@/lib/auth",()=>({requireAdminApi:vi.fn()}));
const auth=vi.mocked(requireAdminApi) as unknown as ReturnType<typeof vi.fn>;
const get=(id:string,download=false)=>GET(new Request("http://x"+manualUrl(id,download)),{params:Promise.resolve({id})});

describe("manuales",()=>{
 beforeEach(()=>{auth.mockResolvedValue({});});
 it("exige sesión de administrador",async()=>{
  auth.mockResolvedValue({error:new Response("No autorizado",{status:401})});
  expect((await get("incapacidades")).status).toBe(401);
 });
 it.each(MANUALS.map(m=>m.id))("entrega el PDF de %s",async id=>{
  const res=await get(id);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("application/pdf");
  expect(res.headers.get("content-disposition")).toMatch(/^inline;/);
  expect(Buffer.from(await res.arrayBuffer()).subarray(0,4).toString()).toBe("%PDF");
 });
 it("permite descargar",async()=>{
  expect((await get("incapacidades",true)).headers.get("content-disposition")).toBe('attachment; filename="manual-incapacidades.pdf"');
 });
 it("no entrega archivos fuera del catálogo",async()=>{
  for(const id of ["seguridad","../seguridad.md","constructor"])expect((await get(id)).status).toBe(404);
 });
});
