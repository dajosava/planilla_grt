import {describe,expect,it} from "vitest";
import {contentSecurityPolicy,securityHeaders} from "../src/lib/security-headers";

describe("cabeceras de seguridad",()=>{
 it("incluye CSP con cámara, PWA y self",()=>{
  const csp=contentSecurityPolicy();
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("https://api.open-meteo.com");
  expect(csp).toContain("img-src 'self' data: blob:");
  expect(csp).toContain("worker-src 'self' blob:");
  expect(csp).toContain("media-src 'self' blob:");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
 });
 it("mantiene Permissions-Policy de cámara y nosniff",()=>{
  const headers=Object.fromEntries(securityHeaders().map(h=>[h.key,h.value]));
  expect(headers["Permissions-Policy"]).toContain("camera=(self)");
  expect(headers["X-Content-Type-Options"]).toBe("nosniff");
  expect(headers["X-Frame-Options"]).toBe("DENY");
  expect(headers["Content-Security-Policy"]).toBeTruthy();
 });
});
