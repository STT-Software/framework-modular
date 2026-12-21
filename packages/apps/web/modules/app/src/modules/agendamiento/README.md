# Agendamiento (frontend)

El administrador configura la atención por citas, habilita operadores y abre la operación del negocio. La agenda, el equipo y las citas usan datos de `necto-api`. La referencia visual es `referencias html/necto-agendamiento.html`.

## Rutas y acceso

| Ruta | Uso |
|------|-----|
| `/agendamiento/reservar/:businessId` | Reserva pública del cliente, sin sesión. |
| `/business/agendamiento/:businessId/:step?` | Asistente de configuración, disponible para el administrador. |
| `/business/app/:businessId/agendamiento/:section?/:appointmentId?` | Operación del administrador, desde el dashboard o «Mis módulos». |
| `/business/operator/:businessId/agendamiento/:section?/:appointmentId?` | Operación por asignación de operador. El acceso por correo abre la primera vista autorizada. |

El administrador y el operador usan la sesión de `business-access`. El backend valida el rol, el negocio y la disponibilidad del módulo. Para los operadores aplica además las vistas habilitadas y los profesionales asignados. [Acceso por correo](../business-access/README.md)

## Reservas públicas

El administrador y los operadores pueden usar «Copiar enlace de reservas» desde la operación. El enlace abre `PublicBookingPage` sin solicitar inicio de sesión. El negocio debe estar activo, tener Agendamiento habilitado y haber publicado al menos un profesional.

El cliente selecciona profesional, fecha y hora, e ingresa nombre, teléfono y servicio o motivo. Las notas son opcionales. La fecha mínima se calcula en la zona horaria del negocio. La duración corresponde a la regla publicada. «Presencial y virtual» permite elegir una de las dos modalidades. Las demás reglas fijan la modalidad.

`publicBookingApi.ts` usa el proxy `/api/agendamiento` o `VITE_AGENDAMIENTO_API_URL` sin cookies ni Bearer. Consulta `/agendamiento/public/:businessId` y `/slots` y envía la reserva a `/appointments`. Ante un cruce, el formulario actualiza las horas y conserva los datos escritos. Una cita nueva queda pendiente de confirmación y aparece en Agenda y Calendario. La pantalla de comprobante permite iniciar otra reserva.

Si se pierde la respuesta al pulsar «Reservar cita», conserva la hora y los datos y vuelve a pulsar el botón. La página envía la misma clave al servidor para recuperar el comprobante original. Ese comprobante acredita la recepción de la solicitud, incluso si el negocio ya cambió el estado de la cita.

La pestaña guarda temporalmente en `sessionStorage` la clave por negocio, el profesional, la fecha, la hora, la modalidad y una huella de la solicitud. No guarda nombre, teléfono, servicio ni notas. Después de una recarga, vuelve a escribir los mismos datos para verificar la reserva pendiente, aunque su hora ya no se ofrezca como libre. Esta recuperación tras recargar requiere almacenamiento de sesión y Web Crypto en un contexto seguro. Si el almacenamiento está bloqueado, el reintento sigue funcionando en la página abierta.

Al cambiar la selección o los datos de una solicitud enviada, confirmar la reserva, iniciar otra o detectar un cruce real, se descarta la clave anterior. Si otra persona ocupó la franja, el formulario actualiza los horarios y conserva los datos del cliente.

## Configuración

El asistente guarda el borrador al pasar de un paso a otro y retoma el paso guardado al reabrir la configuración sin indicar uno en la URL.

| Paso | Qué se configura |
|------|------------------|
| `profile` | Perfil de atención del negocio. |
| `professionals` | Profesionales, especialidad, duración de bloque y franjas semanales. El horario efectivo del módulo sugiere la disponibilidad inicial. |
| `rules` | Duración y modalidad de las citas. Se guardan las preferencias de recordatorios, cancelación y reprogramación por WhatsApp. |
| `operators` | Accesos por correo, profesionales asignados y al menos una vista operativa para cada operador nuevo. |
| `review` | Resumen y guardado final para habilitar el módulo. |

La configuración publicada conserva el acceso operativo mientras se actualiza y requiere al menos un profesional. Si una revisión anterior entra en conflicto con la guardada, el asistente permite recargar los datos. La base del negocio conserva sus propios datos y horarios. [Configuración base](../business-setup/README.md)

## Operación

La navegación incluye `home`, agenda semanal (`agenda`), calendario mensual y diario (`calendar`), creación de citas (`create`), analítica (`analytics`) y disponibilidad (`availability`). El administrador ve también el equipo (`team`) y tiene un atajo al asistente.

- Agenda permite buscar por nombre, servicio o teléfono y filtrar por profesional y estado. En el calendario diario se puede seleccionar una franja libre para iniciar la cita.
- El servidor limita el detalle (`detail/:appointmentId`) a las citas accesibles. Un operador con permiso de crear también puede consultar el detalle de sus propias citas dentro de sus asignaciones.
- En el detalle se puede confirmar, completar, cancelar, marcar inasistencia o reprogramar según el estado, el rol y los permisos. Cancelar y marcar una inasistencia liberan la franja.
- Al editar la disponibilidad de un profesional, el servidor comprueba la revisión y rechaza un cambio que dejaría citas vigentes fuera de horario. Los horarios se muestran en la zona horaria del negocio.
- Analítica filtra por periodo y profesional y exporta agregados diarios a CSV.

Quedan pendientes la bandeja de chats, los recordatorios y las solicitudes de clientes por WhatsApp, y la fidelización.

## Código y API

- [`public.ts`](public.ts) registra el módulo y exporta las rutas que usan `business-setup` y `business-dashboard`.
- [`AgendamientoSetupPage.tsx`](AgendamientoSetupPage.tsx) reúne el asistente. El editor semanal de `components/` se usa también desde la operación.
- [`api.ts`](api.ts) y [`operation/api.ts`](operation/api.ts) usan `/api/agendamiento` mediante Vite o `VITE_AGENDAMIENTO_API_URL` en otros entornos. [Contrato de `necto-api`](../../../../../../../services/necto-api/README.md#agendamiento--configuración-administrativa)
- `business-access` aporta la sesión, `business-dashboard` el marco de operación y los componentes comunes, `businesses` las iniciales y `workspace` los controles de soporte.
