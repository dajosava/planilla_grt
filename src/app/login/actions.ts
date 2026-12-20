"use server";
import {redirect,RedirectType} from "next/navigation";
import {adminLoginPath} from "@/lib/admin-access";
import {supabase} from "@/lib/supabase/server";
import {errorDetail,serverError,serverLog} from "@/lib/server-log";
import type {ActionState} from "@/components/action-form";

export async function login(_:ActionState,form:FormData):Promise<ActionState>{
 const started=Date.now();
 const email=String(form.get("email")??"").trim();
 const password=String(form.get("password")??"");
 if(!email||!password)return {error:"Ingresa tu correo y contraseña."};
 serverLog("login","start",{mode:"admin"});
 try{
  const client=await supabase();
  const {error}=await client.auth.signInWithPassword({email,password});
  if(error){
   serverError("login","auth_failed",{ms:Date.now()-started,...errorDetail(error)});
   const network=error.name==="AuthRetryableFetchError"||error.message==="fetch failed";
   return {error:network?"No se pudo conectar. Intentá de nuevo.":"No se pudo iniciar sesión. Revisa tus credenciales."};
  }
  const {data,error:profileError}=await client.from("profiles").select("role").single();
  if(profileError)serverError("login","profile_read_failed",{ms:Date.now()-started,...errorDetail(profileError)});
  const redirectTo=data?.role==="kiosk"?"/marcacion":"/admin";
  // No usar redirect() aquí: en Netlify el POST del login espera a renderizar
  // /admin y esa carga puede superar el tiempo del rewrite. El cliente navega después.
  serverLog("login","ok",{ms:Date.now()-started,role:data?.role??null,redirectTo});
  return {redirectTo};
 }catch(error){
  serverError("login","exception",{ms:Date.now()-started,...errorDetail(error)});
  throw error;
 }
}

export async function kioskLogin(_:ActionState,form:FormData):Promise<ActionState>{
 const started=Date.now();
 const email=String(form.get("email")??"").trim();
 const password=String(form.get("password")??"");
 if(!email||!password)return {error:"Ingresa el correo y la contraseña del reloj."};
 serverLog("login","start",{mode:"kiosk"});
 try{
  const client=await supabase();
  const {data:auth,error}=await client.auth.signInWithPassword({email,password});
  if(error||!auth.user){
   serverError("login","kiosk_auth_failed",{ms:Date.now()-started,...errorDetail(error??{message:"sin usuario"})});
   const network=error?.name==="AuthRetryableFetchError"||error?.message==="fetch failed";
   return {error:network?"No se pudo conectar. Intentá de nuevo.":"No se pudo iniciar sesión. Revisa las credenciales del reloj."};
  }
  const {data:profile,error:profileError}=await client.from("profiles").select("role").eq("id",auth.user.id).single();
  if(profileError)serverError("login","kiosk_profile_read_failed",{ms:Date.now()-started,...errorDetail(profileError)});
  if(profile?.role!=="kiosk"){
   await client.auth.signOut();
   serverError("login","kiosk_role_rejected",{ms:Date.now()-started,role:profile?.role??null});
   return {error:"Esta cuenta no está autorizada para la pantalla de marcación."};
  }
  serverLog("login","ok",{ms:Date.now()-started,role:"kiosk",redirectTo:"/marcacion"});
  return {redirectTo:"/marcacion"};
 }catch(error){
  serverError("login","kiosk_exception",{ms:Date.now()-started,...errorDetail(error)});
  throw error;
 }
}

export async function logout(){
 const client=await supabase();
 await client.auth.signOut();
 // Vuelve al login oculto (admin/kiosk), no a la home de marcación.
 redirect(adminLoginPath(),RedirectType.replace);
}
