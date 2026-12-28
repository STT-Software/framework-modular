# Conectar el seguimiento de Turnos a WhatsApp

Turnos mantiene los avisos simulados en MongoDB. El [canal compartido](../packages/services/necto-api/README.md#canal-compartido-de-whatsapp) permite probar una respuesta manual por Cloud API, activar el [menú de bienvenida del piloto](#probar-el-menú-de-bienvenida) y asignar mensajes pendientes desde Integraciones. [`toWhatsAppTurnNotice`](../packages/services/necto-api/src/modules/turnos/application/whatsapp-notice.ts) adapta la creación y el llamado al contrato. Falta conectar esos avisos y registrar el consentimiento y las bajas por finalidad. Las encuestas usan otro flujo.

## 1. Preparar el número del negocio

1. Crea o selecciona una aplicación en Meta for Developers y agrega WhatsApp. Empieza con el número de prueba y un destinatario de prueba autorizado. Para producción, vincula la cuenta de WhatsApp Business (WABA) y registra el número emisor. Consulta la [guía de la plataforma](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview) y la [colección oficial de Cloud API](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api).
2. Registra por separado el identificador de la aplicación, el de la WABA y el del número emisor. Puedes consultar los números con `GET /{WABA_ID}/phone_numbers`. El identificador del número es el que usa la ruta de envío.
3. Para producción, asigna al usuario del sistema los activos del negocio y genera un token con `whatsapp_business_messaging` para mensajería. Usa `whatsapp_business_management` cuando corresponda administrar la cuenta o las plantillas. Si Necto incorpora cuentas de terceros, revisa los requisitos de [Embedded Signup y aprobación de la aplicación](https://www.postman.com/meta/whatsapp-business-platform/documentation/du6gzjv/embedded-signup).
4. Registra la autorización del cliente para recibir estos avisos, con fecha, origen y mecanismo de baja. Vuelve a comprobarla antes de enviar. Introducir el teléfono al crear el turno no acredita permiso. Consulta la [política de WhatsApp Business](https://business.whatsapp.com/policy).

## 2. Probar el canal compartido

Usa cuentas de prueba autorizadas por Meta y datos ficticios. El piloto se limita a un negocio activo y una línea en desarrollo o pruebas. La respuesta manual usa el teléfono principal. Para probar el menú con varias personas, añade los demás teléfonos autorizados en `WHATSAPP_TEST_ADDITIONAL_RECIPIENTS`, en formato E.164 con `+` y separados por comas. Deja esa variable vacía si solo usas el principal. Los mensajes de prueba reales persisten en MongoDB. Para ensayar sin enviar ni preparar la línea, ve directamente a [Probar el menú de bienvenida](#probar-el-menú-de-bienvenida).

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
5. Para probar la respuesta manual, deja desactivado el menú de bienvenida y envía un texto nuevo desde el teléfono principal al emisor de prueba. En Necto abre **Configuración → Integraciones → WhatsApp → Prueba real de Cloud API** y pulsa **Actualizar**. Comprueba el texto, revisa la respuesta fija y pulsa **Responder por WhatsApp** una sola vez. El servidor comprueba el destinatario, la entrada más reciente y el límite de 24 horas. Un último texto de baja como `STOP` o una entrada ya atendida por el menú impiden responder.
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

El [contrato del menú](../packages/services/necto-api/README.md#menú-de-bienvenida-de-whatsapp) detalla los comandos y la baja persistente. El registro común de consentimiento y bajas por finalidad sigue pendiente.

## 3. Preparar plantillas y avisos de Turnos

Las preferencias de plantillas se configurarán aparte. El siguiente ejemplo usa nombres pendientes de aprobación.

```json
{
  "businessId": "<id-del-negocio>",
  "language": "es",
  "templates": {
    "turn-created": "turno_creado",
    "turn-called": "turno_llamado"
  }
}
```

Resuelve el emisor desde el `businessId` del evento confirmado. Ante un negocio sin configurar o sin permiso para el número, bloquea el envío y registra el motivo. Evita usar credenciales de otro negocio como respaldo.

En WhatsApp Manager solicita la aprobación de las plantillas transaccionales y guarda el nombre, idioma y orden de parámetros aprobados para cada evento. El MVP cubre la creación con enlace privado y el llamado. [Ejemplo oficial de envío de plantilla](https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text).

- Implementa el adaptador de [TrackingChannel](../packages/services/necto-api/src/modules/turnos/domain/tracking.ts) y configura su selección en [TurnosModule](../packages/services/necto-api/src/modules/turnos/turnos.module.ts). Conserva `SimulatedWhatsAppChannel` como predeterminado y deja el botón **Simular aviso** siempre local.
- Usa el evento de [TurnosTrackingService](../packages/services/necto-api/src/modules/turnos/application/turnos-tracking.service.ts). Verifica consentimiento y teléfono con prefijo internacional, adapta el destinatario al formato del proveedor y utiliza los datos de `snapshot`. Si se incluye seguimiento, genera una clave privada de 24 horas mediante el mismo servicio de enlaces y construye la URL con `PUBLIC_APP_URL/turnos/seguimiento#<token>`. Nunca registres la URL completa.
- Usa `WhatsAppChannel` para solicitar el aviso. El adaptador compartido se encarga de llamar a Cloud API. Conserva la `deduplicationKey` del evento y el `requestId` devuelto para actualizar el historial de Turnos. Revalida que el turno siga vigente y autorizado antes de reintentar.

## 4. Recibir confirmaciones

El webhook del canal compartido verifica el desafío en GET y valida la firma de los bytes originales en POST. Guarda los eventos antes de acusar recibo. La cola relaciona las confirmaciones con el negocio, la cuenta, la línea y el mensaje, incluso si llegan antes de la respuesta HTTP de Meta. Turnos deberá consumir `WhatsAppDeliveryChanged` y distinguir aceptación, envío, entrega, lectura y fallo.

Cuando el cliente cita un aviso de Turnos identificado, `WhatsAppMessageReceived` conserva el `ticketId`. Fuera del menú, una respuesta sin contexto queda en **Respuestas por asignar**. Si el cliente elige Turnos en el menú o el administrador asigna el mensaje a ese módulo sin una referencia concreta, `ticketId` es `null`. La asignación manual no cambia el estado del turno ni envía mensajes.

## 5. Verificar y activar

Comprueba que creación y llamado usan el emisor correcto. Los avisos de proximidad y los rellamados siguen en la simulación local. Verifica dos negocios, falta de consentimiento, baja, turno cerrado, enlace vencido, error del proveedor y un webhook repetido. Confirma que **Simular aviso** nunca contacta a Meta. Activa el modo real únicamente para el negocio piloto tras verificar una entrega. Para volver a simulación, deshabilita el emisor y detén los reintentos pendientes antes de cambiar de modo.
