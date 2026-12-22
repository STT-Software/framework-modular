# Módulo business-access (frontend)

El selector ofrece **Ir a mis negocios** cuando `super-admin-auth` informa de una sesión del dueño en la pestaña. El enlace abre el directorio del workspace; los permisos de la sesión del negocio siguen limitados a los accesos devueltos por la API.

El acceso de los **administradores de negocio** y de los **operadores** de Turnos, Pedidos y Agendamiento usa el correo de la persona y un código
de un solo uso. El servidor devuelve los accesos autorizados (`accesses`), con una entrada por rol de administrador del negocio o por módulo de
operador. El diseño toma como referencia `necto-login-admin`, en `referencias html/`. [Contrato de `necto-api`](../../../../../../../services/necto-api/README.md#módulo-business-access)

El workspace puede iniciar una sesión desde el botón **Abrir negocio**. El cliente envía el token del SuperAdmin y solo el identificador del negocio a `POST /business-access/session/from-owner` a través del proxy estándar `/api/business-access`. El token de administrador queda en memoria y su cookie de sesión caduca al cerrar el navegador. La sesión del SuperAdmin se conserva. El atajo se limita al rol de administrador de ese negocio, incluso tras renovar la cookie.

## Ruta

| Ruta | Pantalla |
|------|----------|
| `/business/access` | Acceso de administradores y operadores. `PUBLIC_APP_URL` define la dirección pública del enlace del correo. |

La ruta es pública. La pestaña «Dueño» lleva a `/super/login` y «¿Qué rol elijo?» vuelve al selector público en `/acceso`.

## Las cinco pantallas

El estado vive en un store (`stores/adminAccess.store.ts`); la dirección no cambia entre pantallas.

1. **Correo** (`EmailStep`): el correo asignado al negocio, como jefe o como operador. Si el correo **no tiene ningún acceso**, la pantalla **no avanza** al
   código y dice: "Este correo todavía no está asignado a ningún negocio. Primero el superadministrador debe invitarte, o un administrador debe agregarte como operador."
   (el servidor responde `404 email-not-assigned`; esto revela si un correo está asignado, ver el README del servicio).
2. **Código** (`CodeStep`): seis dígitos. Por defecto vence en 10 minutos, admite 5 intentos y se puede reenviar pasado un minuto. El servidor agrupa los fallos de código erróneo, vencido, usado y bloqueado en una respuesta, así que la página lleva su propia cuenta de intentos
   y su propio reloj del código que pidió; el servidor sigue siendo quien decide. Incluye **"Recordar este dispositivo"**, desactivado
   por defecto (hasta 30 días).
3. **Regreso** (`ReturnStep`): si este navegador ya tiene una sesión vigente, ofrece continuar **sin otro código**
   ("Continuar con mi sesión"). "Usar otra cuenta" y "Olvidar este dispositivo" terminan esa sesión en el servidor.
4. **Negocios** (`BusinessPicker`) agrupa por negocio los accesos de administrador y de operador por módulo. En el primer ingreso, un acceso único
   pasa directo a la transición. Al regresar desde un módulo con la sesión activa, el selector consulta de nuevo los accesos autorizados.
5. **Listo** (`ReadyStep`) muestra la transición de entrada y redirige automáticamente al destino del acceso elegido.

| Acceso | Destino |
|--------|---------|
| Administrador | `/business/app/:businessId`, que envía a `/business/setup/:businessId` si hay configuración pendiente. |
| Operador de Turnos | `/business/app/:businessId/turnos/:section`, según la primera vista autorizada por el servidor. |
| Operador de Pedidos | `/business/app/:businessId/pedidos/dashboard`. |
| Operador de Agendamiento | `/business/operator/:businessId/agendamiento/:section`, según la primera vista autorizada por el servidor. |

## Sesión y seguridad

- El servidor establece una **cookie de sesión `HttpOnly`**, inaccesible para JavaScript. El `accessToken` vive en memoria y dura 10 minutos por defecto.
- Al recargar la página, el store pregunta al servidor (`GET /session`) si la cookie sigue valiendo: si sí, "Regreso"; si no, "Correo".
- Si el token vence mientras la persona está en la pantalla, la siguiente llamada lo renueva una vez desde la cookie; si la sesión terminó,
  vuelve al correo con un aviso ("Tu sesión terminó…").
- Cerrar sesión (y olvidar el dispositivo) llama a `DELETE /session`: si el servidor no responde, la página **no finge** haber cerrado
  sesión, muestra el error.
- La sesión del administrador es **distinta** de la del superadmin; no comparten token ni almacén.

## Espera al renovar la sesión

Si `POST /business-access/session/refresh` devuelve 429 al abrir Resumen, Turnos, Agendamiento o Pedidos, la pantalla muestra **Espera para renovar tu sesión**. Con un `Retry-After` válido, el botón indica los segundos restantes. La pestaña guarda la hora del próximo intento en `sessionStorage` para respetar el plazo al recargar. Al terminar la espera, **Reintentar** vuelve a solicitar la sesión en la misma ruta.

Cuando el servidor omite el plazo, la pantalla indica que se espere un momento. Si falla la conexión, aparece un aviso de red y se puede reintentar al recuperarla.

## Comportamientos a tener en cuenta

- El texto del paso del código dice "Pedimos el envío…", nunca que el correo llegó: solo sabemos que se pidió el envío (el proveedor puede
  aceptarlo o fallar, y eso no llega a esta pantalla).
- El superadmin puede entregar un **código temporal** (ficha del negocio → Equipo): el jefe entra por esta misma pantalla y lo escribe como
  cualquier código; mientras espera, pedir otro código no lo reemplaza.
- Los textos de error del servidor van en inglés; la página muestra los suyos en español.
- La referencia navega con `#hash` por pantalla; aquí no (el botón "atrás" del navegador sale de la página).
- Las rutas del cliente empiezan por `/business-access/...` porque el proxy de Vite (`/api/business-access`) quita su propio prefijo.

## Estructura

```
business-access/
├── index.ts                         Puerta pública: la ruta
├── api/businessAccessApi.ts         /api/business-access (VITE_BUSINESS_ACCESS_API_URL en otros entornos), con credenciales
├── stores/adminAccess.store.ts      Estado del flujo (MobX)
├── pages/BusinessAccessPage.tsx     Marco de dos columnas
├── components/                      EmailStep, CodeStep, ReturnStep, BusinessPicker, ReadyStep, BrandPanel (+ BrandScenes: una escena por vista), HelpDialog
├── hooks/                           useFocusHeading (useTick vive en `src/hooks/`, compartido)
└── styles/business-access.css       Prefijo `na-`, claro y oscuro (de la referencia)
```

## Dependencias

- `access-entry` publica la ruta que usa el enlace «¿Qué rol elijo?» del componente compartido de acceso.
- `businesses` aporta `categoryLabel` al selector y `legal` aporta `LegalCenterLink` al pie.
- **Elements:** `Input` y `Label` (el correo). El campo del código, el selector de negocios y las casillas son propios, como en la referencia.
- `business-setup`, `business-dashboard`, `turnos`, `orders-config` y `agendamiento` usan la sesión y los errores tipados a través de `index.ts` o `public.ts`.
- **Base común:** `brand/NectoLogo`, `brand/InteractiveDotGrid`, `brand/DecorativeCircles`, `ThemeIconButton`, `PageMeta`. **Fuente:** DM Sans, cargada una sola vez en `src/app/index.tsx`.
