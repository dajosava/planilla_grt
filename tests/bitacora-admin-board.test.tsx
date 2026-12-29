/** @vitest-environment jsdom */
import {cleanup,render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {afterEach,describe,expect,it,vi} from "vitest";
import {BitacoraAdminBoard,type BitacoraTemplateOption} from "../src/components/bitacora-admin-board";
import {mergeBitacoraCatalog} from "../src/lib/bitacoras";

afterEach(()=>cleanup());

const ok=()=>vi.fn<(state:unknown,form:FormData)=>Promise<{success:string}>>(async()=>({success:"Listo"}));

function setup(templates:BitacoraTemplateOption[]=[{id:"t1",title:"Apertura",recurrence:"daily",kinds:["medicion_dispensadores","limpieza_trampas"]}]){
 const actions={saveCatalog:ok(),assignTemplate:ok(),assignOne:ok()};
 render(<BitacoraAdminBoard
  catalog={mergeBitacoraCatalog([{kind:"limpieza_trampas",active:false}])}
  ready templates={templates}
  employees={[{id:"e1",full_name:"Ana Rojas",code:"002"}]}
  defaultDate="2026-12-01"
  {...actions}
 />);
 return {user:userEvent.setup(),...actions};
}
const sent=(fn:ReturnType<typeof ok>)=>Object.fromEntries(fn.mock.calls[0][1]);

describe("BitacoraAdminBoard",()=>{
 it("edita una bitácora desde el acordeón de su categoría",async()=>{
  const {user,saveCatalog}=setup();
  expect(screen.getByRole("tab",{name:/Bitácoras actuales/})).toHaveAttribute("aria-selected","true");
  await user.click(screen.getByText("Quincenales",{selector:"#bab-panel-actuales strong"}));
  await user.click(screen.getByRole("button",{name:"Editar Control de Pozos"}));
  await user.click(screen.getByRole("checkbox",{name:"En uso"}));
  await user.click(screen.getByRole("button",{name:"Guardar cambios"}));
  expect(await screen.findByText("Listo")).toBeInTheDocument();
  expect(sent(saveCatalog)).toMatchObject({kind:"control_pozos",category:"Quincenales"});
  expect(sent(saveCatalog).active).toBeUndefined();
 });

 it("asigna la plantilla abierta",async()=>{
  const {user,assignTemplate}=setup();
  await user.click(screen.getByRole("tab",{name:/Asignar plantillas/}));
  const panel=within(screen.getByRole("tabpanel"));
  await user.click(panel.getByText("Apertura"));
  await user.selectOptions(panel.getByRole("combobox"),"e1");
  await user.click(panel.getByRole("button",{name:"Asignar plantilla"}));
  expect(await panel.findByText("Listo")).toBeInTheDocument();
  expect(sent(assignTemplate)).toEqual({template:"t1",employee:"e1",run_date:"2026-12-01"});
 });

 it("asigna una bitácora en uso",async()=>{
  const {user,assignOne}=setup();
  await user.click(screen.getByRole("tab",{name:/Asignar bitácoras/}));
  const panel=within(screen.getByRole("tabpanel"));
  await user.click(panel.getByText("Eventos"));
  expect(panel.queryByRole("radio",{name:/Trampas/})).toBeNull();
  await user.click(panel.getByRole("radio",{name:/Quejas y Denuncias/}));
  await user.selectOptions(panel.getByRole("combobox"),"e1");
  await user.click(panel.getByRole("button",{name:"Asignar bitácora"}));
  expect(await panel.findByText("Listo")).toBeInTheDocument();
  expect(sent(assignOne)).toEqual({kind:"quejas_denuncias",employee:"e1",run_date:"2026-12-01",due_offset_minutes:"1080"});
 });

 it("muestra un aviso cuando no hay plantillas",async()=>{
  const {user}=setup([]);
  await user.click(screen.getByRole("tab",{name:/Asignar plantillas/}));
  expect(screen.getByRole("link",{name:"Ir a Plantillas"})).toHaveAttribute("href","/admin/operaciones/plantillas");
 });
});
