# Conectar el seguimiento de Turnos a WhatsApp

El [canal compartido](../packages/services/necto-api/README.md#canal-compartido-de-whatsapp) permite enviar avisos de creación y llamado en un piloto de Turnos. En Integraciones se pueden probar respuestas manuales, activar el [menú de bienvenida](#probar-el-menú-de-bienvenida), asignar mensajes y gestionar bajas. Pedidos todavía debe conectar su formulario y su validador de vigencia.

## 1. Preparar el número del negocio

1. Crea o selecciona una aplicación en Meta for Developers y agrega WhatsApp. Empieza con el número de prueba y un destinatario de prueba autorizado. Para producción, vincula la cuenta de WhatsApp Business (WABA) y registra el número emisor. Consulta la [guía de la plataforma](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview) y la [colección oficial de Cloud API](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api).
2. Registra por separado el identificador de la aplicación, el de la WABA y el del número emisor. Puedes consultar los números con `GET /{WABA_ID}/phone_numbers`. El identificador del número es el que usa la ruta de envío.
3. Para producción, asigna al usuario del sistema los activos del negocio y genera un token con `whatsapp_business_messaging` para mensajería. Usa `whatsapp_business_management` cuando corresponda administrar la cuenta o las plantillas. Si Necto incorpora cuentas de terceros, revisa los requisitos de [Embedded Signup y aprobación de la aplicación](https://www.postman.com/meta/whatsapp-business-platform/documentation/du6gzjv/embedded-signup).
4. Pide al cliente autorización para los avisos del negocio y explica cómo darse de baja. Introducir el teléfono al crear el turno no acredita permiso. Consulta la [política de WhatsApp Business](https://business.whatsapp.com/policy).

## 2. Probar el canal compartido

Usa cuentas de prueba autorizadas por Meta y datos ficticios. El piloto se limita a un negocio activo y una línea en desarrollo o pruebas. Solo el teléfono principal puede recibir la respuesta manual y los avisos de creación y primer llamado de Turnos. Para probar el menú con varias personas, añade los demás teléfonos autorizados en `WHATSAPP_TEST_ADDITIONAL_RECIPIENTS`, en formato E.164 con `+` y separados por comas. Los mensajes reales persisten en MongoDB. Para ensayar sin preparar la línea ni enviar mensajes, usa la [vista previa del menú](#probar-el-menú-de-bienvenida) o las [pruebas de Turnos](#5-probar-turnos-sin-enviar-mensajes).

En `packages/services/necto-api/.env` local, configura las variables del [ejemplo](../packages/services/necto-api/.env.example). Genera por separado la clave de cifrado y el token de verificación con `openssl rand -hex 32`. Conserva la clave de cifrado al renovar el acceso. La clave secreta de la app está en **Configuración de la app → Básica** en Meta. Excluye secretos de Git, las capturas, los registros y las variables `VITE_*`.

```dotenv
NECTO_WHATSAPP_ENCRYPTION_KEY=<clave-de-64-caracteres-hexadecimales>
WHATSAPP_GRAPH_VERSION=<version-vigente-validada>
WHATSAPP_APP_SECRET=<secreto-de-la-aplicacion>
WHATSAPP_VERIFY_TOKEN=<valor-aleatorio-del-webhook>
WHATSAPP_TEST_BUSINESS_ID=<id-del-negocio-local-de-necto>
WHATSAPP_TEST_WABA_ID=<id-de-la-cuenta-de-mensajes>
WHATSAPP_TEST_PHONE_NUMBER_ID=<id-del-numero-emisor>
WHATSAPP_TEST_RECIPIENT=<telefono-autorizado-en-formato-E.164>
WHATSAPP_TEST_ADDITIONAL_RECIPIENTS=
```

1. Reinicia `necto-api` para recargar el entorno. En Meta, abre el caso de uso de WhatsApp y genera un token temporal con acceso a la línea, `whatsapp_business_management` y `whatsapp_business_messaging`.
2. Desde la raíz del repositorio ejecuta `npm run whatsapp:connect-test --prefix packages/services/necto-api` en una terminal interactiva. Pega el token en la entrada oculta. El comando comprueba la pertenencia de la línea a la WABA y guarda el token cifrado en `whatsapp_connections` en MongoDB local. Al caducar, repite este paso con un token nuevo.
3. Con la API en `127.0.0.1:8080` y `cloudflared` instalado, ejecuta `npm run whatsapp:tunnel --prefix packages/services/necto-api`. El túnel HTTPS temporal admite únicamente GET y POST en `/webhooks/whatsapp`. Se cierra al pulsar Ctrl+C o tras dos horas. Cada ejecución genera una URL nueva que debes actualizar en Meta.
4. En Meta, pega la URL completa del túnel como devolución de llamada y el valor de `WHATSAPP_VERIFY_TOKEN` como token de verificación. Activa el campo `messages` en la [configuración del webhook](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint). Comprueba también que el identificador de Necto figure en [`GET /{WABA_ID}/subscribed_apps`](https://www.postman.com/meta/whatsapp-business-platform/request/1950zr8/get-all-subscriptions-for-a-waba). Si falta, usa [`POST /{WABA_ID}/subscribed_apps`](https://www.postman.com/meta/whatsapp-business-platform/request/26gui66/subscribe-to-a-waba) con el token de la app Necto para esa cuenta de prueba. Vuelve a consultar la lista y conserva las demás suscripciones.
5. Para probar la respuesta manual, deja desactivado el menú de bienvenida y envía un texto nuevo desde el teléfono principal al emisor de prueba. En Necto abre **Configuración → Integraciones → WhatsApp → Prueba real de Cloud API** y pulsa **Actualizar**. Comprueba el texto, revisa la respuesta fija y pulsa **Responder por WhatsApp** una sola vez. El servidor comprueba el destinatario y las 24 horas desde el último mensaje válido del cliente. Una baja total o una entrada ya atendida por el menú impiden responder.
6. Confirma la recepción en el teléfono y pulsa **Actualizar** para ver **Entregada** o **Leída**. **Aceptada por Meta** solo confirma la aceptación. Ante **Envío sin confirmar**, revisa los recibos antes de iniciar otra prueba. La simulación local y sus plantillas son independientes.

Si falta el texto, verifica la cuenta, el identificador de línea y el teléfono autorizado. La API descarta el contenido procedente de líneas sin vincular o negocios inactivos. Vuelve a enviar un texto nuevo después de corregir la conexión.

### Probar el menú de bienvenida

Como administrador vigente, abre **Configuración → Integraciones → WhatsApp → Menú de bienvenida**. El menú empieza desactivado. **Probar sin enviar** funciona incluso sin línea conectada. Usa la vista previa para ensayar estos recorridos con datos ficticios. Pulsa **Reiniciar** entre ellos.

| Mensajes del cliente | Resultado esperado |
| --- | --- |
| «Hola» con Turnos y Pedidos habilitados | Aparecen Turnos, Pedidos y Asesor. Con un único módulo, el saludo abre ese módulo directamente. |
| «Quiero sacar un turno» o «Quiero pedir dos cafés» | Si el módulo está habilitado, el menú confirma el destino una vez. Elegirlo no crea un turno ni un pedido. |
| «Menú», elegir otra opción y escribir un mensaje | El cliente cambia de destino. Los mensajes siguientes conservan ese contexto sin repetir la bienvenida. |
| «Asesor», seguido de dos consultas | El menú confirma la solicitud una vez y después guarda silencio. La vista previa no crea pendientes. |
| «Finalizar» y luego «Hola» | Empieza una conversación nueva. |
| `STOP` y luego «Hola» | El menú no responde a ninguno de los dos mensajes. Prueba la baja en la vista previa porque en la línea real persiste. |

Para comprobar el envío real, prepara la línea según la sección anterior y habilita al menos un módulo en el negocio. Usa MongoDB con el [conjunto de réplicas local](ai-context.md#8-levantar-y-verificar-todo-runbook).

1. Pulsa **Activar menú** y **Confirmar activación**. La activación por sí sola no envía mensajes. A partir de ese momento los mensajes nuevos de los teléfonos autorizados pueden generar respuestas automáticas reales.
2. Escribe «Hola» desde un teléfono autorizado. Si tienes dos teléfonos y ambos módulos habilitados, selecciona un destino distinto en cada uno. Comprueba que los botones solo sirven para el último menú del mismo contacto. El contexto vence tras 24 horas de inactividad.
3. Escribe «Asesor» y envía dos consultas. En **Respuestas por asignar**, pulsa **Actualizar respuestas** y revisa la solicitud agrupada. El administrador puede asignarla a un módulo o cerrar la conversación completa sin responder por WhatsApp. La opción Asesor no abre un chat humano en vivo.
4. Al terminar, pulsa **Desactivar menú** y confirma. Cierra el túnel, retira la URL de prueba en Meta, quita `WHATSAPP_TEST_BUSINESS_ID` del entorno local y reinicia la API.

### Comprobar permisos sin enviar

En **Integraciones → WhatsApp → Permisos de mensajería**, escribe el teléfono de prueba en formato internacional y pulsa **Consultar permisos**. Un cliente que acaba de escribir «Hola» puede tener abierta la ventana de servicio y carecer de permisos para avisos. Si escribe a las 10:00 y no vuelve a escribir, la ventana termina a las 10:00 del día siguiente en Colombia. La respuesta del negocio no prolonga el plazo.

Revocar Turnos afecta solo a los avisos de Turnos. **Registrar baja total** o recibir `STOP` bloquea también los demás envíos de ese negocio al contacto, incluso con el menú apagado. El panel de permisos permite consultar y revocar autorizaciones. La aceptación del cliente se recoge en el formulario del módulo. Para ensayar una baja sin bloquear el teléfono real usa **Probar sin enviar** en el menú. Consulta los [pasos del panel](../packages/apps/web/modules/app/src/modules/business-setup/README.md#permisos-de-mensajería).

### Comprobar la autorización de un turno

Puedes comprobar este flujo sin línea de Meta. Usa un negocio y un número de pruebas, porque la autorización y la baja se guardan en el registro común.

1. En **Turnos → Crear turno**, deja vacíos el teléfono y la casilla. Crea el turno y comprueba que aparece en **Mis turnos**.
2. Crea otro turno. Marca la casilla con un teléfono local y comprueba el aviso de validación. Escribe el número con `+` e indicativo de país. Si cambias de destinatario, vuelve a confirmar la autorización del cliente antes de crear el turno.
3. Como administrador, consulta ese número en **Configuración → Integraciones → WhatsApp → Permisos de mensajería**. Solo Turnos debe tener un permiso nuevo, con origen en su formulario.
4. Usa el mismo número en un turno sin marcar la casilla. El permiso previo se conserva, pero el nuevo turno queda sin avisos. Retirar un permiso desde Integraciones es una acción distinta. Reintentar la creación original después de una baja no la deshace.

## 3. Preparar plantillas y avisos de Turnos

En WhatsApp Manager solicita la aprobación de las [plantillas de utilidad](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization/) con los [nombres e índices de parámetros del canal](../packages/services/necto-api/README.md#reglas-de-mensajería-de-whatsapp). Todos los avisos requieren autorización para su finalidad. En Turnos puedes probar la creación y el primer llamado mientras las plantillas están pendientes si el cliente solicita expresamente el turno por WhatsApp.

### Ejemplo de Pedidos para Jessy

Importa `WhatsAppModule` e inyecta `WhatsAppConsent`, `WhatsAppNoticeSources` y `WhatsAppChannel` desde [`whatsapp/public.ts`](../packages/services/necto-api/src/modules/whatsapp/public.ts). Cuando el cliente acepte los avisos de Pedidos en el formulario, guarda su decisión antes de generar el evento del pedido. En este ejemplo, `formDecisionId` identifica esa decisión y `phone` ya está validado en E.164.

```ts
await consent.record({
  businessId, recipient: { kind: 'phone', value: phone },
  purpose: 'pedidos', decision: 'granted', reference: formDecisionId,
});
```

Reutiliza la referencia al reintentar la misma decisión. Para una retirada explícita usa `revoked` y una referencia nueva. No incluyas fecha, indicadores de autorización, teléfono como referencia ni contenido del formulario. El servidor determina fecha y origen.

Al iniciar el módulo registra una función para los dos eventos de Pedidos. En este ejemplo, `isCurrentOrderNotice` representa la comprobación que debe implementar Pedidos con sus propios datos. Verifica negocio, pedido, cliente, código y estado antes de cada intento.

```ts
const unregister = sources.register('pedidos', async notice =>
  await isCurrentOrderNotice(notice) ? {} : null,
);
```

Al cerrar el módulo llama a `unregister()`. Para solicitar el aviso usa `channel.send(request)` tras confirmar la operación. Si el pedido ya se canceló, la función devuelve `null` y el aviso queda bloqueado. Un pedido vigente devuelve `{}`. El canal selecciona la plantilla y controla los reintentos.

### Activar los avisos de Turnos durante una prueba

La simulación es el modo predeterminado. El piloto requiere un negocio y una línea de prueba, el teléfono principal autorizado y una dirección HTTPS para el seguimiento. El canal elige la modalidad para cada aviso con consentimiento.

- **Respuesta de servicio.** El cliente envía una solicitud nueva como «Quiero sacar un turno». Cuando el operador crea el turno con el mismo teléfono, Necto vincula esa solicitud a un único turno del mismo negocio y línea. El mensaje por sí solo no crea el turno ni concede permiso. Un saludo o la selección de Turnos en el menú tampoco bastan. La ventana dura 24 horas desde el último mensaje válido del cliente. Si vence mientras una respuesta está en cola, el envío se detiene sin reenviarla como plantilla.
- **Plantilla de utilidad.** Sin una solicitud vinculada o si la ventana ya cerró al preparar el aviso, el canal exige la plantilla aprobada del evento. Mientras esté pendiente, ese aviso queda sin enviar.

| Plantilla de utilidad | Cuerpo propuesto en español |
|---|---|
| `turno_creado` | Registramos tu turno {{1}}. Consulta tu posición y el estado de la fila en {{2}}. Este enlace es privado. |
| `turno_llamado` | Estamos llamando tu turno {{1}}. Acércate al punto de atención. |

Comprueba en [WhatsApp Manager](https://business.facebook.com/latest/whatsapp_manager/message_templates) tanto la categoría como el estado. Para enviar una plantilla, Necto exige `UTILITY` y `APPROVED`. Una plantilla aprobada como marketing queda bloqueada. Mientras siga `PENDING`, [Meta aún no permite editarla](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-management#edit-templates). Si termina aprobada como marketing, solicita [revisión de categoría](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization#how-to-request-a-category-review) en WhatsApp Manager, desde Soporte para empresas y las actualizaciones de categoría. Explica que el cliente ya solicitó ese turno y que el aviso comunica su estado de atención, sin promociones.

1. [Conecta la cuenta y el webhook](#2-probar-el-canal-compartido). Al renovar el token, conserva la clave de cifrado y vuelve a ejecutar `whatsapp:connect-test`. La URL de devolución de llamada termina en `/webhooks/whatsapp`. Si reinicias su túnel debes actualizarla en Meta.
2. Para abrir el seguimiento desde el celular sin publicar la web completa, ejecuta `npm run whatsapp:tracking-tunnel --prefix packages/services/necto-api` desde la raíz. Requiere las dependencias de la API y la web y `cloudflared`. Deja ambos túneles abiertos. Cada uno dura hasta dos horas. Espera a que respondan por HTTPS porque sus dominios pueden tardar en aparecer en DNS.
3. Copia el origen de **Tracking origin** (sin ruta) y elige un vencimiento UTC anterior al cierre de ambos túneles. Arranca la API de desarrollo con esas variables en su proceso. En el siguiente ejemplo, sustituye el dominio por el real y ajusta la duración al tiempo disponible.

```bash
export WHATSAPP_TEST_TRACKING_ORIGIN='https://seguimiento.example.com'
export WHATSAPP_TEST_TURNOS_UNTIL="$(node -e 'console.log(new Date(Date.now()+60*60*1000).toISOString())')"
npm run dev:api
```

4. Para probar sin plantillas, envía «Quiero sacar un turno» desde el teléfono principal a la línea de prueba. Confirma la recepción en Necto antes de crear el turno. Con el menú apagado, deja el mensaje en **Respuestas por asignar**. Necto lo vincula al crear el turno, sin asignación manual. Con el menú activo, la solicitud debe haberse dirigido a Turnos sin referencia a un turno anterior.
5. Crea un **turno nuevo** en una fila vacía con ese teléfono y aceptación explícita. En su detalle, pulsa **Actualizar** y comprueba que **Avisos automáticos** indique **Respuesta de servicio**. Abre el enlace en el celular y confirma que corresponda al mismo código. Llama el turno una vez y comprueba el segundo mensaje, sin enlace. Compara los estados con los recibos del webhook. No se reenvían creaciones anteriores al activar el piloto.
6. Comprueba que otro turno con el mismo número y la casilla sin marcar no genere avisos reales. **Simular aviso** solo registra una vista previa. Los avisos de proximidad y rellamados se conservan como simulaciones. Las encuestas siguen su propio flujo.
7. Para volver antes a la simulación, detén la API, retira las dos variables con `unset WHATSAPP_TEST_TURNOS_UNTIL WHATSAPP_TEST_TRACKING_ORIGIN` y reiníciala. Cierra cada túnel con Ctrl+C. Actualiza los orígenes al repetir la prueba.

El segundo túnel solo sirve la vista pública compilada de Turnos, sus archivos JS y CSS y la consulta con una clave privada. La clave se extrae del fragmento y se envía en la cabecera de autorización al servidor de pruebas. La clave caduca a las 24 horas y el dominio temporal deja de responder cuando cierra el túnel. En un despliegue con origen público estable y HTTPS, el piloto puede utilizar `PUBLIC_APP_URL` si se omite `WHATSAPP_TEST_TRACKING_ORIGIN`. El origen temporal se mantiene separado de las cookies y los enlaces de correo.

[El adaptador de Turnos](../packages/services/necto-api/src/modules/turnos/application/turnos-whatsapp.channel.ts) registra su validador en `WhatsAppNoticeSources`. Antes del envío comprueba el negocio, el turno, el código, el destinatario, su aceptación y el evento original. Solo genera el enlace de creación en memoria al despachar. La API conserva una huella de la clave y el canal recibe la URL únicamente para construir el mensaje de Meta.

## 4. Recibir confirmaciones

El webhook del canal compartido verifica el desafío en GET y valida la firma de los bytes originales en POST. Guarda los eventos antes de acusar recibo. La cola relaciona las confirmaciones con el negocio, la cuenta, la línea y el mensaje, incluso si llegan antes de la respuesta HTTP de Meta. Turnos consulta `WhatsAppNoticeHistory.forTurn` para mostrar el último estado confirmado de cada solicitud incluso después de reiniciar la API. La cola sigue publicando `WhatsAppDeliveryChanged` para otros consumidores. Un intento rechazado antes de entrar en la cola aparece como **Sin enviar**.

Cuando el cliente cita un aviso de Turnos identificado, `WhatsAppMessageReceived` conserva el `ticketId`. Fuera del menú, una respuesta sin contexto queda en **Respuestas por asignar**. Si el cliente elige Turnos en el menú o el administrador asigna el mensaje a ese módulo sin una referencia concreta, `ticketId` es `null`. La asignación manual no cambia el estado del turno ni envía mensajes.

### Comprobar los reintentos sin enviar mensajes reales

En **Seguimiento por WhatsApp → Avisos automáticos**, revisa la hora y el número de intentos de cada aviso. Un rechazo temporal explícito de Meta permite esperar 30 segundos antes del segundo intento y 60 más antes del tercero. Necto vuelve a comprobar el turno y la autorización en cada intento.

| Situación durante la espera | Resultado esperado |
|---|---|
| Se cancela el turno o se llama antes de repetir la creación | La creación queda en **Envío detenido**. |
| Se termina la atención, se marca la ausencia o se devuelve el turno a la fila | El llamado anterior pierde vigencia, incluso si vuelven a llamar al cliente. |
| El cliente se da de baja | Se detienen los avisos pendientes. Autorizar otro turno no reactiva el anterior. |
| Llega un recibo de envío, entrega o lectura | Desaparece el reintento y se conserva el estado más avanzado confirmado por Meta. |
| Se pierde la respuesta del proveedor | Se muestra **Envío sin confirmar**. Necto espera el recibo sin repetir el envío. |

Para reproducir estos casos usa las pruebas de [Turnos](../packages/services/necto-api/src/modules/turnos/application/turnos-tracking.service.spec.ts), del [procesador de WhatsApp](../packages/services/necto-api/src/modules/whatsapp/application/whatsapp-worker.integration.spec.ts) y de la [cola](../packages/services/necto-api/src/modules/whatsapp/infrastructure/mongo-whatsapp-queue.spec.ts). Las dos últimas requieren `NECTO_TEST_MONGODB_URI` de pruebas con transacciones y usan un proveedor simulado.

## 5. Probar Turnos sin enviar mensajes

La [prueba de integración](../packages/services/necto-api/src/modules/whatsapp/application/whatsapp-worker.integration.spec.ts) ejecuta los cinco casos dos veces. En el modo de servicio, el cliente solicita un turno y las plantillas están deshabilitadas. En el otro modo, el cliente no ha escrito y el proveedor simula plantillas de utilidad aprobadas. Se ejecutan los servicios de Turnos con turnos en memoria y el canal compartido con cola, permisos y recibos en MongoDB. El proveedor simulado registra los intentos sin contactar a Meta.

Desde la raíz, con las dependencias instaladas y `NECTO_TEST_MONGODB_URI` exportada para una base de pruebas con [conjunto de réplicas](ai-context.md#8-levantar-y-verificar-todo-runbook), ejecuta lo siguiente en Bash. No necesitas token, túneles ni una cuenta de WhatsApp.

```bash
(
  cd packages/services/necto-api || exit 1
  : "${NECTO_TEST_MONGODB_URI:?Define la conexión de MongoDB de pruebas}"
  node --import tsx --test --test-reporter=spec --test-name-pattern="Turnos and WhatsApp" \
    src/modules/whatsapp/application/whatsapp-worker.integration.spec.ts
)
```

Comprueba que pasen **10 pruebas, sin omisiones**. Si falta la variable, el comando se detiene antes de ejecutar la suite. La prueba crea y elimina sus propias colecciones.

| Caso | Acción | Resultado esperado |
| --- | --- | --- |
| Sin autorización | Crear y llamar un turno con la casilla desmarcada, aunque ese teléfono tenga un permiso anterior. | El turno pasa de espera a atención. No se genera enlace automático ni se solicita un envío. |
| Enlace privado | Abrir el enlace del aviso de creación y adelantar el reloj de pruebas 24 horas. | El enlace muestra el código y estado de ese turno y después vence. La cola no conserva la clave. |
| Llamado único | Simular un aviso local, llamar dos veces al mismo tiempo con el mismo operador, rellamar y repetir el recibo. | Se aplica un solo llamado. Hay una creación y un aviso de llamado sin enlace. Solo el llamado figura como entregado al recibir su confirmación. |
| Cancelación | Simular un rechazo temporal al enviar la creación, cancelar el turno y adelantar el reloj hasta el reintento. | El historial registra un intento y detiene el aviso por pérdida de vigencia (`stale-event`). |
| Baja del cliente | Tras el mismo rechazo, procesar una entrada `BAJA` antes del reintento. | El historial registra un intento y detiene el aviso por baja (`opted-out`). No queda otro envío programado. |

Para ejecutar también las comprobaciones de aislamiento entre negocios, plantillas suspendidas, turnos cerrados y recibos desordenados, usa `npm run test:api` desde la raíz con la misma variable. Para las rutas y el seguimiento público ejecuta `npm test --prefix packages/apps/web/modules/app`.

### Comprobar la vista del cliente

1. Abre **Ver como cliente** en móvil y escritorio. Comprueba el código, la posición y la espera. Al llamar, la vista debe cambiar a **¡Es tu turno!** en la próxima consulta, cada 15 segundos.
2. Interrumpe temporalmente la conexión después de cargar el turno. La página conserva el último estado y permite **Actualizar** al recuperar la conexión. Cuando termina la atención, se cancela el turno o se registra una ausencia, deja de consultar.
3. Prueba una clave modificada o vencida. Debe aparecer **Enlace no disponible**, sin datos del cliente. Quien posea un enlace vigente puede consultarlo. Evita incluirlo en vídeos, capturas y registros.

El fragmento que sigue a `#` queda fuera de la petición de la página. La web usa la clave en la ruta de consulta `/turnos/tracking/<clave>`. En el túnel móvil, el navegador la envía en una cabecera y el servidor del túnel consulta esa misma ruta local. Enmascara la ruta y la cabecera de autorización en los registros de la API y los intermediarios.

### Alcance de la verificación

En el piloto de Café Central, el cliente envió «Quiero sacar un turno» por WhatsApp. El operador creó el turno con autorización y Necto vinculó la solicitud al turno nuevo. El cliente abrió el enlace privado, vio su turno en espera y, al recibir un único llamado, confirmó que la misma página mostraba **¡Es tu turno!**. El webhook confirmó las dos entregas como respuestas de servicio, con un intento por aviso. La cola no guardó el enlace privado.

La cancelación durante un reintento y la baja se comprobaron en una base aislada con el proveedor simulado. Así se conservó el permiso del teléfono de prueba.

Queda pendiente el envío **real con plantillas**. Cuando ambas figuren como `UTILITY` y `APPROVED`, repite el [piloto](#activar-los-avisos-de-turnos-durante-una-prueba) con un turno nuevo y consentimiento, sin una solicitud de WhatsApp vinculable. Confirma **Plantilla de utilidad** en el historial y comprueba cada entrega con el recibo del webhook. Los avisos de proximidad, los rellamados y las encuestas por WhatsApp quedan fuera del MVP.
