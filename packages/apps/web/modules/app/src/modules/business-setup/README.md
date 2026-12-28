# Módulo business-setup (frontend)

Configuración inicial (base) de un negocio para su **administrador** (quien accede mediante código OTP por correo). Todo lo relacionado con autorización, módulos asignados y validación de horarios es definido por el servidor (`necto-api`, módulo `business-setup`).

El MVP ofrece Turnos y Pedidos. Las asignaciones históricas ocultas no aparecen en el horario ni en la revisión y no cuentan como configuración pendiente.

## Rutas

| Ruta | Pantalla |
|------|----------|
| `/business/setup` | Entrada: si la persona administra un solo negocio lo abre; si no, redirige a `/business/access`. |
| `/business/setup/:businessId` | Directorio del espacio del negocio: estado de la configuración base y módulos asignados. |
| `/business/setup/:businessId/:step` | Asistente de 4 pasos para `data`, `schedule`, `category` o `review`. |
| `/business/setup/:businessId/integrations` | Directorio de integraciones del negocio. |
| `/business/setup/:businessId/integrations/whatsapp` | Respuestas por asignar, menú de bienvenida, permisos de mensajería, prueba real de Cloud API y simulación de línea, plantillas, avisos e historial. |

Estas rutas utilizan la sesión de administrador (`business-access`). Sin sesión vigente, redirigen a `/business/access`.

## Configuración → Integraciones → WhatsApp

El administrador entra desde el directorio del negocio, el menú de configuración del dashboard o «Conectar WhatsApp» al terminar el alta si se asignó como responsable. El enlace anterior `?integration=whatsapp` redirige a la nueva pantalla. El servidor comprueba la sesión y la autorización sobre el negocio en cada lectura y acción. Abrir Integraciones no modifica el progreso del asistente.

### Respuestas por asignar

La tarjeta aparece si el negocio tiene una línea vinculada. Reúne los mensajes que requieren una decisión del administrador sobre su destino. Funciona de forma independiente de la prueba de Cloud API y de la simulación.

1. Pulsa **Actualizar respuestas** para consultar los pendientes. Cada fila muestra el remitente enmascarado, la fecha y hora del negocio, el texto y, cuando corresponde, la indicación de que cita otro mensaje.
2. Pulsa **Revisar** para leer el texto disponible. Elige un módulo entre los que habilita el servidor para el negocio. Si no hay módulos disponibles, puedes leer el mensaje y dejarlo pendiente.
3. Pulsa **Confirmar asignación**. La respuesta se dirige al módulo elegido. Esta acción no envía mensajes al cliente ni vincula el texto a un turno o pedido concreto. **Cancelar** o la tecla Escape cierran el diálogo sin guardar.

La marca **Solicita asesor** identifica una conversación que requiere atención humana. Cuando agrupa varios mensajes, se muestra la cantidad y los últimos textos. Al revisarla puedes asignar la conversación completa a un módulo o elegir **Cerrar conversación** y después **Confirmar cierre**. Ambas decisiones afectan a todo el grupo. Cerrar retira la solicitud de los pendientes sin enviar un mensaje al cliente.

La tarjeta muestra el total y hasta 20 entradas. Tras confirmar, vuelve a consultar la lista para incorporar la siguiente. Si otro administrador resolvió el mensaje o cambió la configuración, avisa del conflicto y actualiza la lista sin repetir la acción. Si se pierde la confirmación, usa **Actualizar respuestas** antes de continuar.

El cliente usa la sesión del administrador para consultar `GET /business-setup/businesses/:businessId/integrations/whatsapp/pending`. La asignación ejecuta `POST` en esa ruta con el sufijo `/:id/assign` y el cuerpo `{ "module": "turnos" }` o `{ "module": "pedidos" }`. El cierre usa `POST` con el sufijo `/:id/close` y el cuerpo `{}`. Al salir de la pantalla o cambiar de negocio se descartan las respuestas y la selección en memoria.

### Menú de bienvenida

El administrador puede consultar el saludo y las opciones que devuelve el servidor para su negocio, incluso sin línea vinculada. **Menú** vuelve a mostrar las opciones, **Asesor** solicita atención humana y **Finalizar** cierra la conversación. El contexto se conserva hasta 24 horas sin actividad. Elegir un módulo no crea turnos ni pedidos.

- **Probar sin enviar** abre una conversación de prueba. Escribe «Hola» en **Mensaje de prueba** y pulsa **Probar mensaje**. Continúa con los botones que aparezcan o escribe texto libre. La vista muestra el estado que devuelve el servidor en cada paso e indica cuándo no hay respuesta automática. Sin módulos habilitados todavía puedes probar la opción de asesor.
- Usa datos ficticios. La prueba acepta hasta 20 entradas, con un máximo de 300 caracteres por texto. **Reiniciar** borra el historial de la prueba y permite empezar otra vez. **Cerrar prueba**, salir de la pantalla o cambiar de negocio también lo descartan. La prueba no envía mensajes por WhatsApp ni modifica la activación del menú.
- El menú empieza desactivado. **Activar menú** requiere que el servidor indique que el piloto está preparado y que haya al menos un módulo habilitado. Tras **Confirmar activación**, los mensajes nuevos pueden generar respuestas automáticas reales **solo a los teléfonos de prueba autorizados**. La activación por sí sola no envía mensajes. Para detener las respuestas, pulsa **Desactivar menú** y confirma. Puedes hacerlo aunque la línea o los módulos ya no estén disponibles.

La web consulta `GET /business-setup/businesses/:businessId/integrations/whatsapp/menu`. La activación y desactivación usan `PUT` en la misma ruta con el campo booleano `enabled`. Cada paso de la prueba llama a `POST` con el sufijo `/preview` y el historial completo de entradas en `messages`. Cada entrada contiene `text` o el identificador de la opción en `choice`. El navegador conserva el historial solo en memoria.

### Prueba real de Cloud API

La tarjeta aparece al administrador cuando el servidor habilita el negocio para la prueba. Es independiente de la simulación y no activa avisos de Turnos ni de Pedidos. Antes de probar, el equipo técnico debe preparar la línea, el destinatario autorizado y las claves en el servidor, y suscribir el webhook de mensajes en Meta.

1. Envía un texto por WhatsApp desde la cuenta de prueba autorizada a la línea configurada. Usa datos ficticios.
2. Pulsa **Actualizar** para ver el último mensaje de prueba y su fecha en la zona horaria del negocio. Si el menú procesó la entrada, la tarjeta muestra su resultado debajo del mensaje. Puede indicar «Menú de bienvenida», «Asignado a Turnos», «Asignado a Pedidos», «Asesor solicitado», «Conversación finalizada» o «Baja de mensajes». En esos casos se bloquea la respuesta manual, aunque aún no haya confirmación de entrega.
3. Si el mensaje no tiene resultado del menú ni envío previo, la línea está lista y el servidor permite responder, revisa el texto fijo «Recibimos tu mensaje de prueba en Necto.» y pulsa **Responder por WhatsApp**. Esta acción solicita un envío real.
4. Pulsa **Actualizar** para consultar el estado. «Aceptada por Meta» indica que el proveedor recibió la solicitud. «Entregada» y «Leída» requieren la confirmación correspondiente. Ante un envío sin confirmar, consulta su estado antes de continuar.

La tarjeta consulta `GET /business-setup/businesses/:businessId/integrations/whatsapp/cloud-test` al abrir la pantalla de WhatsApp y al actualizar. Si recibe `enabled: false`, queda oculta. Solo el botón de respuesta ejecuta `POST` en la misma ruta con el identificador de la entrada visible (`{ id }`). El servidor determina el destinatario y el texto. El navegador no solicita números ni credenciales de Meta y no guarda el mensaje en almacenamiento local.

### Permisos de mensajería

Cada mensaje del cliente abre una ventana de 24 horas para responder. Los avisos requieren autorización para la finalidad correspondiente y una plantilla aprobada. Si el cliente escribe **BAJA** o **STOP**, se bloquean todos los envíos a ese contacto.

1. Abre **Permisos de mensajería** con la sesión de administrador del negocio. Escribe el teléfono en formato internacional E.164, con `+`, código de país y número, sin espacios ni guiones. Pulsa **Consultar permisos**.
2. Revisa el contacto enmascarado, el bloqueo o la ventana de respuesta y los permisos de cada finalidad. La fecha y la fuente aparecen cuando existen. Los horarios se muestran en la zona del negocio.
3. Para retirar un permiso concedido, pulsa **Revocar permiso de Turnos** o **Revocar permiso de Pedidos** y confirma la revocación. Para bloquear todos los envíos a ese contacto, incluso si no hay permisos previos, pulsa **Registrar baja total** y después **Confirmar baja total**. Si la baja ya está registrada, no se ofrecen cambios. Esta pantalla no permite otorgar permisos.

El apartado solo consulta al pulsar el botón. Usa `POST /business-setup/businesses/:businessId/integrations/whatsapp/permissions/lookup` con `phone`. Tras confirmar, usa `POST` en `/permissions/revoke` bajo la misma integración con `phone` y `purpose` (`turnos`, `pedidos` o `all`). El teléfono no aparece en la URL ni se guarda en el almacenamiento del navegador. **Nueva consulta**, plegar la sección o salir del negocio descartan el número y los resultados. Si la confirmación falla, vuelve a consultar antes de repetir la acción.

### Simulación

El modo de prueba usa una línea ficticia. No solicita el teléfono del dueño, el de contacto del negocio ni los datos de clientes. Tampoco autoriza cuentas de Meta, envía mensajes o registra plantillas externas. **La demo es independiente de la operación de los módulos.** Los avisos por evento son preferencias para el ensayo. No generan envíos automáticos.

- Conecta, comprueba, desconecta o reconecta la línea. La vista muestra el nombre, número, estado y última comprobación en la zona horaria del negocio.
- El servidor ofrece eventos de los módulos asignados, incluso si su configuración está pendiente. Con solo Turnos se pueden editar «Turno creado» y «Turno llamado». Pedidos aporta «Pedido confirmado» y «Pedido listo para recoger». Sin módulos se mantiene la gestión de la línea.
- El lápiz permite editar el texto local de cada plantilla y probar las variables opcionales `{{negocio}}` y `{{codigo}}` en la vista previa. El límite es de 500 caracteres. Usa únicamente datos de ejemplo.
- Una prueba manual requiere la línea conectada y se registra aunque el aviso del evento esté apagado. El historial conserva las últimas 20 acciones del negocio. Al desconectar se mantienen las preferencias.
- El cliente usa la sesión del administrador y la versión devuelta por la API. Un conflicto o una respuesta incierta exige recargar antes de repetir el cambio. Los borradores sin guardar se descartan cuando se sale de la pantalla.

La [API de la demo](../../../../../../../services/necto-api/README.md#configuración--integraciones--whatsapp) controla `NECTO_WHATSAPP_DEMO`. Está activa por defecto en desarrollo y pruebas, y desactivada con `NODE_ENV=production`. Al desactivarla, la sección de simulación ofrece un enlace a WhatsApp Manager y oculta los controles de la demo. La prueba real tiene su propia habilitación.

## Estructura visual

Tanto el directorio de módulos como el asistente de 4 pasos comparten el mismo marco (`BusinessWorkspaceShell`) sin saltos de interfaz y siguen el sistema editorial de Necto con estilos aislados en `styles/business-setup.css` (sin depender de `css/business-configuration.css`) y componentes de `src/elements/`.

## Los 4 pasos

1. **Datos del negocio (`data`)**: logo del negocio (PNG, JPG o WebP de hasta 10 MB; el navegador optimiza a un máximo de 256 px antes de subir), información general, contacto, moneda y zona horaria de solo lectura, y acceso rápido para revisar la categoría.
2. **Horarios (`schedule`)**: pestaña «Negocio» y una pestaña por módulo asignado. Cada módulo puede heredar el horario base o definir su propio horario con múltiples franjas por día y atajos rápidos.
3. **Tipo de negocio (`category`)**: confirmación o ajuste de la categoría principal. La opción «Otro / Personalizado» solicita una descripción. Si el negocio tiene **Turnos**, permite seleccionar el perfil de atención y previsualizar las filas sugeridas.
4. **Revisión (`review`)**: resumen de identidad, horario base y módulos asignados antes de ejecutar «Guardar configuración base». Al guardar, el diálogo de confirmación devuelve al directorio de módulos.

## Guardado y recuperación

- Cada paso guarda sus cambios en el servidor al avanzar (y al retroceder si son válidos). Recargar la página o volver en otra sesión recupera el avance desde el servidor.
- Si existen errores de validación, el asistente lleva automáticamente al paso correspondiente y enfoca el campo o franja horaria afectada.
- Los borradores viven exclusivamente en `businessSetupStore` (MobX), sin persistencia en `localStorage` ni `sessionStorage`.

## Dependencias entre módulos

- `business-access`: sesión del administrador (`adminAccessStore`), `AccessError` y tipos.
- `businesses`: catálogo de módulos (`moduleInfo`), `categoryLabel` y tipos `ModuleId` y `CategoryId`.
- `business-dashboard`: `useDashboardReady` para mostrar el acceso al dashboard cuando el espacio está preparado.
- `turnos` aporta `turnosSetupPath`. «Configurar» abre el asistente pendiente sin imponer un paso. «Revisar configuración» abre la revisión del módulo preparado.
- `agendamiento/public.ts`: rutas de configuración y operación resueltas en `moduleNavigation.ts`.
- `workspace`: soporte y notificaciones integrados mediante `BusinessWorkspaceShell`.

## Estructura de archivos

```
business-setup/
├── index.ts                         Puerta pública del módulo y definición de ruta
├── public.ts                        Rutas de Integraciones y WhatsApp para otros módulos
├── integrations/                    Vistas, editor, cliente de estado y pruebas de WhatsApp
├── api/businessSetupApi.ts          Cliente HTTP de /business-setup
├── stores/businessSetup.store.ts    Estado, borradores, validación y guardado (MobX)
├── schedule.ts                      Reglas de horarios y formato legible
├── moduleNavigation.ts              Rutas de configuración y operación por módulo
├── types.ts  initials.ts            Tipos del contrato e iniciales del negocio
├── pages/BusinessSetupPage.tsx      Contenedor unificado con BusinessWorkspaceShell y rutas
├── components/                      ModulesView, Wizard, DataPanel, SchedulePanel, CategoryPanel, ReviewPanel, SavedDialog, ModuleIcon, categories
└── styles/business-setup.css        Estilos editoriales unificados (prefijo `bs-`)
```
