# Arquitectura: modular y "screaming"

Este documento define cómo se organiza el código del proyecto, tanto el backend
como el frontend. Reemplaza, para este proyecto, la organización por capas
técnicas que trae el scaffolding de WebIAI Elements.

## La idea en una frase

Las carpetas de primer nivel nombran capacidades como `super-admin-auth`, `turnos`
y `agendamiento`. Dentro de su carpeta, cada módulo es propietario de sus rutas,
reglas y datos. El backend reúne esas capacidades en **un solo servicio** con una
base de datos. La web reúne los módulos de negocio y las áreas de interfaz en una aplicación.

## Dónde estamos hoy

| Parte | Estado |
|-------|--------|
| Backend | `packages/services/necto-api` contiene la infraestructura en `platform/` y los módulos `auth`, `onboarding`, `businesses`, `business-access`, `business-setup`, `business-dashboard`, `whatsapp`, `turnos`, `pedidos`, `agendamiento` y `necto-internal` en `modules/`. |
| Frontend | `src/modules/` reúne el acceso y onboarding del SuperAdmin, workspace y negocios, acceso de negocio, configuración base, dashboard, Turnos, Pedidos (`orders-config`), Agendamiento, el panel interno, Legal y Ayuda. `businesses` se monta desde `workspace`. `src/app/modules.ts` registra las definiciones con rutas y `ModuleRoutes` las renderiza con `ModuleBoundary`. |

## Principios

1. **El nombre dice el dominio.** Las carpetas del primer nivel nombran
   capacidades del negocio como `agendamiento`, `auth` y `onboarding`.
2. **Un módulo es dueño de todo lo suyo.** Su código, sus datos, su configuración
   y sus pruebas viven dentro de su carpeta.
3. **Los módulos son independientes por defecto.** Lo normal es que un módulo no
   importe a otro; si necesitan hablar, usan un contrato explícito (HTTP o
   eventos). Si en un caso concreto hace falta importar de otro módulo, **se
   permite**, con dos condiciones:
   - Se importa a través de la puerta pública del módulo (`public.ts` en el backend,
     `index.ts` o `public.ts` en el frontend),
     nunca a archivos internos.
   - Se anota en el README del módulo como dependencia.

   La suite de arquitectura verifica los límites del backend. En el frontend se
   revisan en el PR.
4. **Lo compartido es mínimo y sin reglas de negocio.** Solo utilidades y piezas
   de interfaz genéricas.
5. **Un fallo se contiene en su módulo.** En el frontend, el `ErrorBoundary` aísla
   cada módulo. En el backend, un error en una petición de un módulo no afecta a las
   de otro; como todos comparten proceso, un fallo grave sí los tumba juntos (ver
   "Límites que conviene tener claros").
6. **Todo en inglés.** Nombres de módulos, carpetas, archivos, código, campos de
   la API, mensajes de error y comentarios. La documentación del repo está en
   español.

```mermaid
flowchart LR
  subgraph Front["Frontend: una app, módulos aislados"]
    SH["Shell: router, menú, layout"]
    SH --> F1[super-admin-auth]
    SH --> F2[onboarding]
    SH --> F3[agendamiento]
  end
  subgraph Back["Backend: un servicio NestJS, módulos independientes"]
    M1["módulo auth"]
    M2["módulo onboarding"]
    M3["módulo agendamiento"]
  end
  F1 -- HTTP --> M1
  F2 -- HTTP --> M2
  F3 -- HTTP --> M3
  Back --> D[("BD super_admin_auth")]
```

Las flechas HTTP conectan cada cliente web con su módulo de `necto-api`.

## Backend

### Un monolito modular

El backend es **una sola aplicación NestJS**: un proceso, un servidor HTTP con un puerto configurable, una conexión a
MongoDB, un `.env`, un secreto JWT y un solo arranque y despliegue. Operar una única aplicación es lo que mantiene bajo el
costo: nada de procesos, puertos, bases ni contraseñas por módulo.

Por dentro se organiza **por capacidad de negocio**. La independencia que se busca es de **responsabilidades y límites de
código**, no de procesos: un módulo es dueño de sus rutas, validaciones, casos de uso, reglas, datos y persistencia, y se
relaciona con los demás solo por contratos públicos.

```
packages/services/necto-api/           ← el backend (el nombre es el de la aplicación, no el de un módulo)
├── package.json  .env.example  README.md   ← el README trae el contrato HTTP de cada módulo
└── src/
    ├── main.ts                        ← arranque único
    ├── app.module.ts                  ← registra la plataforma y los módulos (una línea por módulo)
    ├── platform/                      ← infraestructura transversal, sin reglas de negocio
    │   ├── config/                    ← lee y valida el entorno
    │   ├── database/                  ← la única conexión a MongoDB
    │   ├── security/                  ← tokens, autenticación, autorización por rol, límite de peticiones
    │   ├── errors/                    ← errores de dominio -> respuestas HTTP (y errores por campo)
    │   ├── events/                    ← bus de eventos en memoria entre módulos
    │   ├── mail/                      ← transporte de correo (SMTP, o "no configurado")
    │   ├── time/  text/               ← reloj inyectable y normalización compartida
    │   └── observability/             ← GET /health
    └── modules/                       ← un módulo por capacidad de negocio
        ├── auth/
        │   ├── public.ts              ← puerta pública: lo único que otros pueden importar
        │   ├── auth.module.ts
        │   ├── api/                   ← controlador y DTOs
        │   ├── application/           ← casos de uso
        │   ├── domain/                ← entidades, reglas, errores y puertos (repositorios abstractos)
        │   └── infrastructure/        ← esquemas de Mongo y repositorios
        ├── onboarding/ ...            ← misma forma
        ├── businesses/ ...            ← negocios, jefe vigente y módulos habilitados
        ├── business-access/ ...       ← OTP, sesiones y permisos de administradores y operadores
        ├── business-setup/ ...        ← configuración inicial del negocio por su administrador (depende de businesses/public, business-access/public y turnos/public)
        ├── business-dashboard/ ...    ← entrada y dashboard general del administrador
        ├── whatsapp/ ...              ← Cloud API, webhook, colas, menú, permisos, plantillas y credenciales cifradas
        ├── turnos/ ...                ← configuración, atención, tablero, encuestas y eventos en vivo
        ├── pedidos/ ...               ← configuración y acceso del equipo de Pedidos
        ├── agendamiento/ ...          ← configuración, disponibilidad y operación de citas
        └── necto-internal/ ...        ← directorio de clientes y casos de soporte interno

infra/                                 ← infraestructura de desarrollo compartida
├── docker-compose.yml                 ← MongoDB y Mailpit
└── mongo-init/                        ← crea la base y el usuario del backend
```

Se crean solo los módulos y las capas que tienen una responsabilidad real: un módulo pequeño puede no necesitar `domain/`,
y no se dejan carpetas vacías. Un módulo puede tener varios servicios, casos de uso, controladores y repositorios; no se
hace un módulo por cada clase `Service`.

### Reglas del backend

- **Un solo backend.** Los módulos no tienen servidor, puerto, secreto JWT, credenciales ni despliegue propios.
- **Puerta pública por módulo.** `modules/<módulo>/public.ts` expone el módulo de Nest y los contratos compartidos que consumen la aplicación y otros módulos. Los repositorios, esquemas y controladores son internos.
- **Sin ciclos.** Si dos módulos se necesitan mutuamente, se revisan las responsabilidades o se coordina el flujo desde un
  tercero. La comunicación interna es en memoria (inyección de dependencias, casos de uso exportados); no hay HTTP entre
  módulos ni infraestructura distribuida.
- **Sentido de las capas** dentro de un módulo: `api` e `infrastructure` -> `application` -> `domain`. El dominio no
  conoce a nadie; la aplicación habla con repositorios abstractos y nunca con Mongoose; los errores de negocio son
  `DomainError` (sin HTTP) y `platform/errors` los traduce a respuestas.
- **Un dueño por dato y por regla.** Cada colección tiene un único módulo propietario (`super_admins` -> `auth`,
  `onboarding_profiles` -> `onboarding`). Compartir la base y la conexión no da permiso para leer o escribir colecciones de
  otro módulo: si hace falta un dato ajeno, se pide por su contrato público.
- **Código compartido, solo si es transversal.** `platform/` contiene infraestructura (configuración, base, seguridad,
  errores, salud) y primitivas estables, sin reglas de negocio. Las reglas viven en su módulo propietario. No hay carpetas
  globales de `controllers/`, `services/` o `repositories/` que mezclen capacidades.
- **Nombre de la aplicación y nombre de la base son independientes.** La base se llama `super_admin_auth` por historia;
  el código solo conoce `MONGODB_URI`. Renombrar la app no obliga a migrar datos.
- **Configuración y salud únicas.** Un `.env` validado al arrancar y un `GET /health`.

Estas reglas las comprueba `src/architecture.spec.ts` (parte de `npm run test:api`).

### Autenticación y autorización

La plataforma autentica el JWT. Los módulos aplican sus permisos sobre la identidad autenticada.

| Responsabilidad | Dónde | Detalle |
|-----------------|-------|---------|
| Identidad y sesión | `platform/security` | `AuthenticationGuard` verifica el token (HS256) y deja la identidad (`{ userId, role }`) en la petición. No decide sobre roles. |
| Autorización por rol | `platform/security` | `SuperAdminGuard` solo comprueba el rol `superadmin` de una identidad ya autenticada (`403` si es otro). Se usa con `@SuperAdminOnly()`. |
| Acceso del equipo de Necto | `modules/necto-internal` | Requiere una sesión de SuperAdmin y comprueba que el ID pertenezca a una cuenta existente incluida en `NECTO_STAFF_ACCOUNT_IDS`. |
| Sesión y permisos del negocio | `modules/business-access` | Comprueba la sesión OTP vigente y resuelve permisos por negocio, módulo y rol. Expone `@AdministersBusiness()`, `@RequiresBusinessModule()` y `@OperatesModule()`. Los módulos operativos aplican sus permisos por vista, fila o profesional. |
| Reglas de negocio | cada módulo | Qué rol recibe quien inicia sesión (`auth`), quién puede usar cada capacidad, unicidad del teléfono (`onboarding`)... |

El secreto JWT vive en `platform/security`. `auth` usa `TokenService.issue(...)` y las rutas del
SuperAdmin reciben la identidad con `@CurrentUser()`. Las rutas de negocio usan la sesión que
`business-access` resuelve al verificar el token y consultar el servidor.

## Frontend

### Un módulo = una carpeta autocontenida

Todo el código de negocio vive en `src/modules/`. El resto de `src/` es la base
común. Se conservan los nombres del scaffolding (`elements/`, `layouts/`,
`shell/`...) para no romper imports; funcionan como la capa compartida.

```
packages/apps/web/modules/app/src/
├── app/                           ← composición: router, providers, registro de módulos
├── shell/  layouts/  elements/    ← base común sin reglas de negocio (viene del scaffolding)
├── icons/  hooks/  utils/
└── modules/
    ├── super-admin-auth/
    │   ├── index.ts               ← API pública del módulo (lo único que se importa desde fuera)
    │   ├── pages/                 ← LoginPage, RegisterPage
    │   ├── components/
    │   ├── api/                   ← cliente HTTP de SUS rutas del backend
    │   ├── hooks/
    │   └── stores/
    └── agendamiento/              ← configuración y operación, con public.ts
```

### Reglas del frontend

- **Los módulos se comunican por sus exportaciones públicas.** Usa el `index.ts` o `public.ts` del módulo y anota la dependencia en su README.
- **La app compone las rutas.** `app/modules.ts` registra las definiciones `AppModule`. Los menús, permisos de navegación y layouts propios viven en cada módulo o en el shell compartido.
- **Cliente propio por módulo.** Cada módulo habla con el backend con su propia
  URL base (`VITE_<MODULE>_API_URL`, por ejemplo `VITE_SUPER_ADMIN_AUTH_API_URL` y
  `VITE_ONBOARDING_API_URL`; hoy apuntan al mismo backend), con timeout y estados de
  error explícitos.
- **Rutas aisladas.** Cada módulo se carga con `lazy` y cada ruta va envuelta en
  un `ErrorBoundary`. Si un módulo lanza un error al renderizar o su código no
  carga, solo se ve el aviso de error de ese módulo; el menú y los demás módulos
  siguen operativos.

```tsx
// modules/agendamiento/public.ts (fragmento)
export const agendamientoModule: AppModule = {
  id: "agendamiento",
  routes: [
    { path: "/business/agendamiento/:businessId/:step?", component: lazy(() => import("./AgendamientoSetupPage")) },
  ],
};
```

## Qué pasa cuando algo falla

| Si falla... | Qué ocurre |
|-------------|------------|
| Un error en una petición de un módulo del backend | Se responde con error solo esa petición. Las de otros módulos siguen. |
| Un fallo grave del proceso del backend (se cae o se cuelga) | Se caen **todos** los módulos del backend a la vez. El frontend sigue cargando y cada módulo muestra su estado de error. |
| La base de datos | Afecta a todo el backend. |
| Un módulo del frontend (error al renderizar) | El `ErrorBoundary` lo contiene. Se muestra un aviso en esa zona y el resto de la app funciona. |
| El backend, visto desde el frontend | Cada módulo muestra su estado de error o de "no disponible"; la app no se rompe. |

### Límites que conviene tener claros

- **Un solo proceso significa un solo punto de falla en el backend.** Es una decisión
  consciente a cambio de operar un único servicio. La separación por carpetas protege
  el código (cada módulo se entiende, prueba y cambia por separado), no el tiempo de
  actividad. Si más adelante un módulo necesita aislarse, su carpeta ya está lista para
  sacarla a un servicio propio.
- **Una sola instancia de MongoDB** sirve al backend en desarrollo. Si ese contenedor
  cae, cae todo. En producción, el aislamiento completo exige instancias o clústeres
  separados.
- **El frontend es una sola aplicación y un solo build.** El `ErrorBoundary` y la
  carga diferida protegen contra errores en ejecución, pero un error de
  compilación en un módulo detiene el build de toda la app. Separar el frontend
  en aplicaciones desplegables por módulo (micro-frontends) es posible más
  adelante, y esta estructura ya lo permite, pero hoy no se justifica.
- **Los imports entre módulos crean dependencias.** Usa las puertas públicas y conserva la dirección de dependencias para evitar ciclos.
- **Un punto de entrada común** (gateway o balanceador) pasa a ser un punto
  único de fallo si no se replica. Hoy no existe: el frontend llama al backend
  directamente.

## Cómo agregar un módulo

**Backend**

1. Crear `src/modules/<módulo>/` con `<módulo>.module.ts` y `public.ts` (que exporte el módulo), y solo las capas que tengan
   una responsabilidad real (`api`, `application`, `domain`, `infrastructure`).
2. Registrarlo en `app.module.ts` importándolo desde `./modules/<módulo>/public`.
3. Rutas bajo un prefijo propio (`/<módulo>/...`) y colecciones propias en la misma base.
4. Para rutas del SuperAdmin, usar `@SuperAdminOnly()` y `@CurrentUser()`. Para rutas de negocio, usa los contratos de `business-access/public` y verifica el alcance que exija la operación.
5. Si necesita algo de otro módulo, importar **solo su `public.ts`**. Lo transversal sin reglas de negocio va a `platform/`.
6. Documentar su contrato HTTP en el README del backend y correr `npm run test:api`.

**Frontend**

1. Crear `src/modules/<módulo>/` y definir su puerta pública.
2. Exportar la definición `AppModule` y declarar sus rutas con carga diferida.
3. Registrarlo en `src/app/modules.ts`. Si consume la API, actualizar `vite.config.ts` y el `.env.example` web.
4. Documentar rutas, dependencias y permisos en el README del módulo.

## Decisiones tomadas

- **Idioma:** todo el código y los nombres, en inglés.
- **Jefe dentro del documento del negocio.** Una única escritura atómica asegura que haya exactamente un jefe vigente.
  El historial de jefes queda en el mismo documento.
- **Estado del correo sin "entregado":** un proveedor que acepta un mensaje no prueba que llegó; solo se registran
  `sending`, `accepted` y `failed`.

## Contratos entre módulos

- [`whatsapp/public.ts`](../packages/services/necto-api/src/modules/whatsapp/public.ts) expone `WhatsAppChannel`, `WhatsAppConsent`, `WhatsAppNoticeHistory`, `WhatsAppNoticeSources` y los eventos de entrada y entrega. El canal consulta `BusinessModuleAccess`, valida el webhook de Meta, procesa las colas de MongoDB y llama a Cloud API. Recupera el destino por el mensaje citado dentro del mismo negocio, cuenta, línea y contacto. Guarda la asignación antes de publicar el evento. La simulación de `business-setup` sigue separada.
- El canal aplica las [reglas de mensajería](../packages/services/necto-api/README.md#reglas-de-mensajería-de-whatsapp). Calcula la ventana de servicio desde el último mensaje válido del cliente y separa los permisos por negocio, contacto y finalidad. `whatsapp_permissions` guarda el estado actual y `whatsapp_permission_events` el historial de decisiones. Una baja total abarca todas las líneas de ese negocio para el contacto.
- Turnos registra la aceptación del cliente mediante `WhatsAppConsent.record` en la misma transacción de MongoDB que el turno. La decisión por turno limita el uso del teléfono aunque exista un permiso anterior del contacto. Turnos registra el validador de creación y llamado en `WhatsAppNoticeSources` y consulta la modalidad y el estado de cada aviso en `WhatsAppNoticeHistory`. Antes de reintentar, Turnos comprueba el hito original y el canal verifica la autorización y los recibos pendientes. Solo quien mantiene la reserva del envío en MongoDB puede proceder. Falta conectar el formulario y el validador de Pedidos.
- El canal vincula cada solicitud explícita de turno a un único turno del mismo negocio, línea y teléfono. Para responder por servicio exige esa vinculación y una ventana abierta de 24 horas. En los demás casos exige una plantilla de utilidad aprobada. Al despachar revalida el permiso y la modalidad elegida al encolar. Si venció la ventana, detiene la respuesta de servicio. El [ejemplo de Turnos](turnos-whatsapp.md#3-preparar-plantillas-y-avisos-de-turnos) explica dónde generar el enlace privado.
- El [menú de bienvenida](../packages/services/necto-api/README.md#menú-de-bienvenida-de-whatsapp) pertenece a `whatsapp`. Solo el administrador vigente puede gestionar el menú, probar la respuesta real y resolver los pendientes. La [misma función de dominio](../packages/services/necto-api/src/modules/whatsapp/domain/welcome-menu.ts) decide el siguiente paso en la vista previa y en el canal real. La vista previa procesa el historial enviado sin escribir en las colas.
- El piloto guarda la activación por línea en `whatsapp_connections` y el estado de cada remitente en `whatsapp_conversations`. Una transacción de MongoDB reúne la entrada de `whatsapp_inbox`, el nuevo estado y la respuesta opcional de `whatsapp_outbox`. Requiere un conjunto de réplicas, como el [entorno local](ai-context.md#8-levantar-y-verificar-todo-runbook). La clave de conversación incluye negocio, cuenta de WhatsApp, línea, tipo e identificador del contacto. El contexto caduca tras 24 horas de inactividad. La baja queda sin caducidad. Una solicitud de asesor agrupa las entradas pendientes hasta su resolución y solo la asignación publica mensajes para el módulo elegido.

- `business-access` consulta `businesses/public` para validar negocio, jefe y módulos habilitados. `businesses` publica `BossAssigned` por el bus de eventos para avisar cambios de jefe.
- Turnos, Pedidos y Agendamiento registran sus fuentes en `MemberAccessRegistry`. `business-access` resuelve las asignaciones actuales por correo y solo concede acceso si el negocio está activo y el módulo habilitado.
- `business-setup` usa `AdministeredBusinessProfiles` para leer y actualizar el documento del negocio y `TurnosBaseSetup` para el perfil de atención de Turnos. Pedidos y Agendamiento consultan el horario efectivo con `BusinessScheduleReader` y publican su estado en `ModuleSetupStatusRegistry`.
- `business-dashboard` combina `BusinessSetupOverview` con los indicadores publicados por Turnos. Identifica Agendamiento como módulo operativo y usa el estado devuelto por la configuración base.
- `necto-internal` reúne las proyecciones de cuentas, onboarding, negocios y configuración de módulos mediante sus contratos públicos. Gestiona la persistencia y el historial de sus propios casos de soporte.
- `DomainError` admite `kind: 'invalid'` (`400`) con `fields` por ruta para validaciones de dominio como `schedule.mon.ranges.0.end`.

Las pruebas de arquitectura corren con `npm run test:api`. Las pruebas de integración con MongoDB se habilitan mediante `NECTO_TEST_MONGODB_URI`. El [runbook](ai-context.md#8-levantar-y-verificar-todo-runbook) describe cómo ejecutarlas.
