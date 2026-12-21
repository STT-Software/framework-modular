# Módulo super-admin-auth (frontend)

Pantallas de **login**, **recuperación de contraseña** y **registro** del SuperAdmin. Consume el módulo `auth` del backend
[`necto-api`](../../../../../../../services/necto-api/README.md).

El diseño sale de la referencia visual `necto-superlogin` (dos columnas, panel de
marca con matriz de puntos blancos iluminables al pasar el cursor, brillo y aros decorativos, tema claro/oscuro; y cinco ilustraciones estáticas rotativas en el registro). Esa referencia
vive solo en la máquina de quien la tiene (`referencias html/`, ignorada por git).

## Rutas

| Ruta | Pantalla |
|------|----------|
| `/super` | Redirige a `/super/login`. |
| `/super/login` | Inicio de sesión con **usuario o correo** y contraseña. Enlaza al registro en `/super/register`, al acceso con código en `/business/access`, a la recuperación en `/super/forgot-password` y al selector de roles en `/acceso`. |
| `/super/forgot-password` | Recuperación de la contraseña del dueño con un código enviado al correo. |
| `/super/register` | Registro con usuario, contraseña (y su confirmación), correo, documento de identidad (tipo + número) y aceptación de términos; después, **paso del código** de 6 dígitos enviado al correo (ver "Registro con código"). Enlaza a `/super/login` y a `/business/access` ("¿Administras un negocio? Entra a tu negocio ↗"). |

Tras iniciar sesión se guarda la sesión y se navega a `/welcome` (módulo [`onboarding`](../onboarding/README.md)), que al terminar lleva a `/workspace`. Tras verificar el código del
registro la cuenta queda creada, se guarda la sesión igual que en el login y también se navega a `/welcome`.

## Recuperación de contraseña

1. En `/super/login`, «¿Olvidaste tu contraseña?» abre `ForgotPasswordPage` dentro de `SuperAdminAuthLayout`. La página envía el correo a `POST /auth/super/password-reset/request`. El mensaje tras el `202` es el mismo aunque la cuenta no exista.
2. Ingresa o pega los seis dígitos del correo. Se eliminan espacios y se conservan los ceros iniciales. El botón de reenvío sigue la espera comunicada por el servidor. Por defecto el código dura diez minutos y se puede solicitar otro tras un minuto. Hay un máximo de cinco envíos por hora y cinco intentos por código.
3. La nueva contraseña debe cumplir `validateNewPassword` y coincidir con su confirmación. `POST /auth/super/password-reset/confirm` recibe solo `email`, `code` y `newPassword`. Un código vencido, bloqueado o incorrecto recibe el mismo aviso. Ante un `429`, se muestra la espera de `Retry-After` o un minuto si falta el encabezado.
4. Con la respuesta `200 { updated: true }` se muestra «Tu contraseña se actualizó correctamente» y un enlace a `/super/login`. El cambio no inicia sesión automáticamente.

### Cuando falta la confirmación

Si la conexión falla al **solicitar** el código, el dueño puede volver a solicitarlo. Si falla al **confirmar** el cambio, se agota el tiempo de espera, llega un error 5xx o falta la confirmación en la respuesta, la contraseña pudo haberse actualizado. La pantalla reemplaza el formulario por un aviso y enfoca «Probar inicio de sesión». El dueño debe probar la nueva contraseña antes de pedir otro código.

«Solicitar otro código» vuelve al primer paso con el correo ingresado. El botón de envío indica la espera restante para ese correo. El código y ambas contraseñas solo viven en memoria y se borran al completar el cambio, al quedar el resultado incierto o al cambiar de correo. La pantalla no reenvía la confirmación anterior. Los rechazos confirmados por código inválido, validación o límite de intentos conservan sus avisos en el formulario.

## Registro con código

1. El formulario válido llama a `register` (`202 { registrationId, email, expiresAt, resendAvailableAt }`): el
   servidor guarda un registro pendiente y envía el código. La cuenta aún no existe.
2. `RegisterPage` pasa a `RegisterCodeStep` (basado en `CodeStep` de business-access): 6 casillas sobre un único
   input (escritura, pegado y autocompletado `one-time-code`), foco al entrar, cuenta atrás de vencimiento y de
   reenvío con `useTick` (`src/hooks/useTick.ts`, se pausa con la pestaña oculta).
3. `verifyRegistration` crea la cuenta y devuelve `{ accessToken, superAdmin }` → `superAdminSessionStore.signIn` → `/welcome`.

- Los datos del formulario (contraseña incluida) viven **solo en el estado de `RegisterPage`**, nunca en storage.
  "Cambiar correo" vuelve al formulario con todo intacto.
- Errores (por `code` estable del backend): `invalid-code` (aviso, se puede reintentar), `too-many-attempts`
  (se bloquea y pide un código nuevo con `resendRegistrationCode`), `code-expired` (el pendiente ya no existe:
  "Reenviar código" vuelve a llamar a `register` con los mismos datos), `resend-too-soon`, `too-many-codes` (5 códigos por correo cada 30 min, contando registros y reenvíos), `429` genérico, red.
  Un `409` en `verify` vuelve al formulario y marca el campo en conflicto.
- Pantalla enfocada: en el paso del código `SuperAdminAuthLayout` quita el panel de marca y queda una sola columna
  (la página avisa con `useOutletContext<AuthLayoutContext>().setCodeStep`). La ilustración del código
  (`src/brand/CodeVerificationArt.tsx`, la misma del slide "codigo" de business-access) va centrada sobre el título,
  animada con CSS (`sa-cv-*` en `auth-layout.css`): entra el sobre, sube la carta, entran las fichas y se estampa el
  sello; se mece unos ciclos y queda quieta. Con el código correcto (`state="sealed"`) la carta entra al sobre, la
  solapa se cierra y se estampa el sello (~1.2 s) antes de ir a `/welcome`. Sin animación con movimiento reducido.

## Estructura

```
super-admin-auth/
├── index.ts                    Puerta pública: definición del módulo y sesión
├── SuperAdminAuthLayout.tsx    Layout compartido (formulario + panel de marca)
├── pages/                      LoginPage, RegisterPage, ForgotPasswordPage
├── components/                 NectoLogo, AuthFields, TermsCheckbox, SubmitButton, RegisterCodeStep, AuthThemeToggle, AuthCrossLinks, FormHeading, DecorativeCircles, RotatingBrandMessages, RegisterScenes
├── api/superAdminAuthApi.ts    Cliente HTTP del servicio (timeout y errores tipados)
├── stores/                     Sesión del superadmin (MobX + sessionStorage)
├── documentTypes.ts            Tipos de documento (CC, CE, PA, NIT)
├── validation.ts               Reglas de los formularios (espejo de las del backend)
└── styles/auth-layout.css      Estilos y animaciones del layout
```

## Lo que ofrece a otros módulos

Desde `@/modules/super-admin-auth`:

- `superAdminAuthModule`: sus rutas (las registra `src/app/modules.ts`).
- `superAdminSessionStore`: `isAuthenticated`, `accessToken`, `superAdmin` y `signOut()`.
- `SuperAdminLoginForm`: formulario compartido de usuario o correo y contraseña. El panel interno lo usa para iniciar sesión en la misma vista. [Panel interno](../necto-internal/README.md)
- `loadProfilePreferences`, `saveProfilePreferences` y `useProfilePreferences` leen, guardan y observan el idioma y la zona horaria de una cuenta en este navegador. Las preferencias conservan la clave `ws_profile_prefs_<id>` de los perfiles existentes.

## Quién lo usa

`src/app/RequireSuperAdmin.tsx` usa `superAdminSessionStore` para proteger el onboarding y el workspace. Si falta la sesión al abrir una ruta protegida, se muestra el login de superadministración. El selector público en `/acceso` enlaza a ese login desde «Soy dueño». El acceso de negocios usa su propia sesión. [Acceso de administradores y operadores](../business-access/README.md)

## Dependencias

- `access-entry` publica la ruta que usa el enlace «¿Qué rol elijo?» del componente compartido de acceso.
- **Backend:** módulo `auth` de `necto-api` (endpoints `/auth/super/register`, `/auth/super/register/verify`, `/auth/super/register/resend`, `/auth/super/password-reset/request`, `/auth/super/password-reset/confirm`, `/auth/super/login`, `/auth/super/me`).
- **Elements:** `Button`, `Input`, `Label`, `Alert`, `Select` y `Checkbox`. El acabado Necto (altura, foco
  índigo, flecha animada) se aplica con `className` desde este módulo; los
  componentes de `src/elements/` no se modificaron.
- **Base común:** `uiStore` (tema), `brand/InteractiveDotGrid`, `brand/DecorativeCircles`, `brand/NectoLogo`, `PageMeta`, `cn`, colores `necto-*` de `css/theme.css`.
- **Fuente:** DM Sans (`@fontsource/dm-sans`, subset latin), cargada una sola vez en `src/app/index.tsx`.
- `legal` proporciona `LegalSwitch` y `TermsAcceptanceModal` para el registro.

## Configuración

| Variable | Descripción |
|----------|-------------|
| `VITE_SUPER_ADMIN_AUTH_API_URL` | URL base de las rutas de auth. Por defecto `/api/super-admin-auth`, que el dev server de Vite reenvía al backend. |
| `API_URL` | Solo dev server: dónde corre el backend `necto-api`. Por defecto `http://localhost:8080` (`SUPER_ADMIN_AUTH_URL`, el nombre anterior, se sigue aceptando). |

## Registro: campos especiales

- **Confirmar contraseña:** solo se valida en el navegador (debe coincidir); no se envía al servicio.
- **Documento de identidad:** un selector con el tipo (por defecto cédula de ciudadanía) y el campo del número. Los dos se envían al servicio.
- **Términos y condiciones.** El interruptor y el texto abren el diálogo de lectura. Aceptar allí marca el interruptor y el formulario envía `acceptTerms`. El pie da acceso a las políticas y al PDF conjunto. [Centro legal](../legal/README.md)

## Comportamiento a tener en cuenta

- Los formularios validan en el navegador con mensajes en español y el servidor
  vuelve a validar. Los errores del servicio se traducen a un aviso entendible
  (credenciales incorrectas, cuenta duplicada por campo, demasiados intentos, sin conexión).
- La sesión se guarda en `sessionStorage`: sobrevive a recargar la pestaña y se borra
  al cerrarla (una pestaña nueva siempre empieza en el login). Si el token ya venció al
  cargar, se descarta.
- **Cerrar sesión:** el botón del encabezado (`src/app/SignOutButton.tsx`) llama a
  `superAdminSessionStore.signOut()`, que borra la sesión del navegador; la puerta
  `RequireSuperAdmin` lleva sola al login. El servicio no tiene endpoint de logout: el JWT
  no tiene estado y sigue siendo válido hasta que venza (1 h por defecto).
- Respeta `prefers-reduced-motion`: sin animaciones para quien lo pide.
- Si el módulo falla al cargar o al renderizar, `ModuleBoundary` lo contiene: se ve un
  aviso con "Reintentar" y el resto de la app sigue funcionando.
