# necto-api

El **backend de Necto**: un **monolito modular** (NestJS + MongoDB). Es **una sola aplicación**: un proceso, un servidor
HTTP en un puerto (`8080`), una conexión a MongoDB, un secreto JWT y un solo arranque y despliegue.

Por dentro está organizado **por capacidad de negocio** (`modules/auth`, `modules/onboarding`...), no por tipo técnico:
al abrir las carpetas se entiende qué hace Necto. Cada módulo es dueño de sus rutas, reglas, datos y persistencia, y
se comunica con los demás solo por su **puerta pública** (`public.ts`). La independencia que se busca es de
responsabilidades y de código, no de procesos. Lo transversal (configuración, base de datos, seguridad, errores, salud)
vive en `platform/`.

Contexto de la organización en [`docs/arquitectura.md`](../../../docs/arquitectura.md).

## Levantar en local

Requiere Node >= 22 y Docker. Los comandos se corren desde la **raíz del repo**.

```bash
# 1. Infraestructura (MongoDB y Mailpit)
cp infra/.env.example infra/.env     # y completa las dos contraseñas
npm run db:up

# 2. Backend
cd packages/services/necto-api
cp .env.example .env                 # completa MONGODB_URI, JWT_SECRET y OTP_SECRET
npm install
cd ../../..
```

Para generar los secretos:

```bash
openssl rand -hex 16     # cada contraseña de infra/.env
openssl rand -hex 48     # JWT_SECRET (mínimo 32 caracteres)
openssl rand -hex 48     # OTP_SECRET (mínimo 32 caracteres, distinto de JWT_SECRET)
```

La contraseña en `MONGODB_URI` debe ser la misma que `SUPER_ADMIN_AUTH_DB_PASSWORD` en `infra/.env` (el usuario y la
base de MongoDB conservan su nombre histórico `super_admin_auth`: renombrar la aplicación no obliga a migrar datos).

Configura el SMTP local en el `.env` del backend para recibir los códigos de registro y de acceso. [Configurar Mailpit](#configurar-y-probar-el-correo)
En bases anteriores al alta simplificada, [actualiza los índices del perfil](#migración-de-los-índices-del-perfil) antes de habilitar registros.
Desde la raíz del repo, inicia el servicio con `npm run dev:api` y comprueba `curl --fail http://localhost:8080/health`.

| Comando (desde la raíz) | Qué hace |
|-------------------------|----------|
| `npm run db:up` / `npm run db:down` | Levanta o detiene MongoDB y Mailpit. Los datos de MongoDB se conservan en el volumen. |
| `npm run dev:api` | Backend con recarga automática. |
| `npm run build:api` | Compila. Luego `npm start` dentro de la carpeta del backend. |
| `npm run test:api` | Pruebas: servicios de los módulos, DTOs, seguridad, reglas de arquitectura y migraciones de teléfono e índices. |

Para borrar también los datos y volver a crear las bases y usuarios:
`docker compose -f infra/docker-compose.yml down -v`.

## Variables de entorno

| Variable | Obligatoria | Descripción |
|----------|:-----------:|-------------|
| `MONGODB_URI` | Sí | Conexión a MongoDB (usuario, contraseña y **nombre de la base**). Hoy la base se llama `super_admin_auth`, su nombre histórico; el código nunca lo menciona. |
| `JWT_SECRET` | Sí | Secreto para firmar los tokens (mínimo 32 caracteres). |
| `JWT_EXPIRES_IN` | No | Duración del token. Por defecto `1h`. |
| `NECTO_STAFF_ACCOUNT_IDS` | No | IDs existentes de SuperAdmin autorizados para el panel interno. Son ObjectIds de MongoDB de 24 caracteres hexadecimales en minúsculas, separados por comas. Una lista vacía deja el panel sin cuentas autorizadas. |
| `NECTO_INTERNAL_LOCAL_ACCESS` | No | Activa el acceso directo al panel en `NODE_ENV=development`. Por defecto es `false`. En este modo la API escucha en `127.0.0.1`. |
| `PORT` | No | Puerto del servicio. Por defecto `8080`. |
| `CORS_ORIGIN` | No | Origen del frontend. Por defecto `http://localhost:6020`. |
| `OTP_SECRET` | Sí | Secreto para firmar los códigos de acceso (HMAC). Mínimo 32 caracteres y **distinto** de `JWT_SECRET`. |
| `PUBLIC_APP_URL` | No | Dirección pública del frontend. Los correos de acceso y de registro enlazan a `/business/access` y `/super/register`, respectivamente. Por defecto `http://localhost:6020`. |
| `OTP_*` | No | Política predeterminada de acceso por correo: vigencia de 10 min, 5 intentos por código y 60 s entre códigos. Límites de 10 intentos por correo y 30 por IP cada 15 min, y 5 envíos por correo y 20 por IP cada hora. Lista completa en `.env.example`. |
| `MAIL_SMTP_HOST`, `MAIL_SMTP_PORT`, `MAIL_SMTP_SECURE`, `MAIL_SMTP_REQUIRE_TLS`, `MAIL_SMTP_USER`, `MAIL_SMTP_PASS`, `MAIL_FROM` | Condicional | SMTP es opcional. Al configurarlo se requiere `MAIL_FROM` y, si se define `MAIL_SMTP_USER`, también `MAIL_SMTP_PASS`. |

Si falta una variable obligatoria o el secreto es débil, el servicio no arranca.

## Contrato HTTP

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/auth/super/register` | Inicia el registro de un superadmin: guarda los datos como pendientes y envía un código de 6 dígitos al correo (`202`). |
| `POST` | `/auth/super/register/verify` | Confirma el código: crea la cuenta y devuelve `{ accessToken, superAdmin }`. |
| `POST` | `/auth/super/register/resend` | Envía un código nuevo para un registro pendiente. |
| `POST` | `/auth/super/password-reset/request` | Recibe `{ email }` y responde `202` sin revelar si la cuenta existe. |
| `POST` | `/auth/super/password-reset/confirm` | Recibe `{ email, code, newPassword }` y devuelve `200 { updated: true }` al cambiar la contraseña. |
| `POST` | `/auth/super/login` | Inicia sesión con username o email. Devuelve un JWT. |
| `GET` | `/auth/super/me` | Perfil del superadmin autenticado (requiere `Authorization: Bearer <token>`). |
| `GET` | `/onboarding/profile/me` | Perfil de bienvenida de quien tiene el token (requiere token). |
| `PUT` | `/onboarding/profile/phone` | Guarda o cambia el teléfono personal opcional (requiere token). |
| `PUT` | `/onboarding/profile/sources` | Completa la bienvenida al responder la encuesta o elegir «Omitir» (requiere token). |
| `PUT` | `/onboarding/profile/intro-seen` | Marca que la cuenta ya vio la intro de bienvenida (requiere token). |
| `GET` | `/businesses/catalog` | Catálogo de módulos y categorías (superadmin). |
| `GET` / `POST` | `/businesses` | Lista los negocios del superadmin / crea uno con su jefe y módulos (requiere cabecera `Idempotency-Key`). |
| `GET` / `PUT` | `/businesses/:id` | Ficha / edición (perfil, módulos y jefe) conservando el id. |
| `POST` | `/businesses/:id/pause` y `/resume` | Pausa o reanuda el negocio. |
| `DELETE` | `/businesses/:id` | **Borrado lógico** (`204`): el cuerpo debe repetir el nombre exacto `{ confirmName }`; el negocio queda `paused` con `deletedAt`/`deletedBy` y desaparece de la lista, la ficha, el CSV y los módulos, pero el documento se conserva. `400` si el nombre no coincide, `404` si es de otro dueño o ya estaba borrado. |
| `GET` | `/businesses/export.csv` | Exporta los negocios del superadmin (neutraliza fórmulas). |
| `GET` | `/businesses/:businessId/invitation` | Estado de la invitación al jefe. |
| `POST` | `/businesses/:businessId/invitation/resend` | Envía un código nuevo al jefe vigente. |
| `POST` | `/businesses/:businessId/invitation/temporary-code` | Genera un **código temporal** para copiar y entregar al jefe (no se envía por correo). Solo el dueño. |
| `POST` | `/business-access/otp/request` | Pide un código por correo `{ email }`. `202` si el correo tiene un acceso de administrador u operador vigente. `404 email-not-assigned` si carece de accesos. |
| `POST` | `/business-access/otp/verify` | Canjea el código `{ email, code, remember? }`. Abre la sesión con cookie `HttpOnly` y devuelve el token y los accesos autorizados. |
| `POST` | `/business-access/session/from-owner` | Con token de SuperAdmin y `{ businessId }`. Devuelve un grant de administrador limitado al negocio y reemplaza la cookie anterior por una de sesión `HttpOnly`. La API resuelve el correo desde la cuenta autenticada. Devuelve 401 si la cuenta ya no existe, 404 para negocio ajeno o inexistente y 403 (`business-paused` o `not-assigned-boss`) si la asignación impide entrar. |
| `GET` | `/business-access/session` | ¿Hay una sesión vigente en este navegador? (cookie). |
| `POST` | `/business-access/session/refresh` | Continúa con esa sesión sin otro código. Devuelve un token nuevo y los accesos vigentes. |
| `DELETE` | `/business-access/session` | Cierra la sesión y olvida el dispositivo (revoca en el servidor y borra la cookie). |
| `POST` | `/business-access/session/reverify/request` y `/reverify` | Confirma el correo con un código nuevo estando dentro (acciones sensibles). |
| `POST` | `/business-access/session/revoke-others` | "Cerrar las demás sesiones". Exige una verificación reciente. |
| `GET` | `/business-access/accesses` | Accesos vigentes de administrador y operador. |
| `GET` | `/business-access/businesses` y `/:businessId` | Solo los negocios que la persona administra ahora (token de administrador). |
| `GET` | `/business-access/businesses/:businessId/modules/:moduleId` | ¿Puede abrir ese módulo? `403 module-not-enabled` si el negocio no lo tiene. |
| `GET` | `/health` | Estado del servicio. |

El MVP ofrece Turnos y Pedidos. Los contratos de configuración y operación de ambos módulos y de `business-setup` y `business-dashboard` aparecen en sus secciones. [Tabla de módulos y prefijos](#módulos)

Los errores de validación (`400`) traen `message` (lista de textos) y `fields` (`{ "boss.email": ["..."] }`, con la ruta
del campo) para que el formulario marque cada campo.

### Registro

```json
{
  "username": "admin.root",
  "email": "admin@company.com",
  "password": "at-least-8-characters",
  "acceptTerms": true
}
```

- `username`: 3 a 30 caracteres (letras, números, `.`, `-`, `_`). No admite `@`. Se guarda en minúsculas.
- `email`: válido; se guarda en minúsculas.
- `password`: 8 a 72 caracteres. Se guarda como hash bcrypt, nunca en claro.
- La web omite el documento. Para admitir clientes anteriores, la API acepta `identityDocumentType` e `identityDocument` solo como pareja. Si llega un solo campo, un valor nulo o un formato inválido, devuelve `400`.
- `identityDocumentType` admite `CC` (cédula de ciudadanía), `CE` (cédula de extranjería), `PA` (pasaporte) o `NIT`. No distingue mayúsculas.
- `identityDocument`: 5 a 20 caracteres (letras, números o guion). Se quitan puntos y espacios.
- `acceptTerms`: debe ser `true`. El servidor guarda la fecha y hora de la aceptación (`termsAcceptedAt`).
- `username` y `email` son únicos. Si se envía, el documento es único **junto con su tipo**. El mismo número puede existir con otro tipo (por ejemplo, una CC y un pasaporte). Si ya existe uno, responde `409`.
- Cualquier campo que no esté en la lista se rechaza con `400`.

Respuesta `202` con `registrationId`, `email`, `expiresAt` y `resendAvailableAt`. La cuenta se crea al confirmar el código.

### Login

```json
{ "identifier": "admin.root", "password": "at-least-8-characters" }
```

`identifier` es el username o el email (no distingue mayúsculas). Respuesta `200`:

```json
{ "accessToken": "<jwt>", "superAdmin": { "id": "...", "username": "...", "email": "..." } }
```

Credenciales incorrectas responden `401 Invalid credentials`, con el mismo mensaje
y tiempo aunque el usuario no exista.

El token lleva `sub` (id) y `role: "superadmin"`.

### Registro con código por correo

Registro con verificación por correo (el registro **no** crea la cuenta hasta confirmar el código):

| Método | Ruta | Body | Respuesta |
|--------|------|------|-----------|
| `POST` | `/auth/super/register` | `username`, `email`, `password`, `acceptTerms` y, opcionalmente, ambos campos del documento | `202 { registrationId, email, expiresAt, resendAvailableAt }` y envía el código al correo |
| `POST` | `/auth/super/register/verify` | `registrationId`, `code` (6 dígitos) | `200 { accessToken, superAdmin }` (igual que login): crea la cuenta |
| `POST` | `/auth/super/register/resend` | `registrationId` | `202` con la misma forma que `register`: código nuevo, intentos a cero |

Errores con `code` estable (cuerpo `{ message, error, statusCode, code }`):

| Status | `code` | Cuándo |
|--------|--------|--------|
| `400` | `invalid-code` | Código incorrecto; suma un intento. |
| `400` | `code-expired` | Código vencido, o el registro pendiente ya no existe (id desconocido o ya usado): hay que registrarse de nuevo. |
| `429` | `too-many-attempts` | Se agotaron los intentos de ese código (`OTP_MAX_ATTEMPTS`, 5); sirve pedir uno nuevo con `resend`. |
| `429` | `resend-too-soon` | `resend` antes de `resendAvailableAt` (cabecera `Retry-After`). |
| `429` | `too-many-codes` | Ya se enviaron 5 códigos a ese correo en los últimos 30 min, contando `register` y `resend` (registrarse de nuevo no reinicia la cuenta). Cabecera `Retry-After`. |
| `409` | — | Usuario, correo o documento ya registrados (en `register` y, si alguien los tomó entre medias, en `verify`). Mismo mensaje que antes: `A super admin with that <campo> already exists`. |

- El registro pendiente vive en la colección `pending_registrations` (TTL sobre `purgeAt`: lo que dure más entre el código y la ventana de envíos, para que el límite por correo sobreviva a un código vencido). Cada verificación reserva su intento en la base antes de comparar (atómico), así que las peticiones en paralelo no pasan del máximo. Guarda el hash bcrypt de la contraseña y el **HMAC** del código (ligado al id del pendiente, el correo y el propósito `super-admin-registration`); el código nunca se guarda ni se registra en claro.
- Un nuevo `register` con el mismo correo o usuario reemplaza al pendiente anterior.
- Usa la misma configuración que los códigos de acceso: `OTP_SECRET`, `OTP_TTL_MINUTES` (10), `OTP_MAX_ATTEMPTS` (5), `OTP_RESEND_COOLDOWN_SECONDS` (60) y `PUBLIC_APP_URL` (el correo enlaza a `/super/register`). Sin SMTP configurado el correo falla (se registra en el log solo con el id) y el código no llega.
- Límite por IP: `register` y `resend` 5/min, `verify` 10/min.

### Recuperación de contraseña del SuperAdmin

Desde `/super/forgot-password`, el dueño solicita un código de seis dígitos. Las dos rutas son públicas, usan `Cache-Control: no-store` y rechazan campos adicionales.

- Para todo correo válido, `request` responde `202 { expiresInSeconds: 600, resendCooldownSeconds: 60 }` con los valores predeterminados de `OTP_TTL_MINUTES` y `OTP_RESEND_COOLDOWN_SECONDS`. La respuesta es igual para cuentas ausentes, deshabilitadas y habilitadas. Solo se envía a una cuenta habilitada. Los registros anteriores sin `enabled` se consideran habilitados. El transporte SMTP trabaja en segundo plano.
- Hay un máximo de cinco envíos por correo en los últimos 60 minutos. Durante la espera y al alcanzar el límite se conserva el código vigente y se devuelve el mismo `202`. Un reenvío efectivo reemplaza el código y reinicia los intentos.
- `super_admin_password_resets` usa una clave HMAC del correo normalizado. Guarda el código únicamente como HMAC con `OTP_SECRET`, identificador aleatorio, correo y propósito `super-admin-password-reset`. El índice TTL sobre `purgeAt` limpia los registros una vez terminada la vigencia y la ventana de envíos. El servidor verifica el vencimiento con `Clock`.
- `confirm` reserva cada intento de forma atómica. Tras cinco fallos, el código queda bloqueado. Un código incorrecto, vencido, bloqueado o ya usado y una cuenta desconocida producen el mismo `400 invalid-code`. La contraseña sigue las reglas de registro (8 a 72 caracteres y bcrypt con coste 12).
- MongoDB debe admitir transacciones. El consumo del código y la escritura del nuevo hash se confirman juntos. El cambio no inicia sesión ni revoca los JWT ya emitidos, que conservan su vencimiento original.

### Límite de intentos

El límite general es de 100 peticiones por minuto por IP. `GET /health` queda exento. En `/auth/super`, `register`,
`register/resend`, `password-reset/request` y `login` admiten 5 por minuto. `register/verify` y `password-reset/confirm` admiten 10. El guardado del teléfono admite 10 y
la carga del logo admite 20. En `/business-access`, las peticiones y verificaciones de OTP y reverificación admiten 10
y la renovación de sesión admite 30. La encuesta pública de Turnos admite 30 lecturas y 10 envíos. Superar el límite devuelve `429`.

## Módulo necto-internal

Consulta las cuentas de SuperAdmin, su progreso de onboarding, los negocios vigentes y el estado de sus módulos. El módulo reúne los datos de los módulos propietarios mediante contratos públicos. Posee la colección `necto_support_cases`.

El acceso habitual requiere `Authorization: Bearer <token>` de un SuperAdmin existente cuyo ID figure en `NECTO_STAFF_ACCOUNT_IDS`. La configuración se lee al iniciar la API. Una lista vacía deja el panel sin cuentas autorizadas y un ID mal formado impide el arranque. El dashboard responde con `Cache-Control: private, no-store`.

Con `NODE_ENV=development` y `NECTO_INTERNAL_LOCAL_ACCESS=true`, las peticiones locales pueden abrir el panel y gestionar casos sin token. La API acepta este acceso por la interfaz de loopback y el historial identifica al actor como «Equipo local».

| Método | Ruta | Cuerpo | Resultado |
| --- | --- | --- | --- |
| `GET` | `/necto-internal/dashboard` | — | `200 { localAccess, staff, clients, cases }`. |
| `POST` | `/necto-internal/cases` | `{ clientId, type, subject, note }` | `201` con el caso abierto. |
| `POST` | `/necto-internal/cases/:id/notes` | `{ note }` | `200` con el historial actualizado. |
| `POST` | `/necto-internal/cases/:id/resolve` | — | `200` con el estado resuelto. Confirmar de nuevo conserva el historial existente. |
| `POST` | `/necto-internal/cases/:id/account-email-change/request` | `{ newEmail, reason, operationId }` | `202` con el caso y la verificación pendiente. |
| `POST` | `/necto-internal/cases/:id/account-email-change/confirm` | `{ code, operationId }` | `200` con el caso y el cambio auditado. |
| `GET` | `/necto-internal/cases/:id/businesses` | — | `200 { businesses }` con los negocios vigentes del cliente, la versión, el correo de contacto y el administrador actual. |
| `POST` | `/necto-internal/cases/:id/business-actions` | `{ operationId, businessId, expectedVersion, kind, reason, ... }` | `200` con el caso y su nuevo registro en el historial. |
| `POST` | `/necto-internal/cases/:id/business-actions/:operationId/retry` | — | `200` con el caso después de completar o consultar la misma acción. |

Cada caso tiene `type` (`general` o `access`) y `status` (`open` o `resolved`). El asunto acepta de 1 a 80 caracteres y la nota de 1 a 400, tras recortar espacios. El historial registra la cuenta que abre el caso, deja una nota o lo resuelve y la hora de cada acción. La categoría `access` permite dar seguimiento a dificultades de entrada.

Las acciones de negocio requieren un caso abierto, un negocio de su cliente, la versión vigente, un `operationId` UUID v4 y un motivo de hasta 400 caracteres. `contact-email` recibe `email`. `business-administrator` recibe `name` y `email`. `transfer-ownership` recibe `newOwnerId` de una cuenta registrada y `confirmName` con el nombre exacto del negocio. El historial registra los valores anterior y nuevo, el actor y la fecha. Repetir el mismo `operationId` es idempotente. Una acción pendiente bloquea el cierre del caso hasta que se complete o se rechace.

| HTTP | Cuándo |
| --- | --- |
| `400` | Identificador o cuerpo inválido. |
| `401` | No hay token válido ni acceso local autorizado. |
| `403` | La cuenta autenticada carece de autorización interna. |
| `404` | Cliente o caso inexistente, con `support-client-not-found` o `support-case-not-found`. |
| `409` | Caso resuelto, acción pendiente, versión de negocio desactualizada o reutilización de una operación con otros datos. |

### Cambio de correo de cuenta SuperAdmin

Ambas rutas exigen autorización interna, un caso abierto sin acción de negocio pendiente y `operationId` UUID v4. El cliente objetivo se obtiene del caso. Las respuestas usan `Cache-Control: no-store`. El límite por minuto es de cinco solicitudes y diez confirmaciones.

- **Solicitud.** El motivo admite de 1 a 400 caracteres. El puerto `SuperAdminEmailSupport` de `auth` valida la dirección normalizada y devuelve el correo actual. El código se envía solo a `newEmail` mediante `MailTransport`. El caso guarda un HMAC con `OTP_SECRET`, propósito exclusivo, caso, cuenta, operación y destino. El panel recibe `pendingEmail` con los datos de la solicitud, `expiresAt`, `resendAt` e `attemptsLeft`. El HMAC queda en el servidor.
- **Reenvío.** Repetir la misma operación con los mismos datos recupera el caso sin otro envío. Una nueva operación puede sustituir la solicitud a los 60 segundos. Si falla el transporte, `email-delivery-failed` indica que se debe reenviar tras esa espera. Resolver el caso descarta la verificación.
- **Confirmación.** Se aceptan seis dígitos como texto, con ceros iniciales. El código dura 15 minutos según `Clock`. Cada fallo se persiste y el quinto bloquea el código. Con MongoDB en replica set, la transacción consume la verificación, compara el correo anterior, cambia la cuenta y agrega un único evento `account-email-change`. El evento conserva actor, fecha, origen, destino, motivo, operación, solicitante y negocios afectados. Al reintentar una confirmación aplicada, se devuelve el caso sin repetir sus efectos. Si falla una escritura se revierte la transacción.
- **Negocios.** `session/from-owner` compara el correo de la cuenta con el del administrador vigente. Para cada negocio propio cuyo administrador usaba la dirección anterior, `BusinessSupportOperations` rota la asignación, invalida invitaciones previas y retira el acceso anterior al comprobar la sesión. Los administradores con otro correo y los contactos conservan sus datos.
- **Errores.** `400` para correo idéntico, datos inválidos o código incorrecto, agotado o vencido. `404` si falta el caso o la cuenta. `409` si el correo está ocupado, existe un registro pendiente vigente, cambió el correo anterior, se reemplazó la solicitud o se resolvió el caso. `429` si aún no se puede reenviar o se excede el límite.

El restablecimiento de contraseña queda pendiente. [Panel web y prueba local](../../apps/web/modules/app/src/modules/necto-internal/README.md)

## Módulo onboarding

El [asistente de bienvenida](../../apps/web/modules/app/src/modules/onboarding/README.md) pregunta dónde conoció Necto el propietario.
Se puede omitir la encuesta y añadir un **teléfono personal** más adelante desde «Cuenta y seguridad».
Ese número pertenece al perfil del propietario. El teléfono de contacto del negocio, la línea comercial que se autorizará en Meta
y los datos de cada cliente en Turnos o Pedidos se gestionan por separado. Guardar un teléfono no conecta WhatsApp.

Todas sus rutas exigen `Authorization: Bearer <token>` con el token de superadmin que emite `POST /auth/super/login`
(se verifica en el mismo proceso con los guards de `platform/security`, sin llamadas entre módulos). El id del usuario sale siempre
del token (`sub`); nunca se manda en el cuerpo ni en la URL, así nadie puede leer o escribir el perfil de otra cuenta.

Las cuatro rutas responden con la misma forma:

```json
{ "phone": "+573001234567", "sources": ["other"], "sourceOther": "Un amigo", "completed": true, "introSeen": true }
```

- `GET /onboarding/profile/me` sin perfil guardado responde `200` con
  `{ "phone": null, "sources": [], "sourceOther": null, "completed": false, "introSeen": false }` (no es un error).
- `completed` pasa a `true` cuando se responde la encuesta o se elige **Omitir** (lista vacía), incluso con `phone: null`.
  El cliente debe consultar `completed` para decidir si queda pendiente la encuesta.
- `sourceOther` es el texto libre de «Otro»; `null` con cualquier otra elección.
- `introSeen` es `true` si `completed`, si ya hay perfil o si la
  cuenta marcó la intro como vista, en cualquier dispositivo. Así la intro solo la ven los usuarios nuevos, una vez.

### Intro vista

`PUT /onboarding/profile/intro-seen` (sin cuerpo)

- El frontend lo llama al iniciar la intro de `/welcome`. Con movimiento reducido la registra y continúa al paso que
  corresponda. La respuesta contiene el perfil con `introSeen: true`.
- Es idempotente: llamarlo de nuevo no cambia nada y se conserva la primera fecha.

### Teléfono personal opcional

`PUT /onboarding/profile/phone`

```json
{ "phone": "+57 300 123 4567" }
```

- Ingresar el teléfono es opcional y hacerlo no altera el progreso de bienvenida ni la respuesta a la encuesta.
- Si se llama a esta ruta, se debe enviar un **móvil válido de su país, con indicativo** (`+57…`). Se aceptan espacios, guiones, puntos y paréntesis;
  sin `+` no se adivina el país y se rechaza.
- Se **normaliza a E.164** (`+573001234567`) antes de validar y de guardar, con
  [`libphonenumber-js/mobile`](https://www.npmjs.com/package/libphonenumber-js) (metadatos de móviles: los fijos no
  pasan). La regla vive en una sola función, `domain/phone-number.ts`, que usan el DTO, el servicio y el script de
  migración; el frontend aplica la misma librería.
- **No se puede repetir entre usuarios.** Como se compara la forma canónica, `+57 300 123 4567` y `+573001234567` son el
  mismo número. Si otra cuenta ya lo usa responde `409` con `code: "phone-in-use"`. Un usuario sí puede volver a
  guardar su propio número o cambiarlo.
- Un índice único en MongoDB lo garantiza aunque dos peticiones lleguen al mismo tiempo (una gana, la otra recibe `409`).
- Límite de **10 peticiones por minuto por IP**: un `409` revela si un número está en uso, por eso no se deja sondear.
- Número inválido o campos de más: `400` (con `fields.phone`).

### Dónde nos conoció

`PUT /onboarding/profile/sources`

```json
{ "sources": ["other"], "sourceOther": "Un amigo del gimnasio" }
```

- Valores permitidos: `instagram`, `tiktok`, `facebook`, `youtube`, `whatsapp`, `linkedin`, `family`, `business`, `other`.
- **Elección única y opcional**: una opción como máximo, o la lista vacía `[]` para **Omitir**. Las dos completan el
  perfil. Dos opciones, valores fuera de la lista o campos de más: `400`.
- `sourceOther` (opcional, hasta 80 caracteres, se recortan los espacios): el texto libre de «Otro». Solo se guarda con
  `["other"]`; con otra elección se descarta, así una respuesta vieja no sobrevive a un cambio de opinión.
- La operación crea el perfil si aún no existe y conserva el teléfono si ya se había indicado.
- Volver a llamarlo reemplaza la respuesta y conserva la fecha en que se completó. Los perfiles guardados antes de la
  elección única pueden conservar varias opciones hasta que se vuelvan a guardar.

### Errores comunes del onboarding

Los `409` llevan un `code` estable para que el cliente distinga el caso sin leer el mensaje:

| HTTP | `code` | Cuándo |
|------|--------|--------|
| `400` | | Cuerpo inválido (`fields` dice qué campo). |
| `401` | | Sin token, token inválido o vencido. |
| `403` | | Token válido de un usuario cuyo rol no es `superadmin`. |
| `409` | `phone-in-use` | El teléfono ya es de otra cuenta. |
| `429` | | Demasiadas peticiones. |

```json
{ "message": "Phone number already in use", "error": "Conflict", "statusCode": 409, "code": "phone-in-use" }
```

### Datos

Colección `onboarding_profiles` (un documento por usuario), en la misma base `super_admin_auth`:

| Campo | Descripción |
|-------|-------------|
| `userId` | Id del superadmin (el `sub` del token). **Único.** |
| `phone` | Móvil personal en E.164 canónico. Único cuando se proporciona. Su ausencia se devuelve como `null`. |
| `sources` | Lista vacía antes de responder y al elegir «Omitir». Como máximo uno desde la elección única. |
| `sourceOther` | Texto libre de «Otro» o `null`. Los documentos anteriores a este campo no lo tienen (se lee como `null`). |
| `completedAt` | Fecha de la primera respuesta u omisión de la encuesta según el reloj del servidor (`Clock`). Inicialmente vale `null`. |
| `createdAt`, `updatedAt` | Marcas de tiempo automáticas. |

Colección `onboarding_intro_views` (un documento por usuario que ya vio la intro). Se guarda aparte porque la bienvenida puede preceder a la creación del perfil.

| Campo | Descripción |
|-------|-------------|
| `userId` | Id del superadmin (el `sub` del token). **Único.** |
| `seenAt` | Cuándo vio la intro por primera vez. No cambia después. |
| `createdAt`, `updatedAt` | Marcas de tiempo automáticas. |

### Migración de los índices del perfil

Antes de habilitar el alta simplificada en una base existente, revisa y aplica el cambio desde el servicio.
El comando usa `MONGODB_URI` del entorno o del archivo `.env`. Una instalación nueva usa directamente los índices parciales.

```bash
cd packages/services/necto-api
npm run migrate:optional-profile
npm run migrate:optional-profile -- --apply
npm run migrate:optional-profile
```

La primera ejecución solo informa. Con `--apply` se crean los índices únicos parciales para documentos completos
en `super_admins` y teléfonos presentes en `onboarding_profiles`. Solo después se retiran los índices anteriores
`identityDocumentType_1_identityDocument_1` y `phone_1`, que impedirían más de una cuenta sin esos datos.
Si la definición anterior es inesperada se detiene la migración. Se conservan las cuentas, los perfiles y los demás índices.
El último comando debe informar que ya no quedan índices antiguos. Se puede volver a ejecutar sin duplicar cambios.

### Migración del teléfono

Los perfiles sin teléfono se omiten. Los teléfonos anteriores a la normalización pueden estar escritos de otra forma. El script
`scripts/normalize-onboarding-phones.ts` los reescribe en E.164 canónico con la misma función que usa el API:

```bash
cd packages/services/necto-api
npm run migrate:phones              # en seco: informa y no escribe nada
npm run migrate:phones -- --apply   # escribe los cambios
```

- Lee `MONGODB_URI` del entorno o de `.env`. Es **idempotente**: lo que ya está en forma canónica no se toca.
- Se corre **después del despliegue** y **una segunda vez más tarde**, para recoger lo que escribió el API viejo entretanto.
- **Nunca fusiona cuentas.** Si dos perfiles quedarían con el mismo número (o MongoDB rechaza la escritura con el error
  `11000`), no reescribe ninguno y lo informa como colisión; una persona decide qué cuenta conserva el número.
- Los números que no son un móvil válido con indicativo se informan y se dejan como están.
- En el informe los teléfonos salen enmascarados (`+57*******567`). Termina con código `2` si hay colisiones o números
  ilegibles, `1` si falla y `0` si no queda nada pendiente.
- Vive fuera de `src/` porque es una herramienta de operación, no parte del API; su lógica pura tiene pruebas en
  `scripts/normalize-onboarding-phones.spec.ts`, que corren con `npm run test:api`.

El módulo **no consulta** la colección `super_admins`: confía en la firma del token para saber quién es el usuario.

## Módulo businesses

Negocios reales y persistidos, con su jefe y los módulos habilitados. Todas las rutas son `@SuperAdminOnly()` y **solo ven
los negocios de quien los creó** (un negocio ajeno responde `404`, igual que uno inexistente).

- **Catálogo del MVP.** `GET /businesses/catalog` ofrece `turnos` y `pedidos`. Se admite una selección vacía. Crear o editar con un identificador repetido, desconocido u oculto devuelve `400` en `fields.modules`.
- **Disponibilidad reversible.** [`BUSINESS_MODULE_IDS`](src/modules/businesses/domain/catalog.ts) define los módulos disponibles en la API. MongoDB sigue admitiendo los seis identificadores históricos. Al editar un negocio, el servidor conserva las asignaciones ocultas en la misma escritura con control de versión. No hay migración ni eliminación de horarios, operadores, citas o vínculos. Al volver a habilitar un módulo, sincroniza la lista con [la configuración de la web](../../apps/web/modules/app/src/config/moduleAvailability.ts) y reinicia la API. Las asignaciones existentes vuelven a aparecer.
- **Vistas y permisos.** El directorio, las fichas, el CSV, los accesos por rol, el panel interno y la configuración muestran únicamente módulos disponibles y asignados. Una asignación oculta no habilita el acceso de un operador. Un negocio que solo tenga módulos ocultos conserva el acceso administrativo con `modules: []`.
- **Categorías.** `gastronomy`, `retail`, `professional-services`, `health-wellness`,
  `other` (esta exige `categoryOther`). Moneda `COP` y zona `America/Bogota` por defecto.
- **Crear (`POST /businesses`).** Exige `Idempotency-Key` (8 a 64 caracteres `A-Za-z0-9_-`). Con la misma clave y la misma
  solicitud devuelve el mismo negocio (`200`, sin segundo evento ni segundo correo); con la misma clave y otra solicitud, `409`.
  El doble clic no duplica: lo garantiza el índice único `{ ownerId, idempotencyKey }`.
- **Un jefe vigente.** El jefe vive **dentro** del documento del negocio (`boss` + `bossHistory`), así un único guardado
  atómico asegura "exactamente un jefe". El mismo correo puede ser jefe de
  varios negocios.
- **Editar (`PUT /businesses/:id`).** Si cambia el correo del jefe (normalizado), se crea una asignación nueva, la anterior
  pasa al historial y se publica `BossAssigned`; si solo cambia el nombre, no se invita de nuevo. Guarda con control de
  concurrencia por `version` (dos escrituras simultáneas: la perdedora recibe `409`).
- **Pausar / reanudar.** Un negocio pausado deja de aparecer para su administrador y bloquea sus módulos (no recibe códigos de acceso).
- **Eliminar (`DELETE /businesses/:id`).** Borrado **lógico**: el cuerpo debe repetir el nombre exacto del negocio
  (`{ confirmName }`; se recorta y se compara con el guardado) o responde `400`. En **una sola escritura** el negocio queda
  `paused`, se marca con `deletedAt` y `deletedBy`, sube `version` y se publica el evento `BusinessDeleted`; el documento se
  conserva para auditoría. `BusinessStatus` sigue siendo solo `'active' | 'paused'`: lo borrado se reconoce por `deletedAt`
  (los documentos anteriores no tienen el campo y siguen vivos). Deja de aparecer en la lista, la ficha, el CSV y el
  directorio público, y `business-access` revoca al instante sus invitaciones y códigos manuales pendientes, así que el jefe
  y los operadores pierden el acceso (las sesiones abiertas también: cada petición revalida el negocio). Responde `204`; un
  negocio ajeno o ya eliminado, `404`; si alguien lo cambió en medio, `409`.
- **Ficha.** Resumen, módulos y equipo; `summary.hasActivity` es `false` (no se inventan métricas). Nunca expone códigos,
  hashes ni secretos.
- **Puerta pública** (`public.ts`): `BusinessDirectory` (consulta de un negocio y su jefe vigente), los eventos `BossAssigned`
  y `BusinessDeleted` (publicado al borrar, para que otros módulos retiren lo que dependía del negocio)
  y `BusinessModuleAccess` (para que un módulo futuro compruebe en el servidor si un módulo está habilitado), más `AdministeredBusinessProfiles` (lo que el administrador puede leer y corregir de su negocio: contacto y categoría; nunca módulos, jefe, estado, moneda ni zona horaria), los DTOs `BusinessContactDto` y `BusinessCategoryDto` (la misma validación en el formulario del dueño y en el del administrador) y el catálogo.

Datos: colección `businesses`, índices `{ ownerId, idempotencyKey }` (único), `{ ownerId, createdAt }`,
`{ ownerId, status, category }` y `{ ownerId, deletedAt, createdAt }` (el directorio de los negocios vivos).

## Módulo business-access

Además del ingreso por correo, un SuperAdmin puede abrir desde su workspace un negocio activo del que sea dueño y responsable. La API consulta la cuenta autenticada y su negocio antes de emitir una sesión aparte, restringida a ese negocio y al rol de administrador. Reasignarlo o pausarlo impide continuar. Elegir «Yo mismo» omite el correo de invitación automático. Si hay un cambio de responsable, los códigos de la asignación anterior se revocan también en este caso.

Acceso de los **administradores de negocio** (el jefe asignado de cada negocio) y de los **operadores** de Turnos y Pedidos,
**sin contraseña**: el correo asignado y un código de 6 dígitos enviado a ese correo. **Es el mismo login para los dos roles**: la
identidad es el correo, y una misma persona puede administrar varios negocios y ser operadora de otros; entra una vez y elige.

### Cómo funciona

1. `POST /business-access/otp/request { email }` → `202` (`expiresInMinutes`, `resendAfterSeconds`, `maxAttempts`) si el correo tiene
   **algún acceso ahora mismo**: es el jefe vigente de un negocio **activo**, o es operador de un negocio activo que tiene ese módulo
   habilitado. Se pide el envío del código. Si no (sin negocio, negocio pausado, jefe reemplazado, módulo deshabilitado u operador
   retirado), responde `404` con `code: "email-not-assigned"` y **no se crea ningún código**: la pantalla no avanza y dice que primero
   el superadministrador o un administrador debe asignar a la persona. Pedir otro código antes de 60 s, o mientras espera un código temporal, responde `202` sin
   emitir uno nuevo.
   > **Decisión de producto:** esta respuesta revela si un correo está asignado a un negocio (antes el acceso respondía igual para
   > todos). Cada solicitud, asignada o no, cuenta para los límites por correo y por IP (5/h y 20/h), que es lo que frena el sondeo
   > masivo. Si algún día debe volver la respuesta genérica, el único cambio es dejar de lanzar `EmailNotAssignedError` en
   > `AdminLoginService.requestCode`.
2. `POST /business-access/otp/verify { email, code, remember? }` → `200`. El servidor gasta el código, comprueba que el correo tenga al
   menos un acceso y abre una **sesión de servidor**. Responde con `accessToken` (corto), `expiresInSeconds`,
   `admin { email, remember }`, `accesses[]` (todo lo que la persona puede abrir, en cualquier rol) y `businesses[]` (solo los que
   **administra**, por compatibilidad con las pantallas anteriores a los roles), y pone la cookie de sesión.
   Cada elemento de `accesses`: `{ key, businessId, businessName, category, categoryOther, role: "admin" | "operator", modules, personName, views, firstView, operable }`
   `views` enumera las vistas autorizadas en orden y `firstView` apunta a la primera. Valen `null` si el módulo no informa vistas o si el acceso es de administrador.
   `operable: false` identifica un acceso pendiente de activación, como el operador de Turnos que aún no inició sesión por código.
   `key` es `<businessId>:admin` para administradores y `<businessId>:operator:<moduleId>` para operadores. Cada módulo operado aparece como acceso independiente.
   Para un administrador, `modules` son los módulos habilitados del negocio; para un operador, **solo** el módulo al que está asignado.
3. Con un solo acceso el cliente entra directo. Con varios muestra el selector de **negocio y rol**. El administrador entra por el
   dashboard (`GET /dashboard/businesses/:businessId`), que indica si debe terminar la configuración. El operador abre su módulo.
   Turnos usa `firstView`. Pedidos abre su inicio operativo. `GET /business-access/accesses` vuelve a consultar la lista vigente.

**Conocer el correo nunca basta**: sin un código válido no se crea ninguna sesión, y `GET /session` sin la cookie responde `401`.

### Códigos (OTP)

- Seis dígitos con `crypto.randomInt`, vigencia de **10 minutos**, **un solo uso** (el gasto es atómico: si llegan dos verificaciones
  simultáneas, solo una gana), **máximo 5 intentos por código** y **60 s** entre códigos del mismo correo.
- Solo se guarda su **HMAC-SHA256** (clave `OTP_SECRET`) atado al código, al correo y al propósito, comparado en tiempo constante.
  El código se entrega por correo o, para el propósito `manual`, se devuelve una vez al dueño del negocio.
- Un código pertenece a un **correo**, no a un negocio. Cuáles negocios abre se decide **al usarlo**, con las asignaciones vigentes en ese
  momento. La invitación enviada al asignar un jefe es un código de acceso más (y además registra el estado de entrega del negocio).
- Propósitos de inicio de sesión: `invitation`, `login` y `manual`. La reverificación usa `reverify` con su propia familia de códigos.
  Un código nuevo invalida el anterior de su familia.
- La **verificación** sigue sin filtrar información: código errado, vencido, usado, bloqueado o de un correo sin negocio dan todos
  `401 Invalid or expired code`. Las otras respuestas visibles son `429` con `Retry-After` y, al **pedir** el código, `404 email-not-assigned`.
- **Límites** (MongoDB, ventana fija; cada solicitud cuenta aunque se rechace): por correo y por IP, para intentos (10 y 30 por 15 min) y
  para envíos (5 y 20 por hora). Pedir códigos nuevos no reinicia los intentos. Además, `@Throttle` por ruta.
- **Revocación al borrar el negocio.** `business-access` escucha `BusinessDeleted` y marca como `revoked` todos los códigos
  `pending` de ese negocio, sean `invitation` o `manual` y de cualquier jefe (antes de esta ruta solo se revocaban los del jefe
  reemplazado). Un código revocado ya no se puede canjear: la verificación responde `401` como con cualquier código inválido.

### Código temporal del superadmin

El **dueño** del negocio puede generar un código para el jefe y entregárselo por otro medio.
`POST /businesses/:businessId/invitation/temporary-code` → `201 { code, bossEmail, expiresAt }` con `Cache-Control: no-store`.

- Es un código de acceso normal del correo del jefe (propósito `manual`): 10 minutos, un solo uso, 5 intentos. **No se envía por correo**
  (su entrega queda `not-sent`). Es la **única** respuesta que contiene un código: se muestra una vez y en la base solo queda su HMAC.
- Solo el dueño del negocio, con el negocio activo, y como máximo 5 por hora y negocio (los de `OTP_CONTEXT_SEND_LIMIT`). Cada uno
  reemplaza al anterior y guarda `issuedBy` (quién lo generó).
- Mientras el código temporal espera, si el jefe pide un código en la pantalla de acceso **no se emite otro** (no pisaría el que le
  entregaron). Deja de servir al usarse, al vencer o si el jefe del negocio es reemplazado.
- **Riesgo asumido:** quien tenga el código entra como el jefe. Es una puerta del superadmin hacia la sesión del jefe; por eso es
  provisional y debe retirarse (o limitarse) cuando el correo real funcione.

### Sesiones, "recordar dispositivo" y regreso rápido

- La sesión vive en el **servidor** (`admin_sessions`). El navegador guarda un secreto aleatorio en la cookie `necto_admin_session`
  (**`HttpOnly`**, **`SameSite=Strict`**, `Secure` si `PUBLIC_APP_URL` es https); la base guarda solo su **hash SHA-256**.
- El `accessToken` (JWT, `role: business-admin`, solo lleva el id de la sesión; el nombre es histórico: **identifica una sesión por correo, no
  dice qué puede hacer la persona**, eso se decide en cada petición) dura **10 minutos** y se pide de nuevo con
  `POST /session/refresh` usando la cookie. El cliente lo guarda **solo en memoria**.
- **Sesión normal:** cookie de navegador (muere al cerrarlo), 2 h de inactividad y 12 h en total.
- **"Recordar este dispositivo"** (`remember: true`, **desactivado por defecto**): cookie de 30 días como máximo, 14 días de inactividad,
  nunca más de **30 días desde el código** aunque se renueve (`ADMIN_REMEMBER_DAYS` no puede pasar de 30).
- **Renovación:** `refresh` mueve la caducidad por inactividad, nunca más allá de la absoluta, y devuelve los accesos autorizados en ese
  instante. Si la persona ya no tiene **ninguno** (ni como administrador ni como operador), la sesión se termina; si le queda alguno, la
  sesión sigue y solo desaparece lo retirado.
- **Revocación:** `DELETE /session` (cerrar sesión u olvidar el dispositivo) y "cerrar las demás sesiones" terminan la sesión **al
  instante**: el guard comprueba la sesión en la base en **cada** petición, así que ni un token que aún no venció sirve.
  Abrir una sesión nueva en un navegador termina la anterior de ese navegador.
- **Acciones sensibles:** `@RecentlyVerified()` exige que el último código confirmado tenga menos de 10 minutos
  (`ADMIN_SENSITIVE_REVERIFY_MINUTES`); si no, `403` con `code: "reverification-required"`. El cliente pide un código con
  `POST /session/reverify/request`, lo confirma con `POST /session/reverify { code }` y reintenta. Hoy la usa `revoke-others`.

### Permisos

- Roles separados: un token de superadmin en una ruta de administrador (y al revés) da `403`.
- En cada petición se comprueba: sesión vigente y del mismo correo, y, por negocio, que el correo sea el **jefe vigente**, que el negocio
  esté **activo** y, por módulo, que lo tenga **habilitado**. Pausar un negocio, reemplazar al jefe o quitar un módulo cierran la
  puerta al instante. Un negocio desconocido, pausado o ajeno responde igual (`404`).
- Para que un módulo funcional (Turnos, Pedidos) proteja sus rutas `/…/:businessId/…`, importa `BusinessAccessModule` y usa los
  decoradores de `business-access/public.ts`: `@BusinessAdminOnly()` (solo comprueba la **sesión**), `@RecentlyVerified()`,
  `@RequiresBusinessModule('turnos')` (ser el jefe de ESE negocio y que tenga el módulo), `@AdministersBusiness()` (para lo que tiene todo
  negocio, sin exigir ningún módulo: es el que usa `business-setup`) y `@OperatesModule('turnos')` (ser **operador** de ESE negocio para ese módulo).
- **Dos roles, dos puertas.** `@RequiresBusinessModule` exige ser el jefe; `@OperatesModule` exige una asignación de operador. Ninguna
  sirve para la otra: ser jefe no convierte en operador y un operador nunca entra a una ruta de administrador (todas responden el mismo `404`).
- **Quién asigna operadores.** `business-access` **no guarda ni copia** las asignaciones: cada módulo que asigna personas implementa
  `MemberAccessSource` y se registra al arrancar en `MemberAccessRegistry` (así `business-access` no importa a los módulos y no hay
  ciclos). En cada decisión se pregunta al módulo dueño, y `business-access` solo acepta la asignación si el negocio está **activo** y el
  módulo sigue **habilitado**: retirar al operador, deshabilitar el módulo o pausar el negocio cierran el acceso en la petición siguiente.
  Retirar una asignación **no borra la identidad** (que es solo el correo) ni los demás accesos de esa persona.

### Correo

Se envía en segundo plano; si falla, lo demás ya está hecho. Estados: `sending`, `accepted` (el proveedor aceptó el mensaje) y `failed`
(`not-configured`, `rejected`, `timeout`, `connection` o `unknown`). **No existe "entregado"**: que un proveedor acepte un mensaje no
prueba que la persona lo recibió (`deliveryConfirmed` es siempre `false`). El enlace del correo es `<PUBLIC_APP_URL>/business/access`
y nunca lleva el código.

Datos: `access_challenges`, `access_rate_limits` y `admin_sessions` (con índices TTL solo de limpieza: nada depende de ellos para
decidir si algo es válido). `businesses` suma el índice `{ boss.email, status }`.

### Variables de este módulo

| Variable | Defecto | Descripción |
|----------|---------|-------------|
| `OTP_SECRET` | (obligatoria) | Clave del HMAC de los códigos; ≥32 caracteres y distinta de `JWT_SECRET`. |
| `OTP_*` | ver `.env.example` | Vigencia, intentos y límites de los códigos. |
| `ADMIN_ACCESS_TOKEN_MINUTES` | 10 | Vida del token corto. |
| `ADMIN_SESSION_IDLE_MINUTES` / `ADMIN_SESSION_HOURS` | 120 / 12 | Sesión normal: inactividad y total. |
| `ADMIN_REMEMBER_DAYS` / `ADMIN_REMEMBER_IDLE_DAYS` | 30 / 14 | Dispositivo recordado (nunca más de 30 días en total). |
| `ADMIN_SENSITIVE_REVERIFY_MINUTES` | 10 | Antigüedad máxima del último código para una acción sensible. |
| `PUBLIC_APP_URL` | `http://localhost:6020` | Dirección del frontend (enlace del correo; `https://` activa `Secure` en la cookie). |
| `CORS_ORIGIN` | `http://localhost:6020` | Origen del frontend; el backend permite credenciales (cookies). |

### Configurar y probar el correo

1. Sin SMTP, la ficha del negocio muestra las invitaciones como `failed: not-configured`. El registro del superadmin y el acceso por correo necesitan recibir su código.
2. **Prueba local.** `npm run db:up` inicia Mailpit junto con MongoDB. Define `MAIL_SMTP_HOST=127.0.0.1`,
   `MAIL_SMTP_PORT=1025`, `MAIL_SMTP_SECURE=false`, `MAIL_SMTP_REQUIRE_TLS=false` y
   `MAIL_FROM="Necto (local) <no-reply@necto.local>"` en el `.env` del backend y reinícialo. Consulta los mensajes en `http://127.0.0.1:8025`.
3. **Envío a buzones reales.** Configura el proveedor SMTP con `MAIL_SMTP_*` y un remitente `MAIL_FROM` de un dominio verificado (SPF/DKIM).
   Valida la recepción en un buzón de prueba. `accepted` indica que el proveedor aceptó el mensaje.

## Módulo business-setup
Configuración inicial (base) de un negocio, hecha por **su administrador** (el jefe asignado que entra con OTP). Referencia visual:
`referencias html/necto-negocios-configuracion.html`. El directorio muestra los módulos asignados y su estado. Los cuatro pasos
de la base guardan datos, horarios, tipo de negocio y revisión. Los ajustes propios se guardan en el módulo correspondiente.

- **Autorización.** Todas las rutas cuelgan de `/business-setup/businesses/:businessId` y llevan `@AdministersBusiness()`
  (`business-access`): token de administrador, sesión de servidor vigente y, **en cada petición**, que esa persona sea hoy el jefe
  vigente de ese negocio **activo**. El administrador sale de la sesión, nunca del cuerpo ni de la URL. Sin token `401`; token de
  superadmin `403`; negocio ajeno, inexistente, pausado, id mal formado o jefe reemplazado, **el mismo `404`**. Un módulo no asignado
  responde `403` con `code: "module-not-enabled"`.
- **Un solo negocio como fuente.** Nombre, razón social, NIT, teléfono, correo, dirección, sitio web, categoría, moneda, zona
  horaria y módulos se leen del documento del negocio (colección `businesses`). La configuración base guarda sus cambios de contacto y categoría mediante
  `AdministeredBusinessProfiles`; no hay copia. Lo que escribe el administrador lo ve el superadministrador en la ficha. La escritura
  comprueba en la misma operación que sigue siendo el jefe del negocio activo, y sube su `version` (si el dueño estaba editando una
  copia vieja, recibe `409` en vez de pisar el cambio). El administrador **no puede** cambiar módulos, jefe, estado, moneda ni zona
  horaria: no existe esa ruta y los cuerpos que traen esos campos se rechazan con `400`. Solo el superadministrador asigna módulos
  (`POST`/`PUT /businesses`, `@SuperAdminOnly()`).
- **Lo que guarda este módulo** (colección `business_setups`, un documento por negocio, índice único `businessId`): descripción, logo,
  horario base, horarios propios de módulos y progreso. Se crea con la primera escritura; leer no crea nada.
- Todas las respuestas llevan `Cache-Control: no-store`. Las escrituras devuelven el **estado completo** (el mismo de `GET`), así
  la pantalla se repinta con lo que el servidor guardó.

### Estado completo: `GET /business-setup/businesses/:businessId`
```json
{
  "business": { "id": "…", "status": "active", "currency": "COP", "timezone": "America/Bogota" },
  "modules": [
    { "id": "turnos", "name": "Turnos", "description": "…", "schedule": { "mode": "inherited" }, "settings": { "status": "ready", "summary": { "queueCount": 2, "operatorCount": 3 } } },
    { "id": "pedidos", "name": "Pedidos", "description": "…", "schedule": { "mode": "inherited" }, "settings": { "status": "pending" } }
  ],
  "profile": { "name": "…", "legalName": null, "taxId": null, "phone": null, "supportEmail": null, "address": null, "website": null, "description": null },
  "category": { "id": "gastronomy", "other": null },
  "turnos": { "profile": "restaurant", "suggested": "restaurant", "profiles": [{ "id": "clinic", "name": "Clínica / Salud", "description": "…", "suggestedQueues": ["Consulta general", "Laboratorio"] }] },
  "logo": null,
  "schedule": {
    "timezone": "America/Bogota",
    "base": { "days": { "mon": { "open": true, "ranges": [{ "start": "08:00", "end": "18:00" }] }, "tue": {}, "…": "los 7 días" }, "saved": false, "openNow": true },
    "modules": {
      "pedidos": { "inherit": true, "days": {}, "ownDays": null, "openNow": true },
      "turnos": { "inherit": true, "days": {}, "ownDays": null, "openNow": true }
    }
  },
  "progress": { "currentStep": null, "visitedSteps": [], "baseReady": false, "baseReadyAt": null }
}
```
- `modules` contiene únicamente los módulos habilitados para el negocio y disponibles en el catálogo, en el orden `turnos`, `pedidos`. Puede ser `[]`. `schedule.mode` es `inherited` o `custom`. `settings.status` es `pending` hasta que el módulo informe que su configuración está preparada. Los resúmenes incluyen `queueCount` para Turnos y `modalityCount` para Pedidos, además de `operatorCount`.
- `turnos`: `null` si el negocio no tiene Turnos. Si lo tiene, `profile` es el perfil de atención vigente (el elegido o, si nadie eligió, el que sugiere la categoría), `suggested` el que sugiere la categoría y `profiles[]` las cinco opciones con los nombres de las filas que sugiere cada una.
- `profile` y `category` son los datos del negocio tal como están ahora (precarga del formulario). `description` es de este módulo.
- `logo`: `null` o `{ contentType, sizeBytes, updatedAt, url }`. **Los bytes nunca vienen en el JSON**: se piden a `url` (ver Logo).
- `schedule.base.saved` es `false` mientras nadie guardó un horario: `days` muestra entonces el horario por defecto (lunes a viernes
  08:00-18:00, sábado 09:00-13:00, domingo cerrado). `schedule.modules.<id>.days` es el horario **efectivo** (el del negocio si hereda,
  el propio si no) y `ownDays` el propio guardado (se conserva aunque el módulo herede). `openNow` evalúa el instante actual en la zona
  horaria del negocio (`null` si la zona no sirve).
- `progress.currentStep` es uno de `data`, `schedule`, `category`, `review` (o `null`); `visitedSteps` no repite. `baseReady` indica que
  la base se guardó como preparada y nadie la modificó después.

### Rutas
| Método | Ruta (tras `/business-setup/businesses/:businessId`) | Qué hace |
|--------|------------------------------------------------------|----------|
| `GET` | `` | Estado completo; sirve para retomar donde quedó, también en otra sesión. |
| `GET` | `/modules` | `{ baseReady, modules[] }`: pantalla inicial. |
| `PUT` | `/profile` | Formulario «Datos del negocio». |
| `PUT` | `/category` | «Tipo de negocio». |
| `PUT` | `/logo` · `DELETE /logo` · `GET /logo` | Subir o reemplazar, quitar, descargar el logo. |
| `PUT` | `/schedule` | Horario base del negocio. |
| `PUT` | `/schedule/modules/:moduleId` | Hereda o tiene horario propio un módulo asignado. |
| `PUT` | `/progress` | Recuerda el paso actual. |
| `POST` | `/complete` | «Guardar configuración base». |
| `GET`, `POST` | `/integrations/whatsapp` | Consulta o actualiza la simulación local de WhatsApp del negocio. |
| `GET`, `POST` | `/integrations/whatsapp/cloud-test` | [Prueba de Cloud API](#canal-compartido-de-whatsapp) para un administrador del negocio piloto. El POST puede enviar una respuesta real. |
| `GET`, `PUT` | `/integrations/whatsapp/menu` | Consulta el [menú de bienvenida](#menú-de-bienvenida-de-whatsapp) o cambia su activación para el piloto. |
| `POST` | `/integrations/whatsapp/menu/preview` | Simula una secuencia de mensajes sin enviar ni guardar la conversación. |
| `POST` | `/integrations/whatsapp/permissions/lookup` | Consulta los [permisos y la ventana de servicio](#reglas-de-mensajería-de-whatsapp) de un teléfono. |
| `POST` | `/integrations/whatsapp/permissions/revoke` | Registra la baja de una finalidad o la baja total del contacto. |
| `GET` | `/integrations/whatsapp/pending` | Respuestas pendientes de la línea del negocio. Solo para el administrador. |
| `POST` | `/integrations/whatsapp/pending/:id/assign` | Asigna una respuesta o una solicitud de asesor a Turnos o Pedidos. |
| `POST` | `/integrations/whatsapp/pending/:id/close` | Cierra una solicitud de asesor completa sin enviar una respuesta al cliente. |

**`PUT /profile`** reemplaza el formulario completo: `{ name, legalName?, taxId?, phone?, supportEmail?, address?, website?, description? }`.
`name` es obligatorio (2 a 120); un campo omitido o en blanco se **borra**. Las reglas y normalizaciones son exactamente las del formulario del
superadministrador (`phone` `+573001234567`, `taxId` 4 a 20 caracteres, `website` sin protocolo pasa a `https://…`, correo en minúsculas).
`description` hasta 500 caracteres. La moneda y la zona horaria **no** son editables y se muestran en solo lectura. Cualquier otro campo
(`modules`, `boss`, `currency`, `timezone`, `category`, `status`...) responde `400`.

**`PUT /category`**: `{ category, categoryOther? }` con `category` en `gastronomy`, `retail`, `professional-services`, `health-wellness`, `other`.
Con `other`, `categoryOther` (2 a 60 caracteres) es obligatorio (`400` con `fields.categoryOther`); con otra categoría se descarta. La
precarga es la categoría registrada por el superadministrador.
Para un negocio **con Turnos** el cuerpo acepta además `turnosProfile` (`clinic`, `restaurant`, `bank`, `salon` o `custom`): el **perfil de atención**
que sugiere las primeras filas de Turnos. Ese dato **pertenece a Turnos** (se guarda allí y es el mismo que edita su primer paso), así que
cambiarlo desde aquí nunca borra ni duplica lo ya configurado en Turnos (ver «Cambiar el perfil» en el módulo `turnos`). Sin `turnosProfile` el
perfil queda como estaba. Un perfil desconocido o enviado a un negocio sin Turnos responde `400` con `fields.turnosProfile`, y no cambia nada.

**Logo.** `PUT /logo` es `multipart/form-data` con **un** campo de archivo llamado `logo` (nada más). PNG, JPG o WebP de **hasta 1 MB**
(`1 048 576` bytes; un archivo mayor devuelve `413`). El tipo se decide por los **bytes** del archivo (firma PNG, JPEG o WebP), no por la extensión ni por el
`Content-Type` que declare el navegador: SVG, GIF, texto o un archivo renombrado dan `400` (`code: "invalid-logo"`, `fields.logo`). Un tipo
declarado que contradice el contenido también da `400`. `GET /logo` devuelve la imagen con su `Content-Type`, `X-Content-Type-Options: nosniff`
y `Cache-Control: no-store`; **necesita el `Authorization`**, así que el front la descarga con `fetch` y la muestra con un `blob:` URL (una
etiqueta `<img src>` directa no envía el token). Sin logo, `404`. `DELETE /logo` es idempotente.

**Horarios.** Cuerpo de `PUT /schedule`: `{ "schedule": { "mon": { "open": true, "ranges": [{ "start": "08:00", "end": "18:00" }] }, "tue": …, "sun": { "open": false, "ranges": [] } } }`
(días `mon tue wed thu fri sat sun`, los siete obligatorios).
- Horas `HH:mm` de 24 h (`00:00` a `23:59`), **hora local del negocio**: el servidor no las convierte a UTC. La zona horaria del negocio
  (`schedule.timezone`, la registrada por el superadministrador) interviene al comparar un instante con ellas (`openNow`).
- Un día abierto tiene de 1 a 6 franjas; cada franja necesita **apertura y cierre**; el cierre es posterior a la apertura del mismo día
  (no hay franjas que crucen la medianoche); las franjas de un día no se solapan (una puede empezar justo cuando termina otra). Un día cerrado
  no guarda franjas. Se guardan ordenadas por apertura.
- Los errores llegan **todos juntos** y con la ruta del campo: `400 { "code": "invalid-schedule", "message": [...], "fields": { "schedule.mon.ranges.1.end": ["…"] } }`.
  Nada se guarda si hay un error.
- **Herencia.** `PUT /schedule/modules/:moduleId` con `{ "inherit": true }` hace que el módulo siga al negocio: cualquier cambio posterior del
  horario base se refleja de inmediato (se calcula al leer, no se copia). Con `{ "inherit": false, "schedule": {…} }` el módulo usa el suyo,
  que **no** cambia cuando cambia el del negocio (es la excepción). Con `{ "inherit": false }` sin `schedule` usa el que ya tenía o, si nunca tuvo, una copia del horario del negocio en ese
  momento. Al volver a `inherit: true` el horario propio se **conserva** (`ownDays`), y reaparece si se vuelve a `inherit: false`. Un módulo
  que el superadministrador retira deja de aparecer y de poder configurarse; si se vuelve a asignar, recupera su excepción.

**`PUT /progress`**: `{ "step": "data" | "schedule" | "category" | "review" }`. Solo recuerda dónde está la persona; no valida el orden ni cambia
`baseReady`. Cada paso guarda lo suyo con su ruta, así que **cerrar sesión no pierde nada**: al volver, `GET` devuelve todo.

**`POST /complete`** («Guardar configuración base»): vuelve a validar lo que tiene la base (nombre, `other` con descripción, horario base y
horarios propios) y marca **solo la base** como preparada (`progress.baseReady: true`, `baseReadyAt`, `currentStep: "review"`). Repetirlo no cambia la
fecha. Si algo no es válido: `409 { "code": "setup-incomplete", "fields": {…} }`. **Cualquier cambio posterior** de datos, tipo, logo u horarios
(no el de paso) la vuelve a `baseReady: false`: hay que revisarla y guardarla otra vez. Esto no marca los ajustes de cada módulo: el estado de cada
uno lo dice el propio módulo en `modules[].settings.status`.

### Errores
`400` validación (`message` lista de textos y `fields` por campo, como el resto de la API) · `401` sin token o sesión terminada
(`code: "session-expired"`) · `403` token de superadmin, o módulo no asignado (`code: "module-not-enabled"`) · `404` negocio que no administras · `409`
`setup-incomplete` · `413` logo de más de 1 MB.

### Configuración → Integraciones → WhatsApp

La ruta `/business-setup/businesses/:businessId/integrations/whatsapp` permite al administrador ensayar la configuración
desde el alta, incluso con la base o los módulos pendientes. La simulación es independiente de la operación de Turnos y Pedidos.
Ninguna acción comunica datos a Meta, registra plantillas externas ni envía mensajes. Tampoco cambia `baseReady`.

`GET` y cada `POST` correcto devuelven `200` con el estado completo de la demo.

- `businessId`, `businessName` y `mode: "demo"` identifican el negocio actual y el alcance de la prueba.
- `demoAvailable` indica si se permite probar. Por defecto se habilita con `NODE_ENV` ausente, `development` o `test`.
  `NECTO_WHATSAPP_DEMO=true` la habilita explícitamente y `false` la desactiva en cualquier entorno.
  Con la demo desactivada, `GET` devuelve los valores iniciales sin actividad ni preferencias anteriores y `POST` responde
  `403 whatsapp-demo-disabled`.
- `version` comienza en 0. `status` comienza en `disconnected` y `line` en `null`. En `demo-connected`, la línea muestra
  el nombre actual en `displayName` y el número ficticio `+1 202 555 0147` en `phone`. `lastCheckedAt` es una fecha ISO o `null`.
- `events[]` devuelve `{ id, enabled, templateName, text }` por evento disponible. Turnos aporta `turn-created` (`turno_creado`)
  y `turn-called` (`turno_llamado`). Pedidos aporta `order-confirmed` (`pedido_confirmado`) y `order-ready` (`pedido_listo`).
  Al retirar un módulo se ocultan sus eventos y su actividad, y se conservan las preferencias por si vuelve a asignarse.
- `history[]` muestra la actividad de las últimas 20 acciones, en orden de más reciente a más antigua.
  Cada entrada contiene `action`, `at` en formato ISO y, si corresponde, `eventId`. El historial omite el texto de las plantillas.

Cada `POST` incluye la última `version` recibida y una `action`. Solo admite los campos adicionales de la acción elegida.

| Acción | Campos adicionales | Efecto local |
|---|---|---|
| `connect` | Ninguno | Activa la línea ficticia desde el estado desconectado y actualiza la comprobación. |
| `reconnect` | Ninguno | Repite la conexión si ya se hizo alguna vez y actualiza la comprobación. |
| `check` | Ninguno | Actualiza `lastCheckedAt` con la línea activa. |
| `test` | `eventId` | Con la línea activa, registra una prueba manual incluso si el aviso automático está desactivado. |
| `disconnect` | Ninguno | Quita la línea y pausa los avisos. Conserva las preferencias, la última comprobación y el historial. |
| `save-event` | `eventId`, `enabled` booleano y `text` | Sustituye el aviso y la plantilla local del evento incluso sin conexión. |

El texto admite de 1 a 500 caracteres después de recortar espacios. Las únicas variables permitidas son `{{negocio}}` y
`{{codigo}}`, ambas opcionales. Usa solo datos ficticios en la demo. Los campos de teléfono, destinatario, credenciales o
línea se rechazan. Un cuerpo inválido o un evento ajeno a los módulos asignados devuelve `400`.

La colección `business_whatsapp_demos` utiliza el identificador del negocio como `_id`. La primera escritura crea el documento
y cada acción válida incrementa la versión una vez. Si dos solicitudes usan la misma versión, solo una puede guardarse.
Una versión obsoleta o una transición inválida devuelve `409 whatsapp-demo-conflict`. Vuelve a consultar el estado antes de reintentar.

### Cómo conectar el HTML (`necto-negocios-configuracion`)
| Pantalla / acción del HTML | Backend |
|----------------------------|---------|
| Elegir negocio (`no-business-context`) | `GET /business-access/businesses` (ya existe) y luego `GET /business-setup/businesses/:id` |
| Pantalla de módulos (`negocio-modulos`), «Base preparada» | `modules` y `progress.baseReady` del estado |
| Datos (`negocio-datos`): `name phone email address legal tax website about` | `profile`: `name phone supportEmail address legalName taxId website description` → `PUT /profile` |
| Logo (`no-logo-file`, quitar) | `PUT` / `DELETE /logo`; `logo.url` para mostrarlo |
| Horarios, pestañas Negocio / módulo, «Heredar» | `PUT /schedule`, `PUT /schedule/modules/:id` |
| Tipo (`negocio-tipo`), «Otra» | `PUT /category` (`Otra` → `other` + `categoryOther`) |
| «Perfil de atención de Turnos» (`no-turnos-profile`) | `turnos.profile` / `turnos.profiles` del estado; se guarda con `PUT /category { …, turnosProfile }` |
| Tarjeta de Turnos o Pedidos | `modules[].settings.status` (`pending` / `ready`) indica si puede entrar a la operación o debe abrir primero el asistente del módulo. |
| Siguiente / Atrás entre pasos | `PUT /progress` |
| «Guardar configuración base» | `POST /complete` |
Las claves del HTML (`legal`, `tax`, `email`, `about`, categorías en español) se traducen a las del contrato en el cliente del módulo.
Las claves de categoría: `Gastronomía`→`gastronomy`, `Retail y boutique`→`retail`, `Servicios profesionales`→`professional-services`,
`Salud y bienestar`→`health-wellness`, `Otra`→`other`.

## Módulo turnos
La **configuración** de Turnos de un negocio: perfil de atención, filas, reglas generales y operadores. Referencia visual:
`referencias html/necto-configuracion-turnos.html`. La **operación** (emitir y atender turnos, tablero, encuestas, tiempo real) está más abajo, en «Operación de Turnos».
Colección propia: `turnos_configurations` (un documento por negocio, índices `{ businessId }` único y `{ operators.email }`).

- **Dos roles, dos controladores.** La configuración (`/turnos/businesses/:businessId/…`) es del **administrador** de ese negocio
  (`@RequiresBusinessModule('turnos')`: jefe vigente de un negocio activo que tiene Turnos). La vista del operador
  (`/turnos/businesses/:businessId/operator`) es del **operador** (`@OperatesModule('turnos')`). Se comprueba **en cada petición**, contra la
  base; el negocio de la URL, el rol, los módulos y las filas nunca se toman de lo que envía la página. Sin token `401`; token de
  superadmin `403`; negocio ajeno, inexistente, pausado o mal formado, o ser operador (que no jefe) en una ruta de administrador, **el mismo
  `404`**; Turnos no habilitado en el negocio, `403` con `code: "module-not-enabled"`.
- **Un documento, una escritura.** Filas y operadores viven en el mismo documento de `turnos_configurations` para cada negocio:
  cualquier cambio que toque a la vez filas y operadores (eliminar una fila y reasignar a quien se quedaría sin ninguna) es **una sola
  escritura condicionada a la `version` leída**; si alguien escribió en medio, el cambio se recalcula sobre lo que escribió (hasta 5
  intentos) y, si no se logra, `409 concurrent-change`. Un negocio nunca muestra un operador sin fila.
- **Primera apertura.** `GET` genera **una vez** las filas sugeridas por el perfil y las guarda (así tienen `id` estables). Abrir de nuevo no
  genera nada. El perfil es el elegido en la configuración base o, si nadie eligió, el que sugiere la categoría (`gastronomy` → `restaurant`,
  `health-wellness` → `clinic`, `retail` y `professional-services` → `bank`, `other` → `custom`). Todos los perfiles, incluido `custom`
  («Atención general»), parten con al menos una fila.
- Todas las respuestas llevan `Cache-Control: no-store`. **Cada escritura devuelve el estado completo** (el mismo del `GET`); `POST /queues` y
  `POST /operators` añaden `created: { id }` con el id de lo creado.

### Estado completo: `GET /turnos/businesses/:businessId`
```json
{
  "business": { "id": "…", "name": "Casa Oliva", "category": "gastronomy", "categoryOther": null },
  "profile": { "id": "restaurant", "suggested": "restaurant", "suggestionsUntouched": true },
  "queues": [
    {
      "id": "…", "name": "Pedidos en caja", "color": "orange", "mode": "auto", "averageMinutes": 8, "source": "restaurant",
      "overrides": { "prefix": null, "urgentMinutes": null, "busyLimit": null, "fullLimit": null },
      "effective": { "prefix": "P", "urgentMinutes": 10, "busyLimit": 4, "fullLimit": 8 },
      "ticketExample": "P-001"
    }
  ],
  "rules": { "prefixMode": "initial", "fixedPrefix": null, "dailyReset": true, "urgentMinutes": 10, "busyLimit": 4, "fullLimit": 8 },
  "operators": [{ "id": "…", "name": "Laura Gómez", "email": "laura@example.com", "phone": null, "queueIds": ["…"], "createdAt": "…" }],
  "progress": { "currentStep": null, "visitedSteps": [], "ready": false, "readyAt": null },
  "catalog": { "profiles": [{ "id": "clinic", "name": "Clínica / Salud", "description": "…", "suggestedQueues": [{ "name": "Consulta general", "mode": "auto", "averageMinutes": 14 }] }], "colors": ["orange", "purple", "blue", "green", "pink", "amber"], "modes": ["auto", "manual"], "prefixModes": ["initial", "fixed", "none"], "steps": ["profile", "queues", "rules", "operators", "review"], "limits": { "…": "…" } }
}
```
- `profile.suggestionsUntouched`: `true` mientras las filas siguen siendo las sugeridas sin tocar y no hay operadores (cambiar el perfil las **reemplaza**); `false`
  cuando hay trabajo de la persona (cambiar el perfil lo conserva): la pantalla debe ofrecer «Solo cambiar perfil» o «Añadir sugerencias».
- `queues[].source`: `"custom"` (la creó la persona) o el id del perfil que la sugirió («Sugerida · Clínica / Salud» en la pantalla).
- `queues[].overrides`: lo que la fila fija **por su cuenta**; `null` es «usa la regla general», **campo por campo**. `effective` es lo que la fila usa de
  verdad (propio o heredado) y `ticketExample` el número de ejemplo (`C-001`, `T-001`, `001`): la pantalla no necesita recalcular la herencia.
- `catalog` trae lo que la interfaz necesita para validar igual que el servidor: perfiles con sus filas sugeridas, colores, modos, límites.
  `limits`: nombre de fila 2 a 60, promedio 1 a 1440 min, prefijo 1 a 5 letras o dígitos, urgencia 1 a 1440, ocupada 1 a 9999, llena 1 a 10000
  (la **general** parte de 2), operador 2 a 80 caracteres, teléfono 7 a 15 dígitos, hasta 30 filas y 100 operadores por negocio (límites propios del producto).

### Rutas de la configuración (tras `/turnos/businesses/:businessId`)
| Método | Ruta | Qué hace |
|--------|------|----------|
| `GET` | `` | Estado completo (la primera vez genera las filas sugeridas). |
| `PUT` | `/profile` | `{ profile, addSuggestedQueues? }`: cambia el perfil de atención. |
| `POST` | `/queues` · `PUT /queues/:queueId` · `DELETE /queues/:queueId` | Crear (`201`), reemplazar lo editable, eliminar. |
| `PUT` | `/rules` | Reglas generales. |
| `POST` | `/operators` · `PUT /operators/:operatorId` · `DELETE /operators/:operatorId` | Crear (`201`), reemplazar, retirar. |
| `PUT` | `/progress` | `{ step }`: recuerda el paso actual (`profile`, `queues`, `rules`, `operators`, `review`). |
| `POST` | `/complete` | «Guardar configuración»: la marca como preparada. |

**Cambiar el perfil** (`PUT /profile`, y también `turnosProfile` en la configuración base): **nunca borra ni duplica** lo que hizo la persona.
- Si las filas siguen siendo las sugeridas sin tocar (nadie editó filas, reglas ni operadores) y no hay operadores, se **reemplazan** por las del nuevo perfil.
- Si no, filas, reglas y operadores quedan **exactamente** como están y solo cambia el perfil. Con `addSuggestedQueues: true` se **añaden** las
  sugeridas del nuevo perfil, saltando las que ya existen por nombre (sin distinguir mayúsculas): pedirlo otra vez no añade nada.
- El mismo perfil sin `addSuggestedQueues` no cambia nada. Un perfil desconocido: `400` con `fields.profile`.

**Filas** — `{ name, mode, averageMinutes, color?, overrides? }` con `overrides: { prefix?, urgentMinutes?, busyLimit?, fullLimit? }`:
nombre único en el negocio (sin distinguir mayúsculas), `mode` `auto` o `manual`, `color` de la paleta (si falta, se elige uno), y cada valor propio
**opcional e independiente**: omitido o `null` hereda el general. El prefijo propio se normaliza a mayúsculas sin tildes. `PUT` **reemplaza**: un campo de
`overrides` que no se envía vuelve a heredar. Errores `400` con `code: "invalid-queue"` y `fields` (`name`, `mode`, `color`, `averageMinutes`, `overrides.prefix`…).

**Reglas** — `{ prefixMode: "initial" | "fixed" | "none", fixedPrefix?, dailyReset, urgentMinutes, busyLimit, fullLimit }`.
`fixedPrefix` es obligatorio solo con `fixed` (y se guarda `null` con los otros modos). `fullLimit` debe ser **mayor** que `busyLimit`.

**Límite de llena mayor que el de ocupada, con valores heredados y propios.** Se valida con lo que la fila **realmente** usa (propio o general):
- Al guardar una fila: una `busyLimit` propia que alcanza la `fullLimit` **heredada**, o una `fullLimit` propia que no supera la `busyLimit` heredada, se rechaza
  (`400`, `fields["overrides.fullLimit"]`).
- Al guardar las reglas generales: si cruzarían con los valores propios de alguna fila, se rechaza (`400`, `fields.fullLimit`) nombrando las filas, y no cambia nada.
- Al guardar como preparada se vuelve a comprobar todo.

**Operadores** — `{ name, email, phone?, queueIds }`: nombre (2 a 80) y correo **obligatorios**, teléfono opcional (se limpia: `+573001234567`),
y **una o varias** filas **existentes de este negocio** (un id de otro negocio, o ninguno, es `400` con `fields.queueIds`). El correo es con el que
entra, se normaliza como en el login (sin espacios, en minúsculas) y es único entre los operadores del negocio (`400` con `fields.email`); la misma
persona sí puede ser operadora de varios negocios. Agregar operadores es **opcional**. Quitar un operador (`DELETE`) elimina **solo su asignación a
Turnos de este negocio**: no borra su identidad (que es solo el correo), ni sus sesiones, ni sus accesos a otros negocios o roles.

**Eliminar una fila** — `DELETE /queues/:queueId` con cuerpo opcional `{ reassignments: [{ operatorId, queueId }] }`:
- Quien tiene **otras** filas solo pierde esta. Quien se quedaría **sin ninguna** necesita una nueva fila en `reassignments`.
- Si falta alguno: `409` con `code: "reassignment-required"` y `fields["reassignments.<operatorId>"]` por cada persona; **no se elimina nada**.
- Una reasignación hacia la fila eliminada, hacia una fila que no existe o es de otro negocio, para alguien que no la necesita o repetida: `400` con
  `fields["reassignments.<n>.…"]`.
- Es la única fila del negocio y tiene operadores (no hay a dónde moverlos): `409` con `code: "queue-has-operators"`.
- Fila y operadores cambian en **una sola escritura**: o pasa todo o no pasa nada, y nadie queda sin fila.

**Guardar la configuración** — `POST /complete` exige **al menos una fila** y **reglas válidas** (y que filas y operadores sigan siendo válidos);
los operadores son opcionales. Marca `progress.ready` y `readyAt`; repetirlo conserva la fecha. Si no se cumple: `409` con `code: "turnos-incomplete"` y
`fields` (`queues`, `rules.<campo>`, `queues.<id>.…`, `operators.<id>.…`). **Cualquier cambio posterior** de perfil con efecto, filas, reglas u
operadores la vuelve a `ready: false`; mover el paso (`PUT /progress`) no. **Recuperar**: `GET` devuelve todo lo guardado, también tras cerrar sesión.

### Vista del operador: `GET /turnos/businesses/:businessId/operator`
```json
{ "business": { "id": "…", "name": "Casa Oliva" }, "operator": { "id": "…", "name": "Laura Gómez", "email": "laura@example.com" },
  "queues": [{ "id": "…", "name": "Laboratorio", "color": "purple", "mode": "manual", "averageMinutes": 25 }] }
```
El operador se busca por el **correo de la sesión** (nunca por algo que envíe la página) y la respuesta trae **solo sus filas**: sin reglas, sin otros
operadores, sin ninguna ruta administrativa. Es de solo lectura; no concede acceso a otros módulos del negocio. Si se le quita la asignación o su última fila,
se deshabilita Turnos o se pausa el negocio, responde `404` en la petición siguiente.

### Login compartido
El operador entra por `/business-access` (ver ese módulo), con su correo y un código real enviado por correo (vencimiento, un solo uso y los mismos
límites de solicitudes e intentos). No existe ningún código de prueba. `verify` y `GET /business-access/accesses` devuelven `accesses[]` con
`role: "admin" | "operator"`; con más de uno se elige negocio y rol. Turnos se registra como fuente de asignaciones al arrancar
(`TurnosOperatorAccessSource`) y solo cuenta a un operador que conserva al menos una fila existente.

### Errores del módulo
`400` validación (`message` lista y `fields`; `code` `invalid-queue`, `invalid-rules`, `invalid-operator`, `invalid-profile`, `invalid-request`) ·
`401` sin token o sesión terminada (`session-expired`) · `403` token de superadmin, o `module-not-enabled` · `404` negocio, fila u operador que no es tuyo ·
`409` `reassignment-required`, `queue-has-operators`, `turnos-incomplete`, `concurrent-change`.

### Contrato público (`turnos/public.ts`)
`TurnosBaseSetup`, que usa la configuración base: opciones de perfil, perfil vigente, elegirlo y el estado de Turnos (`ready`, filas, operadores). Quien
elige el perfil debe ser el jefe vigente de un negocio activo con Turnos, comprobado en la misma operación.

### Cómo conectar el HTML (`necto-configuracion-turnos`)
| Pantalla / acción del HTML | Backend |
|----------------------------|---------|
| Tarjeta de Turnos en los módulos, «Configurar» / «Revisar configuración» | `modules[].settings.status` de `GET /business-setup/businesses/:id` |
| `turnos-perfil`: tarjetas de perfil y filas sugeridas | `catalog.profiles`, `profile.id`; `PUT /profile` |
| Diálogo «Añadir otras filas sugeridas» (`nt-change-profile-*`) | «Solo cambiar perfil» → `addSuggestedQueues: false`; «Añadir sugerencias» → `true` |
| `turnos-filas`: lista, «Nueva fila», editar, eliminar | `queues[]`; `POST` / `PUT` / `DELETE /queues` |
| Diálogo de fila: nombre, modo, promedio, color, reglas propias | cuerpo de fila; `overrides` vacío = «General: …» (`rules`) |
| `turnos-reglas`: prefijo, reinicio, urgencia, ocupada, llena | `PUT /rules` |
| `turnos-operadores`: alta, edición, filas por operador | `POST` / `PUT /operators`; `queueIds` |
| «Continuar sin agregar» operadores | no hace falta llamar nada: los operadores son opcionales |
| Diálogo «Eliminar fila» con reasignación (`nt-delete-reassign`) | `DELETE /queues/:id` con `reassignments`; `409 reassignment-required` lista a quién falta |
| «Ver acceso OTP» / «Probar su acceso» | el operador entra por `/business/access` con su correo; el código real llega por correo |
| `turnos-revision` y «Guardar configuración» | `POST /complete` |
| `turnos-acceso-operador` | `GET /turnos/businesses/:id/operator` |
| Siguiente / Atrás entre pasos | `PUT /progress` |
Las claves del HTML (`average`, `queueIds`, `urgent`, `busy`, `full`, `prefixMode: 'initial'`) se traducen a las del contrato en el cliente del módulo.

## Operación de Turnos (módulo `turnos`)
Emitir, buscar, llamar y atender turnos; el tablero del administrador (métricas, equipo, actividad, reporte CSV), la pantalla de sala, las encuestas
de satisfacción y las actualizaciones en tiempo real. Sigue siendo el **mismo módulo** `turnos` (la configuración y la operación comparten filas, reglas y
operadores). La operación usa `turnos_tickets` (los turnos), `turnos_counters` (la numeración) y `turnos_surveys` (invitaciones y respuestas).
### Quién puede qué (se valida en CADA petición y en cada conexión en vivo)
| Rol | Rutas | Qué puede |
|-----|-------|-----------|
| **Administrador** (jefe vigente, negocio activo, Turnos habilitado) | `/turnos/businesses/:businessId/insights/*` y la configuración | **Mira** todo el negocio (tablero, equipo, turnos, reportes, encuestas), **configura** (operadores, permisos, pantalla de sala, encuestas, pausar filas) y **también atiende**: crea, llama, completa, cancela y marca ausente con las mismas rutas de turnos bajo `/insights`, atribuido a su propia identidad (`admin:<correo>`, con el nombre del jefe), con el mismo límite de un turno por persona y por fila. |
| **Operador** (asignado, `active`, con al menos una vista y una fila) | `/turnos/businesses/:businessId/operation/*` | Solo lo que su administrador le dio: **vistas** (Inicio, Mis turnos, Crear turno, Filas, Encuestas) y **filas**. Nunca configura nada. |
- **Dos controladores, dos pares de guards.** Operación: `@OperatesModule('turnos')` (operador de ESE negocio, negocio activo, módulo habilitado) + `TurnosOperatorScopeGuard`,
  que busca su asignación **por el correo de la sesión**, exige que esté `active` y con la **vista** que declara la ruta (`@RequiresView`). Administrador: `@RequiresBusinessModule('turnos')`
  + `TurnosAdminScopeGuard`. Un operador en una ruta de administrador, y un jefe en una de operador, reciben `403`/`404`. El negocio, el rol, la vista y las filas **nunca** se leen de lo que
  envía la página: salen de la sesión y de los datos del momento.
- **Los permisos cambian en sesiones abiertas.** Nada del rol, las vistas ni las filas va en el token ni se copia en `business-access`: cada petición vuelve a leer la configuración.
  Si el administrador le quita una vista, la siguiente petición con el **mismo token** responde `403 view-not-allowed`; si lo apaga o le quita todas las vistas, deja de entrar.
  Cada turno que el operador deja de estar autorizado a atender **vuelve a su lugar en la fila** (evento `released`). Conserva las atenciones de las filas en las que sigue autorizado.
- **Estados del operador**: `pending` (recién asignado), `active` (puede operar) e `inactive` (apagado por el administrador). El **primer inicio de sesión con código** lo pasa de `pending`
  a `active` (`business-access` publica `MemberSignedIn` y `turnos` lo escucha). Un `inactive` no se reactiva solo. Sin vistas no hay acceso: ni siquiera se envía el código.
  Un operador `pending` que ya tiene sesión por otro acceso no puede operar hasta volver a entrar (`accesses[].operable: false`).
- **Vistas** (`views`, en el orden en que se ofrecen): `home` (Inicio), `my-turns` (Mis turnos: ver, buscar, llamar, completar, cancelar, ausente), `create-turn` (Crear turno), `queues`
  (Filas: ver estado y pausar/reanudar las suyas), `surveys` (Encuestas). La **primera** que tiene es donde aterriza al entrar (`accesses[].firstView`): va directo a su módulo,
  sin pasar por el tablero general.
- **Errores de permisos**: `403` con `code` `view-not-allowed` (no tiene esa vista), `operator-not-operable` (pendiente, apagado, sin vistas o sin filas), `administrator-required` (un operador en algo del administrador, p. ej. equipo, reporte o ajustes). Una fila, turno o respuesta **de otra fila** se responde `404`, igual que si no existiera.
### Configuración nueva (se edita con las rutas de configuración de siempre)
- **Fila**: `status` (`active` | `paused`) y `fields` (campos adicionales al crear un turno). `PUT /queues/:id` con `fields` los **reemplaza**; sin `fields` los conserva.
  Un campo es `{ id?, label, type, required?, options? }`; `type`: `text`, `number`, `phone`, `email`, `date`, `select` (necesita 2 a 20 `options`), `checkbox`. Hasta 10 por fila, etiqueta 2 a 60, sin etiquetas
  repetidas. El `id` se conserva (las respuestas se guardan con él); si falta se genera.
- **Operador**: `views` (lista; sin enviarla se conservan, y un operador nuevo parte con todas) y `status` (`active` | `inactive`; un operador nuevo parte `pending`). Las vistas se guardan en el orden del espacio de trabajo,
  sin importar cómo se envíen. Quien ya inició sesión no vuelve a `pending`.
- `GET /turnos/businesses/:businessId` ahora trae también `roomScreen`, `survey` y en `catalog`: `operatorViews`, `operatorStatuses`, `queueStatuses`, `fieldTypes`, `ticketStatuses`, `roomNameDisplays`, `roomScreenModes`, `ranges` y `limits`.
- **Eliminar una fila con turnos esperando o en atención** → `409 queue-has-open-turns`. Las restricciones de reasignación de operadores (`reassignment-required`, `queue-has-operators`) siguen igual.
### El turno
Estados: `waiting` → `attending` → `completed`; `cancelled` (desde esperando o en atención) y `no-show` (ausente: lo llamaron y no llegó).
```json
{ "id": "…", "code": "P-001", "queue": { "id": "…", "name": "Pedidos en caja" }, "status": "attending",
  "customer": { "name": "Ana Pérez", "phone": "+573001234567", "email": "ana@example.com" },
  "answers": [{ "fieldId": "doc", "label": "Documento", "type": "text", "value": "123" }], "note": null,
  "createdAt": "…", "createdBy": { "id": "…", "name": "Laura Gómez" }, "calledAt": "…", "attendedBy": { "id": "…", "name": "Laura Gómez" },
  "finishedAt": null, "cancelReason": null, "waitMinutes": 4, "serviceMinutes": null }
```
`GET /operation/tickets/:id` y `/insights/tickets/:id` añaden `events: [{ type, at, by, automatic }]` (`created`, `called`, `recalled`, `completed`, `cancelled`, `no-show`, `released`; `automatic: true` en la llamada que hace la fila sola).
- **Numeración.** Código = prefijo efectivo de la fila (propio, general o su inicial) + `-` + número de al menos 3 dígitos (`C-001`, `001`). El contador es **atómico** (`findOneAndUpdate` con `$inc` sobre `turnos_counters`), por prefijo dentro de un
  ámbito: el día del negocio **en su zona horaria** si `dailyReset` (reinicia a medianoche local) o «todos» si no. Dos filas con el mismo prefijo comparten la cuenta: **nunca hay códigos repetidos en un día** (además lo garantiza
  un índice único `{businessId, dayKey, code}`; si por un cambio de modo un código ya existe, se toma el siguiente número).
- **Crear** (`POST /operation/queues/:queueId/tickets`, vista `create-turn`): `{ customerName?, customerPhone?, whatsappConsent?, customerEmail?, note?, answers?, clientRequestId? }`. La fila debe ser del operador y no estar pausada (`409 queue-paused`).
  Los `answers` se validan contra los campos de la fila: obligatorios, tipo (número, teléfono, correo, fecha `AAAA-MM-DD`, opción de la lista, casilla) y sin respuestas a campos que la fila no pide; los errores salen por campo
  (`fields["answers.<id>"]`, `code: "invalid-ticket"`). `201` con el turno nuevo; con el mismo `clientRequestId` (8 a 64 caracteres) devuelve `200` con `created: false` y **el mismo turno**: un doble clic no crea dos.
- **Autorización del cliente.** En las rutas de creación de `operation` e `insights`, solo `whatsappConsent: true` autoriza la creación y el llamado de ese turno. Exige un `customerPhone` internacional válido en E.164 tras quitar separadores. El error `400 invalid-ticket` identifica `customerPhone`. Con `false` o sin el campo se permite omitir el teléfono o indicar un número local. Esto no concede ni revoca permisos del contacto. Los turnos anteriores se consideran sin autorización.
  El servidor registra el permiso de `turnos` con origen `turnos-form`, fecha de creación y el ID del turno como referencia. El turno, el permiso y su historial comparten la transacción. Solo se publica el evento al confirmar la escritura. Repetir el mismo `clientRequestId` no renueva permisos. Cambiar la decisión o el destinatario autorizado al repetir la clave devuelve `400 invalid-ticket` en `clientRequestId`.
- **Reordenar la espera.** `POST /operation/tickets/:ticketId/move` (operador con `my-turns` en sus filas) o `POST /insights/tickets/:ticketId/move` (administrador). El cuerpo requiere `beforeTicketId`, el UUID v4 del turno delante del que se coloca la tarjeta o `null` para moverla al final.
  Ambos turnos deben estar esperando en la misma fila manual. La API devuelve `409 manual-queue-required` en modo automático, `409 invalid-ticket-state` si un turno dejó de esperar y `404` si falta un turno, pertenece a otra fila o queda fuera del acceso.
  Devuelve `200` con `{ "moved": true }` y emite `ticket.moved` al cambiar el orden. Si ya estaba en su sitio, responde `200` con `{ "moved": false }` y omite el evento.
  El listado con `order=arrival`, la sala y `call-next` respetan la posición guardada en `waitingPosition` para los turnos en espera de filas manuales. Reordenar y llamar al siguiente en modo manual usan transacciones de MongoDB (réplica local `rs0`). Las filas automáticas, los informes y el orden `newest` usan las fechas originales.
- **Llamar.** `POST /operation/tickets/:id/call` y `POST /operation/queues/:id/call-next` (vista `my-turns`). En una fila **manual** se elige a quién llamar; en una **automática** solo el siguiente por orden de llegada (`409 not-next-in-line`).
  Cada persona puede atender **un turno por fila** a la vez. Llamar otro en la misma fila mientras atiende devuelve `409 operator-busy`. Puede iniciar otra atención en cualquier otra fila autorizada, manual o automática. Una fila vacía devuelve `409 queue-empty`.
- **Turno en atención.** `GET /operation/tickets/current?queueId=…` y `GET /insights/tickets/current?queueId=…` devuelven el turno de quien consulta en esa fila o `{ "ticket": null }`. Una fila inexistente o inaccesible devuelve `404`. Sin `queueId` se mantiene la respuesta de un solo turno y se elige el último llamado propio que sigue en atención entre las filas permitidas.
- **Completar** (`POST /operation/tickets/:id/complete`). En modo automático, la sesión personal indica si corresponde avanzar y cuándo hacerlo. `next` contiene el siguiente turno solo si la llamada fue inmediata. Los clientes anteriores que llaman directamente sin haber creado una sesión mantienen el avance inmediato al completar.
- **Atómico e idempotente.** Cada cambio de estado es **una escritura condicionada al estado esperado**. Repetir lo que ya está hecho responde `200` con `applied: false` y no cambia nada ni llama a otro turno; que otro operador ya lo tomó, `409 ticket-already-taken`;
  un estado que no admite el cambio, `409 invalid-ticket-state`. Dos operadores llamando al mismo turno a la vez: solo uno lo logra. Seis «completar» simultáneos: uno se aplica.
- **Pausar una fila** (`POST …/queues/:id/pause` y `…/resume`; administrador, o un operador con la vista `queues` en sus filas): no entran turnos nuevos, los existentes se conservan y se pueden atender. Es un interruptor operativo: **no** invalida «configuración preparada».
- **Listar y buscar** (`GET /operation/tickets`, `GET /insights/tickets`): `queueId`, `status` (uno o varios separados por coma), `search` (código, nombre, teléfono o correo; sin distinguir mayúsculas y sin interpretar patrones), `range` (`today`, `yesterday`, `7d`, `30d`) o `from`/`to` (`AAAA-MM-DD`, hasta 92 días, en la zona del negocio),
  `mine=true` (los que llamó el operador), `operatorId` (solo administrador), `order` (`newest` por defecto o `arrival`), `page`, `pageSize` (máx. 100). Respuesta `{ items, total, page, pageSize }`. Filtros inválidos: `400 invalid-filter` con `fields`.
### Sesiones de atención automática

El administrador usa `/turnos/businesses/:businessId/insights` y el operador con `my-turns` usa `/turnos/businesses/:businessId/operation` en sus filas asignadas.

- `GET …/automatic` devuelve `{ serverTime, sessions }` con las sesiones propias. Cada una contiene `queueId`, `state` (`active`, `waiting`, `paused` o `stopped`), `nextAt` (fecha ISO o `null`), `ticketId` y `arrived`. Una fila sin sesión empieza detenida.
- `POST …/queues/:queueId/automatic` recibe `{ action, ticketId? }` y devuelve el mismo formato. `start` y `resume` toman el primero por llegada o conservan el turno activo. `pause` y `stop` cancelan el próximo llamado y mantienen el turno actual. `now` adelanta la cuenta regresiva. `arrived` y `recall` requieren el UUID del turno en atención de quien opera. La primera acción confirma la llegada y cancela los avisos. La segunda emite un nuevo llamado.
- Las opciones `automation` de la fila se conservan al omitirlas en la edición. `delaySeconds` admite 0 a 120 (5 inicial). `recallSeconds` admite 0 para desactivar el temporizador o entre 5 y 600 segundos. `maxRecalls` admite 0 a 5 (2 inicial). `advanceOnNoShow`, `callOnArrival` y `playSound` empiezan en `true`. La sala tiene su propio ajuste de sonido.
- Completar o marcar ausente programa el próximo llamado si hay personas esperando y corresponde avanzar. Con `advanceOnNoShow` desactivado, la ausencia deja la sesión en pausa. Cancelar la atención actual también la pausa. Al vaciarse la fila, `callOnArrival` determina si se espera a la próxima persona o se detiene la sesión.
- El turno conserva `calledAt` para las métricas y registra `lastCalledAt` y `recallCount`. La sala muestra el último aviso. Los rellamados automáticos y manuales comparten el límite. La ausencia siempre la decide una persona. Una fila manual responde `409 auto-queue-required` y superar el límite devuelve `409 recall-limit-reached`.
- MongoDB guarda una sesión en `turnos_automatic_sessions` por negocio, operador y fila. Las escrituras con el turno usan transacciones. El servidor usa la conexión SSE de operación para programar los avisos y revalida el acceso antes de ejecutarlos. Cerrar todas las pestañas de trabajo suspende la ejecución. Al reconectar se revisan los plazos vencidos. La pantalla de sala por sí sola no activa llamados. Cambiar a manual o retirar acceso elimina las sesiones afectadas.

### Seguimiento y simulación de WhatsApp

La [guía de conexión con WhatsApp Cloud API](../../../docs/turnos-whatsapp.md) detalla la prueba del canal compartido y la activación temporal de los avisos de Turnos.

Sobre las rutas de `insights` y `operation`, el administrador y los operadores con **Mis turnos** pueden consultar un turno de sus filas. Se comprueba la asignación en cada petición.

| Método y ruta | Resultado |
|---|---|
| `GET /tickets/:ticketId/tracking` | Estado, vista previa, `whatsappConsent` del turno, modo `simulated`, `notices` reales y hasta diez simulaciones en `messages`. |
| `POST /tickets/:ticketId/tracking/simulate` | Simula el aviso actual de un turno abierto. Si ya existe con los mismos datos, responde con `recorded: false`. |
| `POST /tickets/:ticketId/tracking/link` | Genera una clave privada de 24 horas para un turno abierto. Devuelve `token` y `expiresAt`. |
| `GET /turnos/tracking/:token` | Consulta pública de solo lectura. Muestra negocio, fila, código, estado, códigos en atención, cantidad por delante y espera estimada. Sin nombres de clientes, teléfonos, notas, operadores ni lista de espera. Devuelve 404 si la clave es inválida, venció o el negocio perdió acceso. |

El cálculo usa la posición manual o la llegada en automático. Resta el tiempo transcurrido desde el primer llamado de cada atención al promedio configurado de la fila, con un minuto de margen mínimo por atención en curso. Con varios operadores se asignan las próximas disponibilidades en orden. Si nadie atiende, el cálculo parte del inicio de la atención y el primer turno queda sin hora estimada. El tiempo es orientativo y excluye pausas y demoras entre llamados.

`TurnosTrackingService` observa eventos confirmados y procesa cada fila en orden. Por defecto se simulan los avisos. Durante el [piloto de Turnos](../../../docs/turnos-whatsapp.md#activar-los-avisos-de-turnos-durante-una-prueba), `TurnosWhatsAppChannel` envía únicamente la creación y el primer llamado al canal compartido. El aviso de creación incluye un enlace privado generado al despachar. El botón **Simular aviso**, los rellamados y la proximidad siguen siendo locales.

`SimulatedWhatsAppChannel` implementa `TrackingChannel`. La colección `turnos_tracking_simulations` guarda avisos con clave de deduplicación y caducidad de 48 horas, sin copiar el teléfono. `turnos_tracking_links` conserva únicamente la huella de la clave, la referencia al turno y el vencimiento. La aplicación valida la vigencia aunque MongoDB todavía no haya retirado el registro. Evita registrar las rutas con claves en el proxy.

`turnos_tracking_attempts` guarda durante 48 horas la referencia de la solicitud o el motivo de rechazo, por negocio, turno y evento. `WhatsAppNoticeHistory.forTurn` consulta la modalidad (`service` o `template`) y el estado de cada aviso en la cola compartida. El detalle omite los identificadores internos y los datos del destinatario. El evento de Turnos que activa el adaptador vive en memoria hasta el ingreso en la cola persistente. Un reinicio en ese intervalo puede impedir que el aviso llegue a la cola.

### Migración del índice de atención por fila

En bases nuevas, Mongoose crea el índice único parcial de `turnos_tickets` para `businessId`, `attendedBy.operatorId` y `queueId` con `status: attending`. En bases existentes, el índice anterior sigue bloqueando la atención simultánea entre filas. Al actualizar la API, retira las instancias de la versión anterior para que no vuelvan a crear ese índice. Desde `packages/services/necto-api` usa el `MONGODB_URI` del entorno que vas a actualizar.

```bash
npm run migrate:turnos-queues
npm run migrate:turnos-queues -- --apply
```

La primera orden comprueba el índice sin escribir. La segunda valida la definición anterior, crea o confirma el índice por fila y solo entonces retira `businessId_1_attendedBy.operatorId_1`. Se puede repetir. Conserva todos los documentos y los demás índices. Si se necesita volver a la versión anterior, primero hay que resolver las atenciones simultáneas de cada persona antes de restaurar el índice global.

### Tablero y herramientas
Todo se **cuenta de los turnos reales**; si no hay datos, `0` y `null` (nunca un número inventado). Los rangos usan los días del negocio en su zona horaria.
| Ruta | Quién | Respuesta |
|------|-------|-----------|
| `GET /operation/home` · `GET /insights/overview` | operador (`home`) · administrador | `{ range, totals, mine, queues[], daily[], hourly[], truncated, generatedAt }`. `totals`: `created`, `completed`, `cancelled`, `noShow`, `called`, `averageWaitMinutes`, `averageServiceMinutes`, `completionRate`, `noShowRate`. `queues[]`: estado actual (`waiting`, `attending`, `longestWaitMinutes`, `urgent`, `state`: `empty`/`normal`/`busy`/`full`/`paused`, con los límites propios o heredados) y sus `metrics`. `daily`: un punto por día del rango (con los días vacíos); `hourly`: 24 horas locales. `mine`: lo que la persona misma atendió (también el administrador). `home` añade `current` (el último llamado propio aún en atención), `currentCount` (total propio en atención) y `activity`. |
| `GET /insights/workday` · `POST /insights/workday` | administrador | Vista previa e historial de los últimos 20 cierres. Envía `action` (`close` o `reopen`), el valor `review` de la vista previa y `cancelWaiting` booleano. Una revisión desactualizada, una atención activa o la espera sin confirmar devuelven 409. La transacción guarda el cierre, las cancelaciones y el fin de las sesiones automáticas. La reapertura del día conserva el historial. |
| `GET /insights/workday/status` · `GET /operation/workday/status` | administrador · operador | Estado del día local y hora del próximo cambio de día. |
| `GET /insights/statistics` | administrador | Recibe `range` (hoy por defecto, `today`, `yesterday`, `7d`, `30d`) o `from` y `to` inclusivos, hasta 92 días, y `queueId` opcional. Devuelve `timezone`, `generatedAt`, `current`, `previous`, `queues[]` y `operators[]`. Cada período incluye `range`, `totals` con espera y atención activas, `daily`, `hourly` y `truncated` al superar 20 000 turnos. Ambos usan el mismo filtro de fila, la fecha de emisión y la misma duración en días locales consecutivos. Los desgloses corresponden al período seleccionado y solo los turnos llamados se atribuyen a una persona. |
| `GET /insights/team` | administrador | `members[]`: por operador, `attended`, `completed`, `noShow`, `cancelled`, `averageServiceMinutes`, `current` y `currentCount` (total en atención en todas sus filas, incluso si el turno comenzó antes del rango). Incluye a quien fue retirado pero trabajó en el rango. |
| `GET /operation/activity` · `GET /insights/activity?limit=` | operador (`home`) · administrador | Lo último que pasó a los turnos, el más reciente primero (máx. 100). |
| `GET /operation/queues` · `GET /insights/queues` | operador (`queues`) · administrador | Estado de cada fila. |
| `GET /insights/tickets.csv` | administrador | Reporte con los mismos filtros (hoy si no se da rango). `text/csv; charset=utf-8` con BOM, `Content-Disposition: attachment`, `X-Report-Rows` y `X-Report-Truncated` (máx. 20 000 filas). Un texto que empieza por `=`, `+`, `-` o `@` lleva un apóstrofo delante para que la hoja de cálculo no lo ejecute como fórmula. Columnas: `code,queue,status,day,created_at,called_at,finished_at,wait_minutes,service_minutes,operator,customer_name,customer_phone,customer_email,note,cancel_reason,answers`. |
| `GET` · `PUT /insights/room-screen` | administrador | Ajustes de la pantalla de sala `{ mode: shared\|per-queue, enabled, queueIds\|null, customerName: full\|first-name\|hidden, playSound, recentCalls 1..10, message }` y últimos llamados para la vista previa del administrador. `customerName` controla qué nombre se muestra. Quitar una fila de la selección o eliminarla la saca. Una selección vacía vuelve a «todas». |
| `GET /insights/room-screen?view=display` | administrador | Pantalla de sala habilitada. Devuelve `business` (nombre y zona horaria), `settings`, `available`, `queue`, `current`, `upcoming` y `calls`. Si está apagada devuelve `current: null` y ambas listas vacías. |
| `GET /insights/room-screen?view=preview` | administrador | Vista previa del panel. Muestra la misma cantidad de llamados anteriores que la sala y funciona incluso con la pantalla apagada. |

El modo `shared` reúne las filas seleccionadas y conserva el enlace sin identificador de fila. Los registros anteriores se leen con ese modo. Un `PUT` sin `mode` conserva el valor guardado. En `per-queue`, cada monitor usa `?view=display&queueId=<id>`. La respuesta incluye el identificador y el nombre de la fila en `queue`. Un enlace de otro modo, sin la fila requerida o con una fila ajena, eliminada o desmarcada devuelve `available: false` y ningún turno. La vista previa del administrador acepta `?queueId=<id>` y selecciona la primera fila configurada cuando falta una selección válida.

La sala filtra las filas vigentes y seleccionadas antes de limitar resultados. `current` es el llamado más reciente que sigue en atención. `upcoming` trae hasta cinco turnos en espera con identificador, código y fila. Respeta los movimientos manuales dentro de cada fila y conserva las posiciones de las demás. En `view=display` y `view=preview`, `calls` excluye al turno actual y respeta `recentCalls`. Sin el parámetro `view` se conserva el historial original que incluye el llamado actual. En la pestaña de sala solo el turno actual puede incluir el nombre del cliente. Ambas vistas aplican `customerName` en el servidor y omiten teléfonos, correos, notas y respuestas a campos adicionales.

### Encuestas de satisfacción
- **Ajustes** (`GET`/`PUT /insights/surveys/config`, administrador): `{ enabled, channels: { email, whatsapp }, question, allowComment, thanksMessage?, validHours 1..720, queueIds|null }`. Empiezan **apagadas**.
- **Invitación.** Al **completar** un turno de una fila con encuesta, se crea **una** invitación (una por turno, aunque se complete dos veces) con un enlace privado `…/turnos/survey/<token>` (el token son 256 bits al azar y en la base solo se guarda su hash). Se envía por el **correo que la plataforma ya tiene** (`MailTransport`).
- **Sin éxitos ficticios.** `delivery.email.status`: `accepted` (el proveedor aceptó el mensaje; **no** significa que llegó), `failed` (con `failureCode`), `not-configured` (no hay proveedor de correo: no se envió nada), `no-contact` (el cliente no dejó correo), `not-requested`, `pending`.
  Las encuestas siguen sin integrar WhatsApp. `delivery.whatsapp` queda en `not-configured` o `no-contact` al solicitarlo.
- **El cliente responde sin iniciar sesión**, solo con el enlace: `GET /turnos/surveys/:token` (`{ businessName, queueName, question, allowComment, thanksMessage, expiresAt, closed: false|"answered"|"expired" }`) y
  `POST /turnos/surveys/:token` `{ rating 1..5, comment? }`. La primera respuesta válida se guarda de forma atómica. Un segundo envío recibe `409 survey-closed` con `fields.reason: ["answered"]`. Si el enlace venció sin respuesta, el mismo error incluye `fields.reason: ["expired"]`. El GET público y los errores nunca incluyen la calificación ni el comentario. Un enlace desconocido devuelve `404`. Ambas rutas tienen límite de peticiones.
- **Cálculos** (`GET /insights/surveys/summary` y `GET /operation/surveys/summary`, `range`/`from`/`to`, `queueId`, `operatorId` solo administrador): `overall` (`invited`, `responses`, `responseRate`, `average`, `satisfied` = % de 4 y 5, `distribution` 1 a 5), `trend` (un punto por día, `average: null` sin respuestas),
  `byQueue[]` y `byOperator[]`. Sin respuestas todo es `null`, no `0`. Listado de respuestas: `GET …/surveys/responses` (`rating`, `queueId`, `page`, `pageSize`), la más reciente primero, con `delivery` solo para el administrador.
- **Mismos permisos**: el operador necesita la vista `surveys`, ve **solo sus filas** y de los operadores **solo su propia fila**; pedir otra fila es `400 invalid-filter`.
### Tiempo real (Server-Sent Events)
`GET …/operation/events` (operador) y `GET …/insights/events` (administrador). Se abren con `fetch` y la cabecera `Authorization: Bearer …` (`EventSource` no puede enviarla); el cuerpo es `text/event-stream`.
La pantalla de sala usa `GET …/insights/events?view=display` con los mismos permisos y validación de sesión. Los monitores independientes añaden `&queueId=<id>` para recibir los avisos de su fila y los cambios generales del negocio y la sesión. Cada evento conserva el nombre y envía `data: {}`. La pestaña vuelve a consultar la vista filtrada cuando recibe el aviso. El canal de operación habitual conserva los datos de la tabla.

| Evento | Cuándo | Datos |
|--------|--------|-------|
| `ready` | al conectar | `{ role, queueIds, views, firstView }` (lo que la persona puede ver) |
| `ticket.created` · `ticket.called` · `ticket.recalled` · `ticket.completed` · `ticket.cancelled` · `ticket.no-show` · `ticket.released` | cambia un turno | `{ type, at, queueId, ticket }` con el turno completo solo para quien atiende (`my-turns`/`create-turn`) o el administrador; para el resto solo `{ id, code, status }` |
| `automatic.updated` | cambia la sesión de atención | `{ type, at, queueId }` solo para la persona que la opera |
| `ticket.moved` | cambia el orden de espera de una fila manual | `{ type, at, queueId }` para volver a consultar la fila |
| `queue.paused` · `queue.resumed` | se pausa o reanuda una fila | `{ type, at, queueId }` |
| `config.updated` | cambia la configuración (filas, reglas, operadores, encuesta) | `{ type, at }`: volver a pedir la configuración |
| `survey.answered` | llega una respuesta | `{ type, at, queueId }` (vista `surveys`) |
| `room-screen.updated` | cambian los ajustes de la sala | solo administrador |
| `access.updated` | el administrador cambió los permisos de ESTA persona | `{ role, queueIds, views, firstView }` nuevos |
| `access.revoked` | la persona ya no tiene acceso (sesión terminada, apagada, retirada, negocio pausado, módulo deshabilitado) | la conexión se cierra |
| `ping` | cada 15 s | revalida el acceso |
- **Autorización viva.** Al abrir pasan los mismos guards que cualquier ruta. Con la conexión abierta, cada evento (a lo sumo cada 5 s) y cada latido vuelven a comprobar sesión, rol en el negocio, módulo y estado, vistas y filas del operador (`BusinessAccessChecks`).
  Cada evento se filtra por lo que la persona puede alcanzar **en el momento de entregarlo**: un operador nunca recibe turnos de filas que no son suyas ni de otro negocio.
- **Alcance.** El canal vive en la memoria del proceso: con varias instancias del backend un evento solo llega a las conexiones de la instancia que lo produjo (es la única pieza a cambiar por un canal compartido el día que se escale). No hay reenvío de eventos perdidos:
  tras reconectar, la pantalla vuelve a pedir lo que muestra. Si hay un proxy, debe dejar pasar `text/event-stream` sin almacenarlo.
### Cómo conectar los HTML (guía de rutas)
En desarrollo el dev server de Vite redirige `/api/turnos` y `/api/dashboard` al backend quitando ese prefijo (ya están en `vite.config.ts`), así que la página llama, por ejemplo, a `/api/turnos/turnos/businesses/:id/operation/home` y a `/api/dashboard/dashboard/businesses/:id`. Todas las rutas llevan `Authorization: Bearer <accessToken>` (el de `business-access`, que se renueva con `POST /business-access/session/refresh`), menos las de la encuesta del cliente.
| Pantalla | Backend |
|----------|---------|
| Tras el login: elegir acceso | `accesses[]` de `otp/verify`/`session/refresh`: `role`, `businessId`, `modules`, `views`, `firstView`, `operable`. Administrador → `GET /dashboard/businesses/:id`; operador → su `firstView` |
| Dashboard general del administrador | `GET /dashboard/businesses/:businessId` (ver el módulo `business-dashboard`) |
| Turnos · Inicio (operador) | `GET /operation/home`, `GET /operation/events` |
| Turnos · Mis turnos | `GET /operation/tickets` (filtros), `GET /operation/tickets/current?queueId=…`, `POST /operation/tickets/:id/{call,complete,cancel,no-show}`, `POST /operation/queues/:id/call-next`. El administrador usa las mismas subrutas bajo `/insights` (`tickets`, `tickets/current`, `tickets/:id/…`, `queues/:id/{tickets,call-next}`) |
| Turnos · Crear turno | `GET /turnos/businesses/:id/operator` (filas con sus `fields`), `POST /operation/queues/:id/tickets` |
| Turnos · Filas | `GET /operation/queues`, `POST /operation/queues/:id/{pause,resume}` |
| Turnos · Encuestas | `GET /operation/surveys/summary`, `GET /operation/surveys/responses` |
| Tablero del administrador | `GET /insights/overview`, `/statistics`, `/team`, `/activity`, `/queues`, `/tickets`, `/tickets.csv` |
| Pantalla de sala (ajustes) / Encuestas (ajustes) | `GET`/`PUT /insights/room-screen`, `GET`/`PUT /insights/surveys/config` |
| Encuesta pública | `GET`/`POST /turnos/surveys/:token`. El correo apunta a `/turnos/survey/<token>`. La pantalla pública permite verificar el estado del envío sin iniciar sesión. |
### Errores de la operación
`400` `invalid-ticket`, `invalid-filter`, `invalid-answer`, `invalid-room-screen`, `invalid-survey` (con `fields`) · `403` `view-not-allowed`, `operator-not-operable`, `administrator-required` ·
`404` fila, turno o encuesta que no es tuyo o no existe · `409` `queue-paused`, `operator-busy`, `queue-empty`, `not-next-in-line`, `ticket-already-taken`, `invalid-ticket-state`, `queue-has-open-turns`, `survey-closed`, `numbering-busy`.
### Contrato público añadido
`turnos/public.ts` exporta además `TurnosDashboard` (los indicadores reales de Turnos para el dashboard general). `business-access/public.ts`: `MemberSignedIn`, `BusinessAccessChecks`, y `MemberAssignment.views/operable` /
`AccessGrant.views/firstView/operable`. `business-setup/public.ts`: `BusinessSetupOverview` (estado de la base y de cada módulo asignado).
## Módulo business-dashboard
El **dashboard general** del administrador. No tiene datos propios: lee la configuración base y el estado de cada módulo por la puerta pública de `business-setup` (`BusinessSetupOverview`) y los indicadores de Turnos por la de `turnos` (`TurnosDashboard`).
`GET /dashboard/businesses/:businessId` (`@AdministersBusiness()`: jefe vigente de un negocio activo; un operador nunca entra: va directo a su módulo).
```json
{
  "entry": "dashboard",
  "business": { "id": "…", "name": "Casa Oliva", "category": "gastronomy", "categoryOther": null, "status": "active", "timezone": "America/Bogota" },
  "setup": { "baseReady": true, "baseReadyAt": "…", "next": null, "pendingModules": [], "configurableModules": 1, "readyModules": 1 },
  "modules": [{ "id": "turnos", "name": "Turnos", "description": "…", "configurable": true, "operational": true, "setup": { "status": "ready", "summary": { "queueCount": 2, "operatorCount": 3 } }, "openNow": true,
    "indicators": { "turnos": { "queues": { "total": 2, "paused": 0 }, "operators": { "total": 3, "active": 2, "pending": 1, "inactive": 0 },
      "today": { "created": 12, "waiting": 3, "attending": 1, "completed": 8, "cancelled": 0, "noShow": 0, "averageWaitMinutes": 4.5, "averageServiceMinutes": 6.1 }, "satisfaction": { "average": 4.6, "responses": 9 } } } }],
  "generatedAt": "…"
}
```
- **`entry`**: `dashboard` cuando la base está preparada **y** todo módulo asignado que ya se puede configurar tiene su configuración preparada; `setup` mientras falte algo, y `setup.next` dice qué sigue: `{ step: "base" }` o `{ step: "module", moduleId }`.
- **Disponibilidad.** Turnos y Pedidos figuran como operativos (`operational: true`). Solo cuentan para el progreso si están asignados. Una configuración pendiente de un módulo oculto nunca bloquea la entrada al dashboard. Sin módulos disponibles basta con completar la base.
- **Indicadores reales.** `indicators.turnos` solo existe si Turnos está asignado y su configuración está preparada; se calculan de los turnos y respuestas del día del negocio y de los últimos 30 días (satisfacción). `null` donde no hay datos: nunca se inventa una métrica.
## Módulo pedidos
La API guarda la **configuración** de Pedidos en siete pasos (perfil operativo, modalidades de entrega, despacho y logística, pagos y políticas, tiempos y alertas SLA, operadores por etapa y revisión final) y persiste la **operación** en MongoDB: pedidos versionados con códigos consecutivos por negocio, transiciones de etapa con control por rol, logística, programación, intentos fallidos de entrega, cancelaciones, direcciones reutilizables de clientes y libro inmutable de cobros (`COB-0001…`).
Colecciones propias: `pedidos_configurations` (un documento por negocio, índices `{ businessId }` único y `{ operators.email }`), `pedidos_orders` (pedidos operativos versionados e idempotencia por `{ businessId, idempotencyKey }`), `pedidos_order_counters` (secuencia atómica de códigos `P-001…`, recogidas `REC-001…` y comprobantes `COB-0001…`), `pedidos_customer_addresses` (direcciones de entrega deduplicadas por teléfono y dirección normalizados), `pedidos_payment_journal` (asientos inmutables de cobro, reversión, reembolso y cierre de entrega), `pedidos_pickups` (eventuales), `pedidos_pickup_schedules` (recurrentes), `pedidos_conversations` (hilos) y `pedidos_conversation_configs` (configuración del canal por negocio).

- **Dos roles, dos controladores.** La configuración (`/pedidos/businesses/:businessId/…`) pertenece al **administrador** del negocio (`@RequiresBusinessModule('pedidos')`: jefe vigente de un negocio activo con Pedidos habilitado). La vista del operador (`/pedidos/businesses/:businessId/operator`) pertenece al **operador** (`@OperatesModule('pedidos')`). Cada petición valida sesión, negocio y rol contra la base; sin token `401`, token de superadmin `403`, negocio ajeno/inexistente/pausado o rol incorrecto `404`, módulo no habilitado `403` con `code: "module-not-enabled"`.
- **Un documento versionado por negocio.** Modalidades, logística, pagos, SLA, operadores y progreso viven dentro de un único documento (`version` con bloqueo optimista y reintentos; si se agotan, `409 concurrent-change`).
- **Primera apertura y horario efectivo.** El primer `GET` inicializa una vez la configuración con la plantilla del perfil sugerido por la categoría del negocio (`gastronomy` → `food`, `retail`/`other` → `general`, `professional-services`/`health-wellness` → `services`) y la persiste (`seeded: true`). Además consulta a `business-setup` (`BusinessScheduleReader`) para devolver el horario efectivo del módulo (`timezone`, `inherit`, `openNow`, `days`).
- Todas las respuestas llevan `Cache-Control: no-store`. **Cada escritura devuelve el estado completo** (la misma forma del `GET`); `POST /operators` responde `201` y añade `created: { id }`.

### Estado completo: `GET /pedidos/businesses/:businessId`
```json
{
  "business": { "id": "…", "name": "Casa Oliva", "category": "gastronomy", "categoryOther": null, "currency": "COP", "timezone": "America/Bogota" },
  "draftRevision": "1b2e814d902b9470c48f00f10f067d6f5a40a54972fd87c26d8f02f443ee9065",
  "publishedPolicy": null,
  "profile": { "id": "food", "suggested": "food" },
  "schedule": { "timezone": "America/Bogota", "inherit": true, "openNow": true, "days": { "mon": { "open": true, "ranges": [{ "start": "08:00", "end": "18:00" }] } } },
  "modalities": ["delivery", "pickup", "on_site"],
  "onSiteMode": "table_or_zone",
  "fulfillment": {
    "hasOwnCourier": true,
    "carriers": [{ "id": "servientrega", "name": "Servientrega", "enabled": true, "isDefault": true }],
    "pickupMode": "eventual",
    "confirmationMode": "manual",
    "whatsappNumber": "",
    "riskThresholdActive": false,
    "maxShippingCostRisk": 15000,
    "shippingPricingMode": "fixed",
    "flatShippingFee": 6000,
    "freeShippingThreshold": 60000,
    "minimumOrderActive": true,
    "minimumOrderAmount": 20000
  },
  "payments": {
    "methods": ["cash_on_delivery", "bank_transfer", "in_store"],
    "requireTransferReceipt": true,
    "requirePrepaymentBeforePrep": false,
    "confirmationExpiryAction": "alert_only",
    "cancellationLimit": "before_preparation"
  },
  "sla": {
    "confirmationMinutes": 5,
    "preparationMinutes": 25,
    "dispatchMinutes": 30,
    "urgencyThresholdMinutes": 15,
    "outOfHoursPolicy": "reject",
    "outOfHoursAutoReply": true,
    "outOfHoursMessage": "Hola, nuestro horario de atención ha finalizado. Te responderemos a primera hora."
  },
  "operators": [{ "id": "…", "name": "Camila Ruiz", "email": "camila@example.com", "phone": "+573001234567", "stages": ["confirmation", "preparation", "dispatch"], "canCollectCash": true, "cashGrant": { "grantedBy": "admin@example.com", "grantedAt": "…" }, "cashRevokedAt": null, "createdAt": "…" }],
  "candidateOperators": [{ "name": "Lucía Gómez", "email": "lucia@example.com", "phone": null, "sources": ["turnos"] }],
  "progress": { "currentStep": "profile", "visitedSteps": ["profile"], "ready": false, "readyAt": null, "touched": false, "hasPublishedPolicy": false, "hasUnpublishedDraft": false }
}
```

`candidateOperators` reúne al administrador y los miembros informados por otros módulos mediante `MemberAccessRegistry`.
Cada correo aparece una sola vez y `sources` indica de dónde viene. Una candidatura se convierte en asignación al guardar el operador.

### Publicación de la configuración de Pedidos

El administrador lee el borrador en los campos principales. `publishedPolicy` resume el perfil, las modalidades, el modo de confirmación y la fecha de la publicación vigente (`profile`, `modalities`, `confirmationMode`, `publishedAt`). Antes de publicar vale `null`. En ese estado la vista de un operador asignado y la operación devuelven `409 pedidos-incomplete`. La tienda devuelve `404`.

1. Lee `draftRevision` en el estado del negocio. Es una cadena opaca de 64 dígitos hexadecimales que identifica el contenido comercial del borrador de ese negocio.
2. Inclúyela en el cuerpo JSON de cada `PUT` de perfil, modalidades, logística, pagos y SLA. Usa la revisión devuelta por cada guardado para el siguiente. La navegación y los cambios de equipo son independientes. Los permisos se hacen efectivos al guardar el operador.
3. Tras revisar, envía `POST /complete` con `{ "draftRevision": "…" }`. La revisión se compara en cada intento de escritura. Si falta o tiene formato inválido, la API responde `400`. Un contenido distinto devuelve `409 concurrent-change`. Vuelve a leer y a revisar el borrador antes de enviar otra solicitud.
4. Repetir la publicación del mismo contenido conserva la fecha y la versión vigentes. Si el borrador vuelve a coincidir con la publicación, se retira el aviso de cambios pendientes. Una configuración anterior con `readyAt` y sin instantánea conserva su política al iniciar una edición.

### Rutas de la configuración (tras `/pedidos/businesses/:businessId`)
| Método | Ruta | Qué hace |
|--------|------|----------|
| `GET` | `` | Estado completo (en la primera apertura inicializa la plantilla del perfil sugerido). |
| `PUT` | `/profile` | `{ profile, draftRevision }` aplica la plantilla del perfil (`food`, `fashion`, `general`, `services`), conserva los operadores y reinicia `touched` a `false`. |
| `PUT` | `/modalities` | `{ modalities, onSiteMode, draftRevision }` guarda modalidades activas (`delivery`, `pickup`, `on_site`) y modo de consumo en sitio (`table_or_zone`, `counter`). |
| `PUT` | `/fulfillment` | Guarda logística propia/transportadoras, recogida, confirmación, WhatsApp, flete, riesgo y monto mínimo. |
| `PUT` | `/payments` | Guarda medios de pago, comprobante, prepago antes de preparar, vencimiento de confirmación y límite de cancelación. |
| `PUT` | `/sla` | Guarda tiempos de confirmación, preparación, despacho, alerta de urgencia y atención fuera de horario. |
| `POST` | `/operators` | Crea un operador (`201`, devuelve el estado completo + `created: { id }`); admite `canCollectCash` con auditoría (`cashGrant`). |
| `PUT` | `/operators/:operatorId` | Reemplaza nombre, correo, teléfono, etapas (`confirmation`, `preparation`, `dispatch`) y `canCollectCash` (registrando `cashGrant` o `cashRevokedAt`). |
| `DELETE` | `/operators/:operatorId` | Retira la asignación del operador en Pedidos para este negocio (sin borrar su identidad ni otros accesos). |
| `PUT` | `/progress` | `{ currentStep, visitedSteps }`: recuerda paso actual y pasos visitados sin cambiar `touched` ni `ready`. |
| `POST` | `/complete` | `{ draftRevision }` valida todas las secciones, publica una instantánea inmutable (`publishedSnapshot`) para la operación y marca `ready: true`, `readyAt` y `currentStep: "review"`. |

### Reglas de dominio e invariantes
- **Modalidades:** al menos una modalidad activa (`delivery`, `pickup` u `on_site`). Si `on_site` está activo, `onSiteMode` es `table_or_zone` o `counter`.
- **Logística (`fulfillment`):** cuando `delivery` está activo y `hasOwnCourier` es `false`, debe haber al menos una transportadora habilitada entre las 7 canónicas (`servientrega`, `coordinadora`, `interrapidisimo`, `envia`, `tcc`, `deprisa`, `domina`); cuando `delivery` está activo y `shippingPricingMode` es `"fixed"` o `"free_from"`, `flatShippingFee >= 0`; si `shippingPricingMode === "free_from"`, además `freeShippingThreshold >= 1`; si `minimumOrderActive` es `true`, `minimumOrderAmount >= 1`; si `riskThresholdActive` es `true` (con `delivery` y confirmación no manual), `maxShippingCostRisk >= 0`. Con `confirmationMode === "agent"`, `whatsappNumber` es obligatorio y debe tener entre 7 y 15 dígitos.
- **Pagos y políticas (`payments`):** al menos un método de pago activo (`cash_on_delivery`, `bank_transfer`, `payment_link`, `in_store`). Activar `requirePrepaymentBeforePrep` exige tener habilitado al menos un método de pago anticipado (`bank_transfer` o `payment_link`).
- **Tiempos y alertas (`sla`):** `preparationMinutes` y `urgencyThresholdMinutes` en `1..10080`; `confirmationMinutes` en `1..1440` cuando la confirmación no es automática; `dispatchMinutes` en `1..10080` cuando `delivery` está activo; si `outOfHoursAutoReply` está activo, `outOfHoursMessage` es obligatorio (hasta 500 caracteres).
- **Operadores y permiso de caja:** opcionales (hasta 50 por negocio). Cada operador requiere nombre (2 a 80 caracteres), correo único en el negocio (normalizado en minúsculas, hasta 254 caracteres), teléfono opcional (7 a 15 dígitos) y al menos una etapa (`confirmation`, `preparation`, `dispatch`). `canCollectCash` (por defecto `false`) autoriza explícitamente el cobro en efectivo/registro de pagos y guarda trazabilidad (`cashGrant.grantedBy`, `cashGrant.grantedAt`, `cashRevokedAt`). Correo repetido responde `409` con `code: "duplicate-operator-email"` y `fields.email`.
- **Borrador paralelo y publicación (`POST /complete`):** revalida todas las secciones; si falta algún requisito responde `409` con `code: "pedidos-incomplete"` y `fields`. Al publicar guarda `publishedSnapshot` para que la operación siga usando la política publicada mientras el administrador edita un borrador (`hasPublishedPolicy: true`, `hasUnpublishedDraft: true` tras editar y antes de volver a publicar). Repetir `complete` sobre una configuración ya lista conserva `readyAt`.

### Vista del operador: `GET /pedidos/businesses/:businessId/operator`
```json
{
  "business": { "id": "…", "name": "Casa Oliva" },
  "operator": { "id": "…", "name": "Camila Ruiz", "email": "camila@example.com", "phone": "+573001234567", "stages": ["confirmation", "preparation"], "canCollectCash": false },
  "schedule": { "timezone": "America/Bogota", "inherit": true, "openNow": true },
  "profile": "food",
  "modalities": ["delivery", "pickup"],
  "confirmationMode": "manual"
}
```
El operador se identifica únicamente por el **correo de la sesión**; nunca se exponen otros operadores ni reglas administrativas. Es de solo lectura y, si se retira la asignación, se deshabilita Pedidos o se pausa el negocio, responde `404` en la petición siguiente.

### Catálogo y tienda de Pedidos

Los importes de la API se expresan en pesos. El dominio calcula productos, recargos y envío en centavos. La tienda redondea el descuento del 10 % al centavo antes de aplicar los límites de envío. El comprobante y el checkout devuelven el mismo total normalizado. Las notificaciones nuevas y las respuestas del asistente muestran dos cifras cuando hay centavos (`$ 30.000,75`) y ninguna para pesos enteros (`$ 30.000`). Los mensajes ya enviados conservan su texto.

| Método y ruta | Contrato |
| --- | --- |
| `GET /pedidos/businesses/:businessId/catalog` | Solo administrador. Devuelve `version`, `products`, `draftVersion`, `draftProducts`, `folders` y `files`. Los archivos incluyen solo metadatos. |
| `PUT /pedidos/businesses/:businessId/catalog/draft` | Guarda `{ draftVersion, products, folders }` e incrementa solo la versión del borrador. |
| `PUT /pedidos/businesses/:businessId/catalog` | Publica `{ version, products, draftVersion }`. Sincroniza ambas listas e incrementa las dos versiones. |
| `POST /pedidos/businesses/:businessId/catalog/files` | Recibe `multipart/form-data` con una imagen en `file` y una carpeta existente opcional en `folder`. Devuelve 201 con `id`, `name`, `folder`, `contentType`, `sizeBytes`, `url` y `addedAt`. |
| `GET /pedidos/businesses/:businessId/catalog/files/:fileId` | Descarga administrativa con sesión, tipo y tamaño del archivo. |
| `DELETE /pedidos/businesses/:businessId/catalog/files/:fileId` | Elimina un archivo libre (204). Mientras lo use el borrador o la publicación devuelve `409 catalog-file-in-use`. |
| `GET /pedidos/storefront/:businessId/files/:fileId` | Descarga pública solo si el archivo pertenece al negocio y figura en la portada o galería de un producto publicado disponible. |
| `GET /pedidos/storefront/:businessId` | Público. Devuelve información comercial, versiones, modalidades, tarifas y productos publicados disponibles del negocio activo con Pedidos publicado. |
| `POST /pedidos/storefront/:businessId/orders` | Público, con `Idempotency-Key` obligatoria. Recibe `catalogVersion`, `policyVersion`, `customerName`, `customerPhone`, `modality`, `address` para domicilio, `promotion` (descuento del 10 % de la tienda) e `items` con `productId`, `quantity` y `variant` cuando corresponda. Valida precios y políticas en el servidor. Devuelve solo `id`, `code`, `currency` y `total`. La clave repetida con otro contenido o una versión obsoleta devuelve 409. |
| `GET /pedidos/storefront/:businessId/orders/:id` | Consulta el comprobante de demostración pendiente en el negocio publicado. Devuelve únicamente la referencia pública, código, total, moneda y nombre comercial. Si el pedido se pagó o canceló, devuelve 404. |

#### Borrador y fotos del catálogo

Las rutas administrativas requieren ser administrador vigente del negocio activo con Pedidos habilitado. El catálogo inicial tiene versiones 0, listas vacías y carpetas General, Productos y Promociones. Un borrador sin publicación mantiene la tienda sin catálogo (404). En documentos anteriores de `pedidos_catalogs` el primer borrador se lee desde la publicación y empieza en versión 0. La lectura administrativa separa las fotos antiguas incrustadas PNG, JPEG o WebP válidas por contenido y evita duplicarlas. Las portadas generadas en SVG se recrean en la web. La publicación anterior se conserva hasta volver a publicar.

Los dos PUT devuelven el estado administrativo completo. `PedidosWrites` serializa por negocio y MongoDB compara las versiones en la escritura. Una versión obsoleta devuelve `409 concurrent-change`. Los clientes anteriores pueden publicar sin `draftVersion` si no sobrescriben un borrador diferente. Se aceptan hasta 1000 productos, 100 carpetas y 6 MB de JSON. La portada y la galería admiten HTTPS, rutas locales bajo `/images/` o la URL devuelta para un archivo del propio negocio. No se aceptan imágenes `data:` en los PUT.

La colección `pedidos_catalog_files` separa los bytes de la publicación. Se comprueban la firma PNG, JPEG o WebP y el MIME declarado. Una imagen inválida devuelve 400 y el límite del formulario es 2 MB por archivo (413). Una consulta ajena o inexistente devuelve 404. La descarga pública exige además la política publicada del negocio. Las respuestas llevan `Cache-Control: no-store`.

#### Recuperación de una compra en tienda

El comprador debe enviar `customerName` (al menos 2 caracteres sin contar espacios, hasta 120 en total) y `customerPhone` (7 a 15 dígitos, hasta 60 caracteres con espacios, guiones, paréntesis y un `+` inicial opcional). Para `delivery`, `address` es un texto obligatorio de hasta 200 caracteres con al menos 5 sin contar espacios. Se guarda en `address.street`. Para `pickup` se ignora la dirección y el nombre público del negocio identifica el lugar de retiro.

Se recortan los espacios exteriores antes de calcular la huella y guardar el pedido. Se conserva el formato interior del teléfono. Si hay datos inválidos, la API devuelve 400 con los errores en `fields.customerName`, `fields.customerPhone` o `fields.address`. El rechazo no crea un pedido. Una confirmación y su reintento idéntico devuelven 201 con el mismo comprobante.

En `POST /pedidos/storefront/:businessId/orders`, una clave ya registrada para el negocio recupera el comprobante original si coinciden cliente, teléfono, dirección, modalidad, promoción, productos, variantes y cantidades. El orden de los productos y las versiones del catálogo y de la política no cambian la identidad de una compra guardada. Para pedidos anteriores a este cambio se admite la repetición exacta del cuerpo original. Usar la clave con otra compra devuelve 409 (`idempotency-key-reused`).

En un envío nuevo se exigen las versiones vigentes. El servidor responde con 409 (`concurrent-change`) si cambiaron, con 409 (`out-of-hours`) si el negocio rechaza pedidos fuera de horario y con 400 si el importe está por debajo del mínimo (`fields.total` contiene `below-minimum-order`) o el producto o la variante no están disponibles (`fields.items`). Si hay respuesta automática configurada, `fields.outOfHoursMessage[0]` contiene el texto para el cliente. Ante una interrupción o un error 5xx, el cliente debe repetir la solicitud con la misma clave y las versiones originales.

### Operación de Pedidos: `/pedidos/businesses/:businessId/operation/:role`
Compartida por administradores (`role = admin`) y operadores asignados (`role = operator`), protegida por `@BusinessAdminOnly()` con verificación viva de sesión, negocio, módulo, etapas permitidas y `canCollectCash` en `PedidosOperationService`. Todas las respuestas llevan `Cache-Control: no-store`.

Las mutaciones comprueban permisos en servidor: crear, programar y activar manualmente pedidos requieren administrador o `confirmation`; editar logística y registrar fallos de entrega requieren administrador o `dispatch`; guardar direcciones admite administrador, `confirmation` o `dispatch`. La cancelación ordinaria requiere administrador o `confirmation` y aplica `cancellationLimit`; cancelar en tránsito es exclusivo del administrador.

Crear con `paid: true` exige además Caja (`admin` o `canCollectCash`). Si se envía `paidWith`, debe cubrir el total recalculado, cualquiera sea el medio de pago. La creación pagada agrega un asiento con `authorizedBy`, `cashCustodian` y versión inicial del pedido; los reintentos con la misma `Idempotency-Key` recuperan el resultado sin duplicarlo. La autorización se revalida antes de devolver reintentos de creación y registro de pago. `GET /journal` exige Caja; el espacio operativo y el detalle del pedido devuelven `journal: []` a actores sin ese permiso. La falta de etapa o Caja responde `403 pedidos-operation-forbidden`.

| Método | Ruta relativa | Qué hace |
|--------|---------------|----------|
| `GET` | `/` | Estado operativo completo (`business`, `actor` con `canCollectCash`, `configVersion`, `configReady`, `modalities`, `onSiteMode`, `fulfillment`, `payments`, `sla`, `policy` efectiva desde `publishedSnapshot` cuando existe, `orders`, `addresses`, `journal` y `boardLayout` para administradores y operadores). Si `boardLayout` es `null`, se usa el perfil activo con versión 0. |
| `PUT` | `/board-layout` | Solo Administración. Recibe `{ expectedVersion, columns }` y devuelve `{ version, columns }`. Guarda el diseño completo por negocio en `pedidos_board_layouts`, independiente del borrador y de la publicación. La creación requiere versión 0. Cada escritura incrementa la versión y registra `updatedBy` y `updatedAt`. Una versión obsoleta devuelve `409 concurrent-change` y exige recargar antes de reintentar. Un operador recibe `403 pedidos-operation-forbidden`. |
| `GET` | `/pickups` | Devuelve `{ pickups, schedules }` del negocio. Ambas listas empiezan vacías. |
| `POST` | `/pickups` | Crea una eventual (`kind: "occasional"`, `status: "scheduled"`). Admite `Idempotency-Key` con las mismas reglas que la creación de pedidos. |
| `PATCH` | `/pickups/:pickupId/status` | Cambia el estado de una eventual con `{ status, note? }` y devuelve la recolección actualizada. |
| `POST` | `/pickups/schedules` | Crea una programación activa con días únicos de lunes a domingo. |
| `PUT` | `/pickups/schedules/:scheduleId` | Edita la programación sin modificar `enabled`. |
| `PATCH` | `/pickups/schedules/:scheduleId/active` | Recibe `{ enabled: boolean }` para pausar o reactivar. |
| `GET` | `/orders` | Lista los pedidos del negocio ordenados por actualización reciente. |
| `POST` | `/orders` | Crea un pedido recalculando totales en el servidor, validando modalidades, medios de pago permitidos, monto mínimo, tarifas de envío y política fuera de horario (`409 pedidos-out-of-hours` cuando `outOfHoursPolicy === "reject"` sin programación), y asignando código secuencial (`P-001…`). Acepta `Idempotency-Key` (`8..64` caracteres `A-Za-z0-9_-`); con misma clave y mismo cuerpo devuelve el mismo pedido; con distinto cuerpo responde `409 idempotency-key-reused`. Si es domicilio con dirección, actualiza `pedidos_customer_addresses`. |
| `GET` | `/orders/:orderId` | Devuelve `{ order, journal }` del pedido solicitado. |
| `GET` | `/orders/creation-status` | Administración o Confirmación. Exige la cabecera `Idempotency-Key` de la creación manual. Devuelve `{ order }` con el pedido vigente del negocio o `{ order: null }` si aún no figura. No escribe, no registra cobros y omite el libro y las claves internas. Una clave ausente o inválida devuelve 400. |
| `PATCH` | `/orders/:orderId/stage` | Rechaza `toStage: "delivered"` con 409 en todas las modalidades. Transiciona la etapa (`expectedVersion`, `toStage`, `note?`) aplicando la máquina de estados por modalidad, `requirePrepaymentBeforePrep` (al pasar de `confirmed` a `preparing`) y permisos de etapa del actor. |
| `PATCH` | `/orders/:orderId/logistics` | Actualiza o limpia `carrier`, `courierName` y `trackingNumber` (`expectedVersion`). |
| `PATCH` | `/orders/:orderId/schedule` | Programa un pedido a una fecha futura (`scheduledFor` ISO-8601) o lo activa en `new` (`scheduledFor: null`) con `expectedVersion`. |
| `POST` | `/orders/:orderId/delivery-failures` | Registra un intento fallido de entrega (`expectedVersion`, `motive`, `detail?`, `outcome: "retry" \| "cancel"`, `returnStatus?`, conteo de unidades y evidencia). `retry` devuelve a `ready` y marca urgente; `cancel` en `in_transit` requiere rol `admin`. |
| `GET` | `/incidents` | Lista las novedades del negocio de más reciente a más antigua. |
| `GET` | `/incidents/:incidentId` | Consulta una novedad por el identificador del intento. |
| `PATCH` | `/incidents/:incidentId/open` | Recibe `expectedVersion` y abre una novedad pendiente. |
| `POST` | `/incidents/:incidentId/resolve` | Guarda la solución y actualiza el pedido en la misma escritura. |
| `POST` | `/orders/:orderId/close-delivery` | Única vía para entregar. Exige `expectedVersion` y, si falta el pago, `receivedAmount`. Acepta `recipientName?`, `cashCustodian?`, `note?` e `Idempotency-Key`. Ver [cierre de entrega](#cierre-de-entrega). |
| `POST` | `/orders/:orderId/payment` | Administración o Caja. Registra cobro, reversión o reembolso total con `expectedVersion`, `paid`, `refund?`, `paymentMethod?`, `receivedAmount?`, `cashCustodian?` y `note?`. Devuelve pedido y comprobante. Ver [movimientos de Caja](#movimientos-de-caja). |
| `POST` | `/orders/:orderId/cancel` | Cancela un pedido no terminal (`expectedVersion`, `cause`, `reason?`; `reason` obligatorio cuando `cause === "other"`), aplicando `cancellationLimit` para operadores no administradores. Si el pedido está `in_transit` exige rol `admin`; si estaba pagado marca `refundStatus: "pending"`. |
| `GET` | `/addresses` | Lista las direcciones guardadas del negocio (filtro opcional `?phone=`). |
| `PUT` | `/addresses` | Crea o actualiza una dirección reutilizable de cliente (`phone`, `customerName`, `address`). |
| `GET` | `/journal` | Lista el libro de pagos del negocio (filtro opcional `?orderId=`). |

- **Bloqueo optimista (`version`):** cada mutación sobre un pedido exige `expectedVersion` y solo persiste si coincide con la versión vigente en MongoDB; si otro usuario o dispositivo modificó el pedido antes, responde `409` con `code: "stale-order"`.
- **Precisión de Caja.** La API y MongoDB conservan importes numéricos en la moneda del negocio. Pedidos redondea cada precio unitario, cargo, flete e importe recibido a dos decimales antes de operar en centavos enteros. El mínimo de compra y el umbral de envío gratis se comparan con productos más cargos, antes del flete. En la creación pagada, el cobro y el cierre, un centavo de menos devuelve `400` sin modificar el pedido ni registrar un asiento. Para un total de `75000.45`, recibir `75000.50` deja `changeAmount: 0.05`. Los cobros y cierres normalizan también los totales antiguos con residuos de coma flotante.
- **Transacciones de Caja.** El alta pagada, el cierre de entrega, el cobro y la reversión ejecutan las escrituras de pedido, contadores, dirección y asiento en la misma sesión de MongoDB. `MongoPedidosTransactions` utiliza `Connection.transaction` y la propagación automática de sesión de Mongoose. Se necesita un conjunto de réplicas o un clúster compatible. El entorno local utiliza `rs0` con un nodo. [Arranque local](../../../docs/ai-context.md#8-levantar-y-verificar-todo-runbook)
- **Serialización por negocio:** las escrituras se coordinan por `businessId` (`PedidosWrites`) para mantener consistentes numeración, idempotencia y cierres de entrega.

#### Cierre de entrega

- Administración o Despacho pueden cerrar un domicilio desde `in_transit` y un retiro o consumo en sitio desde `ready`. Un cambio directo a `delivered` por `PATCH /orders/:orderId/stage` devuelve `409 invalid-order-transition`, incluso para Administración o si ya se pagó.
- Si falta el pago se exige además Caja y un importe recibido explícito que cubra el total para cualquier medio de pago. Sin permiso se devuelve 403. Si falta el importe o es insuficiente se devuelve 400. Si ya se pagó, se omite el importe o se envía cero. El asiento de cierre de una venta pagada aporta cero al neto.
- La operación contrasta el libro con el pedido y guarda en una transacción el cierre, la numeración y el asiento. Devuelve `order` con `paid: true`, `deliveredAt` y `paymentClosing` con el comprobante. Solo Administración o Caja reciben también `journalEntry`.
- Los reintentos con la misma clave y contenido recuperan el comprobante tras revalidar los permisos. Otro contenido con la misma clave y una versión desactualizada sin un reintento válido generan conflictos 409. Ante una respuesta perdida, `GET /orders/:orderId` permite verificar el cierre sin volver a cobrar.

#### Movimientos de Caja

- Para cobrar se envía `paid: true`. Si ya figura pagado, otra clave o un nuevo intento sin clave devuelve 409 sin cambiar la versión, la numeración ni los asientos. Un cierre posterior de entrega de ese pedido tiene neto cero.
- Para corregir un ingreso en un pedido abierto se envían `paid: false` y `note` con el motivo. El saldo por cobrar vuelve a ser el total. Se conserva el ingreso y se agrega un asiento `out` con `outflow: "reversal"`.
- Para registrar una devolución ya realizada se envían `paid: false`, `refund: true` y `note`. Se exige un pedido cancelado pagado con `cancellation.refundStatus: "pending"`. El estado cambia a `"refunded"`, permanece cancelado con `paid: false`, y la salida `outflow: "refund"` deja `balanceAfter: 0`. El registro no ejecuta pagos externos.
- Ambas salidas exigen motivo de 1 a 300 caracteres sin contar espacios exteriores, usan el medio y total del pedido y no aceptan `receivedAmount`. El asiento guarda `reason`, `originalReference`, su propio comprobante, fecha y responsable. El neto se calcula sumando entradas y restando salidas en centavos. Los registros históricos sin estos campos siguen siendo legibles. Si el neto no concuerda con el estado del pedido o falta el cobro a compensar, se rechaza el movimiento con 409 y se requiere conciliación.
- La cabecera opcional `Idempotency-Key` permite recuperar un movimiento con el mismo contenido incluso si la versión ya cambió. Reutilizarla para otra acción o motivo devuelve 409. El cambio de pedido, el contador y la escritura del asiento comparten una transacción de MongoDB.

#### Verificación de la creación manual

Si se pierde la respuesta de `POST /orders`, consultar `GET /orders/creation-status` con la misma clave. La consulta espera las escrituras ya encoladas para ese negocio en esta instancia. Una respuesta vacía todavía permite que llegue la solicitud original. Al repetir el alta se debe conservar la clave. El mismo contenido recupera el pedido y un contenido distinto con una clave ya utilizada produce `409 idempotency-key-reused`. En ese caso, volver a consultar. La lectura usa el índice existente del negocio y la clave.

#### Confirmación y preparación

Al crear un pedido desde el panel o la tienda, la API guarda en `workflow` el modo, el resultado de la regla de flete, la política de comprobantes y los tiempos de la publicación vigente. Un borrador posterior no modifica estos valores. Los pedidos anteriores sin `workflow` conservan el flujo manual sin vencimiento. El requisito de pago previo se comprueba contra la publicación activa al iniciar preparación.

- La confirmación automática registra `new → confirmed` como Sistema. Para iniciar `preparing` hace falta una acción de Preparación o administración. El siguiente paso es `ready`.
- El flete efectivo de un domicilio que supera el tope activo en modo automático o agente requiere revisión, incluso con `confirmOnCreate`. Para una transferencia que exige comprobante, `PATCH /orders/:orderId/stage` a `confirmed` requiere la referencia en `note` (1 a 300 caracteres). La API verifica el método de pago actual. Solo se registra la referencia en el historial. El cobro requiere una operación de Caja.
- Los modos manual y agente admiten confirmación por un operador autorizado. WhatsApp sigue sin proveedor. Al vencer `workflow.dueAt`, `alert_only` permite confirmar y `auto_cancel` bloquea confirmación, reprogramación y cambios de pago. El modo automático omite el vencimiento incluso en las excepciones de revisión.
- Cada 10 segundos el mismo proceso de programados revisa otro lote de hasta 50 confirmaciones vencidas, ordenadas por vencimiento e identificador. Revalida negocio, módulo, etapa, fecha y versión. Cancela como Sistema sin sesión abierta. Si el pedido estaba pagado queda con `refundStatus: pending`, sin generar una devolución ni enviar mensajes.

#### Activación de pedidos programados

Cada 10 segundos, `ScheduledOrdersWorker` consulta hasta 50 pedidos con fecha vencida según el reloj de la API (`scheduledFor <= now`). El índice parcial de `pedidos_orders` ordena por fecha e identificador e incluye solo fechas. El recorrido avanza tras cada lote completo para que los pedidos de negocios pausados no bloqueen los siguientes. Al terminar vuelve al inicio. Tras reiniciar la API, retoma las fechas pendientes desde MongoDB.

Dentro de `PedidosWrites` se vuelven a consultar el pedido y el negocio. Solo se activa si la fecha sigue vencida, el negocio está activo con Pedidos habilitado y la etapa es distinta de `delivered`, `cancelled` e `in_transit`. La escritura por versión borra la programación, registra la activación de «Sistema» en el historial y aplica las mismas reglas que la activación manual. El pedido queda en `confirmed` si procede la confirmación automática o en `new` con el plazo aplicable contado desde la activación. Si otra instancia o una persona ya modificó esa versión, se descarta el intento. Un fallo puntual se registra y el recorrido continúa.

No se necesita una sesión ni una pestaña abierta. El administrador o un operador con Confirmación puede adelantar la activación con `PATCH /orders/:orderId/schedule`, enviando `expectedVersion` y `scheduledFor: null`. Una fecha futura programa o reprograma el pedido.

#### Novedades de entrega

El administrador y los operadores con Confirmación o Despacho pueden consultar, abrir y resolver novedades. Registrar un fallo mediante `delivery-failures` sigue requiriendo Despacho o administración. Las cuatro rutas comprueban la sesión, el negocio activo y el módulo en cada petición. Sin etapa autorizada se responde `403 pedidos-operation-forbidden`. Un intento inexistente o ajeno devuelve `404 pedidos-order-not-found`.

Cada elemento de `pedidos_orders.deliveryAttempts` es una novedad. El listado devuelve un arreglo con `id`, `orderId`, `orderVersion`, `orderNumber`, `trackingNumber`, `carrier`, `customer`, `phone`, `address`, `city`, `motive`, `reason`, `detail`, `outcome`, `status`, `createdAt` y los campos de gestión disponibles. El detalle devuelve un elemento. Los nuevos intentos conservan guía, transportadora y destino del reporte. Los antiguos usan los datos del pedido y, si falta el estado, se proyectan como `pending` para `retry` o `resolved` para `cancel`. Sin guía se usa `SIN-GUIA-<código>`.

Ambas escrituras reciben la versión del pedido en `expectedVersion` y devuelven `{ incident, order }`. Abrir cambia solo `pending` a `open` y registra `openedAt`. Repetir con la versión vigente conserva el estado y la versión. Resolver admite `pending`, `open` y `rejected`. Se rechazan campos desconocidos y datos inválidos (400). Una versión obsoleta da `409 stale-order` incluso si cambió otro intento del pedido.

La solución exige `notes` de 10 a 50 caracteres, `recipientName` de 3 a 120 y `resolution`. El teléfono opcional `recipientPhone` admite de 7 a 15 dígitos. Opciones de resolución

- `tomorrow` o `same_address` conservan el domicilio.
- `date` requiere `retryDate` en formato `YYYY-MM-DD`, hoy o después en la zona del negocio.
- `new_address` requiere `newAddress` y conserva la ciudad.
- `change_city` requiere `newCity` y acepta `newAddress`. Si se omite, conserva la calle.

La API guarda los datos de la solución, las notas en `resolutionNotes`, `resolvedAt` y el correo de la sesión en `resolvedBy`. Actualiza `operatorTrail`, destino cuando corresponda, `updatedAt` y `version` del pedido. El reintento queda documentado sin cambiar la etapa, programar un envío ni contactar a la transportadora.

#### Recogidas de transportadoras

Para las seis rutas de recogidas se exige un negocio activo con Pedidos y una sesión de administrador del negocio o de operador con `dispatch`. La API verifica las etapas vigentes incluso al leer o reintentar. Un operador sin Despacho recibe `403 pedidos-operation-forbidden`. Las consultas y actualizaciones incluyen el negocio. Una programación ajena o inexistente devuelve `404`. Para una recolección eventual ajena o inexistente se devuelve `404 pickup-not-found`.

Las eventuales nacen en `scheduled`. El cambio de estado es manual y conserva la fecha y la franja horaria.

| Estado actual | Destinos permitidos |
| --- | --- |
| `scheduled` | `assigned`, `incident`, `completed` |
| `assigned` | `incident`, `completed` |
| `incident` | `assigned`, `scheduled`, `completed` |
| `completed` | Ninguno. El cierre es definitivo. |

El servidor guarda el correo del actor en `updatedBy` y la fecha del cambio en `updatedAt`. La nota opcional admite hasta 300 caracteres. Se quitan los espacios de los extremos y se reemplaza `statusNote` con la nota del nuevo estado. Omitirla o enviarla en blanco elimina la anterior. Los documentos previos siguen siendo válidos sin estos campos opcionales. Un estado desconocido, una nota inválida o campos adicionales devuelven `400`. Repetir un estado, intentar una transición no permitida o perder una escritura concurrente devuelve `409 invalid-pickup-transition`. MongoDB comprueba el estado y la fecha de actualización leídos antes de escribir.

Ambos formularios requieren `carrier`, `warehouse` y `packages` positivo. La eventual incluye `date` como fecha local `YYYY-MM-DD`, `timeSlot` como texto (por ejemplo `14:00 - 16:00`) y `dispatcher`. La programación exige `days` con al menos un día, `address`, `dispatcherFirstName`, `dispatcherLastName`, `slot` (`morning` o `afternoon`) y `notes` (puede ser una cadena vacía). Se rechazan campos adicionales. El servidor asigna identificadores, fechas y el correo del actor en `createdBy` o `updatedBy`.

`PedidosWrites` serializa las escrituras por negocio. El contador atómico de tipo `pickup` y el índice único `{ businessId, code }` protegen la secuencia `REC-001`. Las claves de idempotencia se aíslan por negocio. La prueba del repositorio usa `NECTO_TEST_MONGODB_URI` y limpia solo sus registros.

#### Conversaciones, seguimiento y configuración

Las rutas siguientes parten de `/pedidos/businesses/:businessId/operation/:role/conversations` y responden con `Cache-Control: no-store`. Cada solicitud comprueba la sesión, el negocio activo, el módulo y la asignación actual. El administrador y los operadores con `confirmation` pueden usar la bandeja y el seguimiento. La configuración solo puede modificarla el administrador. La falta de permiso responde `403 pedidos-operation-forbidden`. Un hilo ajeno o inexistente devuelve `404`.

| Método | Ruta relativa | Operación |
| --- | --- | --- |
| GET | `/` | Devuelve `{ conversations, channelConfig, owners, timezone, layout }` por orden de actividad. Un negocio nuevo recibe una lista vacía y ajustes iniciales. |
| POST | `/inbound` | Registra `channel`, `phone`, `text` y, opcionalmente, `name`, `lid`, `address` y `operationId` (UUID v4 para deduplicar mensajes del simulador). Crea o reutiliza un hilo por negocio, teléfono normalizado y canal. |
| POST | `/:conversationId/messages` | Recibe `text` y la marca opcional `isInternalNote`. El agente se identifica por la sesión. Las notas internas conservan el modo de atención. |
| PATCH | `/:conversationId/state` | Aplica `action` con `takeOver`, `assign` (`operatorId`), `returnToBot`, `requestHuman`, `close`, `reopen`, `markRead`, `markUnread`, `toggleStar`, `saveContactNotes` (`notes`), `pipelineOverride` o `crmStageOverride`. |
| GET | `/pipeline/appointments` | Deshabilitada durante el MVP. Devuelve `404`. |
| PUT | `/pipeline/appointments` | Deshabilitada durante el MVP. Devuelve `404`. |
| PUT | `/pipeline` | Publica el diseño de etapas del negocio con control de versión. Solo administrador. |
| POST | `/:conversationId/opportunities/actions` | Ejecuta un cambio comercial y devuelve el hilo actualizado. |
| POST | `/order-receipt` | Registra el comprobante de `orderId` con `text` y `conversationId` opcionales. El teléfono debe corresponder al pedido. |
| POST | `/order-event` | Genera el aviso de `eventType` a partir del pedido `orderId` del negocio. |
| PUT | `/config` | Actualiza los campos enviados, incluidos `templates`, `faqs`, horarios, días y `masterAutoReply`. Devuelve la configuración completa. |

Al crear un pedido operativo con `conversationId`, se valida que el hilo sea del mismo negocio y que el teléfono coincida antes de numerar el pedido o registrar dinero. Una discrepancia devuelve 400. Este origen determina el destino del comprobante y los avisos. Sin origen, el comprobante puede indicar un hilo del mismo contacto. En ausencia de ambos se busca primero una oportunidad vinculada a ese pedido y después el hilo más reciente del contacto. Si no existe ninguno, se crea un chat local de WhatsApp. El vínculo comercial sigue requiriendo la acción `link`.

Los mensajes de un mismo hilo se deduplican por tipo de aviso, pedido y versión. El comprobante requiere además que coincida el texto. Reintentar devuelve el hilo sin agregar mensajes ni avanzar su versión. El registro es local y no acredita una entrega externa.

La API asigna a cada pedido operativo nuevo un `receiptId` aleatorio distinto del identificador interno. El enlace usa `org` y `receipt`, sin nombres ni importes en la URL. La tienda conserva sus referencias anteriores. Los pedidos operativos históricos sin referencia no exponen su identificador interno para el checkout. El enlace solo permite consultar el resumen y simular el pago, sin escribir en Caja.

Las mutaciones de hilos devuelven la conversación actualizada. `PedidosWrites` serializa las escrituras por negocio y MongoDB compara la versión para evitar sobrescrituras entre procesos. El ajuste `pipelineOverride` incluye `stage` y `autoSnapshot`. El ajuste `crmStageOverride` contiene la etapa comercial. Ambos admiten `null` para volver al cálculo automático.

Los mensajes y las notas admiten hasta 4096 caracteres. Los DTO rechazan campos ajenos al contrato, incluidos `apiKey` y credenciales en objetos anidados. El simulador usa `whatsapp`, `messenger` o `instagram`. El asistente aplica reglas locales al recibir mensajes según el modo de atención y la configuración del negocio. Los mensajes se registran en MongoDB sin entrega a Meta ni a WhatsApp Cloud API. Las pruebas del repositorio requieren `NECTO_TEST_MONGODB_URI`.

El motor de demostración no utiliza proveedores externos de IA. La API devuelve siempre `whatsappConnected: false` y `modelName: "local-rules"`, incluso al leer configuraciones antiguas. Cada `PUT /config` guarda esos dos valores aunque se reciban otros y conserva los ajustes omitidos. El número comercial `whatsappNumber` es una referencia del negocio.

#### Citas del pipeline de Pedidos

Mientras Agendamiento está oculto, Pedidos no registra las rutas de citas, el servicio de vinculación ni su repositorio. Al reactivarlo, las dos rutas de citas requieren administrador o permiso de Confirmación en Pedidos. Agendamiento comprueba de nuevo el negocio activo, la publicación del módulo, el rol y los profesionales asignados. Un operador necesita Agenda o Calendario. Tener solo Inicio, creación de citas o analítica no habilita esta consulta.

El contrato interno `UpcomingAppointments` de `agendamiento/public.ts` consulta citas pendientes o confirmadas desde la hora local actual. Solo recibe los teléfonos de oportunidades abiertas. Pedidos acepta el número móvil colombiano con o sin 57 y los demás números completos. Nunca se compara por los últimos dígitos. El cliente recibe `{ appointments: null }` sin conexión autorizada y `{ appointments: [] }` en una consulta válida vacía. Cada coincidencia contiene `id`, `opportunityId`, `date`, `time`, `professional`, `status`, `linked` y `withinWeek`. El intervalo termina justo antes de la misma hora local siete días después.

Para cambiar un vínculo, enviar por PUT los UUID v4 `opportunityId` y `appointmentId` y el booleano `linked`. La operación devuelve el mismo formato que GET y repetir el estado es idempotente. Un vínculo inválido, de otro contacto, fuera del alcance del usuario o de una oportunidad ya cerrada recibe el mismo 404. La colección privada `pedidos_appointment_links` usa una clave única por negocio, cita y oportunidad. No replica la ficha, las notas ni el teléfono de la cita. Los cambios de hora, las cancelaciones y las revocaciones se reflejan al volver a consultar. Los hilos y su historial no incluyen datos de Agenda.

**Canales externos.** El ingreso por `/inbound` requiere sesión de negocio y se mantiene como entrada interna. El [canal compartido](#canal-compartido-de-whatsapp) recibe, verifica y dirige los mensajes de WhatsApp. Falta que la bandeja de Pedidos incorpore los eventos asignados a sus hilos.

#### Asistencia del pipeline

Bajo la ruta de Conversaciones, `PUT /pipeline/assistance` recibe `enabled` y `expectedVersion`. Solo el administrador puede cambiar el ajuste. El listado devuelve `assistance`, inicialmente desactivada con versión 0, independiente de las etapas y del bot.

En `POST /:conversationId/opportunities/actions`, el administrador o un operador con Confirmación envían `operationId`, `opportunityId`, `expectedVersion`, `assistanceVersion` y una acción. `analyze` exige cinco mensajes del cliente del ciclo actual y 60 segundos desde el último. Para repetir hacen falta tres nuevos y 180 segundos entre análisis. La regla local `local-1` interpreta el último mensaje entrante válido. Descarta notas internas y no envía datos a terceros.

El historial guarda etapa propuesta, motivo, confianza cualitativa, versión de regla y versiones de hilo y configuración. `acceptSuggestion` fija la etapa y `correctSuggestion` exige otra `stage`. `dismissSuggestion` conserva la etapa. La decisión referencia la operación original. Las propuestas de confianza baja no se aceptan directamente. `pauseAssistance` y `resumeAssistance` actúan sobre la oportunidad. Cambiar el hilo o la configuración invalida la propuesta y devuelve 409 al intentar aplicarla. Cada escritura conserva el control de versión y la idempotencia del hilo.

La asistencia no registra pagos, cierra ventas, modifica pedidos ni envía mensajes. El cálculo automático preexistente de etapas sigue separado. Un proveedor externo requiere políticas de privacidad, coste y fallos. El modo a solicitud conserva la revisión humana.

#### Automatización del pipeline

El administrador habilita el modo por mensajes con `PUT /pipeline/assistance`. Envía `enabled: true`, la versión vigente en `expectedVersion` y `rules` con una entrada por cada uno de los cinco identificadores de etapa. La posición y el nombre visual no afectan las reglas. Sin `rules` se conserva el modo a solicitud. Desactivar la asistencia elimina las reglas y cambia la versión. Un cambio de versión invalida los análisis anteriores.

| Campo | Uso |
| --- | --- |
| `stage` | Destino abierto, con identificador estable. |
| `phrase` | Frase opcional de hasta 300 caracteres. Se compara el mensaje completo sin distinguir mayúsculas, tildes ni espacios repetidos. Se rechazan duplicados entre etapas. |
| `threshold` | `suggest` exige revisión, `high` permite confianza alta y `medium` permite media o alta. La confianza baja nunca mueve la tarjeta. |

La regla `local-2` detecta ambigüedad antes de evaluar la frase personalizada y las señales incorporadas. La confianza es cualitativa. El 85 % de la referencia no equivale a una probabilidad medida. Probar primero en modo de sugerencias y revisar los errores por destino antes de habilitar movimientos.

Una entrada nueva por `/inbound` programa el análisis de la oportunidad abierta en `pedidos_conversations.automation`. La fecha mínima es el máximo entre el último mensaje del cliente más 60 segundos y el análisis anterior más 180 segundos. Se exigen cinco entradas del cliente en el ciclo y tres nuevas tras cada análisis. La marca de lectura mantiene la espera. Otros cambios del hilo invalidan el trabajo pendiente. Con reglas activas, el cálculo anterior de señales del chat deja de mover la tarjeta por su cuenta.

Cada diez segundos `PipelineAutomationWorker` consulta hasta 50 tareas vencidas por índice. Revalida negocio activo, módulo, versión del hilo y de la configuración, oportunidad abierta, pausa y estado del chat. Solo recomienda si la etapa está fijada o existe un pedido vinculado. La transacción en MongoDB comprueba la configuración y actualiza por versión la oportunidad, su historial y la cola en una sola operación. Requiere un conjunto de réplicas. Tras un reinicio se retoma el trabajo persistido. Ante un fallo se vuelve a intentar sin bloquear las operaciones manuales.

El evento `analyze` registra al actor del sistema, fecha, motivo, confianza, versión de regla y configuración, umbral y etapas anterior y posterior. El resultado `suggested` permite revisión humana, `moved` identifica un movimiento y `unchanged` indica que el destino ya coincidía. El análisis no envía mensajes, confirma pagos, cierra oportunidades ni cambia pedidos.

#### Oportunidades de Pedidos

El listado incluye la zona horaria del negocio y los responsables elegibles en `owners` (administrador y operadores con Confirmación). La asignación no concede acceso. El primer mensaje entrante de un hilo nuevo abre una oportunidad. Las lecturas dejan intactos los hilos heredados. Un mensaje posterior al cierre comercial no inicia otra venta.

Cada comando requiere `action`, `operationId` (UUID v4 nuevo por intención), `expectedVersion` (versión positiva del hilo leído) y, salvo en `open`, `opportunityId`. La identidad proviene de la sesión. Ejemplo de programación para las 16 h de Bogotá del 18 de diciembre de 2026.

```json
{
  "action": "plan",
  "operationId": "022d0e0f-9bee-4ef9-81c2-72b0d8101cc2",
  "expectedVersion": 4,
  "opportunityId": "f89bb9a8-ccee-45c4-a805-7e2757f56de1",
  "ownerId": "admin",
  "task": "Confirmar la cotización",
  "dueAt": "2026-12-18T21:00:00.000Z"
}
```

| Acción | Datos y efecto |
| --- | --- |
| `open` | Crea un ciclo si no existe uno abierto. `stage` opcional fija la etapa inicial. Una recompra excluye los mensajes de ciclos previos del cálculo. |
| `move`, `automatic` | La primera fija `stage`. La segunda retira el control manual y recalcula. Etapas válidas en `PIPELINE_STAGES`. Las notas internas no intervienen. |
| `plan`, `complete` | La primera requiere `ownerId` y permite `task` (hasta 200 caracteres) junto con `dueAt` (ISO UTC con Z). Omitir ambos conserva la tarea. La segunda completa la acción pendiente. |
| `estimate` | `estimate` admite enteros de 0 a 999999999999 COP o `null` para quitar el importe. El historial conserva los valores anterior y posterior. El pedido vigente tiene prioridad sobre la estimación. |
| `link` | Asocia `orderId` del mismo negocio y teléfono normalizado. Excluye cancelados y pedidos vinculados a otra oportunidad. |
| `won`, `lost` | La primera vuelve a consultar el pedido vinculado y exige pago registrado y estado distinto de cancelado. La segunda exige `reason` de hasta 400 caracteres. Ambas cierran la tarea y guardan fecha y actor. |
| `correct` | Solo el administrador puede reabrir un resultado con `reason` obligatorio y sin otro ciclo abierto. |

La respuesta incluye `opportunities[]` con etapa, sugerencia, control manual, responsable, próxima acción, pedido, resultado, fechas e historial de estados anterior y posterior. Un reintento idéntico del mismo actor devuelve el hilo vigente sin repetir el evento. Reutilizar la clave con otros datos, guardar sobre una versión antigua o disputar un vínculo devuelve HTTP 409. Volver a leer y solicitar una nueva decisión. Un comando inválido devuelve 400, la falta de permisos 403 y un hilo o pedido ajeno 404.

MongoDB conserva el historial dentro de `pedidos_conversations`. La escritura compara la versión del hilo y actualiza el índice único parcial de negocio y `opportunityOrderIds`. La aplicación comprueba además las repeticiones dentro de cada hilo. No se vinculan pedidos históricos por teléfono ni se deducen resultados de chats cerrados. Desplegar primero el esquema y la API. Si se revierte la interfaz, mantener la API compatible con los nuevos campos para evitar perderlos al reemplazar documentos.

#### Diseño de etapas y medición

El listado de conversaciones incluye `layout`. Un valor `null` representa el diseño inicial con versión 0. La web aplica los estilos por identificador a las columnas, la selección de etapa, las sugerencias y los eventos históricos. Para publicar se envía el diseño completo a `PUT /pedidos/businesses/:businessId/operation/:role/conversations/pipeline`.

```json
{
  "expectedVersion": 0,
  "stages": [
    { "id": "initial_contact", "label": "Contacto inicial", "color": "#64748B" },
    { "id": "offer_sent", "label": "Propuesta enviada", "color": "#3B82F6" },
    { "id": "follow_up", "label": "Seguimiento", "color": "#8B5CF6" },
    { "id": "closing", "label": "En cierre", "color": "#F59E0B" },
    { "id": "payment_validation", "label": "Validación de pago", "color": "#10B981" }
  ]
}
```

La respuesta devuelve `{ version, stages }`. El orden del arreglo determina la presentación. Se requieren los cinco identificadores base exactamente una vez, colores hexadecimales de seis dígitos y nombres de hasta 36 caracteres distintos al normalizar espacios, mayúsculas y tildes. Una solicitud inválida devuelve 400. El operador recibe 403 al publicar. La escritura condicional en `pedidos_conversation_configs.layout` comprueba la versión por negocio, incluso en la primera publicación. Si ya cambió devuelve 409. Los campos del canal, los pedidos y los hilos permanecen intactos. No se requiere migración.

La web calcula las cifras a partir de los hilos y pedidos ya autorizados del negocio. Las fechas usan la zona del negocio y la tasa solo considera los resultados vigentes del periodo. No se modifica la analítica de conversión de conversaciones del módulo.

### Integración con login compartido y configuración base (IoC sin ciclos)
- **Login compartido:** `PedidosOperatorAccessSource` se registra en `MemberAccessRegistry` (`business-access/public`) al iniciar el módulo y solo expone operadores con al menos una etapa asignada en negocios activos con `pedidos` habilitado.
- **Estado en `business-setup`:** `PedidosSetupStatusSource` se registra en `ModuleSetupStatusRegistry` (`business-setup/public`) y reporta `{ ready, summary: { modalityCount, operatorCount } }` con los datos publicados. Si hay un borrador paralelo, el resumen añade `draftCount: 1` y el acceso sigue disponible.
- **Puerta pública (`pedidos/public.ts`):** exporta `PedidosModule`, `PEDIDOS_MODULE_ID`, `PEDIDOS_PROFILE_IDS` y `PedidosProfileId`.

### Errores del módulo
`400` validación (`code: "invalid-pedidos-data"` y `fields`) · `401` sin token o sesión terminada (`session-expired`) · `403` token de superadmin, `module-not-enabled` o `pedidos-operation-forbidden` · `404` negocio, operador o pedido inaccesible (`pedidos-order-not-found`) · `409` `duplicate-operator-email`, `pedidos-incomplete`, `concurrent-change`, `stale-order`, `invalid-order-transition`, `pedidos-out-of-hours`, `idempotency-key-reused`.

## Estructura

```
src/
├── main.ts                      Arranque: validación global, CORS y compresión HTTP
├── app.module.ts                Registra la plataforma y los módulos de negocio (una línea por módulo)
├── platform/                    Infraestructura transversal, sin reglas de negocio
│   ├── config/                  Lee y valida el entorno (.env) al arrancar
│   ├── database/                La única conexión a MongoDB
│   ├── security/                Tokens, autenticación, autorización por rol y límite de peticiones
│   ├── errors/                  Errores de dominio -> respuestas HTTP (y errores de campo)
│   ├── events/                  Bus de eventos en memoria entre módulos
│   ├── http/                    Cabeceras y utilidades HTTP compartidas
│   ├── mail/                    Transporte de correo (SMTP con nodemailer, o "no configurado")
│   ├── otp/                     Generación de códigos por correo y HMAC
│   ├── time/                    Reloj inyectable (pruebas con tiempo fijo)
│   ├── text/                    Normalización compartida (correos, textos opcionales)
│   └── observability/           GET /health
└── modules/                     Un módulo por capacidad de negocio
    ├── auth/
    │   ├── public.ts            Puerta pública
    │   ├── auth.module.ts
    │   ├── api/                 Controlador y DTOs (validación de la entrada)
    │   ├── application/         Casos de uso: registro, login y perfil
    │   ├── domain/              SuperAdmin, reglas de unicidad, errores y el puerto del repositorio
    │   └── infrastructure/      Esquema de Mongo y repositorio de `super_admins`
    ├── onboarding/
    │   ├── public.ts            Puerta pública
    │   ├── onboarding.module.ts
    │   ├── api/                 Controlador y DTOs
    │   ├── application/         Casos de uso: encuesta de origen, teléfono opcional y lectura
    │   ├── domain/              Perfil, orígenes permitidos, normalización del teléfono, errores y el puerto del repositorio
    │   └── infrastructure/      Esquemas de Mongo y repositorio de `onboarding_profiles` y `onboarding_intro_views`
    ├── businesses/              Negocios, jefe vigente y módulos habilitados (colección `businesses`)
    ├── business-access/         Acceso de administradores y operadores por OTP (`access_challenges`, `access_rate_limits`, `admin_sessions`)
    ├── business-setup/          Configuración del negocio y demo de WhatsApp (`business_setups`, `business_whatsapp_demos`)
    ├── whatsapp/                Cloud API, webhook, colas, menú, permisos, plantillas y credenciales cifradas
    ├── business-dashboard/      Dashboard general del administrador: módulos asignados, su estado real y los indicadores de los que ya operan (sin datos propios)
    ├── turnos/                  Configuración y operación de Turnos: perfil, filas, reglas, operadores y permisos, turnos, tablero, encuestas y tiempo real (`turnos_configurations`, `turnos_tickets`, `turnos_counters`, `turnos_surveys`)
    ├── pedidos/                 Configuración y operación de Pedidos: perfil, modalidades, despacho, pagos, SLA, operadores, pedidos versionados, direcciones y libro de cobros (`pedidos_configurations`, `pedidos_orders`, `pedidos_order_counters`, `pedidos_customer_addresses`, `pedidos_payment_journal`, `pedidos_pickups`, `pedidos_pickup_schedules`, `pedidos_conversations`, `pedidos_conversation_configs`)
    └── agendamiento/            Profesionales, reglas, operadores, citas, disponibilidad y analítica (`agendamiento_configurations`, `agendamiento_appointments`)
```

Dentro de un módulo, las capas dependen en una sola dirección: `api` y `infrastructure` -> `application` y `domain`;
`application` -> `domain`; el `domain` no conoce a nadie (solo usa `platform/errors`). El `application` nunca toca Mongoose:
habla con un repositorio abstracto (`domain/*.repository.ts`) que implementa `infrastructure/`.

## Canal compartido de WhatsApp

El contrato interno de [`whatsapp/public.ts`](src/modules/whatsapp/public.ts) se consume desde el backend. Para usarlo,
importa `WhatsAppModule` en el módulo consumidor e inyecta `WhatsAppChannel`.
`send(request)` valida la solicitud y comprueba que el negocio esté activo y tenga habilitado el módulo de origen.
En desarrollo y pruebas, el piloto limita la respuesta manual, las respuestas de Pedidos y los avisos al teléfono
principal de una única línea. Los teléfonos adicionales solo participan en el [menú de bienvenida](#menú-de-bienvenida-de-whatsapp).
Turnos registra las autorizaciones y valida el turno antes del despacho. Quedan pendientes el formulario y el validador de Pedidos. **Simular aviso** y la demo de Integraciones siguen siendo locales.

| Origen | Solicitud | Referencia y contenido |
| --- | --- | --- |
| Turnos | `turn-created`, `turn-called` | `ticketId`, `code` y teléfono internacional en formato E.164. Solo la creación lleva el enlace privado, generado al despachar. |
| Pedidos | `order-confirmed`, `order-ready` | `orderId`, `code` y contacto por teléfono o identificador de Meta (`bsuid`). |
| Bandeja de Pedidos | `reply` | `conversationId`, `phoneNumberId` de origen, `replyToMessageId` del cliente, contacto y texto. Las notas internas quedan en la bandeja. |

Cada solicitud lleva `businessId`, `module`, `event`, `occurredAt`, `recipient` y `deduplicationKey`.
El módulo de origen verifica los permisos del operador y obtiene el negocio de la sesión o del evento confirmado.
La clave identifica una ocurrencia dentro de ese negocio, módulo, evento y turno, pedido o conversación.
Se conserva al reintentar. El contrato rechaza campos ajenos, incluidas credenciales y autorizaciones declaradas por el cliente.

**Ejemplos ejecutables**

- [Turnos](src/modules/turnos/application/turnos-tracking.service.spec.ts) crea y llama un turno con el servicio de seguimiento. El [adaptador de datos](src/modules/turnos/application/whatsapp-notice.ts) excluye la vista previa, las notas y los rellamados.
- [Pedidos](src/modules/whatsapp/pedidos.examples.spec.ts) recibe un `WhatsAppMessageReceived` identificado por negocio, línea y mensaje, prepara la respuesta incluso sin teléfono y distingue una entrega de un fallo. Los mensajes con destino `pending` esperan la decisión de un administrador autorizado.
- [Resultado de la solicitud](src/modules/whatsapp/application/whatsapp-channel.service.spec.ts) diferencia `queued`, `duplicate` y `rejected`. Los dos primeros conservan la referencia local `requestId`. La entrega se sigue por separado con `WhatsAppDeliveryChanged` y los estados `accepted`, `sent`, `delivered`, `read` o `failed`. Un fallo anterior a la aceptación puede carecer de identificador de Meta.

Los ejemplos usan datos ficticios. El bus local informa a otros módulos de los cambios guardados.

### Reglas de mensajería de WhatsApp

**Texto de servicio.** La [ventana de 24 horas](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages/#customer-service-windows)
se cuenta desde la hora que Meta firmó para el último mensaje válido del cliente. Un envío, un recibo o un reintento
no amplían el plazo. Al cumplirse las 24 horas se bloquea el texto libre. Una respuesta de Pedidos debe corresponder
al último mensaje del mismo contacto y línea, asignado a Pedidos y compatible con la conversación.

**Permisos.** Cada módulo debe recoger la decisión explícita del cliente en su formulario y comunicarla desde el
servidor a [`WhatsAppConsent.record`](src/modules/whatsapp/domain/consent.ts). El servidor fija la fecha y el origen.
La referencia identifica esa decisión y se reutiliza si se repite la misma operación. Un saludo, un número de contacto
o elegir una opción del menú no conceden autorización para avisos. Ver la [política de WhatsApp Business](https://business.whatsapp.com/policy).

El administrador vigente usa estas rutas bajo `/business-setup/businesses/:businessId/integrations/whatsapp/permissions`.
El teléfono se envía en el cuerpo en formato E.164. Ambas devuelven el estado actualizado con HTTP 200.

| Método y ruta | Cuerpo de ejemplo | Efecto |
| --- | --- | --- |
| `POST /lookup` | `{"phone":"+12025550123"}` | Consulta el contacto enmascarado, el bloqueo y el vencimiento de la ventana de respuesta. |
| `POST /revoke` | `{"phone":"+12025550123","purpose":"turnos"}` | Retira un permiso concedido a `turnos` o `pedidos`. Con `all` registra la baja total incluso sin permisos previos. |

La respuesta incluye `senderLabel`, `blocked`, `blockedAt`, `windowEndsAt` y `permissions` con `purpose`,
`status` (`unknown`, `granted` o `revoked`), `at` y `source`. El administrador puede consultar y retirar permisos.
La baja total, incluida la que llega por WhatsApp, bloquea también la prueba manual, el menú y el texto de servicio
para ese contacto en el negocio. Solo una autorización explícita posterior puede levantar el bloqueo y habilita
avisos únicamente para la finalidad concedida.

**Avisos.** [`WhatsAppNoticeService`](src/modules/whatsapp/application/whatsapp-notice.service.ts) exige un permiso
vigente para la finalidad al ocurrir el evento, incluso dentro de la ventana de servicio.

**Respuesta de servicio de Turnos.** Al crear un turno con consentimiento, el canal puede vincularle una
[solicitud explícita](src/modules/whatsapp/domain/turn-service.ts) nueva del mismo teléfono, negocio, cuenta y línea.
«Quiero sacar un turno» permite vincular un solo turno. El mensaje no crea el turno ni acredita consentimiento.
Con el menú apagado basta una solicitud pendiente. Con el menú activo debe estar dirigida a Turnos sin un turno previo.
Una transacción vincula la entrada a ese turno y encola el aviso de creación. La creación y el primer llamado
pueden responder a esa solicitud durante la ventana de 24 horas.
Si la ventana vence entre la puesta en cola y el despacho, se detiene la respuesta sin reenviarla como plantilla.

**Plantillas.** Para avisos de Pedidos y para Turnos sin solicitud vinculada o fuera de la ventana, el canal
consulta al encolar y antes de cada intento las
[plantillas de la WABA](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/)
con `whatsapp_business_management`. La plantilla debe ser `UTILITY` y `APPROVED`, en `es` o, en su defecto, `es_CO`.
Solo se admiten parámetros [posicionales](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview/#parameter-formats)
en el cuerpo. Las cabeceras y botones deben ser estáticos.

| Evento | Plantilla | Parámetros del cuerpo en orden |
| --- | --- | --- |
| `turn-created` | `turno_creado` | `{{1}}` código, `{{2}}` enlace privado HTTPS |
| `turn-called` | `turno_llamado` | `{{1}}` código |
| `order-confirmed` | `pedido_confirmado` | `{{1}}` código |
| `order-ready` | `pedido_listo` | `{{1}}` código |

La cola conserva la versión del permiso y, cuando corresponde, la identidad de la plantilla. Una baja, una nueva autorización,
una plantilla distinta o una consulta fallida impiden despachar el aviso anterior. Cada módulo registra su
validador en [`WhatsAppNoticeSources`](src/modules/whatsapp/domain/notice-sources.ts). Sin validador se rechaza
la solicitud. La [guía de integración](../../../docs/turnos-whatsapp.md#3-preparar-plantillas-y-avisos-de-turnos)
incluye un ejemplo de autorización y explica cómo entregar el enlace privado solo en memoria.

Antes de contactar a Meta, el procesador comprueba que conserva la reserva del envío. Si ya llegó un recibo
asociado al intento anterior, lo aplica aunque siga pendiente en la bandeja de entrada. En Turnos,
`isCurrent` vuelve a consultar el evento original tras preparar el mensaje. Para el llamado, `consentAt`
permite detectar una baja posterior al alta aunque luego se haya autorizado otro turno del mismo teléfono.
El historial indica los intentos de envío en `attempts` y la fecha del siguiente reintento en `nextAttemptAt`
solo mientras siga programado. Los errores de Meta quedan en el servidor.

### Destino de una respuesta

El [enrutador](src/modules/whatsapp/application/whatsapp-router.ts) busca el identificador citado en la misma
cuenta de WhatsApp, línea y negocio. Exige el mismo contacto, incluido el tipo de identificador (teléfono o
`bsuid`). Se usa el contexto guardado de un envío aceptado, enviado, entregado o leído, o de un texto entrante
ya asignado. Los envíos de prueba no aportan contexto de negocio. Fuera del menú, la ausencia de cita, una
coincidencia ambigua, una ruta incompleta o un módulo deshabilitado dejan el texto en `pending`, incluso si solo
hay un módulo disponible. El piloto puede resolver el destino por la elección del cliente o una intención clara.

La asignación se guarda en `whatsapp_inbox` antes de publicar `WhatsAppMessageReceived` en el bus local. Solo
se publican textos resueltos. Cada consumidor debe filtrar su `route.module` y deduplicar por negocio, línea y
`messageId`. El bus en memoria no garantiza la reproducción de eventos tras un reinicio. La integración de cada
módulo con su bandeja queda a cargo de ese módulo.

| Destino | Contexto en `route` |
| --- | --- |
| `turnos` | `ticketId` del aviso o `null` si solo se conoce el módulo. |
| `pedidos` | `orderId` o `conversationId` cuando se conocen. Una respuesta de asesor conserva la conversación y, si existe, el pedido. |

En **Respuestas por asignar**, el administrador vigente del negocio activo usa
`/business-setup/businesses/:businessId/integrations/whatsapp/pending`. La API vuelve a validar su sesión y la línea en cada operación.

| Método y sufijo | Contrato |
| --- | --- |
| `GET` | Devuelve `connected`, `modules`, `total` y hasta 20 `items`, los más antiguos primero. Una fila incluye `id` local, `at`, `senderLabel` enmascarado, `text` y `quoted`. Una solicitud de asesor cuenta como una sola fila, con `advisor: true`, `messageCount` y los últimos cinco textos como máximo. |
| `POST /:id/assign` | Solo acepta `{ "module": "turnos" }` o `{ "module": "pedidos" }`. Comprueba el módulo habilitado y asigna la entrada o el grupo completo. Devuelve `200` con `{ "assigned": true }`. |
| `POST /:id/close` | Recibe `{}`. Cierra todo el grupo de asesor sin publicarlo para un módulo. Devuelve `200` con `{ "closed": true }`. |

La resolución guarda la fecha y el identificador de la asignación vigente del administrador. Una solicitud de
asesor usa el `id` del último mensaje del grupo. Si llega otro mensaje, otra sesión la resuelve o el destino deja
de estar disponible, la API responde `409 whatsapp-pending-unavailable`. Vuelve a leer la lista antes de decidir.
Estas acciones no envían WhatsApp ni crean turnos, pedidos o conversaciones en los módulos.

### Menú de bienvenida de WhatsApp

El menú empieza **desactivado**. Solo el administrador vigente del negocio activo puede consultar, ensayar o
cambiar esta configuración. Las rutas parten de `/business-setup/businesses/:businessId/integrations/whatsapp/menu`.

| Método y sufijo | Contrato |
| --- | --- |
| `GET` | Devuelve `enabled`, `available`, `modules`, `greeting` y `buttons`. `enabled` indica la activación guardada para la línea. `available` requiere un piloto configurado con al menos un módulo habilitado. Se puede consultar el saludo sin línea conectada. |
| `PUT` | Recibe solo `{ "enabled": true }` o `{ "enabled": false }` y devuelve la configuración resultante. Activar por sí solo no envía mensajes. Si falta la línea o se intenta activar sin un piloto disponible, devuelve `409 whatsapp-menu-unavailable`. |
| `POST /preview` | Evalúa desde el inicio el historial de `messages`. Devuelve `state`, `reply` (texto o `null`) y `buttons` del último paso. Funciona con el menú apagado, sin activar la línea, persistir mensajes ni llamar a Meta. |

Ejemplo de vista previa para un negocio con ambos módulos habilitados

```json
{
  "messages": [
    { "text": "Hola" },
    { "choice": "pedidos" },
    { "text": "Menú" }
  ]
}
```

La vista previa admite de 1 a 20 entradas. Cada entrada incluye solo `text` (de 1 a 300 caracteres, con
contenido) o `choice` (`turnos`, `pedidos` o `advisor`) entre los botones de la respuesta inmediatamente anterior.
La API rechaza entradas inválidas con `400`. En el ejemplo, el último paso devuelve el estado `menu` y las opciones vigentes.

**Alcance del envío real.** La [guía del piloto](../../../docs/turnos-whatsapp.md#probar-el-menú-de-bienvenida)
describe la configuración de desarrollo y pruebas. El emisor debe coincidir con `WHATSAPP_TEST_BUSINESS_ID`,
`WHATSAPP_TEST_WABA_ID` y `WHATSAPP_TEST_PHONE_NUMBER_ID`. Los únicos destinatarios del menú son
`WHATSAPP_TEST_RECIPIENT` y los teléfonos opcionales de `WHATSAPP_TEST_ADDITIONAL_RECIPIENTS` en E.164,
separados por comas. La lista adicional solo amplía el menú. La prueba manual sigue limitada al teléfono principal
y bloquea una segunda respuesta a una entrada que ya atendió el menú. Cuando intervino el menú, la prueba real
devuelve `lastInbound.menuState` para distinguir el destino o la baja del estado de entrega de la respuesta.

**Conversación.** Las [reglas locales en español](src/modules/whatsapp/domain/welcome-menu.ts) ofrecen los
módulos activos y Asesor. Con un único módulo, un saludo lo abre directamente. Una intención clara también
puede abrir un módulo. Si hay dos opciones de negocio y la solicitud es ambigua, se presenta el menú. Los
números del menú conservan su significado (`1` Turnos, `2` Pedidos, `3` Asesor). Un botón solo vale para el
último menú de esa línea y remitente. Una cita válida puede recuperar el contexto de la operación.

- Tras confirmar el destino, el menú deja de contestar a cada texto. **Menú** permite cambiar de destino y
  **Finalizar** cierra la conversación. El siguiente saludo inicia otra.
- **Asesor** o una segunda consulta ambigua tras mostrar las opciones abre una solicitud en **Respuestas por
  asignar**. El menú confirma una vez y agrupa los mensajes siguientes. No hay chat humano en vivo.
- Los comandos `STOP`, `BAJA`, `SALIR`, `CANCELAR` y `UNSUBSCRIBE` dejan el menú en `opted-out` sin respuesta.
  En la línea piloto se respeta la baja de un contacto autorizado incluso con el menú apagado. La baja persiste
  tras otro saludo o una nueva activación y se aplica como [baja total](#reglas-de-mensajería-de-whatsapp).

La activación queda en `whatsapp_connections`. El contexto en `whatsapp_conversations` se separa por negocio,
WABA, línea y remitente y vence tras 24 horas de inactividad, salvo la baja. El procesamiento de la entrada,
el cambio de contexto y la posible respuesta se guardan en una transacción de MongoDB. Antes del envío se
revalidan la activación, los módulos, el destinatario y la vigencia del último mensaje.

### Recepción, cola y respuesta de prueba

- `GET /webhooks/whatsapp` comprueba `WHATSAPP_VERIFY_TOKEN` y devuelve el desafío en texto plano.
  El POST exige JSON y valida `X-Hub-Signature-256` con `WHATSAPP_APP_SECRET` sobre los bytes originales.
  Devuelve `200` tras persistir los eventos en `whatsapp_inbox`. Una firma incorrecta da `403` y un fallo
  de almacenamiento da `503`. De líneas desconocidas se conserva la marca de deduplicación sin el texto ni el contacto.
- El proceso de fondo reclama entradas y salidas de forma atómica. `whatsapp_outbox` usa una clave única por negocio
  y solicitud. Una aceptación de Cloud API se reconcilia con los recibos por línea, cuenta, negocio e identificador.
  Un recibo repetido o atrasado no revierte una entrega o lectura. Ante un rechazo temporal explícito se permiten
  hasta tres intentos. Una respuesta perdida o un envío interrumpido queda en `uncertain` hasta poder confirmarlo.
- `GET /business-setup/businesses/:businessId/integrations/whatsapp/cloud-test` devuelve `enabled: false` fuera
  de la prueba. En el negocio configurado permite consultar la preparación, el último texto y el estado de la respuesta.
  El POST solo acepta `{ id }` con el identificador local de esa entrada. El servidor selecciona el destinatario y el
  texto fijo, comprueba la vigencia de 24 horas y vuelve a validar antes de enviar. Ambos métodos exigen administración
  del negocio. Consulta la [guía de prueba](../../../docs/turnos-whatsapp.md#2-probar-el-canal-compartido).

### Credenciales del servidor

`whatsapp_connections` guarda una conexión por negocio con un índice único de `phoneNumberId`. La API cifra cada token
con AES-256-GCM, un valor aleatorio nuevo por escritura y el negocio, la cuenta de mensajes y la línea como datos autenticados.
La lectura habitual excluye el token cifrado. Solo el repositorio interno puede descifrarlo.

Para habilitar el almacenamiento, genera una clave exclusiva con `openssl rand -hex 32` y entrega los 64 caracteres
hexadecimales como `NECTO_WHATSAPP_ENCRYPTION_KEY` mediante el gestor de secretos del servidor. Sin clave, la API
puede iniciar y la simulación funciona, pero el repositorio rechaza guardar o recuperar tokens.
Conserva la clave original hasta volver a cifrar todas las credenciales si la cambias. Nunca copies tokens, claves
o enlaces privados a registros, variables `VITE_*`, capturas ni ejemplos.

## Módulos

| Módulo | Responsabilidad | Datos de los que es dueño | Rutas |
|--------|-----------------|---------------------------|-------|
| `auth` | Registro, acceso y recuperación de contraseña del SuperAdmin | Colecciones `super_admins`, `pending_registrations` y `super_admin_password_resets` | `/auth/super/*` |
| `onboarding` | Teléfono personal opcional y único, encuesta de origen y estado de la intro | Colecciones `onboarding_profiles` y `onboarding_intro_views` | `/onboarding/profile/*` |
| `businesses` | Negocios, jefe vigente, catálogo y habilitación de módulos | Colección `businesses` | `/businesses/*` |
| `business-access` | Invitación por correo, acceso de administradores y operadores con OTP, sesiones y permisos por negocio/módulo | `access_challenges`, `access_rate_limits`, `admin_sessions` | `/business-access/*`, `/businesses/:id/invitation*` |
| `business-setup` | Configuración inicial y demo local de WhatsApp por negocio | `business_setups`, `business_whatsapp_demos` | `/business-setup/businesses/:businessId/*` |
| `business-dashboard` | Dashboard general: módulos asignados, su estado y sus indicadores reales | (ninguno) | `/dashboard/businesses/:businessId` |
| `necto-internal` | Directorio de clientes, seguimiento de activación y casos de soporte del equipo de Necto | `necto_support_cases` | `/necto-internal/*` |
| `whatsapp` | Cloud API, webhook, colas, menú, permisos, plantillas y credenciales por negocio | `whatsapp_connections`, `whatsapp_inbox`, `whatsapp_outbox`, `whatsapp_conversations`, `whatsapp_permissions`, `whatsapp_permission_events` | `/webhooks/whatsapp` y `/business-setup/businesses/:businessId/integrations/whatsapp/{cloud-test,menu,menu/preview,permissions/lookup,permissions/revoke,pending,pending/:id/assign,pending/:id/close}` |
| `turnos` | Configuración y operación de Turnos: perfil, filas con campos adicionales, reglas, operadores con vistas y estado; emitir/llamar/atender turnos, tablero, equipo, reporte CSV, pantalla de sala, encuestas y eventos en vivo | `turnos_configurations`, `turnos_tickets`, `turnos_counters`, `turnos_surveys` | `/turnos/businesses/:businessId/{operation,insights,…}`, `/turnos/surveys/:token` |
| `pedidos` | Configuración y operación de Pedidos: perfil operativo, modalidades, logística, pagos/políticas, SLA, operadores y ciclo operativo de pedidos con direcciones y cierres de cobro (con login compartido y estado en `business-setup`) | `pedidos_configurations`, `pedidos_orders`, `pedidos_order_counters`, `pedidos_customer_addresses`, `pedidos_payment_journal`, `pedidos_pickups`, `pedidos_pickup_schedules` | `/pedidos/businesses/:businessId/*`, `/pedidos/businesses/:businessId/operation/:role/*` |
| `agendamiento` | Oculto durante el MVP. Configuración de profesionales, reglas y operadores. Operación de citas, disponibilidad y analítica. | `agendamiento_configurations`, `agendamiento_appointments` | `/agendamiento/businesses/:businessId/*`, `/agendamiento/businesses/:businessId/operation/:role/*`, `/agendamiento/public/:businessId/*` |

- **Puertas públicas.** `modules/<módulo>/public.ts` es lo único que otro código puede importar de un módulo. Hoy exporta
  el módulo de Nest (para que `app.module.ts` lo registre) y, si otro módulo lo necesita, contratos: `businesses` exporta
  `BusinessDirectory`, `BusinessModuleAccess` y el evento `BossAssigned`. Nunca se exporta un repositorio, un esquema ni un controlador.
- **Dependencias permitidas.** Un módulo puede depender de `platform/` y, a través de `public.ts`, de otros módulos. Hoy
  `auth` y `onboarding` solo dependen de `platform/`, y `business-access` depende de `businesses` (nunca al revés: `businesses`
  publica `BossAssigned` en el bus de eventos y `business-access` lo escucha). `platform/` no depende de ningún módulo.
- **Datos.** Los módulos comparten la conexión y la base (`super_admin_auth`). Cada colección tiene un único propietario y
  los demás módulos acceden a sus datos mediante contratos públicos. El perfil de onboarding usa el id de usuario de la sesión.
- **Sin comunicación por HTTP entre módulos**: si colaboran, es en memoria, con inyección de dependencias y contratos públicos.

## Seguridad: identidad, autorización y reglas de negocio

Son tres cosas distintas y viven en lugares distintos:

| Qué | Dónde | Cómo |
|-----|-------|------|
| **Verificar identidad y sesión** | `platform/security` | `AuthenticationGuard` valida el token (`Authorization: Bearer <jwt>`) con `TokenService` y deja la identidad en la petición. **No mira el rol.** Sin token o token inválido: `401`. |
| **Autorizar por rol** | `platform/security` | `SuperAdminGuard` solo comprueba que la identidad ya autenticada tenga el rol `superadmin`: otro rol, `403`. Se usa con `@SuperAdminOnly()`, que ejecuta los dos guards en orden. |
| **Reglas de negocio** | Cada módulo | Qué rol se le da a quien inicia sesión (`auth`), quién puede usar el onboarding (hoy el controlador declara `@SuperAdminOnly()`), unicidad del teléfono... |

- Los módulos **reciben la identidad** con `@CurrentUser()` (`{ userId, role }`) y nunca ven el token: no se valida dos veces.
- El **secreto JWT** y el formato del token (HS256) están solo en `platform/security` (`SecurityModule`, `TokenService`).
  `JwtModule` no se exporta: ningún módulo firma ni verifica tokens por su cuenta; `auth` pide uno con `tokens.issue(...)`.
- Un token firmado correctamente pero con un rol que no existe se trata como no autenticado (`401`).

## Pruebas

`npm run test:api` ejecuta las pruebas con el runner nativo de Node y `tsx`. La suite base funciona sin MongoDB.

Para comprobar [Turnos y WhatsApp](../../../docs/turnos-whatsapp.md#5-probar-turnos-sin-enviar-mensajes), usa `NECTO_TEST_MONGODB_URI` con un conjunto de réplicas de pruebas. El grupo `Turnos and WhatsApp` cubre la creación sin permiso, el enlace privado, el llamado único y la interrupción de reintentos por cancelación o baja. Ejecuta cada caso por servicio y por plantilla con un proveedor simulado. Sin esa variable se omiten las pruebas de persistencia.

- **Casos de uso** de `auth` y `onboarding` con repositorios en memoria y reloj fijo (registro, duplicados, login,
  documento opcional, teléfono personal único, encuesta opcional sin teléfono, texto de «Otro», intro vista, fecha de
  completado).
- **DTOs del onboarding** con `validate()` de class-validator: normalización del teléfono, lista vacía, dos opciones y
  `sourceOther`.
- **Índices de alta** (`scripts/optional-profile-indexes.spec.ts`) con `NECTO_TEST_MONGODB_URI` en colecciones temporales. Se valida la conservación de datos, la unicidad y la ejecución repetida.
- **Script de migración del teléfono** (`scripts/normalize-onboarding-phones.spec.ts`): plan idempotente, colisiones sin
  fusionar y números ilegibles.
- **Seguridad:** emisión y verificación de tokens (incluido el de administrador de negocio), `AuthenticationGuard` y `SuperAdminGuard`.
- **`businesses`:** creación, idempotencia, validación del catálogo, edición, reemplazo del jefe, pausa y CSV.
- **`business-access`:** códigos por correo (un solo uso, vencimiento, intentos, límites, carrera de dos verificaciones), invitación y
  reenvío, estados de entrega del correo (sin afirmar entrega), inicio de sesión de varios negocios, sesiones (normal, recordada
  hasta 30 días, caducidad, renovación y revocación), reverificación, y los guards de permisos por negocio y módulo.
- **`business-setup`:** permisos (otro administrador, negocio inexistente, pausado o con jefe reemplazado, módulo no asignado, nada se escribe), aislamiento
  entre negocios (incluido un mismo jefe con dos), datos del negocio escritos en el **mismo** negocio del dueño, tipo «Otra», validación de horarios con la ruta de
  cada error, herencia y excepciones de módulos, persistencia al cerrar y volver a abrir sesión, logo (firma real, 1 MB, tipo declarado), progreso y «base preparada»
  (se invalida con cualquier cambio, no con el paso), DTOs y los guards declarados en los controladores.
  La demo de WhatsApp cubre autorización, aislamiento, validación de variables y acciones, historial, eventos y bloqueo en producción.
  `mongo-business-setup.repository.spec.ts` y `mongo-whatsapp-demo.repository.spec.ts` prueban la persistencia y las escrituras concurrentes con MongoDB real.
- **`whatsapp`.** Las [pruebas del menú](src/modules/whatsapp/domain/welcome-menu.spec.ts) cubren las opciones por negocio, la intención, los cambios de destino y la baja. Las [pruebas del proceso de fondo](src/modules/whatsapp/application/whatsapp-worker.integration.spec.ts) usan MongoDB con `NECTO_TEST_MONGODB_URI` y un proveedor simulado para comprobar el aislamiento entre remitentes, los botones vencidos, la deduplicación y la resolución de consultas de asesor.
- **Login compartido** (`business-access/application/access-grants.service.spec.ts`, `turnos/shared-login.spec.ts`, `pedidos/shared-login.spec.ts`): una identidad con varios roles
  (jefe de un negocio y operadora de otro, o ambos en el mismo, e incluso operadora simultánea de Turnos y Pedidos), el flujo OTP real de un operador (código por correo, un solo uso, bloqueo por intentos, el
  código de demostración `123456` no abre nada), el guard de operador (otro negocio, otro módulo, un jefe que no es operador) y cómo se cierra el acceso
  al retirar la asignación, deshabilitar el módulo, pausar el negocio o reemplazar al jefe, sin borrar la identidad ni los demás accesos.
- **`turnos`:** reglas y herencia campo por campo (incluida la combinación de límites heredados y propios), validación de filas y operadores, perfil
  (reemplazar sugerencias sin tocar, conservar y no duplicar), eliminación con reasignación, aislamiento entre negocios (ids de otro negocio, mismo correo en
  dos negocios), persistencia al volver a abrir, concurrencia (reintento y conflicto), «guardar» (mínimo, fecha conservada, se invalida con cualquier cambio),
  vista del operador (solo sus filas), contrato con la configuración base, DTOs, guards declarados en los controladores y la forma de las respuestas.
  `mongo-turnos-configuration.repository.spec.ts` prueba el repositorio contra MongoDB real con `NECTO_TEST_MONGODB_URI` (versión, dos escritores, borrar fila y
  reasignar en una escritura, búsqueda por correo de operador).
- **`pedidos`:** inicialización única por perfil sugerido, validación de dominio por sección (modalidades, logística/transportadoras/flete, pagos/políticas, SLA/fuera de horario, operadores por etapa y unicidad de correo), cambio de perfil conservando operadores, progreso sin invalidar `ready`, concurrencia optimista, `complete` con `pedidos-incomplete`, vista acotada del operador, fuentes IoC (`PedidosOperatorAccessSource` y `PedidosSetupStatusSource`), DTOs con whitelist estricto y guards declarados en los controladores.
- **`agendamiento`:** configuración, borradores anteriores, permisos por vista y profesional, estados, concurrencia entre cambios de horario y reservas, y analítica. Con MongoDB real, `mongo-appointment.repository.spec.ts` comprueba el rechazo de reservas simultáneas solapadas y la liberación de la franja por inasistencia.
- **Operación de Turnos** (`turnos/**/*.spec.ts`, `business-dashboard/*.spec.ts`): permisos de cada rol, vista y fila (operador pendiente, apagado, sin vistas o sin filas; otra fila, otro negocio, el administrador que no opera) y que **un cambio de permisos
  llega a la sesión abierta** (`operation-login.spec.ts`, `turnos-access.service.spec.ts`); creación y numeración (prefijos propios y heredados, reinicio diario a medianoche **en la zona del negocio**, códigos compartidos, `clientRequestId`, 40 creaciones simultáneas sin repetir códigos);
  campos adicionales por fila (obligatorios, tipos, opciones); flujo **manual y automático** (siguiente por orden de llegada al completar, un turno por operador y por fila, llamadas y completados repetidos o simultáneos); pausa; búsqueda, filtros y paginación; tablero, equipo, actividad, CSV
  (incluida la protección contra fórmulas) y pantalla de sala; encuestas (invitación única por turno, correo aceptado / no configurado / fallido, WhatsApp siempre no configurado, una sola respuesta, vencimiento, cálculos y permisos); flujo en vivo (filtrado por fila y vista,
  revocación y cambio de permisos con la conexión abierta, aislamiento entre negocios); contrato de los controladores (guards y vista de cada ruta); dashboard general (`entry`, módulos sin configuración que no bloquean, indicadores solo reales).
  `mongo-ticket.repository.spec.ts` prueba contra MongoDB real (con `NECTO_TEST_MONGODB_URI`) lo que solo la base demuestra: 100 numeraciones simultáneas sin huecos ni repetidos, diez operadores llamando al mismo turno, diez tomando «el siguiente», un operador llamando dos turnos a la vez
  (ambos se admiten en filas distintas y solo uno en la misma fila), completar seis veces a la vez, una sola respuesta de encuesta entre varias, búsqueda sin interpretar patrones y lectura de configuraciones guardadas antes de las vistas.
- **Arquitectura** (`src/architecture.spec.ts`): lee los imports reales y comprueba que `platform/` no depende de los
  módulos, que los módulos solo se alcanzan por `public.ts`, que las capas respetan su sentido, que Mongoose solo está en
  `infrastructure`, que `@nestjs/jwt` solo está en `platform/security` y `nodemailer` solo en `platform/mail`, y que no hay ciclos entre archivos ni entre módulos.
  Incluye pruebas con violaciones inventadas para asegurar que las reglas de verdad detectan lo que dicen detectar.

Para incluir las pruebas automáticas de persistencia, define `NECTO_TEST_MONGODB_URI` con una conexión a MongoDB de desarrollo o de pruebas antes de ejecutar `npm run test:api` desde la raíz. Las suites crean y eliminan sus propios datos. Para verificar el correo en local se usa Mailpit. Véase [Configurar y probar el correo](#configurar-y-probar-el-correo).

## Agregar un módulo

1. Crea `src/modules/<modulo>/` con `<modulo>.module.ts` y `public.ts` (que exporte el módulo). Crea solo las capas que
   tengan una responsabilidad real (`api`, `application`, `domain`, `infrastructure`).
2. Regístralo en `app.module.ts` importándolo desde `./modules/<modulo>/public`.
3. Usa rutas con el prefijo del módulo (`/<modulo>/...`) y colecciones propias con `MongooseModule.forFeature`.
4. Para rutas de superadministrador, importa `SecurityModule`, aplica `@SuperAdminOnly()` y toma la identidad con `@CurrentUser()`.
   Para administradores y operadores de negocio, importa `BusinessAccessModule` y aplica los guards del [contrato de permisos](#permisos).
5. Si necesita algo de otro módulo, importa **solo su `public.ts`**. Si dos módulos necesitan lo mismo, va a `platform/`
   (solo si es transversal y sin reglas de negocio).
6. Documenta su contrato en este README y corre `npm run test:api`: las reglas de arquitectura fallan si algo se rompe.


## Agendamiento · configuración administrativa

> Durante el MVP la API no registra Agendamiento ni sus operadores. Las rutas administrativas, públicas y de operación de las tres secciones siguientes responden `404`. Los contratos se conservan como referencia para cuando vuelva a habilitarse.

Las rutas de configuración bajo `/agendamiento/businesses/:businessId` requieren la sesión del administrador actual de un negocio activo con Agendamiento asignado.

| Método | Ruta relativa | Uso |
| --- | --- | --- |
| `GET` | `/` | Devuelve `{ business, suggestedAvailability, configuration }` con la identidad del negocio, los bloques sugeridos para nuevos profesionales y el borrador. |
| `PUT` | `/` | Guarda el borrador y el paso para continuar después. |
| `POST` | `/complete` | Guarda la configuración y la marca lista para el dashboard. |

Las escrituras reciben `revision`, `currentStep`, `profile`, `professionals`, `rules` y `operators`. Los pasos válidos son `profile`, `professionals`, `rules`, `operators` y `review`. La primera lectura sugiere el perfil según la categoría y los bloques iniciales según el horario efectivo. Los borradores que quedaron en los pasos anteriores `business` o `schedule` se retoman en `profile`. Cada profesional tiene nombre, especialidad, duración de bloque y disponibilidad semanal con franjas locales `HH:mm`. Los operadores opcionales tienen correo único, profesionales asignados y permisos de navegación. La finalización exige al menos un profesional.

- `profile` acepta `health`, `beauty`, `services`, `education` y `custom`. La disponibilidad sugerida sirve para iniciar el formulario de un profesional. La agenda usa el horario semanal guardado de cada persona.
- `professionals[]` recibe `{ id, name, specialty, slotMinutes, availability }`. Cada elemento de `availability` tiene `{ day, ranges: [{ start, end }] }`, con días `mon` a `sun` y hasta seis franjas sin solapamientos por día. `slotMinutes` acepta 30, 45, 60 o 90 minutos.
- `operators[]` recibe `{ id, name, email, professionalIds, permissions, active }`. Cada operador necesita al menos un profesional existente y una vista operativa. El permiso histórico `chats` se admite para conservar las asignaciones anteriores y queda fuera de las vistas que conceden acceso.
- `rules` guarda `durationMinutes` (30, 45, 60 o 90), `modality` (`in_person`, `virtual` o `both`), `reminderHours` (2, 12, 24 o 48), `allowCancelByWhatsApp` y `allowRescheduleByWhatsApp`. La duración y la modalidad se usan como valores iniciales en la operación. Con `both`, la operación inicia en presencial y el canal público ofrece ambas opciones. Chats, recordatorios y acciones del cliente por WhatsApp quedan pendientes de integración.

`agendamiento_configurations` guarda un documento por negocio. La revisión inicial es `0` y cada escritura de configuración devuelve la nueva revisión y el estado completo. Una revisión anterior devuelve `409 agendamiento-concurrent-change`. Después de publicar por primera vez, los guardados conservan `readyAt`, aplican los cambios y requieren al menos un profesional. Retirar un profesional o cambiar su horario devuelve `409 agenda-open-appointments` si una cita vigente pierde su franja. `ModuleSetupStatusRegistry` publica la preparación y los conteos `professionalCount` y `operatorCount` para la configuración general.

## Agendamiento · reservas públicas

El enlace web `/agendamiento/reservar/:businessId` funciona sin sesión. Las rutas bajo `/agendamiento/public/:businessId` usan `Cache-Control: no-store`. Las lecturas admiten 30 solicitudes por minuto por IP y ruta, y la creación admite 10. Un negocio inexistente, pausado, sin Agendamiento, sin publicar o sin profesionales recibe el mismo `404 booking-unavailable`.

| Método | Ruta relativa | Contrato |
| --- | --- | --- |
| `GET` | `/` | Devuelve `businessName`, `timezone`, `rules` con `durationMinutes` y `modality`, y `professionals[]` con `id`, `name`, `specialty`, `slotMinutes` y `days` de trabajo. |
| `GET` | `/slots?professionalId=…&date=YYYY-MM-DD` | Devuelve únicamente horas libres `HH:mm` en la zona del negocio para ese profesional y la duración publicada. |
| `POST` | `/appointments` | Recibe `professionalId` (UUID v4), `clientName`, `clientPhone`, `service`, `date`, `time`, `notes` opcional y `modality` obligatoria si se permiten ambas. Devuelve `201` con `id`, `professionalName`, `service`, `date`, `time`, `durationMinutes`, `modality`, `status` y `timezone`. |

El `POST` acepta la cabecera opcional `Idempotency-Key` de 8 a 64 letras ASCII, dígitos, guiones o guiones bajos. Una clave inválida devuelve `400 invalid-idempotency-key`. Sin clave se mantiene el control de cruces habitual. Con clave se comprueba primero que el negocio y la agenda sigan publicados. Antes de consultar la disponibilidad se busca la solicitud previa de ese negocio.

- Repetir la clave con el mismo profesional, fecha, hora, nombre, teléfono, servicio, modalidad y notas normalizados devuelve `201` con el comprobante original. El comprobante refleja los datos y el estado al recibir la solicitud. Los cambios posteriores de horario, profesional, configuración o estado no lo modifican. Un reintento nunca reactiva una cita ni revela nombre del cliente, teléfono o notas.
- Reutilizar la clave con datos distintos devuelve `409 idempotency-key-mismatch`. Una clave diferente para una franja ya ocupada devuelve `409 appointment-overlap`.
- El documento de la cita guarda la clave, la huella y el comprobante en `publicBooking`. Un índice único parcial por `businessId` y `publicBooking.key` protege los reintentos entre instancias. Las citas sin clave quedan fuera de ese índice.

Cada reserva usa la configuración vigente dentro de `AgendamientoWrites`. La API fija duración, identificador, estado `pending` y origen `public-booking`. Las citas solo admiten `in_person` o `virtual`. Una modalidad no permitida, un inicio pasado o una cita fuera del horario válido devuelven `400`. Un cruce devuelve `409 appointment-overlap`. El cálculo de franjas es compartido con la operación y el índice de minutos reservados de MongoDB protege las escrituras concurrentes. Cancelar o marcar una inasistencia libera los minutos. Ninguna ruta pública devuelve el directorio interno, teléfonos, notas ni citas ajenas.

## Agendamiento · operación

Las rutas tienen prefijo `/agendamiento/businesses/:businessId/operation/:role` y aceptan `admin` u `operator`. Cada petición requiere una configuración completada en un negocio activo con el módulo asignado. El operador debe estar activo, tener al menos un profesional asignado y disponer de alguna vista operativa. El acceso por código publica esas vistas mediante `MemberAccessRegistry`. Cada consulta y escritura de un operador se limita a sus profesionales. Equipo es exclusivo del administrador.

| Método | Ruta relativa | Permiso del operador | Uso |
| --- | --- | --- | --- |
| `GET` | `/` | Acceso al módulo | Devuelve `{ name, email, businessName, timezone, now, views, professionals, defaults }`. `now` contiene la fecha y hora locales del negocio. `defaults` contiene `durationMinutes` y `modality`. |
| `GET` | `/home` | `home` | Inicio con indicadores y citas de la jornada. El administrador recibe además próximas citas de los siguientes días y estadísticas y actividad del equipo de los últimos siete días. |
| `GET` | `/appointments` | `agenda` o `calendar`, según `view` | Citas del intervalo `from` a `to`. Requiere `view=agenda` o `view=calendar` y admite `professionalId` opcional. |
| `GET` | `/analytics` | `analytics` | Totales, serie por día, estados, modalidades, ocupación y recurrencia. Requiere `from` y `to` y admite `professionalId` opcional. |
| `GET` | `/availability` | `availability` | Horario semanal de los profesionales visibles y revisión de la configuración (`{ revision, professionals }`). |
| `PATCH` | `/availability/:professionalId` | `availability` | Guarda el bloque y el horario semanal con `{ revision, slotMinutes, availability }`. Devuelve `{ revision, professional }`. |
| `GET` | `/team` | Exclusivo del administrador | Devuelve los operadores del negocio. |
| `GET` | `/slots` | `create` | Devuelve la disponibilidad de las franjas como `{ time, available }` para `professionalId`, `date` y `durationMinutes`. Para reprogramar, `appointmentId` excluye la cita vigente de ese profesional del cálculo. |
| `POST` | `/appointments` | `create` | Crea una cita `pending` con `requestId` y `professionalId` UUID v4, `clientName`, `clientPhone`, `service`, `date`, `time`, `durationMinutes`, `modality` y `notes` opcional. |
| `GET` | `/appointments/:id` | Acceso a la cita | Devuelve `{ appointment, allowedStatuses, canReschedule }`. |
| `PATCH` | `/appointments/:id/status` | Acceso a la cita | Aplica una transición válida con `{ revision, status }`. |
| `PATCH` | `/appointments/:id/reschedule` | `create` y acceso a la cita | Cambia la franja de una cita abierta con `{ revision, date, time, durationMinutes }`. |

Las consultas de rango aceptan hasta 63 fechas inclusivas en formato `YYYY-MM-DD`. Las horas `HH:mm` se interpretan en la zona del negocio. El inicio de la cita se alinea con el bloque del profesional y la duración debe caber en una franja de su horario. MongoDB usa un índice único parcial de minutos reservados en `agendamiento_appointments`. Un cruce devuelve `409 appointment-overlap` y una revisión incorrecta devuelve `409 stale-appointment`. Una cita `pending` puede pasar a `confirmed`, `cancelled` o `no_show`. Una cita `confirmed` puede pasar a `completed`, `cancelled` o `no_show`. Los estados `completed` y `no_show` se habilitan a partir de la hora de inicio. Las citas pendientes o confirmadas se pueden reprogramar. Cancelar o marcar ausente libera la franja.

El operador con permiso de crear puede abrir el detalle de sus propias citas de profesionales asignados. Agenda y calendario dan acceso al detalle de todas las citas de sus profesionales. Inicio permite abrir el detalle de las citas de la jornada. Analítica cuenta los clientes y su recurrencia a partir de citas completadas.

El administrador y los operadores con permiso de disponibilidad pueden editar el horario desde la operación. El módulo conserva su estado listo. Un cambio que dejaría una cita vigente fuera del horario devuelve `409 agenda-open-appointments`. Si cambió la revisión de la configuración, devuelve `409 agendamiento-concurrent-change`. El proceso de `necto-api` coordina los cambios de horario, permisos y citas por negocio. El índice único de MongoDB protege las franjas frente a cruces de reservas.

En desarrollo, Vite quita el prefijo `/api/agendamiento` antes de reenviar al backend. La app llama a `/api/agendamiento/agendamiento/businesses/:businessId/...` con el token de `business-access`. En una compilación web, `VITE_AGENDAMIENTO_API_URL` permite configurar la URL base del cliente.
