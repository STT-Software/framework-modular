# Conectar el seguimiento de Turnos a WhatsApp

**Estado actual**. Turnos simula los avisos en MongoDB. La simulación funciona sin credenciales. El envío real, la gestión de consentimiento y el webhook de entrega están pendientes de implementación. Añadir variables de entorno por sí solo no activa ningún envío. Esta guía propone **WhatsApp Cloud API de Meta** como proveedor para los avisos de turnos. Las encuestas usan otro flujo.

## 1. Preparar el número del negocio

1. Crea o selecciona una aplicación en Meta for Developers y agrega WhatsApp. Empieza con el número de prueba y un destinatario de prueba autorizado. Para producción, vincula la cuenta de WhatsApp Business (WABA) y registra el número emisor. Consulta la [guía de la plataforma](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview) y la [colección oficial de Cloud API](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api).
2. Registra por separado el identificador de la aplicación, el de la WABA y el del número emisor. Puedes consultar los números con `GET /{WABA_ID}/phone_numbers`. El identificador del número es el que usa la ruta de envío.
3. Para producción, asigna al usuario del sistema los activos del negocio y genera un token con `whatsapp_business_messaging` para mensajería. Usa `whatsapp_business_management` cuando corresponda administrar la cuenta o las plantillas. Si Necto incorpora cuentas de terceros, revisa los requisitos de [Embedded Signup y aprobación de la aplicación](https://www.postman.com/meta/whatsapp-business-platform/documentation/du6gzjv/embedded-signup).
4. Registra la autorización del cliente para recibir estos avisos, con fecha, origen y mecanismo de baja. Vuelve a comprobarla antes de enviar. Introducir el teléfono al crear el turno no acredita permiso. Consulta la [política de WhatsApp Business](https://business.whatsapp.com/policy).

## 2. Configuración propuesta en necto-api

Solo `PUBLIC_APP_URL` se usa ya en la aplicación para otros enlaces. Las claves `WHATSAPP_*` de este ejemplo requieren implementar lectura y validación. Guarda los secretos en el gestor de secretos del servidor. Exclúyelos de Git, los registros y las variables `VITE_*`.

```dotenv
PUBLIC_APP_URL=https://app.example.com
WHATSAPP_MODE=simulation
WHATSAPP_GRAPH_VERSION=<version-vigente-validada>
WHATSAPP_APP_ID=<id-aplicacion>
WHATSAPP_APP_SECRET=<secreto-de-la-aplicacion>
WHATSAPP_VERIFY_TOKEN=<valor-aleatorio-del-webhook>
```

Cada negocio necesita una asociación propia en el backend. Ejemplo de estructura propuesta, con una referencia al secreto del emisor.

```json
{
  "businessId": "<id-del-negocio>",
  "enabled": false,
  "wabaId": "<id-de-la-cuenta>",
  "phoneNumberId": "<id-del-numero>",
  "accessTokenRef": "<referencia-del-token-en-el-gestor-de-secretos>",
  "language": "es",
  "templates": {
    "created": "turno_creado",
    "approaching": "turno_cercano",
    "next": "turno_siguiente",
    "called": "turno_llamado",
    "recalled": "turno_rellamado"
  }
}
```

Resuelve el emisor desde el `businessId` del evento confirmado. Ante un negocio sin configurar o sin permiso para el número, bloquea el envío y registra el motivo. Evita usar credenciales de otro negocio como respaldo.

## 3. Preparar plantillas y envío

En WhatsApp Manager solicita la aprobación de las plantillas transaccionales y guarda el nombre, idioma y orden de parámetros aprobados para cada evento. Los nombres anteriores son ejemplos. Para `approaching`, una propuesta sería «Tu turno es {{1}} en {{2}}. Ahora atendemos {{3}}. Estimamos que te toca en {{4}} minutos». Define también una variante para cuando todavía no hay una atención en curso o la espera es desconocida. [Ejemplo oficial de envío de plantilla](https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text).

- Implementa el adaptador de [TrackingChannel](../packages/services/necto-api/src/modules/turnos/domain/tracking.ts) y configura su selección en [TurnosModule](../packages/services/necto-api/src/modules/turnos/turnos.module.ts). Conserva `SimulatedWhatsAppChannel` como predeterminado y deja el botón **Simular aviso** siempre local.
- Usa el evento de [TurnosTrackingService](../packages/services/necto-api/src/modules/turnos/application/turnos-tracking.service.ts). Verifica consentimiento y teléfono con prefijo internacional, adapta el destinatario al formato del proveedor y utiliza los datos de `snapshot`. Si se incluye seguimiento, genera una clave privada de 24 horas mediante el mismo servicio de enlaces y construye la URL con `PUBLIC_APP_URL/turnos/seguimiento#<token>`. Nunca registres la URL completa.
- Envía un `POST` a `https://graph.facebook.com/{VERSION}/{PHONE_NUMBER_ID}/messages` con autorización Bearer del emisor, cuerpo JSON, `messaging_product=whatsapp`, `to`, `type=template` y `template` con nombre, idioma y parámetros. Guarda el identificador `wamid` como aceptación del proveedor. La confirmación de entrega llega por webhook.
- Antes de habilitar producción, reemplaza la dependencia exclusiva de eventos en memoria por una cola persistente. Deduplica por negocio, turno y `deduplicationKey`. Revalida que la posición o el llamado siga vigente antes de reintentar. Limita los reintentos a errores transitorios y trata los resultados inciertos sin duplicar avisos.

## 4. Recibir confirmaciones

Implementa una ruta HTTPS pública, por ejemplo `/webhooks/whatsapp`. Configura la misma URL en Meta. La ruta todavía no existe en Necto.

1. En GET verifica `hub.mode=subscribe` y `hub.verify_token` contra `WHATSAPP_VERIFY_TOKEN`. Solo si coinciden devuelve `hub.challenge`.
2. En POST valida `X-Hub-Signature-256` sobre el cuerpo original con el secreto de la aplicación antes de procesar la notificación. Sigue la [guía oficial de webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/).
3. Suscribe el campo `messages` y [vincula la aplicación a cada WABA](https://www.postman.com/meta/whatsapp-business-platform/request/c1ai24q/subscribe-to-your-waba) con `POST /{WABA_ID}/subscribed_apps`. Correlaciona número, negocio e identificador del mensaje. Procesa los estados de forma idempotente aunque se repitan o lleguen fuera de orden.

## 5. Verificar y activar

En pruebas, comprueba que los avisos de creación, dos personas por delante, siguiente puesto, llamado y rellamado usan el emisor correcto. Verifica dos negocios, falta de consentimiento, baja, turno cerrado, enlace vencido, error del proveedor y un webhook repetido. Confirma que **Simular aviso** nunca contacta a Meta. Activa el modo real únicamente para el negocio piloto tras verificar una entrega. Para volver a simulación, deshabilita el emisor y detén los reintentos pendientes antes de cambiar de modo.
