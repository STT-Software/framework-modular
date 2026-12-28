# Módulo workspace (frontend)

El **workspace de negocios**: la pantalla a la que llega el SuperAdmin cuando ya inició sesión y respondió u omitió la pregunta de bienvenida. Abre en el **inicio del workspace** (`/workspace`), un centro de bienvenida y configuración
conectado en tiempo real al portafolio de negocios y al asistente de Necto, y enlaza con el **directorio de negocios**
(`/workspace/businesses`) donde se consultan, filtran y gestionan los negocios reales del backend. El workspace es el marco
(layout) y las rutas; los datos, el asistente de creación y la ficha son del módulo [`businesses`](../businesses/README.md),
que importa por su puerta pública.

El diseño sale de la referencia visual `necto-workspace` (vive solo en la máquina de quien la tiene: `referencias html/`,
ignorada por git): marca y colores de Necto, tipografía DM Sans, tema claro/oscuro y la animación de la tienda.

Al crear un negocio se ofrece **Conectar WhatsApp** o **Ahora no**. La segunda opción vuelve al directorio. Con «Yo mismo», la primera abre una sesión de administrador y abre [Integraciones → WhatsApp](../business-setup/README.md#configuración--integraciones--whatsapp) en el negocio mediante `whatsAppSetupPath` de `business-setup/public.ts`. Si hay un responsable delegado, el dueño recibe instrucciones para revisar su invitación en Equipo y no obtiene una sesión de administrador.

Con «Yo mismo» se mantiene el acceso directo **Configurar negocio ahora**. Desde el directorio, la ficha, el selector superior y la sección colapsable **Acceso directo** de la barra lateral expandida (hasta tres negocios activos asignados al dueño), **Abrir negocio** entra como administrador sin código OTP. El menú de cuenta del negocio permite volver al workspace.

## Ruta

| Ruta | Pantalla |
|------|----------|
| `/workspace` | Inicio del workspace: bienvenida, barra del asistente de Necto, tarjetas de configuración y resumen de estado operativo. |
| `/workspace/businesses` | Directorio de negocios (lista real con filtros, exportación CSV o estado vacío animado). |
| `/workspace/businesses/new` | Crear un negocio (asistente de 3 pasos). |
| `/workspace/businesses/:id/edit` | Editar un negocio conservando su id. |
| `/workspace/profile` | Cuenta y seguridad, teléfono personal opcional, preferencias regionales y dispositivo de la sesión. |

Solo se entra con sesión de SuperAdmin **y** con el perfil de onboarding completo; esas dos puertas las pone la app, no el módulo
(`requiresSuperAdmin` y `requiresOnboardingCompleted` en su definición). Sin sesión lleva a `/super/login`; con sesión pero sin
perfil completo, a `/welcome`. La ruta `/acceso` muestra el selector de acceso, desde el que la tarjeta «Soy dueño» abre el inicio de sesión del SuperAdmin.

En el primer acceso con perfil pendiente, `/super/login` lleva a `/welcome` y luego a los pasos necesarios del perfil. Tras `/welcome/ready`, «Comencemos juntos» abre el workspace. Los accesos posteriores pasan por «El cruce». [Onboarding](../onboarding/README.md)

## Qué se ve

- **Inicio del workspace (`/workspace`):** vista centrada con saludo personalizado, barra central del **Asistente Necto** — que se oculta suavemente cuando el panel lateral del asistente está abierto para evitar dos entradas simultáneas, incluye barra compacta (*Recientes*, adjuntar archivo `+`, dictado por voz en vivo con Web Speech API y acceso directo al modo voz) y envía la pregunta al panel `WorkspaceAssistantPanel` —, cuadrícula 2×2 de tarjetas de configuración con fotografías de estudio 3D propias de Necto (`public/images/workspace-home/`: *Crea tu primer negocio* / *Agrega un nuevo negocio*, *Configura tus módulos*, *Equipo y accesos OTP* conectada a `BusinessDetailDialog`, y *Guías y tutoriales de Necto*) y una franja plegable de estado operativo (*Todo listo para operar en Necto*, persistida en `localStorage` bajo `ws_home_launch_hidden`) alimentada por `businessesStore.loadSwitcher()`.
- **Lateral flotante colapsable (`BaseAppSidebar`):**
  - Expandida: tarjeta flotante de `274 px` con logotipo, tarjeta de identidad ("Mi workspace"), secciones colapsables con `MenuSectionHeader` / `MenuItem` (*Inicio*, *Negocios* con contador, *Crear negocio*, *Acceso directo* cuando hay negocios activos asignados al dueño y *Mi perfil*), el remate decorativo de marca ("Todo empieza con una buena conexión.") y pie fijo con *Cerrar sesión*. En móviles actúa como cajón deslizante con `Backdrop`.
  - Contraída (modo riel, `BaseAppSidebar bareRail`): sin tarjeta, dos píldoras blancas flotantes. Centrada en altura, la del botón *Expandir* (círculo naranja en claro, índigo en oscuro) con *Inicio*, *Negocios* y *Crear negocio*; abajo *Mi perfil* y *Cerrar sesión*. La N de Necto (`WorkspaceRailMark`) ocupa la esquina superior izquierda en lugar del botón bento (`ToggleAppSidebar collapsedSlot`). Íconos simples dentro de cada píldora; la sección actual lleva un círculo gris suave, con punto de aviso y tooltips al pasar el cursor.
- **Barra superior flotante (`BaseAppHeader`):** botón bento para alternar la barra lateral (`ToggleAppSidebar`; con el lateral contraído, la esquina superior izquierda muestra la N y el botón de expandir va en el riel), **selector de negocios (`WorkspaceBusinessSwitcher`)** — muestra el contexto activo ("Mi workspace / Administración" o el negocio en edición) y despliega el portafolio sin filtros mediante `ShellDropdown` para volver al directorio, abrir la ficha completa de cualquier negocio, ir directo a su edición o crear uno nuevo —, ruta de navegación con `Breadcrumb` de Elements, indicador de rol (*Superadministrador*, visible desde `xl`), selector de tema animado (`ThemeToggleButton`), botón de acceso directo al **Asistente Necto** (`onToggleAssistant`, con estado activo `aria-pressed`), **menú de ayuda y soporte (`WorkspaceSupportDropdown`)** — tarjeta de tutoriales en `/ayuda#guias`, *Central de ayuda* en `/ayuda`, *Abrir Asistente Necto* que abre el panel lateral del asistente y contacto directo por WhatsApp —, **centro de notificaciones (`WorkspaceNotificationsDropdown`)** — avisos reales de primeros pasos, negocios pausados con acceso a su ficha y anuncio oficial de Necto, con estado leído/descartado persistido por cuenta en `localStorage` — y menú de cuenta (`ShellDropdown`) con iniciales y cierre de sesión. Los dos menús comparten el mismo contenedor y el mismo estilo minimalista: filas de ícono + texto sin cajas, naranja solo como acento (punto de no leído y contador), y las ilustraciones en tarjeta gris (anuncio de Necto, tutoriales). Las ilustraciones solo se colorean con clases `ws-art-*` (variables de `ws-art-scope`), así respetan el tema claro/oscuro. Todos los menús desplegables y la ficha compartida se cierran automáticamente al cambiar de ruta.
- **Panel lateral del asistente (`WorkspaceAssistantPanel`):** panel derecho integrado en `WorkspaceLayout` a través del slot opcional `rightPanel` de `BaseAppShell`. En escritorio (`xl+`) se acopla lado a lado como una tarjeta flotante de altura completa (`388 px`), en pantallas menores a `1280 px` se despliega como cajón deslizante derecho con fondo oscurecido, y desde `sm+` permite alternar a **modo expandido a pantalla completa** (con margen exterior y columna centrada de `680 px` para hilo y compositor; al cerrar vuelve al modo acoplado). Al iniciar una conversación nueva muestra un estado vacío centrado (*¿Por dónde empezamos?*) con el acceso superior *Recientes* y temas rápidos (`SUPPORT_QUICK_TOPICS`). Su compositor inferior incorpora menú `+` (adjuntar archivo/imagen, *Centro de ayuda* y *WhatsApp*), dictado por voz en vivo y **Modo voz** con tarjeta de consentimiento *Comparte tu micrófono* y escucha con ondas animadas. Incluye vista de historial **Conversaciones** agrupada por *Hoy*, *Ayer* y *Anteriores* con tiempos relativos compactos, reanudación con clic, eliminación individual y persistencia aislada por cuenta de SuperAdmin en `localStorage` (`ws_assistant_history_<id>`, hasta 30 hilos). Escucha `SUPPORT_WIDGET_EVENT` (`necto:open-support-widget`) despachado por `openSupportWidget` (compatible con `question`, `view: "chat" | "history"` y `action: "voice" | "attach"`).
- **Widget flotante de soporte (`WorkspaceSupportWidget`):** se mantiene exportado en `public.ts` junto con `openSupportWidget` para los demás shells de la aplicación (negocio, configuración de módulos y asistente de creación). Conserva su lanzador naranja arrastrable, buscador de preguntas frecuentes por categoría y chat local.
- **Directorio:** título, *Exportar CSV* (apagado hasta que haya negocios; descarga los de la vista filtrada), *Crear negocio*,
  buscador y filtros por industria y estado (apagados mientras no haya negocios), tarjetas con paginación y, si no hay ninguno,
  el estado vacío con la **tienda animada**. *Ver ficha completa* abre la ficha (Resumen, Módulos y Equipo) y *Editar* abre el asistente del negocio. El CSV se habilita cuando la vista filtrada tiene resultados. El directorio confirma el inicio de la descarga y permite cerrar los avisos de éxito y error.
- **Animación de la tienda:** al entrar, se arma (el edificio sube, el toldo cae, una línea se dibuja y el logotipo aparece) y
  después comienza un ciclo: la casa "respira", el toldo ondea, las fichas y el logotipo flotan, la chispa pulsa y la órbita punteada
  gira. El botón de la esquina del estado vacío repite la entrada. Las animaciones respetan `prefers-reduced-motion` y se pausan al ocultar la pestaña.
- **Mi perfil.** Se accede desde el menú lateral o el avatar. La pantalla muestra el correo, el teléfono personal opcional y la cantidad de negocios. Guardar el teléfono no vincula una línea comercial de WhatsApp ni modifica el contacto del negocio. Permite reintentar una consulta fallida y guardar el teléfono con el mismo servicio y validaciones del onboarding.

## Comportamiento a tener en cuenta

- El inicio muestra un indicador de carga mientras consulta los negocios y permite reintentar si falla. «Equipo y accesos OTP» abre la creación si la cuenta está vacía, la pestaña Equipo si hay un negocio o el directorio si hay varios.

- **Selector de negocios y ficha compartida:** `WorkspaceLayout` provee `WorkspaceDetailContext` y monta una única instancia de `BusinessDetailDialog` para todas las rutas `/workspace/*`. Tanto las tarjetas del directorio (*Ver ficha completa*) como el selector superior (`WorkspaceBusinessSwitcher`) abren la misma ficha; al pausar o reanudar se actualiza tanto el directorio como el selector (`businessesStore.replace`) y se anuncia en la región viva de `WorkspaceLayout`. El selector consulta su propia lista sin filtros (`businessesStore.loadSwitcher()`, hasta 50 negocios) sin afectar los filtros ni la paginación del directorio, y se invalida al crear o editar un negocio (`businessesStore.invalidate()`).
- **Eliminar un negocio desde la ficha:** el diálogo de confirmación vive en el módulo `businesses` y exige el nombre exacto. Al confirmar, `WorkspaceLayout` cierra la ficha (`closeBusinessDetail()`), quita el negocio de ambas listas sin otra llamada (`businessesStore.remove`, que descuenta `total`, `switcherTotal` y `count` y retrocede de página si quedó vacía), deja el aviso *Se eliminó "…" y se revocaron sus accesos.* en el directorio y lo anuncia en la región viva. El servidor hace el borrado lógico (`deletedAt`) y revoca los códigos y accesos del negocio.
- **Crear negocio** (el del inicio, el encabezado del directorio, el selector superior y el estado vacío) lleva a `/workspace/businesses/new`. Al editar, cancelar o elegir «Ahora no», vuelve al directorio (`/workspace/businesses`) donde se muestra el aviso que se puede cerrar; el estado real de la invitación al jefe está en la ficha, pestaña Equipo.
- Los **datos son del servidor**: cada superadmin ve solo sus negocios; uno ajeno o inexistente responde "no encontrado".
- Las preferencias regionales pertenecen a la cuenta en este navegador. El dictado usa la variante de español seleccionada. Las invitaciones y los códigos temporales muestran la hora según la región y zona elegidas. La hora de inicio de la conversación del asistente usa esa zona, en formato de 24 horas.
- **Cerrar sesión** no está en la referencia: se añadió porque el workspace no usa el `AppShell` de la app (que es donde estaba ese
  botón) y sin él no habría cómo salir.
- **Tema:** el botón usa el mismo `uiStore` que el resto de la app. La referencia abre en oscuro; aquí se respeta el tema de la app
  (claro por defecto).
- **Avatar:** las iniciales salen del usuario de la sesión. Sin nombre, `SA`.
- Si el módulo falla al cargar o al renderizar, `ModuleBoundary` lo contiene.

## Estructura

```
workspace/
├── index.ts                        Puerta pública: definición del módulo
├── paths.ts · initials.ts          Rutas (y la de editar por id) e iniciales del avatar
├── pages/
│   ├── WorkspaceHomePage.tsx       Inicio del workspace (`/workspace`): bienvenida, barra del asistente, tarjetas de configuración y resumen operativo
│   ├── WorkspacePage.tsx           Directorio de negocios (`/workspace/businesses`): filtros, tarjetas, aviso, exportar CSV y crear
│   ├── BusinessSetupPage.tsx       Crear (`/new`) y editar (`/:id/edit`): monta el asistente de `businesses`
│   └── ProfilePage.tsx             Cuenta y seguridad (`/workspace/profile`): identidad, teléfono, preferencias por cuenta y dispositivo activo
├── home/
│   ├── workspaceHomeSummary.ts     Cálculo puro de métricas, destinos de tarjetas y mensajes de estado operativo para el inicio
│   └── workspaceHomeSummary.test.ts Pruebas unitarias (Vitest) de `extractFirstName` y `buildWorkspaceHomeSummary`
├── profile/
│   ├── profileHelpers.ts           Formato de teléfono y detección de dispositivo
│   └── profileHelpers.test.ts      Pruebas unitarias (Vitest) de `profileHelpers`
├── components/
│   ├── WorkspaceLayout.tsx         Marco común: lateral, barra superior, región viva, `BusinessDetailDialog` único, `WorkspaceAssistantDock` flotante y `WorkspaceAssistantPanel` acoplado en `rightPanel`
│   ├── WorkspaceAssistantDock.tsx  Píldora flotante inferior de acceso rápido al Asistente Necto (oculta automáticamente si el panel derecho o la barra del Inicio están visibles)
│   ├── WorkspaceAssistantPanel.tsx Panel lateral derecho integrado del Asistente Necto para `/workspace/*` (acoplado en `xl+`, cajón deslizante en móvil/tablet)
│   ├── WorkspaceDetailContext.tsx  Contexto compartido para abrir/cerrar la ficha y exponer `isAssistantOpen` en `/workspace/*`
│   ├── WorkspaceSidebar.tsx        Lateral (Inicio, Negocios, Crear negocio y Mi perfil)
│   ├── WorkspaceTopbar.tsx         Barra superior, migas de pan, botón del Asistente Necto y menú de cuenta
│   ├── WorkspaceBusinessSwitcher.tsx      Selector superior de negocios (hub de portafolio con `businessesStore.loadSwitcher`)
│   ├── WorkspaceSupportDropdown.tsx       Menú desplegable de ayuda y soporte con enlaces al Centro de Ayuda, WhatsApp y el asistente
│   ├── WorkspaceSupportWidget.tsx         Widget flotante arrastrable de soporte
│   ├── WorkspaceNotificationsDropdown.tsx Centro de notificaciones conectado al portafolio de negocios y anuncio oficial de Necto
│   ├── workspaceArt.tsx                   Ilustraciones de los menús (notificaciones vacías, anuncio Necto, tutoriales) e íconos por tipo de aviso, en el lenguaje de las escenas de Necto
│   ├── BusinessCreated.tsx         Confirmación del alta, preparación opcional de WhatsApp y acceso según el responsable
│   ├── BusinessDirectory.tsx       Encabezado, filtros, tarjetas y paginación (datos del store de `businesses`)
│   └── BusinessEmptyState.tsx      Estado vacío editorial con fotografía de estudio 3D e invitación a crear el primer negocio
├── support/
│   ├── assistantPanelHelpers.ts      Funciones puras del panel lateral (título dinámico, hora `HH:mm`, composición con adjunto, dictado, envío con teclado, agrupación y persistencia por cuenta en `localStorage`)
│   ├── assistantPanelHelpers.test.ts Pruebas unitarias (Vitest) de los helpers del panel lateral
│   ├── useAssistantVoice.ts          Hook de dictado por voz (Web Speech API) y solicitud segura de permisos de micrófono
│   ├── supportEvents.ts            Evento y tipos compartidos entre el panel del workspace y el widget de otros shells
│   ├── supportKnowledge.ts         Base de preguntas frecuentes de Necto, temas rápidos, filtrado por categoría/consulta y respuestas locales del chat
│   └── supportKnowledge.test.ts    Pruebas unitarias (Vitest) de `filterSupportFaqs` y `replyToSupportQuestion`
└── styles/
    ├── workspace.css               Estilos (prefijo `ws-`) y animaciones, claro y oscuro
    └── support-widget.css          Animaciones y transiciones del widget flotante (prefijo `ws-support-`), con soporte para `prefers-reduced-motion`
```

## Dependencias

- **Backend:** el directorio usa `businesses` y el perfil lee y guarda el teléfono mediante la puerta pública de `onboarding`. Las preferencias regionales se leen y guardan mediante `super-admin-auth`.
- **Otros módulos**, solo por su puerta pública: `super-admin-auth` (`superAdminSessionStore`, para el nombre, el avatar y cerrar
  sesión), `businesses` (store, tarjetas, ficha y asistente) y `help` (ruta del Centro de Ayuda). El módulo `onboarding` usa `preloadWorkspacePage` para que el inicio del workspace esté listo al terminar la transición.
- **Elements:** `Button`, `Input`, `Select` y `Breadcrumb`, con el acabado del diseño por `className` o composición; no se tocó `src/elements/`.
- **Base común (`@/shell` y `@/brand`):** `BaseAppShell`, `BaseAppSidebar`, `BaseAppHeader`, `ToggleAppSidebar`, `ThemeToggleButton`, `ShellDropdown`, `MenuSectionHeader`, `MenuItem`, `PanelToggleIcon`, `NectoLogo`, `uiStore`, `PageMeta` y `cn`.
- **Fuente:** DM Sans (`@fontsource/dm-sans`, subset latin), cargada una sola vez en `src/app/index.tsx`.
