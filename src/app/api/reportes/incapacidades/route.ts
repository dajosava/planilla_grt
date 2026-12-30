import {requireAdminApi} from "@/lib/auth";
import {isCompany} from "@/lib/companies";
import {monthRange,monthlyIncapacityReport,monthlyReportCsv} from "@/lib/incapacities";
import {loadIncapacities} from "@/lib/incapacities-data";

export async function GET(req:Request){
 const auth=await requireAdminApi();
 if("error" in auth)return auth.error;
 const url=new URL(req.url);
 const month=url.searchParams.get("mes")??"";
 const company=url.searchParams.get("empresa")??"";
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||(company&&!isCompany(company)))return new Response("Filtros inválidos",{status:400});
 const {records,error}=await loadIncapacities(auth.client,monthRange(month));
 if(error)return new Response("No se pudo generar el reporte",{status:500});
 return new Response(monthlyReportCsv(monthlyIncapacityReport(records,month,company||undefined),month),{headers:{
  "Content-Type":"text/csv; charset=utf-8",
  "Content-Disposition":`attachment; filename="incapacidades-${month}${company?"-"+company:""}.csv"`,
  "Cache-Control":"private, no-store",
 }});
}
