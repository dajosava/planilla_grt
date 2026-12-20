import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabase, configured } from "./supabase/server";
import { errorDetail, serverError, serverLog } from "./server-log";
export const requireRole = cache(async function requireRole(
 role: "admin" | "kiosk",
 opts?: {unauthRedirect?: string},
) {
 const started=Date.now();
 // Sin sesión → home por defecto (no revelar la ruta del login admin).
 if (!configured()) {
  serverError("auth","not_configured",{role});
  redirect(opts?.unauthRedirect ?? "/");
 }
 const client = await supabase();
 const {data, error} = await client.auth.getUser();
 if (error || !data.user) {
  serverError("auth","no_session",{role,ms:Date.now()-started,...errorDetail(error??{message:"sin usuario"})});
  redirect(opts?.unauthRedirect ?? "/");
 }
 const {data: profile, error: profileError} = await client.from("profiles").select("role, display_name").eq("id",data.user.id).single();
 if (profileError) serverError("auth","profile_read_failed",{role,ms:Date.now()-started,...errorDetail(profileError)});
 if (!profile || profile.role !== role) {
  serverError("auth","role_mismatch",{wanted:role,got:profile?.role??null,ms:Date.now()-started});
  redirect("/acceso-denegado");
 }
 serverLog("auth","ok",{role,ms:Date.now()-started});
 return {client, user: data.user, profile};
});

/** APIs de archivos/reportes: 401/403 en vez de redirect HTML. */
export async function requireAdminApi(){
 if(!configured())return {error:new Response("No autorizado",{status:401})};
 const client=await supabase();
 const {data,error}=await client.auth.getUser();
 if(error||!data.user)return {error:new Response("No autorizado",{status:401})};
 const {data:profile}=await client.from("profiles").select("role, display_name").eq("id",data.user.id).single();
 if(!profile||profile.role!=="admin")return {error:new Response("No autorizado",{status:403})};
 return {client,user:data.user,profile};
}
