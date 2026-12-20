import {requireRole} from "@/lib/auth";
import {serverLog} from "@/lib/server-log";
import {logout} from "@/app/login/actions";
import {AdminShell} from "@/components/layout/admin-shell";

export const dynamic="force-dynamic";

export default async function Layout({children}:{children:React.ReactNode}){
 const started=Date.now();
 // Los badges no bloquean el HTML: si el layout espera RPCs lentos, Netlify corta el documento.
 const {profile}=await requireRole("admin");
 serverLog("admin-layout","ok",{ms:Date.now()-started});
 return (
  <AdminShell
   displayName={profile.display_name||"Administrador"}
   logoutAction={logout}
  >
   {children}
  </AdminShell>
 );
}
