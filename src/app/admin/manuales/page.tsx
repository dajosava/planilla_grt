import {requireRole} from "@/lib/auth";
import {ManualsLibrary} from "@/components/manuals";

export default async function Page(){
 await requireRole("admin");
 return <ManualsLibrary/>;
}
