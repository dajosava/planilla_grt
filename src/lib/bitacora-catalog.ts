import "server-only";
import type {SupabaseClient} from "@supabase/supabase-js";
import {mergeBitacoraCatalog,type BitacoraCatalogItem,type BitacoraCatalogOverride} from "@/lib/bitacoras";

export async function loadBitacoraCatalog(client:SupabaseClient):Promise<BitacoraCatalogItem[]>{
 const {data,error}=await client.from("bitacora_catalog")
  .select("kind,number,title,category,frequency,description,active")
  .order("number");
 if(error||!data)return mergeBitacoraCatalog([]);
 return mergeBitacoraCatalog(data as BitacoraCatalogOverride[]);
}
