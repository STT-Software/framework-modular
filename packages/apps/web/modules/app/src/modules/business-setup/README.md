# Módulo business-setup (frontend)

Configuración inicial (base) de un negocio para su **administrador** (quien accede mediante código OTP por correo). Todo lo relacionado con autorización, módulos asignados y validación de horarios es definido por el servidor (`necto-api`, módulo `business-setup`).

El MVP ofrece Turnos y Pedidos. Las asignaciones históricas ocultas no aparecen en el horario ni en la revisión y no cuentan como configuración pendiente.

## Rutas

| Ruta | Pantalla |
|------|----------|
| `/business/setup` | Entrada: si la persona administra un solo negocio lo abre; si no, redirige a `/business/access`. |
| `/business/setup/:businessId` | Directorio del espacio del negocio: estado de la configuración base y módulos asignados. |
| `/business/setup/:businessId/:step` | Asistente de 4 pasos: `data`, `schedule`, `category` o `review`. |

Estas rutas utilizan la sesión de administrador (`business-access`). Sin sesión vigente, redirigen a `/business/access`.

## Preparar WhatsApp

El acceso «Preparar WhatsApp» abre una guía opcional en `/business/setup/:businessId?integration=whatsapp`. Solo se monta después de que el servidor permita consultar el negocio como administrador. Se puede abrir incluso antes de guardar la base, con solo Turnos o sin módulos. El dueño que se asignó como administrador llega a esta guía desde «Conectar WhatsApp» tras crear el negocio.

La guía enlaza a WhatsApp Manager para revisar las líneas de la empresa. Aún no conecta con Meta, guarda números ni envía mensajes. Cerrar la guía devuelve al directorio del negocio sin cambiar su progreso. El teléfono de contacto de la configuración base es independiente de la línea que autorice el administrador.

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
├── api/businessSetupApi.ts          Cliente HTTP de /business-setup
├── stores/businessSetup.store.ts    Estado, borradores, validación y guardado (MobX)
├── schedule.ts                      Reglas de horarios y formato legible
├── moduleNavigation.ts              Rutas de configuración y operación por módulo
├── types.ts  initials.ts            Tipos del contrato e iniciales del negocio
├── pages/BusinessSetupPage.tsx      Contenedor unificado con BusinessWorkspaceShell y rutas
├── components/                      ModulesView, Wizard, DataPanel, SchedulePanel, CategoryPanel, ReviewPanel, SavedDialog, ModuleIcon, categories
└── styles/business-setup.css        Estilos editoriales unificados (prefijo `bs-`)
```
