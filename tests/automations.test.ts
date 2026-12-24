import {describe,expect,it} from "vitest";
import {PDFDocument} from "pdf-lib";
import {nextAutomationDate} from "../src/lib/automations";
import {
 complaintsCoverDate,
 complaintsLetterDate,
 complaintsReportFileName,
 isComplaintsReport,
 prepareAutomationDocument,
 stampComplaintsReportDate,
} from "../src/lib/complaints-report";

describe("agenda de automatizaciones",()=>{
 it("programa dos envíos al año en la fecha más cercana",()=>{
  const schedule={frequency:"semiannual" as const,runOn:null,month:1,day:15,monthB:7,dayB:15};
  expect(nextAutomationDate(schedule,"2026-12-23")).toBe("2027-01-15");
  expect(nextAutomationDate(schedule,"2027-01-15")).toBe("2027-01-15");
  expect(nextAutomationDate(schedule,"2027-01-15",true)).toBe("2027-07-15");
  expect(nextAutomationDate(schedule,"2027-07-16")).toBe("2028-01-15");
 });

 it("ajusta el día cuando el mes es más corto",()=>{
  const schedule={frequency:"monthly" as const,runOn:null,month:null,day:31,monthB:null,dayB:null};
  expect(nextAutomationDate(schedule,"2026-02-01")).toBe("2026-02-28");
  expect(nextAutomationDate(schedule,"2026-02-28",true)).toBe("2026-03-31");
 });

 it("cierra una automatización de una sola vez después del envío",()=>{
  const schedule={frequency:"once" as const,runOn:"2026-12-23",month:null,day:null,monthB:null,dayB:null};
  expect(nextAutomationDate(schedule,"2026-12-23")).toBe("2026-12-23");
  expect(nextAutomationDate(schedule,"2026-12-23",true)).toBeNull();
 });
});

describe("fecha del reporte de quejas",()=>{
 it("arma la fecha de la carta y de la portada con el día de envío",()=>{
  expect(complaintsLetterDate("2026-12-23")).toBe("23 de diciembre de 2026");
  expect(complaintsCoverDate("2026-12-23")).toBe("23/12/2026");
  expect(complaintsLetterDate("2027-01-05")).toBe("05 de enero de 2027");
 });

 it("reconoce el reporte de quejas y actualiza el nombre del archivo enviado",()=>{
  const stored="Informe quejas y denuncias, Gasolinera Río Tempisque 07 agosto 2026, firmado.pdf";
  expect(isComplaintsReport(stored,"application/pdf")).toBe(true);
  expect(isComplaintsReport("Patente municipal.pdf","application/pdf")).toBe(false);
  expect(complaintsReportFileName(stored,"2026-12-23")).toBe("Informe quejas y denuncias, Gasolinera Río Tempisque 23 diciembre 2026, firmado.pdf");
 });

 it("deja igual un documento que no es el reporte de quejas",async()=>{
  const bytes=Buffer.from("contenido");
  const prepared=await prepareAutomationDocument(bytes,"Patente municipal.pdf","application/pdf","2026-12-23");
  expect(prepared.fileName).toBe("Patente municipal.pdf");
  expect(prepared.bytes.equals(bytes)).toBe(true);
 });

 it("rechaza un PDF de quejas que no trae las fechas del reporte",async()=>{
  const pdf=await PDFDocument.create();
  for(let i=0;i<6;i++)pdf.addPage([612,792]);
  await expect(stampComplaintsReportDate(await pdf.save(),"2026-12-23")).rejects.toThrow("El reporte de quejas no tiene el formato esperado.");
 });
});
