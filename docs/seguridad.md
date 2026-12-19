# Seguridad de la aplicación

Cómo está implementada hoy la seguridad en Gasolinera Río Tempisque: autenticación, autorización, PIN, cookies, RLS, archivos sensibles y cabeceras HTTP.

La clave publicable de Supabase (`NEXT_PUBLIC_SUPABASE_*`) viaja al cliente. Eso es esperado. El control real está en **RLS + RPC `security definer`**, no en ocultar esa clave.

Este documento describe el código del repo. Varias protecciones de PIN y del token de operaciones viven en `supabase/migrations/202612190001_ops_security_hardening.sql` y solo aplican cuando esa migración está corrida en el proyecto de Supabase.

---

## 1. Principio

| Capa | Qué hace |
|---|---|
| Next.js | Pantallas, cookies, cabeceras, APIs de archivos |
| Supabase Auth | Cuentas `admin` y `kiosk` |
| PostgreSQL | Roles, PIN, marcación, tareas, planilla, auditoría |
| RLS | Qué filas puede leer cada sesión Auth |
| RPC | Única vía para PIN, marcas, sesión de tareas y cierres |

Las reglas de dinero, PIN, asistencia y permisos se validan en SQL. La UI no es la autoridad.

---

## 2. Actores

| Actor | Cómo entra | Qué puede hacer |
|---|---|---|
| Anónimo | Sin login | Home, `/acceso-reloj`, `/acceso-tareas`. Tras código+PIN válido: panel de tareas |
| Kiosk | Auth + `profiles.role = kiosk` + `devices.active` | `/marcacion`. No lee empleados, hashes, fotos ni planilla |
| Empleado (ops) | Código + PIN de 4 dígitos | Solo **sus** tareas del día, checklist, evidencia e incidente |
| Admin | Auth + `profiles.role = admin` | `/admin/*`, PII, fotos, planilla, auditoría |

Un usuario Auth sin fila en `profiles`, o con rol distinto, no entra a admin ni al reloj (`requireRole` → `/acceso-denegado`).

---

## 3. Superficie de rutas

### Públicas / tablet

| Ruta | Control |
|---|---|
| `/` | Home. Solo enlaces a marcación y tareas |
| `/acceso-reloj` | Login de la cuenta kiosk |
| `/marcacion` | `requireRole("kiosk")` |
| `/marcacion/preview` | Solo `NODE_ENV=development`; fuera de eso, 404 |
| `/acceso-tareas` | Código + PIN. No exige sesión kiosk |
| `/operaciones` | Cookie `grt_ops_session` válida |
| `/api/health` | Ping público. Sin datos |

### Login oculto

- `/login` y `/login-gate` redirigen a `/` (`src/proxy.ts`).
- El formulario real está en `/<ADMIN_LOGIN_PATH>` (rewrite interno).
- Sin sesión, `/admin` redirige a `/` y no revela la ruta de login.
- Detalle: [`docs/acceso-admin-oculto.md`](acceso-admin-oculto.md).

### Admin

`src/app/admin/layout.tsx` exige rol `admin`. Incluye empleados, asistencia, ausencias, operaciones, incidentes, planilla, aguinaldo, auditoría y recordatorios.

---

## 4. Autenticación Auth (admin y kiosk)

- Supabase Auth con correo y contraseña.
- Sesión SSR en cookies (`@supabase/ssr`). `src/proxy.ts` refresca claims.
- Tras login: kiosk → `/marcacion`; admin → `/admin`.
- El login de `/acceso-reloj` rechaza cuentas que no sean `kiosk`.
- Logout vuelve a `/<ADMIN_LOGIN_PATH>`.
- `profiles.role` no se puede cambiar desde kiosk (RLS + test de BD).

La app **no** usa `service_role` en el cliente ni en las rutas normales. El cliente de tareas es anónimo (`src/lib/supabase/anon.ts`).

---

## 5. PIN de empleado

- PIN de 4 dígitos.
- Se guarda solo el hash bcrypt en `employee_secrets` (`extensions.crypt` + `gen_salt('bf', 10)`).
- `employee_secrets` tiene RLS y **no** tiene `GRANT` a `anon` ni `authenticated`. Solo lo leen RPC `security definer`.
- El PIN no se escribe en `audit_log`.
- El cliente no persiste el PIN: viaja al RPC y se valida en servidor.

### Rate limit de PIN

Hay dos contadores. Ambos: **10 fallos** y **15 minutos**.

**1. Tablet del reloj** (`devices.failed_attempts`)

- Solo aplica a `register_punch`.
- Tras 10 fallos: `Terminal bloqueada temporalmente...`.
- Un PIN correcto en el reloj reinicia el contador del dispositivo.

**2. Código de empleado** (`pin_attempt_guards`) — migración `202612190001`

- Aplica a `register_punch` **y** a `ops_start_session`.
- Los fallos se suman entre reloj y panel de tareas.
- Tras 10 fallos de ese código: `Código bloqueado temporalmente...`.
- Un PIN correcto borra el contador de ese código.
- Un código bloqueado no impide que **otro** empleado marque o entre a tareas.
- La tabla no es legible por la API (RLS, sin GRANT).

No hay rate limit por IP ni sobre el login Auth de admin/kiosk.

---

## 6. Reloj de marcación

`register_punch` / `register_punch_with_photo`:

- Exige sesión kiosk y dispositivo activo.
- Hora de servidor, salvo cola offline acotada (máx. 72 h, no futuro > 2 min).
- Idempotencia por UUID (`requestId`).
- Foto JPEG ≤ 200 KB en `punch_photos` (bytea). Si la foto falla, la marca igual puede quedar válida.
- Retención de fotos: 30 días, al marcar.
- Kiosk no puede `SELECT` fotos: RLS `admin_read`.

---

## 7. Sesión del panel de tareas

Flujo: código+PIN → RPC `ops_start_session` → cookie `grt_ops_session`.

| Propiedad | Valor |
|---|---|
| Cookie | `grt_ops_session` |
| Flags | `httpOnly`, `SameSite=Lax`, `Secure` en producción, `path=/` |
| Duración | 8 horas (cookie y `ops_sessions.expires_at`) |
| Token en BD | SHA-256 del token (migración `202612190001`). El cliente sigue usando el valor original |
| Cierre | `ops_end_session` borra la fila; logout borra la cookie |

RPCs de operaciones concedidos a `anon` y `authenticated`:

- `ops_start_session`, `ops_end_session`
- `ops_list_my_tasks`, `ops_toggle_checklist`, `ops_complete_task`
- `ops_report_incident`, `ops_list_active_incidents`

Cada RPC de trabajo llama `ops_current_employee(token)`: token hasheado + no vencido.

Autorización de tareas:

- `ops_list_my_tasks` solo devuelve tareas **asignadas** a ese empleado, del día.
- `ops_toggle_checklist` y `ops_complete_task` rechazan tareas de otro empleado.

Para envíos grandes con foto, el token también se copia a `sessionStorage` (`grt_ops_client_token`) y las Server Actions aceptan ese respaldo si no llega la cookie. La cookie sigue siendo `httpOnly`; el respaldo existe para no romper el envío de evidencias.

`ops_sessions` no tiene lectura directa para usuarios de API.

Si hay sesión Auth, `ops_start_session` solo acepta rol `kiosk`. Sin sesión Auth (panel abierto), entra con código+PIN.

---

## 8. RLS y datos sensibles

Patrón general:

1. RLS activo.
2. `REVOKE ALL` a `anon` y `authenticated`.
3. `GRANT SELECT` a `authenticated`.
4. Política `admin_read`: `is_admin()`.

Excepciones conscientes:

- `profiles`: cada usuario lee su propia fila (`own_profile`); admin lee por `is_admin()`.
- `employee_secrets`: nadie de la API lee la tabla.
- `ops_sessions`: sin GRANT de lectura a la API.
- `pin_attempt_guards`: sin GRANT de lectura a la API.
- `stations`: solo admin o kiosk (`staff_read_stations`).
- `punch_photos`: solo admin.

Datos sensibles y dónde viven:

| Dato | Tabla / medio | Quién lo ve por API |
|---|---|---|
| Hash de PIN | `employee_secrets` | Nadie; solo RPC |
| Cédula, correo, salario | `employees` | Admin |
| Fotos de marca | `punch_photos` | Admin, vía `/api/fotos/[id]` |
| Evidencias de tareas | `task_evidence` | Admin, vía `/api/evidencias-tarea/[id]` |
| Evidencias de incidentes | `incident_evidence` | Admin (panel) |
| Preplanilla / aguinaldo | `payroll_*`, `aguinaldo_*` | Admin |
| Token ops | cookie + hash en `ops_sessions` | El empleado dueño de la sesión |
| Auditoría | `audit_log` | Admin |

Las fotos y documentos van en **bytea** en PostgreSQL, no en un bucket público de Storage.

---

## 9. APIs de archivos y reportes

Todas exigen admin con `requireAdminApi()`:

| Ruta | Dato | Sin sesión | Sesión no admin |
|---|---|---|---|
| `/api/fotos/[id]` | JPEG de marcación | 401 | 403 |
| `/api/evidencias-tarea/[id]` | JPEG de tarea | 401 | 403 |
| `/api/documentos/[id]` | Adjunto de recordatorio | 401 | 403 |
| `/api/reportes/[id]` | CSV de planilla cerrada | 401 | 403 |
| `/api/reportes/historial` | CSV de historial | 401 | 403 |
| `/api/admin/kiosk-status` | Presencia de tablets | 401 | 403 |

Además:

- IDs validados como UUID.
- Fotos, evidencias y documentos: `Cache-Control: private, no-store`.
- CSV: `private, no-store`.
- `/api/*` no se cachea en el service worker (`NetworkOnly`).

---

## 10. Cabeceras HTTP

Definidas en `src/lib/security-headers.ts` y aplicadas en `next.config.ts` a `/:path*`.

| Cabecera | Valor |
|---|---|
| `Content-Security-Policy` | `default-src 'self'`; scripts/estilos propios; imágenes `data:`/`blob:` (cámara); `connect-src` self + Supabase; `frame-ancestors 'none'` |
| `Permissions-Policy` | `camera=(self), microphone=(), geolocation=()` |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `same-origin` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Strict-Transport-Security` | Solo producción: 2 años, `includeSubDomains`, `preload` |
| `X-Powered-By` | Desactivado (`poweredByHeader: false`) |

En desarrollo la CSP permite `'unsafe-eval'` por el HMR de Next.js. En producción no.

`src/proxy.ts` marca las respuestas de app como `Cache-Control: private, no-store`.

---

## 11. Auditoría e integridad

- Triggers de auditoría en tablas de negocio (empleados, turnos, planilla, tareas, incidentes, etc.).
- Eventos de asistencia originales no se editan ni se borran desde kiosk.
- Cerrar planilla exige revisión y bloquea cambios posteriores.
- Borrar empleado exige el código correcto y deja rastro en `audit_log`.
- Correcciones de jornada conservan las marcas originales.

---

## 12. PWA y tablet

- Service worker solo en producción.
- Tras un deploy, `skipWaiting` + `clientsClaim` y recarga en kiosco. No hace falta reinstalar la PWA.
- Cola offline de marcas en IndexedDB (incluye PIN en el pendiente local hasta sincronizar). Ver [`docs/marcacion-offline.md`](marcacion-offline.md).
- `/api/health` comprueba salida real a internet.

---

## 13. Qué cubren los tests

`tests/database.test.ts` aplica todas las migraciones en PGlite y comprueba, entre otras cosas:

- Kiosk no lee empleados, hashes ni planillas.
- Kiosk no puede subir su rol a admin ni borrar eventos.
- PIN nulo o incorrecto no marca.
- Bloqueo de tablet tras 10 fallos.
- Bloqueo de código en el panel de tareas tras 10 fallos.
- Token ops hasheado; el token original sigue abriendo la sesión.
- Un empleado no completa la tarea de otro.
- Anónimo no lee PII, hashes, fotos, planilla ni `ops_sessions`.
- Fotos solo en marcas válidas; solo admin las ve.
- Panel de tareas con código+PIN sin sesión kiosk.
- Borrado de empleado en cascada.

`tests/security-headers.test.ts` comprueba CSP y cabeceras base.

Correr: `npm test`.

---

## 14. Secretos y despliegue

Variables (valores reales fuera del repo):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `ADMIN_LOGIN_PATH`
- `EMAILJS_*` si se usa correo

No commitear `.env` / `.env.local`. No entregar `service_role`, PIN reales, cédulas ni fotos reales.

Orden de puesta en producción de este endurecimiento:

1. Aplicar **todas** las migraciones en orden, incluida `202612190001_ops_security_hardening.sql`.
2. Desplegar la app (cabeceras, APIs, cookie).
3. Confirmar en la tablet que marcación y tareas siguen abriendo. Si la PWA no recarga sola, cerrar y abrir.

---

## 15. Límites conocidos

Estas piezas están así a propósito o quedan pendientes:

- El panel de tareas puede abrirse sin cuenta kiosk (requisito operativo). El freno es código+PIN + rate limit por código.
- El token ops tiene respaldo en `sessionStorage` para fotos grandes.
- No hay rate limit por IP ni MFA admin (MFA sigue en la lista “antes de producción” del README).
- CSP usa `'unsafe-inline'` porque Next.js inyecta scripts/estilos inline; no hay nonces todavía.
- `/marcacion/preview` existe solo en desarrollo.

Alcance de una prueba externa: [`docs/pentest-alcance.md`](pentest-alcance.md).
