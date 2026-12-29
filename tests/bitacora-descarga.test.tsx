/** @vitest-environment jsdom */
import {useState} from "react";
import {cleanup,render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {afterEach,describe,expect,it,vi} from "vitest";
import {BitacoraDescarga} from "../src/components/bitacora-descarga";
import {BitacoraPrintSheet} from "../src/components/bitacora-print-sheet";
import {descargaTankKeys,emptyPayload,formatLitros,mergePayload,missingFields,progressOf,type BitacoraPayload} from "../src/lib/bitacoras";

afterEach(()=>cleanup());
const base=()=>({...emptyPayload("Ana","2026-12-28"),horaInicio:"08:00",horaFin:"09:00"});

function setup(locked=false,initial:BitacoraPayload=base()){
 const seen={payload:initial};
 function Host(){
  const [p,setP]=useState(initial);
  return <BitacoraDescarga payload={p} locked={locked} hasPhoto={false} onPhoto={onPhoto} onChange={descarga=>{seen.payload={...p,descarga};setP(seen.payload);}}/>;
 }
 const onPhoto=vi.fn();
 render(<Host/>);
 return {user:userEvent.setup(),seen,onPhoto};
}
const legacyTanks=(value="")=>Object.fromEntries([1,2,3,4,5,6].map(n=>[String(n),{producto:n<=2?"Diésel":n<=4?"Regular":"Súper",inicial:value,final:value}]));

describe("descarga de combustible",()=>{
 it("completa la bitácora guardando en los campos existentes",async()=>{
  const {user,seen,onPhoto}=setup();
  expect(screen.getAllByRole("button",{name:/Tanque 1/})).toHaveLength(1);
  await user.click(screen.getByRole("button",{name:/Seguridad y cisterna/}));
  await user.click(screen.getByRole("button",{name:/Foto de seguridad/}));
  expect(onPhoto).toHaveBeenCalled();
  await user.click(screen.getByRole("button",{name:"Todo OK"}));
  await user.click(screen.getByRole("button",{name:"Guardar"}));
  for(const name of [/Tanque 1 · Diésel,/,/Tanque 2 · Regular,/,/Tanque 3 · Súper,/]){
   await user.click(screen.getByRole("button",{name}));
   const d=within(screen.getByRole("dialog"));
   await user.type(d.getByLabelText("Inicial (L)"),"10000");
   await user.type(d.getByLabelText("Final (L)"),"15000");
   await user.click(d.getByRole("button",{name:"Todo OK"}));
   await user.click(d.getByRole("button",{name:"Guardar"}));
  }
  await user.type(screen.getByLabelText("Lectura inicial (L)"),"10000");
  await user.type(screen.getByLabelText("Recibido RECOPE (L)"),"5000");
  await user.type(screen.getByLabelText("Lectura final (L)"),"15000");
  await user.type(screen.getByLabelText("Venta en descarga (L)"),"0");
  expect(screen.getByText("Cuadrado")).toBeInTheDocument();
  await user.type(screen.getByLabelText("Venta en descarga (L)"),"{Backspace}80");
  expect(screen.getByText("Diferencia")).toBeInTheDocument();
  expect(seen.payload.descarga.muestras["Plus 91"]).toEqual({sedimentos:"no",agua:"no",color:"OK"});
  const reloaded=mergePayload(base(),seen.payload);
  expect(missingFields("descarga_combustible",reloaded,true)).toEqual([]);
  expect(progressOf("descarga_combustible",reloaded,true,"in_progress")).toBe(100);
 });

 it("descarta cambios al cancelar y marca observaciones",async()=>{
  const {user,seen}=setup();
  await user.click(screen.getByRole("button",{name:/Diésel,/}));
  await user.type(screen.getByLabelText("Inicial (L)"),"100");
  await user.click(screen.getByRole("button",{name:"Cancelar"}));
  expect(seen.payload.descarga.tanques["1"].inicial).toBe("");
  await user.click(screen.getByRole("button",{name:/Diésel,/}));
  await user.type(screen.getByLabelText("Inicial (L)"),"100");
  await user.type(screen.getByLabelText("Final (L)"),"200");
  await user.click(screen.getByRole("button",{name:"Todo OK"}));
  await user.click(within(screen.getByRole("group",{name:"Agua"})).getByRole("button",{name:"SÍ"}));
  await user.click(screen.getByRole("button",{name:"Guardar"}));
  expect(screen.getByRole("button",{name:/Diésel, observación/})).toBeInTheDocument();
 });

 it("bloquea la edición en bitácoras cerradas",async()=>{
  const {user}=setup(true);
  await user.click(screen.getByRole("button",{name:/Súper,/}));
  expect(screen.getByLabelText("Inicial (L)")).toBeDisabled();
  expect(screen.queryByRole("button",{name:"Guardar"})).toBeNull();
  expect(screen.queryByRole("button",{name:"Todo OK"})).toBeNull();
 });

 it("conserva los 6 tanques de registros anteriores",async()=>{
  const wrap=(v:string)=>({descarga:{...base().descarga,tanques:legacyTanks(v)}});
  expect(descargaTankKeys(mergePayload(base(),wrap("")))).toHaveLength(3);
  const old=mergePayload(base(),mergePayload(base(),wrap("500")));
  expect(descargaTankKeys(old)).toHaveLength(6);
  const {user}=setup(false,old);
  await user.click(screen.getByRole("button",{name:/Súper,/}));
  expect(screen.getAllByLabelText("Inicial (L)")).toHaveLength(2);
  cleanup();
  render(<BitacoraPrintSheet kind="descarga_combustible" runDate="2026-12-01" employeeName="Ana" employeeCode="1" payload={wrap("500")} office={null} signatureEmployee={null} signatureSupervisor={null} photos={{}}/>);
  expect(screen.getByRole("cell",{name:"6"})).toBeInTheDocument();
 });

 it("formatea litros",()=>{
  expect(formatLitros(12345.5,true)).toBe("+12\u00a0345,5");
  expect(formatLitros(-20,true)).toBe("-20");
  expect(formatLitros(0,true)).toBe("0");
 });
});
