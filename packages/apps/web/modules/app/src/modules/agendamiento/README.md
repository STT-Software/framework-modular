# Agendamiento (frontend)

El administrador configura la atención por citas, habilita operadores y abre la operación del negocio. La agenda, el equipo y las citas usan datos de `necto-api`. La referencia visual es `referencias html/necto-agendamiento.html`.

## Rutas y acceso

| Ruta | Uso |
|------|-----|
| `/business/agendamiento/:businessId/:step?` | Asistente de configuración, disponible para el administrador. |
| `/business/app/:businessId/agendamiento/:section?/:appointmentId?` | Operación del administrador, desde el dashboard o «Mis módulos». |
| `/business/operator/:businessId/agendamiento/:section?/:appointmentId?` | Operación por asignación de operador. El acceso por correo abre la primera vista autorizada. |

Ambos roles usan la sesión de `business-access`. El backend valida el rol, el negocio y la disponibilidad del módulo. Para los operadores aplica además las vistas habilitadas y los profesionales asignados. [Acceso por correo](../business-access/README.md)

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
