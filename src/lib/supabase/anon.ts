import "server-only";
import {createClient} from "@supabase/supabase-js";
import {configured} from "./server";

/** Cliente sin sesión Auth: panel de tareas (código+PIN) en tablet aparte del reloj. */
export function supabaseAnon(){
 if(!configured())throw new Error("Configura las variables de Supabase en .env.local.");
 return createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
 );
}
