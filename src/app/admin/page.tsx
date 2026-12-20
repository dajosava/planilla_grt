import {AdminResumen} from "@/components/admin-resumen";

export const dynamic="force-dynamic";

/** El HTML del resumen solo monta el panel. Los datos llegan después por API para que Netlify no corte el documento. */
export default function Dashboard(){
 return <AdminResumen/>;
}
