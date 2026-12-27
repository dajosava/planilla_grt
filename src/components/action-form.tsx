"use client";
import {useActionState,type ReactNode} from "react";
export type ActionState={error?:string;success?:string;id?:string;redirectTo?:"/admin"|"/marcacion"};
export function ActionForm({action,children,submit="Guardar",className,icon}:{action:(state:ActionState,form:FormData)=>Promise<ActionState>;children:React.ReactNode;submit?:string;className?:string;icon?:ReactNode}){
 const [state,formAction,pending]=useActionState(action,{});
 return <form action={formAction} className={["form-grid",className].filter(Boolean).join(" ")}>{children}<div className="form-footer">{state.error&&<p role="alert" className="alert error">{state.error}</p>}{state.success&&<p role="status" className="alert success">{state.success}</p>}<button disabled={pending}>{icon}{pending?"Procesando…":submit}</button></div></form>;
}
