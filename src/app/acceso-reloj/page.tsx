import type {Metadata} from "next";
import {redirect} from "next/navigation";
import {AdminLoginForm} from "@/components/admin-login-form";
import {configured,supabase} from "@/lib/supabase/server";

export const metadata:Metadata={
 title:"Acceso al reloj de marcación",
 robots:{index:false,follow:false},
};

export default async function KioskLoginPage(){
 if(configured()){
  const client=await supabase();
  const {data}=await client.auth.getUser();
  if(data.user){
   const {data:profile}=await client.from("profiles").select("role").eq("id",data.user.id).single();
   if(profile?.role==="kiosk")redirect("/marcacion");
  }
 }

 return (
  <main className="auth-center">
   <section className="auth-form-box kiosk-login-card">
    <img src="/logo-grt.png" alt="Gasolinera Río Tempisque" className="auth-logo" width={200} height={112}/>
    <h1>Acceso al reloj</h1>
    <p className="muted">Inicia sesión con la cuenta asignada a la tablet.</p>
    {configured()?(
     <AdminLoginForm mode="kiosk"/>
    ):(
     <p className="alert error" role="alert">El sistema de acceso no está configurado.</p>
    )}
   </section>
  </main>
 );
}
