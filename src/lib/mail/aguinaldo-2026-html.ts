import {money} from "@/lib/format";

function esc(value:string){
 return value
  .replace(/&/g,"&amp;")
  .replace(/</g,"&lt;")
  .replace(/>/g,"&gt;")
  .replace(/"/g,"&quot;");
}

export type Aguinaldo2026EmailInput={
 employeeName:string;
 employeeCode:string;
 company:string;
 position:string;
 amountCents:number;
};

/** Plantilla temporal solicitada para enviar comprobantes manuales de Aguinaldo 2026. */
export function buildAguinaldo2026EmailHtml(
 input:Aguinaldo2026EmailInput,
):{subject:string;html:string;text:string;netPay:string}{
 const amount=money(Math.max(0,Math.round(input.amountCents)));
 const subject=`Comprobante de Aguinaldo 2026 · ${input.employeeName}`;

 const html=`<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width"/></head>
<body style="margin:0;padding:24px;background:#0A1628;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
 <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
  <div style="background:#0E7C4A;color:#fff;padding:20px 24px">
   <p style="margin:0;font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.9">Gasolinera Río Tempisque · ${esc(input.company)}</p>
   <h1 style="margin:7px 0 0;font-size:22px">Comprobante de Aguinaldo 2026</h1>
  </div>
  <div style="padding:24px">
   <p style="margin:0 0 18px;font-size:14px;color:#334155">Hola <strong>${esc(input.employeeName)}</strong>, este es tu comprobante de aguinaldo correspondiente al año 2026.</p>
   <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px">
    <tr><td style="padding:6px 0;color:#64748b">Código</td><td style="padding:6px 0;text-align:right"><strong>${esc(input.employeeCode)}</strong></td></tr>
    <tr><td style="padding:6px 0;color:#64748b">Sociedad</td><td style="padding:6px 0;text-align:right"><strong>${esc(input.company)}</strong></td></tr>
    <tr><td style="padding:6px 0;color:#64748b">Puesto</td><td style="padding:6px 0;text-align:right"><strong>${esc(input.position||"—")}</strong></td></tr>
    <tr><td style="padding:6px 0;color:#64748b">Período</td><td style="padding:6px 0;text-align:right"><strong>01-12-2025 al 30-11-2026</strong></td></tr>
   </table>
   <div style="background:#ecfdf5;border:1px solid #86efac;border-radius:10px;padding:18px;margin-bottom:18px;text-align:center">
    <p style="margin:0;font-size:13px;color:#166534">Aguinaldo a pagar</p>
    <p style="margin:5px 0 0;font-size:28px;font-weight:700;color:#0E7C4A">${esc(amount)}</p>
   </div>
   <p style="margin:0;font-size:12px;line-height:1.55;color:#64748b">Este comprobante es informativo y corresponde al pago de aguinaldo del período indicado.</p>
   <p style="margin:18px 0 0;font-size:11px;color:#94a3b8">Gasolinera Río Tempisque · Pueblo Viejo, Nicoya.</p>
  </div>
 </div>
</body>
</html>`;

 const text=[
  "Comprobante de Aguinaldo 2026 — Gasolinera Río Tempisque",
  `Colaborador: ${input.employeeName} (${input.employeeCode})`,
  `Sociedad: ${input.company}`,
  "Período: 01-12-2025 al 30-11-2026",
  `Aguinaldo a pagar: ${amount}`,
 ].join("\n");

 return {subject,html,text,netPay:amount};
}
