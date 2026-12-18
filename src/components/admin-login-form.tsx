"use client";

import {useActionState,useState} from "react";
import {ArrowRight,Eye,EyeOff,Lock,Mail} from "lucide-react";
import {kioskLogin,login} from "@/app/login/actions";
import type {ActionState} from "@/components/action-form";

export function AdminLoginForm({mode="admin"}:{mode?:"admin"|"kiosk"}){
 const [state,formAction,pending]=useActionState(mode==="kiosk"?kioskLogin:login,{} as ActionState);
 const [showPass,setShowPass]=useState(false);

 return (
  <form action={formAction} className="admin-login-form" autoComplete="on">
   <label className="admin-login-field">
    <span className="admin-login-field-label">Correo</span>
    <span className="admin-login-input-wrap">
     <Mail className="admin-login-input-icon" size={16} aria-hidden="true"/>
     <input
      name="email"
      type="email"
      autoComplete="username"
      placeholder="nombre@correo.com"
      required
      disabled={pending}
     />
    </span>
   </label>

   <div className="admin-login-field">
    <label className="admin-login-field-label" htmlFor="admin-login-password">Contraseña</label>
    <div className="admin-login-pass-wrap">
     <Lock className="admin-login-input-icon" size={16} aria-hidden="true"/>
     <input
      id="admin-login-password"
      name="password"
      type={showPass?"text":"password"}
      autoComplete="current-password"
      placeholder="Su contraseña"
      required
      disabled={pending}
     />
     <button
      type="button"
      className="admin-login-pass-toggle"
      onClick={()=>setShowPass(v=>!v)}
      aria-label={showPass?"Ocultar contraseña":"Mostrar contraseña"}
      disabled={pending}
     >
      {showPass?<EyeOff size={15} aria-hidden="true"/>:<Eye size={15} aria-hidden="true"/>}
      <span>{showPass?"Ocultar":"Ver"}</span>
     </button>
    </div>
   </div>

   <p className="admin-login-hint">
    {mode==="kiosk"?"Use la cuenta asignada a la tablet de marcación.":"Si olvidó la clave, consulte al administrador."}
   </p>

   {state.error?(
    <p role="alert" className="alert error admin-login-alert">{state.error}</p>
   ):null}

   <button type="submit" className="admin-login-submit" disabled={pending}>
    <span>{pending?"Ingresando…":"Ingresar"}</span>
    {!pending?<ArrowRight size={16} aria-hidden="true"/>:null}
   </button>
  </form>
 );
}
