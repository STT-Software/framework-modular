# Módulo business-dashboard (frontend)
El **dashboard general del administrador** y el **marco de la aplicación del negocio** (`BusinessAppShell`: navegación lateral, barra superior, búsqueda ⌘K, actividad, cuenta y avisos).
El diseño sale de la referencia `necto-dashboard-admin` (carpeta `referencias html/`, ignorada por git), **sin** sus controles de demostración («Probar perfiles», datos de ejemplo, «maqueta»). Todo lo que muestra lo cuenta el servidor
(`necto-api`, módulos `business-dashboard` y `turnos`; contrato en su README).
## Rutas
| Ruta | Pantalla |
|------|----------|
| `/business/app/:businessId` | Resumen del negocio con los módulos configurados y los indicadores de Turnos cuando está listo. |
| `/business/app/:businessId/modules` | «Mis módulos». |
Tras iniciar sesión o guardar Turnos o Pedidos, el administrador entra al dashboard si la base y todos sus módulos configurables están listos. Si el servidor devuelve `entry: "setup"`, vuelve al directorio de módulos (`/business/setup/:id`) para elegir qué configurar. Los módulos asignados sin configuración disponible se consultan en ese directorio.
## Dependencias entre módulos
- `business-access` (por su `index.ts`): sesión, `AccessError`.
- `businesses` (por su `index.ts`): `categoryLabel`.
- `turnos` y `orders-config` reutilizan desde aquí el marco del espacio de trabajo del módulo.
## Notas
- Estilos de la referencia con prefijo `nd-` (`styles/business-app.css`), con modo oscuro y `prefers-reduced-motion`. El cliente llama a `/api/dashboard` (proxy de Vite).
- Sin pruebas automáticas del frontend; se verificó a mano en el navegador contra el backend real.
