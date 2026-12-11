"use server";
import {redirect,RedirectType} from "next/navigation";
import {adminLoginPath} from "@/lib/admin-access";
import {supabase} from "@/lib/supabase/server";
import type {ActionState} from "@/components/action-form";

export async function login(_:ActionState,form:FormData):Promise<ActionState>{
 const email=String(form.get("email")??"").trim();
 const password=String(form.get("password")??"");
 if(!email||!password)return {error:"Ingresa tu correo y contraseña."};
 const client=await supabase();
 const {error}=await client.auth.signInWithPassword({email,password});
 if(error)return {error:"No se pudo iniciar sesión. Revisa tus credenciales."};
 const {data}=await client.from("profiles").select("role").single();
 // replace: evita que el gesto atrás de la tablet vuelva al login.
 redirect(data?.role==="kiosk"?"/marcacion":"/admin",RedirectType.replace);
}

export async function kioskLogin(_:ActionState,form:FormData):Promise<ActionState>{
 const email=String(form.get("email")??"").trim();
 const password=String(form.get("password")??"");
 if(!email||!password)return {error:"Ingresa el correo y la contraseña del reloj."};
 const client=await supabase();
 const {data:auth,error}=await client.auth.signInWithPassword({email,password});
 if(error||!auth.user)return {error:"No se pudo iniciar sesión. Revisa las credenciales del reloj."};
 const {data:profile}=await client.from("profiles").select("role").eq("id",auth.user.id).single();
 if(profile?.role!=="kiosk"){
  await client.auth.signOut();
  return {error:"Esta cuenta no está autorizada para la pantalla de marcación."};
 }
 redirect("/marcacion",RedirectType.replace);
}

export async function logout(){
 const client=await supabase();
 await client.auth.signOut();
 // Vuelve al login oculto (admin/kiosk), no a la home de marcación.
 redirect(adminLoginPath(),RedirectType.replace);
}
