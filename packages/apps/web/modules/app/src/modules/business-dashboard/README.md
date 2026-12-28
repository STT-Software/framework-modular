# Módulo business-dashboard (frontend)
El **dashboard general del administrador** y el **marco de la aplicación del negocio** (`BusinessAppShell`: navegación lateral, barra superior, búsqueda ⌘K, actividad, cuenta y avisos).
El diseño sale de la referencia `necto-dashboard-admin` (carpeta `referencias html/`, ignorada por git), **sin** sus controles de demostración («Probar perfiles», datos de ejemplo, «maqueta»). Todo lo que muestra lo cuenta el servidor
(`necto-api`, módulos `business-dashboard` y `turnos`; contrato en su README).
## Rutas
| Ruta | Pantalla |
|------|----------|
| `/business/app/:businessId` | Resumen del negocio con los módulos configurados y los indicadores de Turnos cuando está listo. |
| `/business/app/:businessId/modules` | Vista «Mis módulos» del dashboard para abrir los módulos listos. |

Tras iniciar sesión o guardar Turnos o Pedidos, el administrador entra al dashboard si la base y los módulos configurables están listos. Si el servidor devuelve `entry: "setup"`, vuelve al directorio `/business/setup/:businessId` para elegir qué configurar. El directorio ofrece acceso a cada módulo que ya está listo, incluso mientras queden otros pendientes. Los indicadores del resumen general provienen de Turnos cuando está listo.

En «Resumen» y «Mis módulos», quien administra ese negocio puede abrir **Configuración → Integraciones** y elegir WhatsApp. El menú contraído conserva el acceso junto a «Ajustes». El enlace requiere una asignación de administrador para el negocio actual y se oculta a operadores. La pantalla también está disponible desde la configuración inicial del negocio.

## Dependencias entre módulos
- `business-access` (por su `index.ts`): sesión, `AccessError`.
- `business-setup/public.ts` aporta `integrationsPath` para abrir las integraciones del negocio.
- `businesses` (por su `index.ts`): `categoryLabel`.
- `businesses/public.ts` comparte el catálogo visual con el asistente de negocios. Agendamiento permanece oculto en el MVP.
- `workspace` aporta el menú y el widget de soporte.
- Turnos, Pedidos y Agendamiento reutilizan `BusinessAppShell` en operación. [Turnos](../turnos/README.md) · [Pedidos](../orders-config/README.md) · [Agendamiento](../agendamiento/README.md)
## Notas
- Los estilos `nd-` viven en `styles/business-app.css` y admiten modo oscuro y `prefers-reduced-motion`.
- La web usa `/api/dashboard` para el resumen y `/api/turnos` para la actividad de Turnos. En otros entornos se pueden definir `VITE_DASHBOARD_API_URL` y `VITE_TURNOS_API_URL`. [Contrato de `necto-api`](../../../../../../../services/necto-api/README.md#módulo-business-dashboard)
