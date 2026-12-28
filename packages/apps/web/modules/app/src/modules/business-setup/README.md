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
| `/business/setup/:businessId/integrations/whatsapp` | Simulación de línea, plantillas, avisos e historial. Prueba real de Cloud API para el negocio habilitado. |

Estas rutas utilizan la sesión de administrador (`business-access`). Sin sesión vigente, redirigen a `/business/access`.

## Configuración → Integraciones → WhatsApp

El administrador entra desde el directorio del negocio, el menú de configuración del dashboard o «Conectar WhatsApp» al terminar el alta si se asignó como responsable. El enlace anterior `?integration=whatsapp` redirige a la nueva pantalla. El servidor comprueba la sesión y la autorización sobre el negocio en cada lectura y acción. Abrir Integraciones no modifica el progreso del asistente.

### Prueba real de Cloud API

La tarjeta aparece al administrador cuando el servidor habilita el negocio para la prueba. Es independiente de la simulación y no activa avisos de Turnos ni de Pedidos. Antes de probar, el equipo técnico debe preparar la línea, el destinatario autorizado y las claves en el servidor, y suscribir el webhook de mensajes en Meta.

1. Envía un texto por WhatsApp desde la cuenta de prueba autorizada a la línea configurada. Usa datos ficticios.
2. Pulsa **Actualizar** para ver el último mensaje de prueba y su fecha en la zona horaria del negocio.
3. Si la línea está lista, el servidor permite responder y todavía no hay un envío para ese mensaje, revisa el texto fijo «Recibimos tu mensaje de prueba en Necto.» y pulsa **Responder por WhatsApp**. Esta acción solicita un envío real.
4. Pulsa **Actualizar** para consultar el estado. «Aceptada por Meta» indica que el proveedor recibió la solicitud. «Entregada» y «Leída» requieren la confirmación correspondiente. Ante un envío sin confirmar, consulta su estado antes de continuar.

La tarjeta consulta `GET /business-setup/businesses/:businessId/integrations/whatsapp/cloud-test` al abrir la pantalla de WhatsApp y al actualizar. Si recibe `enabled: false`, queda oculta. Solo el botón de respuesta ejecuta `POST` en la misma ruta con el identificador de la entrada visible (`{ id }`). El servidor determina el destinatario y el texto. El navegador no solicita números ni credenciales de Meta y no guarda el mensaje en almacenamiento local.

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
