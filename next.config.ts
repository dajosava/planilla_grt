import type {NextConfig} from "next";
import {withSerwist} from "@serwist/turbopack";
import {securityHeaders} from "./src/lib/security-headers";

const nextConfig:NextConfig={
 poweredByHeader:false,
 experimental:{
  serverActions:{bodySizeLimit:"6mb"},
 },
 async headers(){
  return [{
   source:"/:path*",
   headers:securityHeaders(),
  }];
 },
};

export default withSerwist(nextConfig);
