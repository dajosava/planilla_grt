import type {NextConfig} from "next";
import {withSerwist} from "@serwist/turbopack";
import {securityHeaders} from "./src/lib/security-headers";

const nextConfig:NextConfig={
 poweredByHeader:false,
 experimental:{
  serverActions:{bodySizeLimit:"6mb"},
 },
 outputFileTracingIncludes:{
  "/admin/automatizacion":["./src/lib/fonts/**/*"],
  "/api/admin/automatizacion/**":["./src/lib/fonts/**/*"],
  "/api/documentacion/**":["./src/lib/fonts/**/*"],
  "/api/manuales/**":["./docs/manuales/*.pdf","./docs/manual-incapacidades/manual-incapacidades.pdf"],
 },
 async headers(){
  return [{
   source:"/:path*",
   headers:securityHeaders(),
  }];
 },
};

export default withSerwist(nextConfig);
