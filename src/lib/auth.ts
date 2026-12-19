import "server-only";
import { redirect } from "next/navigation";
import { supabase, configured } from "./supabase/server";
export async function requireRole(
 role: "admin" | "kiosk",
 opts?: {unauthRedirect?: string},
) {
 // Sin sesión → home por defecto (no revelar la ruta del login admin).
 if (!configured()) redirect(opts?.unauthRedirect ?? "/");
 const client = await supabase();
 const {data, error} = await client.auth.getUser();
 if (error || !data.user) redirect(opts?.unauthRedirect ?? "/");
 const {data: profile} = await client.from("profiles").select("role, display_name").eq("id",data.user.id).single();
 if (!profile || profile.role !== role) redirect("/acceso-denegado");
 return {client, user: data.user, profile};
}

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
