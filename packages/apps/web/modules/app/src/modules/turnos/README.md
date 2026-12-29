# Módulo turnos (frontend)
La **configuración de Turnos** de un negocio, hecha por su **administrador**, y la **vista de su operador**. El diseño sale de la referencia
`necto-configuracion-turnos` (carpeta `referencias html/`, ignorada por git), **sin** sus controles de demostración (el código `123456`, los
datos de ejemplo, la «maqueta local»). Qué puede hacer cada persona, qué valores son válidos y cómo se heredan las reglas lo decide el servidor
(`necto-api`, módulo `turnos`; contrato completo en su README). La **operación** (turnos en marcha, tablero, encuestas, equipo y pantalla de sala) está en la sección «Operación» al final.
## Encuesta pública

Al completar un turno con correo y encuestas por correo habilitadas, el cliente recibe un enlace de un solo uso a
`/turnos/survey/:token`. La página se carga bajo demanda. El enlace es privado y basta para responder, sin iniciar sesión.
El cliente `api/publicSurveyApi.ts` usa `VITE_TURNOS_API_URL` o el proxy `/api/turnos` de Vite, sin cookies ni encabezado de autorización.

- `GET /turnos/surveys/:token` devuelve el negocio, la fila, la pregunta y la vigencia. Con `closed` igual a `answered` o `expired` se explica el cierre y se oculta el formulario.
- `POST /turnos/surveys/:token` recibe una calificación entera de 1 a 5 y un comentario opcional de hasta 400 caracteres solo si `allowComment` está activo. Al confirmar, la página muestra la calificación y el agradecimiento. El panel de Encuestas se actualiza por SSE con `survey.answered`.
- Si se pierde la confirmación o el servicio devuelve un error 5xx, la página consulta el estado del enlace. Si sigue sin conexión, conserva la selección y el comentario en memoria y avisa que la respuesta pudo haberse guardado. Al recuperar la conexión, verifica el estado sin enviar la respuesta. Si el cliente pulsa «Enviar respuesta» mientras el resultado sigue incierto, la página verifica primero y solo envía si el servidor confirma que el enlace sigue abierto.
- Un `409 survey-closed` incluye el motivo en `fields.reason[0]`. Con `answered`, la página muestra «Esta encuesta ya recibió una respuesta» sin revelar la calificación ni el comentario. Con `expired`, muestra «Este enlace venció». Si un servidor anterior omite el motivo, la página consulta el enlace y solo muestra «Encuesta cerrada» si no logra distinguir la causa.
- Un `404` indica un enlace inválido. Los errores de validación y de límite de intentos conservan los datos para corregirlos o reintentar.

## Rutas del negocio
| Ruta | Pantalla |
|------|----------|
| `/business/turnos` | Entrada: si la persona administra un solo negocio con Turnos lo abre; si no, la manda a `/business/access`. |
| `/business/turnos/:businessId` | «Configurar» consulta el progreso del negocio y reemplaza la URL por la del paso guardado. Si aún no hay progreso, empieza en Perfil de atención. |
| `/business/turnos/:businessId/profile` | Paso 1, **perfil de atención**: parte del que se eligió en la configuración base (o el que sugiere la categoría). |
| `/business/turnos/:businessId/queues` | Paso 2, **filas**: crear, editar, eliminar (con reasignación de operadores). |
| `/business/turnos/:businessId/rules` | Paso 3, **reglas generales**: prefijo, reinicio diario, urgencia, ocupada y llena, con vista previa del turno. |
| `/business/turnos/:businessId/operators` | Paso 4, **operadores**: nombre, correo, teléfono opcional y una o varias filas. Es opcional. |
| `/business/turnos/:businessId/review` | Paso 5, **revisión** y «Guardar configuración». |
| `/business/turnos/:businessId/operator` | Vista resumida del operador y sus filas. El acceso por código abre directamente la operación. |
Son rutas **sin** la puerta del superadmin: la sesión es la de `business-access` (la misma de administradores y operadores). Sin sesión vigente,
la página lleva a `/business/access`. Desde el directorio del negocio (`/business/setup/:businessId`) el administrador puede configurar Turnos o abrir su operación si está lista.
## Cómo guarda y recupera
- **Filas, operadores y perfil se guardan en el servidor al confirmar su diálogo** (cada escritura devuelve la configuración completa y la pantalla se
  repinta con lo que el servidor guardó). **Las reglas** se guardan al avanzar de paso. Cerrar sesión no pierde nada: al volver, `GET` devuelve todo y la
  persona sigue donde quedó (el paso se recuerda con `PUT /progress`). No se guarda nada en `localStorage` ni `sessionStorage`.
- La **primera vez** que se abre la configuración el servidor genera una sola vez las filas sugeridas del perfil. Cambiar de perfil **nunca borra ni duplica**
  lo que hizo la persona: si las filas siguen siendo las sugeridas sin tocar, se reemplazan; si no, se le pregunta («Solo cambiar perfil» / «Añadir sugerencias»).
- **Herencia de reglas:** cada fila deja vacío lo que no personaliza y usa el valor general, campo por campo; la pantalla muestra «General: …» como pista
  y el servidor devuelve lo que la fila usa de verdad (`effective`). El límite de «llena» debe superar al de «ocupada» con los valores propios **y** los heredados.
- **Eliminar una fila:** quien se quedaría sin ninguna elige a qué fila pasa; fila y operadores cambian en una sola escritura del servidor.
- **Guardar configuración** exige al menos una fila y reglas válidas; los operadores son opcionales. Cualquier cambio posterior la deja otra vez por guardar.
## El operador
- Entra por `/business/access` con su correo y un **código real** que le llega por correo (vencimiento, un solo uso, límites de intentos). El diálogo «Ver acceso»
  del administrador **no muestra ningún código**: da el enlace de acceso para compartir.
- Su sesión es la misma que la de un administrador, pero **no concede ningún permiso administrativo**: el servidor responde `404` a cualquier ruta de
  configuración (también si teclea la dirección) y a cualquier otro negocio. Si se le retira la asignación, se deshabilita Turnos o se pausa el negocio, su
  siguiente petición se rechaza y la pantalla lo dice («Necesitas una asignación vigente»).
## Dependencias entre módulos (anotadas como pide `arquitectura.md`)
- `business-access` (por su `index.ts`): la sesión (`adminAccessStore.ensureSession`, `withToken`, `businesses`, `leave`), `AccessError` y los tipos.
- `businesses` (por su `index.ts`): `categoryLabel` para mostrar la categoría del negocio.
- `business-dashboard` aporta el marco de operación `BusinessAppShell` y el indicador de preparación `useDashboardReady`.
- `workspace` aporta el menú y el widget de soporte de la configuración.
- La tarjeta de Turnos en `business-setup` enlaza al asistente. `business-access` envía al operador a su primera pantalla autorizada en `/business/app/:businessId/turnos/:section`.
## Notas
- Los textos de error del servidor van en inglés; `messages.ts` los traduce, y `validation.ts` repite las reglas para avisar al escribir (el servidor decide).
- El cliente llama a `/api/turnos` (proxy de Vite que quita el prefijo; `VITE_TURNOS_API_URL` en otros entornos).
- Las animaciones de la referencia (`nt-enter`, `nt-ticket`, `nt-check`) se reproducen al entrar a cada paso y se apagan con `prefers-reduced-motion`.
## Estructura
```
turnos/
├── index.ts                         Puerta pública: la ruta
├── api/turnosApi.ts                 /api/turnos, con errores por campo y código estable
├── stores/turnos.store.ts           Configuración del administrador (MobX): estado, borrador de reglas, pasos
├── stores/operator.store.ts         Vista del operador
├── validation.ts  messages.ts       Reglas espejo del servidor y traducción de sus mensajes
├── types.ts
├── pages/TurnosPage.tsx             Marco, pasos, navegación, cambio de negocio y vista del operador
├── components/                      ProfilePanel, QueuesPanel, RulesPanel, OperatorsPanel, ReviewPanel y sus diálogos
└── styles/turnos.css                Estilos de la referencia (prefijo `nt-`)
```

## Operación (`/business/app/:businessId/turnos/:section?/:id?`)
Referencia `necto-dashboard-turnos` (sin sus controles de demostración). Es la misma sesión de `business-access`; las vistas y filas de cada persona las dice el servidor y se leen en cada petición.
| Sección | Quién | Qué hace |
|---------|-------|----------|
| `dashboard` (Inicio) | operador con `home` · administrador | Atendiendo ahora, espera, emitidos, satisfacción, pulso de filas, volumen por hora, equipo y actividad, contados de turnos reales. |
| `tickets` (Mis turnos) | `my-turns` · administrador | Lista con búsqueda, filtros y paginación que resuelve el servidor; detalle con historial y cancelar. |
| `create` / `created/:id` | `create-turn` · administrador | Elegir fila, datos del cliente y campos adicionales de la fila; `clientRequestId` evita turnos dobles. |
| `queues` / `board/:id` | `queues` · administrador | Estado de cada fila; tablero esperando / atendiendo / listos con llamar, completar y «no asistió». El administrador crea, edita, pausa y elimina filas. |
| `surveys` | `surveys` · administrador | Satisfacción real (sin respuestas, «—»); el administrador configura la encuesta. |
| `workday` (Cierre de jornada) | solo administrador | Resumen por fila, confirmación de cancelaciones, reapertura e historial de los últimos 20 cierres. |
| `statistics` (Estadísticas) | solo administrador | Indicadores, demanda por hora o día, distribución por estado, desglose por fila y operador, comparación y descarga CSV. |
| `team` · `display` | solo administrador | Operadores (vistas, filas y estado). Ajustes y vista previa de la pantalla de sala. |
| `display/room` | solo administrador | Pantalla de sala independiente que se actualiza con cada llamado. |

- **En vivo:** `operation.store` abre el canal SSE con `fetch` y el token; cada evento vuelve a leer lo que muestra la pantalla. `access.updated` relee vistas y filas; `access.revoked` cierra la pantalla con un aviso.
- Una sección sin permiso muestra «Un espacio a tu medida» (el servidor además la rechaza). El administrador también atiende, con su propia identidad.
- [Encuesta pública](#encuesta-pública) · [Contrato de `necto-api`](../../../../../../../services/necto-api/README.md#operación-de-turnos-módulo-turnos)

## Estadísticas de turnos

Desde **Estadísticas**, elige una fila o todas y un período de hasta 92 días. Se cuentan los turnos según la fecha de emisión en la zona horaria del negocio. El período anterior abarca el mismo número de días completos justo antes del seleccionado. Si el período incluye hoy, los resultados de hoy siguen cambiando con la operación.

- **Inasistencia** divide los ausentes entre los llamados. El cambio se expresa en puntos porcentuales. La espera va de la emisión al llamado y la atención se mide desde el llamado hasta completar el turno. Un guion indica que faltan datos para calcular el indicador.
- **Demanda de turnos** permite alternar entre horas locales acumuladas y días. Selecciona una barra para leer ambos valores. **Operadores** atribuye cada turno a quien lo llamó. Los turnos sin llamado solo aparecen en el desglose por fila.
- **Exportar CSV** descarga el detalle del período seleccionado y respeta la fila elegida. Puede incluir datos de contacto de los clientes. Si cualquiera de los dos períodos supera 20 000 turnos, acorta el intervalo para obtener una comparación completa.

## Atención independiente por fila

Cada persona puede atender un turno en cada fila al mismo tiempo. Por ejemplo, puedes dejar un turno en **Atendiendo** en Recogida y llamar a alguien en Caja. Al volver a Recogida seguirás viendo tu turno. Completar, cancelar o marcar una ausencia solo afecta a la fila de ese turno. En modo automático, cada fila tiene su propio control de avance.

El tablero consulta `tickets/current?queueId=…` para la fila abierta. Inicio muestra el total de turnos en atención del negocio para el administrador y el total propio para el operador. La tabla del equipo cuenta todas las atenciones activas de cada persona. Si un operador pierde acceso a una fila, el turno de esa fila vuelve a su posición de espera y los de las demás filas autorizadas siguen en atención.

## Autorización de WhatsApp al crear un turno

En **Crear turno**, el administrador y los operadores con permiso para crear turnos pueden registrar la decisión del cliente. La casilla empieza desmarcada e identifica al negocio. Solo cubre la creación y el llamado de ese turno.

- Si el cliente declina, deja la casilla vacía. Puedes omitir el teléfono o registrar un teléfono de contacto local. Esto no modifica las autorizaciones de otros turnos.
- Si acepta, escribe el teléfono con `+` e indicativo del país. Se admiten espacios, guiones, puntos y paréntesis. La API comprueba el número según el país. Si cambias los dígitos, la casilla se desmarca y debes confirmar de nuevo el permiso.
- Para retirar el permiso de Turnos, el administrador usa **Configuración → Integraciones → WhatsApp → Permisos de mensajería**. Si el cliente responde **BAJA** por WhatsApp, la baja abarca todos los mensajes de ese negocio.

## Seguimiento del turno

Por defecto los avisos son simulados. El piloto permite enviar por WhatsApp la creación con enlace privado y el primer llamado. Si el cliente escribe «Quiero sacar un turno» a la línea del negocio, registra ese teléfono al crear el turno y marca la casilla solo si acepta los avisos. La solicitud se vincula una sola vez y no crea el turno automáticamente. Consulta la [guía para configurar WhatsApp Cloud API](../../../../../../../../docs/turnos-whatsapp.md).

En **Mis turnos → Ver detalle**, en el botón de detalle de una tarjeta del tablero y en la confirmación de un turno nuevo se muestra **Seguimiento por WhatsApp**. Requiere acceso a **Mis turnos** y a la fila. La posición cuenta a quienes siguen esperando. La espera incluye también el tiempo que queda de la atención en curso y puede cambiar al mover las tarjetas o al llamar a otra persona.

- El **teléfono del cliente** es opcional salvo si acepta los avisos. No se precarga con el teléfono del dueño ni con el contacto del negocio. Por sí solo no autoriza envíos de WhatsApp.
- **Simular aviso** registra la vista previa en **Avisos simulados**. La vista previa cambia con los eventos del tablero y se actualiza cada 30 segundos durante la espera. La simulación funciona incluso sin teléfono y nunca contacta al cliente.
- **Avisos automáticos** muestra el estado y la modalidad de cada envío. **Respuesta de servicio** corresponde a una solicitud vinculada dentro de las 24 horas desde el último mensaje del cliente. Sin esa solicitud o fuera de la ventana se necesita una **Plantilla de utilidad** aprobada. Si la ventana vence con una respuesta en cola, el envío se detiene. Con el piloto activo y consentimiento, el detalle visible consulta los estados cada 10 segundos mientras el turno espera o está en atención. **Aceptado por Meta** todavía requiere un recibo para confirmar la entrega. Los rechazos indican el motivo sin revelar información del contacto.
- **Reintento programado** indica cuántos intentos se hicieron y a qué hora se volverá a intentar. Mientras un aviso siga en cola o enviándose, el detalle consulta su estado incluso si se cerró el turno. **Envío detenido** explica por qué el aviso perdió vigencia. Si se muestra **Envío sin confirmar**, el sistema espera el recibo sin repetir el mensaje.
- El historial de simulaciones contiene hasta diez avisos temporales e incluye la cercanía, el siguiente puesto y el rellamado. El historial operativo se conserva por separado.
- **Crear enlace privado** habilita **Copiar enlace** y **Ver como cliente**. Cada enlace dura 24 horas y permite consultar un único turno sin iniciar sesión. Quien tenga el enlace puede abrirlo. En desarrollo, un enlace a localhost solo funciona en el mismo equipo.
- La ruta `/turnos/seguimiento#…` conserva la clave en el fragmento del enlace. La web consulta el estado cada 15 segundos mientras el turno esté abierto y permite actualizarlo de inmediato. Al completar, cancelar o registrar una ausencia, muestra el resultado y deja de consultar.

Para [comprobar la vista del cliente](../../../../../../../../docs/turnos-whatsapp.md#comprobar-la-vista-del-cliente), revisa también la recuperación tras un fallo de conexión y el vencimiento del enlace. La consulta de la API incluye la clave en la ruta. Ocúltala en los registros y en las capturas de la pestaña de red.

## Transiciones del tablero

En ambos modos, las tarjetas se desplazan entre **Esperando**, **Atendiendo** y **Listos hoy** cuando cambia su estado. Los cambios en vivo conservan la búsqueda y el tablero abierto. El contador de cada columna y los códigos del panel automático se animan al cambiar. Si activas la reducción de movimiento en el dispositivo, los cambios son inmediatos.

En modo manual, al soltar una tarjeta o usar los controles de la tarjeta ves su nueva posición mientras el servidor confirma la acción. Si la rechaza, el tablero recupera la posición confirmada y muestra el motivo.

## Tablero de una fila automática

Abre **Filas → Gestionar fila** y elige **Automático**. Al pulsar **Iniciar atención automática**, se llama a la primera persona por orden de llegada. El panel muestra a quién atiendes, quién sigue y el tiempo transcurrido desde el primer llamado. El reloj cambia de color al superar el promedio de atención de la fila.

- **Completar** inicia una cuenta regresiva de cinco segundos si quedan personas esperando. Puedes adelantarla con **Llamar ahora** o cancelarla con **Pausar**.
- **Pausar** conserva el turno actual y permite **Reanudar**. **Detener** requiere volver a iniciar. Ninguna de las dos acciones impide que entren clientes. Si terminas el turno en pausa o con la sesión detenida, se respeta ese estado.
- **Volver a llamar** repite el aviso en la sala y deja registro en el historial. **Ya llegó** detiene los avisos de ese turno. Solo el operador decide si pulsa **No asistió**.
- **Esperando clientes** significa que la fila se vació y la siguiente persona será llamada al llegar. La sesión se conserva al cambiar de fila o recargar. Los plazos se comprueban mientras haya una pestaña de operación de Turnos conectada y se revisan al reconectar. Detén la sesión al terminar la jornada.

En **Filas → Opciones → Editar fila → Atención automática**, el administrador configura la pausa entre turnos (0 a 120 segundos), la espera por llamado (0 desactiva el temporizador, 5 a 600 segundos lo activa), el máximo de rellamados (0 a 5), el sonido del tablero, el avance por ausencia y la llamada al llegar a una fila vacía. Los valores iniciales son cinco segundos entre turnos, dos rellamados disponibles y el temporizador de presentación desactivado. La sala tiene sus propios ajustes de audio.

## Tablero de una fila manual

En **Filas**, abre una fila en modo **Manual**. El administrador y los operadores que tengan acceso a la fila y las vistas **Filas** y **Mis turnos** pueden mover sus tarjetas. Arrastra la tarjeta con el ratón o mantenla pulsada un momento en una pantalla táctil.

- Dentro de **Esperando**, una línea indica dónde quedará el turno al soltarlo. También puedes usar los botones **Subir** y **Bajar** con el teclado. Borra la búsqueda para reordenar la fila completa.
- De **Esperando** a **Atendiendo** llamas a la persona. Si ya estás atendiendo a alguien en **esa misma fila**, termina esa atención antes de llamar a otra persona allí.
- De **Atendiendo** a **Listos hoy** completas tu turno actual. Soltar fuera del tablero o en otro destino no cambia el turno.

El orden se guarda al soltar y se refleja en **Llamar siguiente** y en la pantalla de sala. El evento `ticket.moved` actualiza los demás tableros. El código, la hora de llegada y el historial del turno se conservan. En modo **Automático** se atiende por llegada y el arrastre queda desactivado. Al volver a **Manual** se recupera el orden de los turnos que siguen esperando.

## Pantalla de sala

En **Inicio** de Turnos abre **Pantalla de sala** y luego **Configurar pantalla**. Activa **Pantalla habilitada**, elige la distribución y las filas y guarda. Cada monitor se abre en otra pestaña y conserva la sesión de administrador de `business-access`.

- **Pantalla compartida** (`shared`) reúne las filas elegidas en `/business/app/:businessId/turnos/display/room`. Es el modo inicial y el de los negocios configurados antes de incorporar esta opción. Desde Inicio, el engranaje permite volver a los ajustes.
- **Una por fila** (`per-queue`) muestra en **Pantallas de sala** una tarjeta con vista previa y un enlace **Abrir pantalla** por fila. Cada enlace añade `?queueId=<id>` a la ruta. El servidor limita el turno actual, la espera y el historial a esa fila. Una pestaña de otra distribución o de una fila retirada deja de mostrar turnos.
- Los ajustes de nombre, mensaje, cantidad de llamados y permiso de sonido son comunes. Cada pestaña puede silenciar sus avisos u ocultar nombres de forma independiente.

- `operation/display/` implementa la referencia local `necto-display-turnos.html` con Elements, DM Sans y los gráficos del inicio de sesión. El reloj usa la zona horaria del negocio. Las animaciones respetan la preferencia de movimiento reducido.
- La tarjeta muestra el llamado más reciente que sigue en atención y su fila. Los cinco siguientes respetan el orden de cada fila. Mover un turno en una fila manual conserva las posiciones de las otras filas en la pantalla compartida. Los llamados anteriores se muestran de cuatro en cuatro y cambian cada ocho segundos si hay más.
- **F** alterna la pantalla completa. **S** activa o silencia los avisos si el administrador los permite. El primer gesto habilita el audio del navegador. El menú cambia el tema y permite ocultar nombres en esa pestaña dentro de los permisos guardados.
- `useRoomDisplay` consulta la proyección de sala y escucha los avisos SSE con `view=display`. Vuelve a consultar cada 30 segundos con canal activo y cada 5 segundos al perderlo. Si se apaga la pantalla o se revoca la sesión, retira los turnos. El panel de gestión conserva su vista previa aunque la sala esté apagada.
