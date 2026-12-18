import type {Metadata,Viewport} from "next";
import {KioskLock} from "@/components/kiosk-lock";

export const metadata:Metadata={
 title:"Operaciones",
 applicationName:"Tareas GRT",
 manifest:"/operaciones/manifest.webmanifest",
 robots:{index:false,follow:false},
 appleWebApp:{
  capable:true,
  statusBarStyle:"black-translucent",
  title:"Tareas GRT",
 },
};

export const viewport:Viewport={
 themeColor:"#151517",
 colorScheme:"dark",
 width:"device-width",
 initialScale:1,
 minimumScale:1,
 maximumScale:1,
 userScalable:false,
 viewportFit:"cover",
};

export default function OperacionesLayout({children}:{children:React.ReactNode}){
 return <KioskLock>{children}</KioskLock>;
}
