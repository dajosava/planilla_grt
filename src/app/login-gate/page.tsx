import type {Metadata} from "next";
import {AdminLoginForm} from "@/components/admin-login-form";
import {AdminLoginShell} from "@/components/admin-login-shell";
import {configured} from "@/lib/supabase/server";

export const metadata:Metadata={
 title:"Ingreso al panel administrativo",
 robots:{index:false,follow:false},
};

// El login no puede prerenderizarse: Netlify lo cacheaba y la sesión no quedaba ligada al request.
export const dynamic="force-dynamic";

/**
 * Ruta interna reescrita desde ADMIN_LOGIN_PATH (p. ej. /acceso-grt-7k2m).
 * app/login/page.tsx permanece como redirect público a home.
 */
export default function LoginGate(){
 const ready=configured();
 return (
  <AdminLoginShell ready={ready}>
   <AdminLoginForm/>
  </AdminLoginShell>
 );
}
