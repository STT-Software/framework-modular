# Contexto para IA: léelo primero

> **Este es el documento más importante del repo para cualquier IA que trabaje aquí**
> (Kiro, Claude, Copilot, Codex u otra). Está pensado para retomar el trabajo en una
> sesión nueva, sin el historial de la anterior. Léelo completo antes de tocar nada.
>
> **Estado del proyecto al 2026-12-29.** `origin/integration` está en `6b0e7ec` (PR #95). Verifica el estado vigente con `git log`, `git status` y los archivos del proyecto.

## Índice

1. [Cómo trabajar con este equipo (reglas)](#1-cómo-trabajar-con-este-equipo-reglas)
2. [Qué es el proyecto](#2-qué-es-el-proyecto)
3. [Estado actual](#3-estado-actual)
4. [Mapa del repo](#4-mapa-del-repo)
5. [Stack, lenguajes y versiones](#5-stack-lenguajes-y-versiones)
6. [Arquitectura en resumen](#6-arquitectura-en-resumen)
7. [Flujo de ramas y PRs](#7-flujo-de-ramas-y-prs)
8. [Levantar y verificar todo (runbook)](#8-levantar-y-verificar-todo-runbook)
9. [Contrato del backend](#9-contrato-del-backend)
10. [Frontend: patrones y diseño](#10-frontend-patrones-y-diseño)
11. [Carpetas y repos de referencia](#11-carpetas-y-repos-de-referencia)
12. [Herramientas del entorno y trampas conocidas](#12-herramientas-del-entorno-y-trampas-conocidas)
13. [Decisiones tomadas, pendientes y diferidas](#13-decisiones-tomadas-pendientes-y-diferidas)
14. [Cómo retomar el trabajo](#14-cómo-retomar-el-trabajo)
15. [Mantener este documento](#15-mantener-este-documento)

---

## 1. Cómo trabajar con este equipo (reglas)

Reglas que el equipo pidió de forma explícita. Respétalas siempre.

**Idioma**
- Habla con la persona en **español**.
- **Todo el código en inglés**: nombres de módulos, carpetas, archivos, variables, campos de la
  API, mensajes de error y comentarios.
- Los textos que ve el usuario final (interfaz) y la **documentación** del repo van en **español**.

**Git y entrega**
- **No hagas commit, push ni abras PR si no te lo piden.** Cuando te lo pidan, hazlo completo.
- Ramas **end to end**: backend, frontend y documentación van juntos en la misma rama y el mismo PR
  para los cambios funcionales. Las ramas `docs/` se reservan para documentación. Ver [flujo de ramas](flujo-de-ramas.md).
- **No crees ramas nuevas por tu cuenta.** Trabaja en la que la persona indique.
- Los PRs van siempre hacia `integration`. Nunca empujes a `main`, `test` ni `production`.
- Nombres de rama en minúsculas con guiones (`feature/super-login`). Prefijos en
  [`flujo-de-ramas.md`](flujo-de-ramas.md). No existe el prefijo `test/`.
- Antes de hacer commit revisa que no entren secretos, `.env`, `node_modules`, `dist` ni
  `referencias html/`.

**Arquitectura**
- **Monolito modular "screaming"**: **un solo backend** (`necto-api`: un proceso, un puerto, una base de datos) organizado por
  capacidad de negocio en `modules/<modulo>/` (con capas `api`, `application`, `domain`, `infrastructure` solo si tienen una
  responsabilidad real) y la infraestructura transversal en `platform/`, **+ un módulo de frontend por cada módulo**
  en `src/modules/`. **No crees un servicio nuevo por módulo**: el equipo lo descartó por costoso de operar. Ver [`arquitectura.md`](arquitectura.md).
- **Límites entre módulos del backend:** un módulo solo importa a otro por su `modules/<otro>/public.ts` (nunca repositorios,
  esquemas ni controladores), sin ciclos. Lo comprueba `npm run test:api` (`src/architecture.spec.ts`); Oxlint revisa la web y la API.
  En el frontend usa las exportaciones públicas del módulo (`index.ts` o `public.ts`) y declara la dependencia en su README.
- La UI se construye con **Elements** (catálogo de WebIAI). Mantén el diseño, los logotipos y las
  animaciones de las referencias.

**Forma de trabajar**
- **Verifica antes de afirmar.** Prueba en el navegador y contra los servicios reales. Di qué
  probaste y qué no pudiste probar.
- **Responde exactamente lo que se preguntó.** Si la persona hace una pregunta de sí/no
  ("¿ya está conectado al backend?"), contesta eso primero y corto; no la entierres en pendientes.
- Reporta con honestidad los errores propios y los hallazgos incómodos (por ejemplo, datos perdidos).
- Limpia los datos de prueba que crees, y **nunca borres datos que no sean tuyos**.
- No inventes lo que falta: si algo no está definido (por ejemplo, el criterio de un módulo futuro),
  pregunta.

## 2. Qué es el proyecto

**NECTO** es una plataforma SaaS para negocios. `STT-Software/framework-modular` reúne las capacidades del equipo en una aplicación web y un backend modular. Los prototipos y repos previos se conservan como material de consulta en la [sección 11](#11-carpetas-y-repos-de-referencia).

- **SuperAdmin.** Se registra con verificación de correo, inicia sesión con usuario o correo y contraseña, completa el onboarding y administra desde `/workspace` sus negocios, módulos y responsables.
- **Administrador de negocio.** Entra por `/business/access` con un código por correo. Configura la base y los módulos habilitados, administra el equipo y opera desde el dashboard de su negocio.
- **Operador.** Usa el mismo acceso por código. El negocio, los módulos y el alcance salen de sus asignaciones en el servidor. Una persona puede tener varios accesos con el mismo correo.
- **Equipo interno de Necto.** Sus cuentas de SuperAdmin autorizadas por ID consultan el directorio de clientes y gestionan casos de soporte en `/interno/clientes`.

## 3. Estado actual

**Disponibilidad del MVP en `integration`.** Necto ofrece **Turnos y Pedidos**. Cada negocio puede elegir ambos, uno o ninguno. La web usa [moduleAvailability.ts](../packages/apps/web/modules/app/src/config/moduleAvailability.ts) y la API usa [BUSINESS_MODULE_IDS](../packages/services/necto-api/src/modules/businesses/domain/catalog.ts). Mantén ambas listas sincronizadas. El catálogo almacenado conserva los seis identificadores. Al editar se mantienen las asignaciones ocultas, sin mostrarlas en el directorio, el CSV, los accesos ni la configuración. Solo los módulos disponibles pueden bloquear el ingreso al panel. No se necesita migración.

Las rutas web y API de Agendamiento, incluida la reserva pública, quedan deshabilitadas. En Pedidos se ocultan el indicador y los vínculos de Agenda y se omiten sus consultas. Para reactivar un módulo, revisa las dos listas, las pruebas, el contenido comercial, los tutoriales y los permisos de las asignaciones históricas antes de publicar.

| Área | Estado en el proyecto |
| --- | --- |
| Cuenta y onboarding | Registro con OTP de correo, inicio de sesión y recuperación de contraseña por código en `/super/forgot-password`, bienvenida y encuesta de origen opcional. Responder u omitir habilita el workspace. El documento no se pide en la web y el teléfono personal se puede añadir después. |
| Negocios y acceso | Creación, edición, pausa, reanudación, **borrado lógico** (confirmando el nombre exacto) y exportación de negocios. Acceso OTP compartido para administradores y operadores, selector por negocio y rol, código temporal del SuperAdmin, sesión de servidor y revocación. |
| Configuración base y dashboard | Datos y logo del negocio, horario con herencia, directorio de módulos y progreso. El dashboard general abre cuando la base y todos los módulos configurables están listos. El directorio permite abrir los que ya estén listos. |
| Turnos | Configuración de filas, reglas y operadores. Creación, llamada y resolución de turnos, tablero, métricas, exportación y eventos en vivo. El formulario público de satisfacción `/turnos/survey/:token` permite responder desde el correo sin iniciar sesión. El panel de Encuestas recibe las respuestas en vivo. El administrador elige entre una pantalla compartida y una independiente por fila, con llamados en vivo. |
| Pedidos | La configuración (con borrador paralelo sobre `publishedSnapshot`), el equipo de operadores (con permiso explícito de caja `canCollectCash` y trazabilidad `cashGrant`/`cashRevokedAt`) y la operación de pedidos (pedidos versionados, políticas comerciales activas, 7 transportadoras canónicas + envío propio, direcciones de clientes, transiciones de etapa, logística, programación, novedades de entrega, cancelaciones, cierres de pago con `authorizedBy`/`cashCustodian`, `Idempotency-Key` opcional en cobro y cierre de entrega, y RBAC por sección) persisten en MongoDB mediante `necto-api`, sin precarga automática de datos ficticios ni claves API en el navegador. El borrador y la publicación del catálogo, sus carpetas y biblioteca de fotos, los pedidos de la tienda pública, las recogidas eventuales y las programaciones recurrentes también persisten en MongoDB. El tablero Kanban comparte las columnas por negocio en `pedidos_board_layouts`. Solo Administración puede modificar el diseño con control de versión. |
| Agendamiento (oculto en el MVP) | Configuración de profesionales, horarios, reglas y operadores, más agenda, calendario, gestión de citas, disponibilidad y analítica con datos en MongoDB. Al habilitarlo, los clientes pueden reservar sin sesión desde `/agendamiento/reservar/:businessId`. El alcance del operador se limita a sus profesionales y permisos. [PR #39](https://github.com/STT-Software/framework-modular/pull/39) |
| Ayuda y Legal | `/ayuda` y `/ayuda/preguntas` ofrecen guías, artículos Markdown y búsqueda. `/terminos`, `/privacidad` y `/cookies` comparten la fuente de contenido legal y ofrecen descarga, impresión y opciones de accesibilidad. El registro usa el diálogo de términos y la app muestra el aviso de cookies. |

El panel interno reúne el resumen de activación, el directorio de SuperAdmins, sus negocios y módulos, y la bandeja de soporte persistida en MongoDB. Desde un caso abierto se puede verificar y cambiar el correo de acceso de un SuperAdmin con un código enviado a la nueva dirección. Por separado, se puede cambiar el correo de contacto de un negocio, reemplazar al administrador o transferir un negocio a otra cuenta de SuperAdmin. El historial registra los cambios y su motivo. El panel ofrece acceso directo en el modo de prueba local y acceso por cuenta autorizada en los demás entornos. [Panel interno de Necto](../packages/apps/web/modules/app/src/modules/necto-internal/README.md)

El recorrido de Agendamiento de la PR #39 se verificó en Chromium con `necto-api`, MongoDB y Mailpit. Cubrió publicación, permisos, creación y cambios de estado de las citas, cruces de horarios y revocación de acceso. La revisión visual usó `necto-agendamiento.html` en escritorio y móvil. La validación de esa PR reportó 704 pruebas del backend con MongoDB y 112 de la web.

**Confirmación y preparación de Pedidos** en `fix/pedidos-confirmacion-preparacion`, desde `origin/integration`. El panel y la tienda guardan las reglas publicadas de confirmación y tiempos por pedido. El modo automático deja el pedido confirmado salvo revisión por flete o comprobante. Verificar la referencia de transferencia no cobra. El modo agente sigue manual mientras WhatsApp no esté conectado. El proceso de programados aplica los vencimientos con cancelación automática y deja pendientes los reembolsos si hubo pago. La web avisa de demoras y exige el pago previo configurado antes de preparar, también validado por la API. Sin vencimientos retroactivos. Ver [contrato](../packages/services/necto-api/README.md#confirmación-y-preparación) y [operación](../packages/apps/web/modules/app/src/modules/orders-config/README.md#confirmación-y-preparación).

**Pedidos programados** en `feature/pedidos-activacion-programados-servidor`. `ScheduledOrdersWorker` revisa las fechas vencidas en MongoDB cada 10 segundos y activa los pedidos elegibles como «Sistema», sin depender del navegador. Revalida el negocio, el módulo, la etapa y la fecha antes de escribir por versión. La web sincroniza la lista cada 15 segundos mientras está visible y conserva «Activar ahora» para administración y Confirmación. Ver [contrato del servidor](../packages/services/necto-api/README.md#activación-de-pedidos-programados) y [operación web](../packages/apps/web/modules/app/src/modules/orders-config/README.md#pedidos-programados).

**Novedades de Pedidos** en `feature/pedidos-novedades-persistidas`. La bandeja y la gestión se consultan en `/operation/:role/incidents`. Cada novedad corresponde a un intento en `pedidos_orders.deliveryAttempts` y comparte la versión del pedido. Administración, Confirmación y Despacho pueden gestionarlas. El registro sigue limitado a administración y Despacho. No se leen ni se importan claves locales anteriores. En Chromium con la API y MongoDB locales se comprobó el reporte, la recarga y la solución con cambio de dirección en sesiones de administración y Despacho, incluida la consulta por guía en otra pestaña. Ver [contrato](../packages/services/necto-api/README.md#novedades-de-entrega) y [recorrido](../packages/apps/web/modules/app/src/modules/orders-config/README.md#novedades-de-entrega).

Al entrar a **Transportadoras**, `PickupStore` consulta `GET /pedidos/businesses/:businessId/operation/:role/pickups`. `OrdersStore` toma las transportadoras activas, la favorita y el envío propio solo de `policy.carriers` y `policy.hasOwnCourier` en `GET /pedidos/businesses/:businessId/operation/:role`. Solo Administración ve «Configurar transportadoras», que abre «Envíos y tiempos» para editar y publicar la configuración. Se retiraron el modal y las preferencias locales. Solo el administrador o un operador con Despacho (`dispatch`) puede consultar y cambiar las recogidas. Las colecciones `pedidos_pickups` y `pedidos_pickup_schedules` empiezan vacías. Las claves locales anteriores no se leen ni se importan. El contador de tipo `pickup` genera códigos `REC-001` por negocio. Editar una programación conserva su estado de activación.

Las pestañas operativas de Pedidos usan un marco compacto. Su barra lateral deja **Inicio** independiente y agrupa **Operación** (Pedidos, Novedades de entrega, Envíos y recolecciones, Conversaciones), **Comercial** (Seguimiento de ventas como acceso directo a `conversations?vista=seguimiento`, Catálogo, Analítica) y **Administración** (Negocios, Operadores), en ese orden y con Heroicons. El menú expandido, móvil y el desplegable contraído del módulo comparten las opciones autorizadas; los grupos sin opciones se omiten. Las tres secciones se pueden contraer por separado y conservan su estado al navegar, recargar o alternar entre la barra expandida y el menú contraído. En `feature/pedidos-navegacion-intuitiva`, Inicio incorpora buscador global de pedidos, colas clicables acotadas a las etapas del operador y resumen del negocio plegable; Pedidos simplifica la barra de herramientas con búsqueda transversal fuera de la URL (conservando filtros y búsqueda al abrir/cerrar el detalle mediante el historial del navegador), grupo «Historial» y lista responsiva por contenedor (`@container` < 980 px), además de mostrar etiquetas legibles para «Envío propio» y «Sin guía».

**Conversaciones y seguimiento de Pedidos.** Los pedidos creados desde el chat conservan su `conversationId` validado por negocio y teléfono. El chat rápido y los avisos respetan ese origen. Los reintentos de avisos y comprobantes se deduplican por hilo y versión. La vinculación comercial es explícita. La bandeja y Seguimiento consultan cambios cada 30 segundos mientras están visibles. El checkout de tienda y los pedidos internos nuevos usan una referencia pública verificada en servidor. El QR y el mensaje advierten que es una simulación. No hay entrega real a Meta ni cobro por el enlace. Ver [operación web](../packages/apps/web/modules/app/src/modules/orders-config/README.md#pedidos-desde-el-chat-y-comprobantes).

**Conversaciones de Pedidos**. La bandeja y el panel rápido cargan los hilos del negocio desde `/pedidos/businesses/:businessId/operation/:role/conversations`. El administrador y los operadores con Confirmación pueden responder, registrar notas y gestionar el seguimiento. Solo el administrador cambia la configuración o el interruptor de respuesta automática. `pedidos_conversations` y `pedidos_conversation_configs` guardan el estado. No se precargan hilos ni se importan datos antiguos del navegador. El simulador permite iniciar un hilo con teléfono y canal o enviar otro mensaje al mismo contacto. Las respuestas son locales, sin proveedores externos ni claves de IA, y en consultas de pago ofrecen únicamente los medios habilitados en la política publicada del negocio (o indican dónde verificarlos si no hay medios activos).

**Catálogo y tienda de Pedidos** en `feature/pedidos-catalogo-persistido`. El negocio empieza sin productos. Solo «Cargar productos de ejemplo» añade ejemplos al borrador. `pedidos_catalogs` guarda el borrador y la publicación con versiones independientes. `pedidos_catalog_files` guarda las imágenes. La tienda solo sirve archivos vinculados a productos publicados disponibles. No se recuperan borradores ni fotos del almacenamiento local. Ver [contrato](../packages/services/necto-api/README.md#borrador-y-fotos-del-catálogo) y [uso](../packages/apps/web/modules/app/src/modules/orders-config/README.md#publicación-y-compra).

**Configuración y publicación de Pedidos**. Antes de la primera publicación el acceso directo a la operación queda pendiente. La operación de ambos roles y la tienda usan la política publicada durante las ediciones. El asistente envía `draftRevision` al guardar reglas o publicar, conserva el borrador local en caso de conflicto y permite recargarlo explícitamente. Las asignaciones y los permisos son inmediatos. Ver [asistente](../packages/apps/web/modules/app/src/modules/orders-config/README.md#publicar-la-configuración) y [contrato](../packages/services/necto-api/README.md#publicación-de-la-configuración-de-pedidos).

**Despacho y entrega de Pedidos**. El cambio de etapa ya no permite marcar Entregado. Tarjeta, lista y detalle abren «Confirmar entrega» para domicilio en camino o retiro y consumo en sitio listos. Despacho puede cerrar ventas pagadas sin recaudar de nuevo. Las pendientes exigen además Caja y el importe recibido. Si se pierde la respuesta, la web consulta el comprobante antes de continuar. Ver [cierre de entrega](../packages/apps/web/modules/app/src/modules/orders-config/README.md#despacho-y-entrega) y [contrato](../packages/services/necto-api/README.md#cierre-de-entrega).

**Caja y reembolsos de Pedidos**. Un segundo ingreso sobre un pedido pagado se rechaza incluso con otro importe o clave. En Gestión de pedidos, Administración y los operadores con Caja pueden consultar los movimientos, corregir un cobro con motivo y registrar una devolución total ya realizada desde «Reembolsos pendientes». La aplicación no transfiere dinero. Si el libro y el pedido discrepan, se requiere conciliación antes de registrar movimientos. Ver [uso de Caja](../packages/apps/web/modules/app/src/modules/orders-config/README.md#caja-y-reembolsos) y [contrato](../packages/services/necto-api/README.md#movimientos-de-caja).

**Creación manual de Pedidos** en `fix/pedidos-reintento-creacion-manual`. Cuando falta la confirmación, «Verificar pedido» consulta `GET /pedidos/businesses/:businessId/operation/:role/orders/creation-status` con la clave original. Si no se encuentra el pedido, el siguiente envío conserva esa clave. La misma pestaña puede recuperar el comprobante tras recargar sin guardar datos del comprador. Ver [recuperación de pedidos manuales](../packages/apps/web/modules/app/src/modules/orders-config/README.md#recuperar-un-pedido-manual).

**Confirmación de la tienda pública**. Si se pierde la respuesta de `POST /pedidos/storefront/:businessId/orders`, «Verificar pedido» reutiliza la clave incluso tras recargar la pestaña y reconstruir el carrito en otro orden. La pestaña guarda la clave, una huella SHA-256 y las versiones originales por negocio. Si falla el almacenamiento o la huella, el reintento queda en memoria. El comprador debe descartar explícitamente el intento para enviar otra compra. Ver [confirmación de la compra](../packages/apps/web/modules/app/src/modules/orders-config/README.md#confirmación-de-la-compra).

**Importes de Pedidos en COP**. La API calcula el total de cada pedido en centavos y lo devuelve en pesos. En Seguimiento, la web suma una vez cada pedido principal entre las oportunidades visibles y calcula las columnas y el valor abierto en la misma pasada. El catálogo, el comprobante, el checkout y las vistas de operación usan `formatCOP` de `operation/domain/order.ts`. Los mensajes nuevos del chat aplican la misma regla en `conversation-replies.ts`. Los pesos enteros se muestran como `$ 30.000` y los importes con centavos como `$ 30.000,30`. Tanto el comprobante de la tienda pública como el checkout advierten antes de pulsar el botón de pago que tarjeta y PSE operan en modo demostración sin cobro real ni movimiento en Caja.

**Seguimiento comercial de Pedidos, fase 1**. En Conversaciones → Seguimiento, cada hilo admite una oportunidad abierta y resultados anteriores. El comando `POST /:conversationId/opportunities/actions` bajo la ruta de conversaciones valida permisos, versión del hilo y operación. El historial y el vínculo explícito a un pedido se guardan en el hilo. Cerrar el chat, fijar una etapa o marcar una pérdida no modifica los cobros ni el pedido. Ganar exige pago registrado y pedido vigente. Las oportunidades nuevas usan señales locales y conservan la etapa manual hasta volver a automático. Los hilos anteriores se proyectan sin migración masiva. Ver [operación en la web](../packages/apps/web/modules/app/src/modules/orders-config/README.md#seguimiento-comercial) y [contrato de la API](../packages/services/necto-api/README.md#oportunidades-de-pedidos).

**Gestión comercial de Pedidos, fase 2**. La vista Seguimiento calcula los indicadores a partir de las oportunidades autorizadas. El valor abierto toma el pedido vigente o la estimación en COP. El periodo de cierre es independiente del de apertura. Solo el administrador publica nombre, color y orden visual de las cinco etapas mediante `PUT /pipeline` bajo la ruta de conversaciones. El documento de configuración del negocio guarda `layout` con versión propia. Los identificadores se mantienen estables. La analítica anterior del módulo conserva su definición.

**Conexiones del pipeline de Pedidos, fase 3 (inactivas en el MVP)**. Con Agendamiento habilitado, en Conversaciones → Seguimiento se pueden vincular o desvincular citas futuras de oportunidades abiertas. Pedidos consulta por `agendamiento/public.ts` según negocio, teléfono, permisos de Agenda o Calendario y profesionales asignados. Los vínculos se guardan en `pedidos_appointment_links`, separados de los hilos. El indicador cuenta citas distintas pendientes o confirmadas en los próximos siete días locales con extremo final excluido. Una consulta sin acceso muestra «Sin conexión con Agenda». Las entradas externas siguen pendientes de proveedor y verificación. Ver [contrato de citas](../packages/services/necto-api/README.md#citas-del-pipeline-de-pedidos).

**Asistencia del pipeline, fase 4**. En Conversaciones → Seguimiento, el administrador activa sugerencias locales por negocio. El equipo puede solicitarlas, revisarlas y pausar por oportunidad. El servidor verifica versión, permisos y contexto. El historial alimenta las métricas. La asistencia a solicitud funciona con reglas locales y revisión humana. [Contrato](../packages/services/necto-api/README.md#asistencia-del-pipeline).

**Automatización del pipeline, fase 5**. El administrador puede habilitar análisis tras mensajes entrantes y autorizar movimientos por etapa en Seguimiento → Asistencia. Por defecto solo se generan recomendaciones al solicitarlas. Las reglas locales usan confianza cualitativa. El trabajo pendiente vive en el hilo y se procesa en la API con transacciones MongoDB. Las etapas fijadas y los pedidos vinculados se mantienen bajo revisión humana. Ver [reglas y pruebas](../packages/apps/web/modules/app/src/modules/orders-config/README.md#automatización-del-pipeline) y [ejecución](../packages/services/necto-api/README.md#automatización-del-pipeline).

En Conversaciones, el selector de Bandeja, Seguimiento y Configuración encabeza la pantalla y la bandeja ocupa la altura disponible. WhatsApp, Facebook Messenger e Instagram funcionan en modo local de demostración. La bandeja, el chat rápido y el simulador registran mensajes en MongoDB sin enviarlos a Meta. Configuración muestra el número comercial de referencia y el motor local de reglas. La API devuelve siempre `whatsappConnected: false` y `modelName: "local-rules"` y corrige los valores antiguos al guardar. La lectura del chat sigue la escala del aviso de cookies (DM Sans, texto de 16 px e interlineado amplio), con superficies neutras y avatares discretos. El responsable se cambia desde el estado bajo el nombre; el menú de más opciones reúne crear pedido, tomar o cerrar la conversación. Los eventos operativos se agrupan en «Actividad del chat». El compositor deja el texto a todo el ancho y agrupa adjuntos, plantillas y sugerencias por reglas en «Herramientas del mensaje». El panel de información reúne los datos del contacto y su historial de pedidos. En Seguimiento, la búsqueda, el filtro de etapas y las acciones comparten fila con el selector de vistas en escritorio; se distribuyen en filas en pantallas estrechas. Cada tarjeta prioriza el contacto y el último mensaje. Los datos del pedido y el avance se consultan en «Detalles comerciales». Configuración reúne nueve secciones con sus estados e iconos Heroicons en un directorio de ancho completo, sin barra lateral. El buscador comparte fila con el selector de vistas en escritorio y filtra por nombre y descripción sin distinguir tildes; el simulador por contacto permanece al pie.

En `fix/qa-pedidos-hallazgos`, una política publicada mantiene el acceso operativo durante la edición de borradores. El directorio avisa si hay cambios sin publicar. Inicio filtra las etapas del operador, Lista exporta su grupo y subfiltro, las columnas aparecen al crearlas y Novedades conserva el estado y la orden en la URL. La tienda `/catalogo-clientes/:businessId` lee solo productos publicados disponibles y crea pedidos idempotentes con la numeración del negocio. El QR lleva al checkout de demostración, que verifica el comprobante en el servidor y exige consentimiento explícito. Una simulación no genera asientos ni marca el pedido como pagado. [Contrato de Pedidos](../packages/services/necto-api/README.md#módulo-pedidos)

En el detalle de Pedidos, «Mensajes y chat» muestra hasta ocho respuestas y avisos del [chat local](../packages/apps/web/modules/app/src/modules/orders-config/README.md#consulta-y-pago) guardados en MongoDB, sin envío externo. Administración y Confirmación pueden abrir el hilo desde el detalle. Se retiró la pestaña vacía «Devoluciones». Novedades conserva la información de las unidades por intento de entrega.

En `fix/pedidos-precision-caja-contraentrega`, Pedidos calcula los importes en centavos. Caja acepta el importe exacto en la creación pagada, el cobro y el cierre de contraentrega. Al cobrar o cerrar un pedido antiguo se normaliza su total sin migración masiva. La verificación local en COP con Chromium, `necto-api` y MongoDB cubrió importes exactos, un centavo de menos, cambio, flete, cargos y reintentos idempotentes. [Contrato de Caja](../packages/services/necto-api/README.md#operación-de-pedidos-pedidosbusinessesbusinessidoperationrole)

En `fix/pedidos-verificacion-cobro-conexion`, si se pierde la respuesta al registrar un cobro desde Pedidos, la tarjeta entra en estado temporal «Verificando pago», informa que el cobro pudo haberse registrado sin sugerir un cobro adicional, reconcilia con el servidor al instante o al volver la conexión (`online`) y reutiliza la misma `Idempotency-Key` en reintentos manuales para conservar un único asiento en Caja.

**Datos del comprador en la tienda pública** (`feature/pedidos-tienda-datos-comprador`). El carrito solicita nombre y teléfono reales y, para domicilio, la dirección completa; el retiro muestra el nombre del negocio y se ignoran los parámetros personales de la URL. La web y la API recortan espacios exteriores antes de calcular la huella SHA-256, y un `400` de validación de campos del comprador limpia el intento pendiente para corregirlos sin bloquear la compra. Ver [confirmación de la compra](../packages/apps/web/modules/app/src/modules/orders-config/README.md#confirmación-de-la-compra).

En la rama de persistencia operativa, Pedidos exige Confirmación para crear, programar, activar o cancelar (con política comercial), y Despacho para editar logística o registrar novedades; el administrador conserva acceso a ambas. Cancelar en camino es exclusivo del administrador. Caja es independiente de las etapas: crear con `paid: true` exige ese permiso y registra un asiento idempotente con responsable; un monto recibido informado debe cubrir el total. El libro de pagos se restringe a Caja y se omite (`journal: []`) de las respuestas a otros operadores. La UI aplica las mismas restricciones, limita los chats a Confirmación y reserva Configuración de Conversaciones al administrador. Editar un operador omitiendo etapas conserva su asignación.

Ayuda incluye videotutoriales con capturas reales para descargar los documentos legales, cambiar las preferencias de cookies y pedir ayuda con la cuenta. La guía de registro es escrita hasta que se renueve la grabación que pedía documento. Los dos últimos incluyen narración breve, sonidos de clic y subtítulos en español. El tutorial de cuenta explica qué información enviar a soporte y cómo seguir después de escribir. Los archivos se sirven desde `public/help/tutorials/` en la app web.

Las dos guías de Negocios incluyen videos con narración y subtítulos sobre creación y edición de un negocio, y pausa, reanudación y exportación a CSV. Los recorridos se comprobaron con un negocio ficticio en un entorno local aislado.

Los videotutoriales de Ayuda comparten una apertura animada de 2,5 segundos y un cierre de 2,75 segundos con el logotipo oficial y un motivo sonoro común. Los videos de descarga de documentos y preferencias de cookies incluyen animaciones explicativas sobre las capturas.

Las dos guías de Accesos incluyen videos del ingreso con un código por correo y de la generación y uso del código temporal. Ambos recorridos se comprobaron en un entorno local aislado, desde la solicitud o generación del código hasta el ingreso al negocio y rol seleccionados. Las capturas ocultan los dígitos.

Las dos guías de Pedidos incluyen videos con capturas reales del asistente hasta publicar y abrir la operación, y de la asignación de una operadora a Confirmación y el ingreso con su propio código. También muestran los atajos Ajustes y Negocios. Los recorridos se comprobaron con datos ficticios en un entorno local aislado.

El inicio del workspace espera la carga del portafolio antes de ofrecer acciones de equipo y módulos. Con un solo negocio, «Equipo y accesos OTP» abre su ficha directo en la pestaña Equipo; con varios, abre el directorio para elegir. El directorio permite editar desde cada tarjeta y exportar solo vistas con resultados, y el asistente de negocio confirma antes de descartar cambios sin guardar.

En «Cuenta y seguridad» se puede añadir o editar el teléfono personal opcional con el servicio de onboarding. Se normaliza a E.164 y es único si se indica. El contacto del negocio, su futura línea comercial de WhatsApp y los teléfonos de los clientes se tratan por separado. El idioma y la zona horaria se guardan por cuenta en el navegador: el asistente usa el idioma para el dictado y la zona horaria para la hora de inicio de cada conversación, y la ficha de Equipo usa ambas preferencias para formatear invitaciones y vencimientos de códigos temporales.

«Abrir Asistente Necto» abre el chat local del workspace. Si la consulta incluye un adjunto, el asistente busca en las preguntas frecuentes usando el texto escrito; si recibe solo el archivo, explica la limitación y ofrece WhatsApp y correo. El panel del workspace y el widget flotante de los demás shells comparten el evento definido en `workspace/support/supportEvents.ts`, cargando el JavaScript y CSS del widget flotante de forma diferida solo en rutas que lo montan.

**Alta del MVP.** La web registra usuario, correo, contraseña y aceptación de términos. El código enviado al correo sigue siendo obligatorio. La API admite el documento completo de clientes antiguos y conserva los datos existentes. En bases anteriores, aplica la [migración de índices del perfil](../packages/services/necto-api/README.md#migración-de-los-índices-del-perfil) antes de habilitar el alta. La encuesta de origen se puede omitir sin teléfono. Los enlaces anteriores a `/welcome/phone` pasan por `/welcome/source`.

Tras crear un negocio, «Ahora no» regresa al directorio. «Conectar WhatsApp» abre [Configuración → Integraciones → WhatsApp](../packages/apps/web/modules/app/src/modules/business-setup/README.md#configuración--integraciones--whatsapp) si el dueño se asignó como administrador. Si delegó la administración, se le indica cómo revisar la invitación. El administrador también entra desde el directorio o el dashboard, incluso con solo Turnos y antes de completar la base.

La pantalla está en `business-setup`. Su sección **Simulación** usa una línea ficticia y guarda preferencias, plantillas e historial en `business_whatsapp_demos`. La [API de la demo](../packages/services/necto-api/README.md#configuración--integraciones--whatsapp) documenta `NECTO_WHATSAPP_DEMO` y los eventos disponibles. Esta variable solo controla la simulación.

**Canal compartido en `integration`.** [WhatsApp](../packages/services/necto-api/README.md#canal-compartido-de-whatsapp) expone solicitudes y eventos en `whatsapp/public.ts`. Verifica `/webhooks/whatsapp` sobre los bytes originales, persiste entradas y salidas en MongoDB y usa Cloud API con tokens cifrados por negocio y línea. La [prueba de respuesta](turnos-whatsapp.md#2-probar-el-canal-compartido) se restringe a un negocio y un teléfono autorizados en desarrollo o pruebas. El 28 de diciembre de 2026 se verificaron la recepción de un texto real, la respuesta manual desde Integraciones y la confirmación de entrega por webhook. En dos conversaciones con el mismo teléfono también se verificó la asignación automática al pulsar Turnos y Pedidos. Meta confirmó las seis entregas del menú, las selecciones y los cierres. El menú quedó desactivado.

**Respuestas de WhatsApp.** La cita debe coincidir en negocio, cuenta, línea y remitente. El canal guarda la ruta antes de publicar `WhatsAppMessageReceived`. Fuera del menú, si falta un destino único y habilitado, el texto queda reservado al administrador en **Configuración → Integraciones → WhatsApp → Respuestas por asignar**. Asignar el módulo no crea un turno, pedido ni conversación. Falta conectar el consumo del evento en cada módulo.

**[Permisos y avisos](../packages/services/necto-api/README.md#reglas-de-mensajería-de-whatsapp).** El texto de servicio exige una ventana abierta de 24 horas desde el último mensaje válido del cliente. Cada aviso requiere autorización previa para Turnos o Pedidos. Los avisos de Pedidos y los de Turnos sin una solicitud vinculada o fuera de la ventana exigen una plantilla de utilidad aprobada en la WABA del negocio. El administrador consulta permisos y registra bajas por finalidad o totales. El piloto reserva la respuesta manual, las respuestas de Pedidos y los avisos al teléfono principal. Solo el menú admite teléfonos adicionales. Faltan el formulario y el validador de Pedidos. El 29 de diciembre de 2026 se solicitaron en la cuenta de prueba las plantillas de utilidad `turno_creado` y `turno_llamado`. Confirma el estado actual en Meta antes de probarlas. Consulta la [guía de integración](turnos-whatsapp.md#3-preparar-plantillas-y-avisos-de-turnos).

**Turnos en `feat/turnos-whatsapp`.** Al crear un turno, el administrador o el operador puede registrar la aceptación del cliente para los avisos de creación y llamado. La casilla empieza desmarcada. Solo la aceptación exige un número internacional válido. El turno y la autorización se guardan en una transacción. Sin aceptación o en turnos históricos, el seguimiento omite el teléfono incluso si el contacto ya tiene permisos. La simulación es el modo predeterminado. El [piloto temporal](turnos-whatsapp.md#activar-los-avisos-de-turnos-durante-una-prueba) conecta creación y primer llamado con la cola compartida hasta `WHATSAPP_TEST_TURNOS_UNTIL`. Una solicitud explícita por WhatsApp como «Quiero sacar un turno» se vincula a un solo turno al crearlo con consentimiento para ese teléfono y línea. Dentro de la ventana permite responder por servicio. Si la ventana vence en cola, la respuesta se detiene. Solo la creación incluye el enlace privado HTTPS generado al despachar. Los [reintentos](turnos-whatsapp.md#comprobar-los-reintentos-sin-enviar-mensajes-reales) verifican que el evento y la autorización sigan vigentes y que no exista un recibo del envío anterior. El historial distingue un reintento programado de un envío detenido o sin confirmar. [Verificación del formulario](turnos-whatsapp.md#comprobar-la-autorización-de-un-turno)

La [verificación de Turnos y WhatsApp](turnos-whatsapp.md#5-probar-turnos-sin-enviar-mensajes) cubre cinco casos por servicio y por plantilla con MongoDB de pruebas y Meta simulada. En una fila automática, si el mismo operador llama dos veces al mismo turno a la vez, solo una petición aplica el cambio y genera el aviso. La repetida devuelve `applied: false` aunque la fila ya haya avanzado. El piloto real confirmó la entrega por servicio y la apertura del enlace en el celular. Falta comprobar el envío real con ambas plantillas de utilidad aprobadas.

**[Menú de bienvenida](../packages/services/necto-api/README.md#menú-de-bienvenida-de-whatsapp).** Empieza desactivado. El administrador puede [probarlo sin enviar](turnos-whatsapp.md#probar-el-menú-de-bienvenida) o activarlo en el piloto para `WHATSAPP_TEST_RECIPIENT` y los teléfonos adicionales de `WHATSAPP_TEST_ADDITIONAL_RECIPIENTS`. La API usa los módulos vigentes y conserva el contexto por negocio, cuenta, línea y remitente durante 24 horas de inactividad. Solo acepta botones del último menú válido. **Asesor** agrupa los mensajes en una solicitud que el administrador puede asignar o cerrar. No hay chat humano en vivo. La baja del menú persiste aunque caduque la conversación.

El dueño puede elegir «Yo mismo» al crear un negocio. Si el negocio está activo y su correo sigue siendo el del responsable, «Configurar negocio ahora» o «Abrir negocio» inicia una sesión de administrador limitada a ese negocio. El menú de cuenta permite volver al workspace con la sesión de SuperAdmin. Al delegar o pausar el negocio, el servidor vuelve a comprobar la asignación y deniega el acceso anterior. Los responsables delegados siguen entrando por correo y OTP.

**Navegación del workspace** (rama `feature/navegacion-workspace`, basada en `feature/borrado-negocio`). Crear y editar un negocio comparte una confirmación al salir con cambios. El historial del navegador cierra la ficha abierta desde el directorio. Al eliminar el negocio en edición, el dueño vuelve al directorio y ve la confirmación. En móvil, el selector del negocio deja espacio al menú de cuenta. El selector de roles ofrece ir al directorio y Ayuda permite volver al workspace cuando hay una sesión del dueño en la pestaña.

**Portada pública.** La ruta `/` presenta «Arma tu negocio a tu medida» sin sesión ni conexión a la API. Comparte el aviso de cookies. «Ingresar» abre `/acceso`. La cabecera y el titular en DM Sans local se cargan primero. Al abrir el menú móvil con toque, clic o Enter, el botón recibe el foco. Escape cierra el menú y devuelve el foco al botón incluso desde un enlace. `useProposal` comparte la selección entre la portada, la demo, el configurador y el cierre. Tanto la selección de módulos como el comparador empiezan vacíos en una sesión nueva. La portada ilustra brevemente en cian la conexión de Turnos y Pedidos al desplazarse sin selección. Solo lo elegido se conecta en naranja y aparece en el resumen y el cierre. La propuesta se guarda en `sessionStorage`. Las simulaciones en `#modulos`, los ejemplos por parejas en `#necto` y las vistas en `#plataforma` no añaden módulos al explorarlas. Los ejemplos conectan Turnos y Pedidos. Al recuperar una propuesta anterior se filtran los módulos que ya no están disponibles. Las consultas comerciales preparan un borrador local, sin envío automático ni tarifas provisionales. «Cómo empezar» muestra tres pasos ilustrados sin controles ni barra de progreso. «Mi plan» abre el configurador y la comparación queda plegada hasta solicitarla. Lenis suaviza la rueda dentro de la landing y mantiene el desplazamiento táctil nativo. En navegadores compatibles la portada se oscurece y abre el símbolo por capas al desplazarse. En móvil el recorrido es más breve. Con movimiento reducido se mantiene la interacción sin la secuencia de cámara. El pie reutiliza `NectoFooter`. Los registros de rutas de `workspace` y `business-dashboard` están en `index.ts` y sus componentes compartidos se consumen desde `public.ts` para mantenerlos fuera del inicio público. [Módulo landing](../packages/apps/web/modules/app/src/modules/landing/README.md)

**Selector de acceso, escenas del workspace y unificación visual de logins.** El selector `/acceso` (`AccessEntryPage`) y las vistas del workspace y configuración base (`WorkspaceHomePage`, `BusinessEmptyState`, `BusinessWizard`, `business-setup/ModulesView` y `Wizard`) reemplazan las imágenes 3D por escenas vectoriales editoriales nativas (`AccessEntryScenes` y `brand/WorkspaceScenes`, sobre `@/brand/SceneArt`) en modo claro y oscuro, aprovechando el ancho completo de pantalla con tipografía y contraste ampliados para facilitar la lectura. Los accesos `/super/login` (Dueño) y `/business/access` (Admin / Operador) conservan sus módulos, rutas y paneles laterales independientes, e incorporan un selector compartido de pestañas (`components/auth/AuthRoleTabs.tsx`) con enlace «¿Qué rol elijo?» de vuelta a `/acceso`. Ambas pantallas unifican grilla (`52.5% / 47.5%`), cabecera (`NectoLogo` de `169px` y `ThemeIconButton` circular), pie de página, tipografía `DM Sans` (`300 / 400 / 700` en escala `12 / 14 / 16 / 36px`), paleta Necto (`#190088`, `#FF3F1A`, `#97D6DF`, `#212121`, `#ECECEC`), botón principal naranja y anclaje superior sin salto vertical ni parpadeo de skeleton al alternar pestañas. Todas las pantallas del workspace, los componentes de negocios montados en el workspace y el selector de acceso aplican la misma escala tipográfica oficial de Necto (`DM Sans`, pesos `300 / 400 / 700` y tamaños `12 / 14 / 16 / 24 / 36px`) y paleta oficial (`#190088` en títulos claros, `#212121` en texto general claro, `#ECECEC`, `#FF3F1A`, `#97D6DF` y `#EFE6D3`, con acentos cyan `#97D6DF` y texto `#ECECEC` en modo oscuro).

**Recuperación de contraseña del dueño.** Si se pierde la respuesta al confirmar el cambio en `/super/forgot-password`, la pantalla descarta el código y ambas contraseñas. Ofrece probar el inicio de sesión con la nueva contraseña o volver al primer paso con el correo conservado. El servidor mantiene el consumo único del código y la respuesta uniforme al solicitarlo. Ver [recuperación de contraseña](../packages/apps/web/modules/app/src/modules/super-admin-auth/README.md#cuando-falta-la-confirmación).

### Pendientes de producto y operación

- Agendamiento guarda las preferencias para WhatsApp. La bandeja de chats, los recordatorios, la fidelización y el acceso independiente del profesional siguen pendientes.
- La bandeja de Pedidos persiste en MongoDB. Siguen pendientes los proveedores externos de mensajería, StockFlow y una pasarela de pagos real.
- Reservas, Agendamiento, Referidos e Inventario quedan fuera de la oferta del MVP. Para el tutorial de creación de negocios en Ayuda se conserva la guía escrita hasta disponer de una grabación con el catálogo actualizado.
- El registro del SuperAdmin está abierto. La compra de suscripciones sigue pendiente.
- Mailpit permite verificar el envío local de OTP. La entrega a destinatarios reales depende del proveedor SMTP y del remitente del entorno desplegado.

## 4. Mapa del repo

```text
framework-modular/
├── AGENTS.md y .kiro/steering/       Instrucciones para agentes
├── docs/                           Arquitectura, ramas y runbook
├── infra/                          MongoDB, usuario de la API y Mailpit
├── .github/workflows/              Promociones entre ramas
├── packages/services/necto-api/    Backend NestJS
│   ├── src/platform/               Seguridad, correo, datos y servicios transversales
│   ├── src/modules/                Capacidades del backend
│   └── scripts/                    Utilidades de mantenimiento
└── packages/apps/web/modules/app/  Web React y Vite
    └── src/
        ├── app/                    Router, guards y registro de módulos
        ├── modules/                Áreas de negocio, ayuda y legal
        ├── brand/ y components/    Marca, configuración compartida y otros componentes
        └── elements/               Catálogo de componentes UI instalado
```

Los módulos backend son `auth`, `onboarding`, `businesses`, `business-access`, `business-setup`, `business-dashboard`, `whatsapp`, `turnos`, `pedidos`, `agendamiento` y `necto-internal`. En la web, `super-admin-auth` consume `auth`, `orders-config` corresponde a Pedidos y `workspace` monta las rutas de `businesses`. El [README raíz](../README.md) enlaza los documentos de cada área.

## 5. Stack, lenguajes y versiones

| Capa | Tecnología declarada |
| --- | --- |
| Runtime | Node.js ≥ 22 para el repositorio y el backend |
| Web | React 18.3, React Router 7, Vite 6, Tailwind CSS 4, MobX 6, TypeScript y Vitest 3 |
| API | NestJS 12, TypeScript 6.0.3, Mongoose 9.12, bcryptjs, class-validator y Nodemailer |
| Infraestructura local | Docker Compose, `mongo:8` y `axllent/mailpit:v1.33.1` |
| Fuente | DM Sans con `@fontsource/dm-sans` |
| Automatización | GitHub Actions para promociones entre ramas |

Consulta los `package.json`, los lockfiles y `infra/docker-compose.yml` para ver las versiones efectivas. La app usa componentes del catálogo **WebIAI Elements**. El CLI de WebIAI y sus bundles de backend e infraestructura quedan fuera del arranque de la app.

## 6. Arquitectura en resumen

- **Una API y una base.** `necto-api` abre un puerto y usa una conexión MongoDB. El nombre histórico de la base es `super_admin_auth`. Cada módulo es propietario de sus colecciones y expone sus contratos en `public.ts`.
- **Dos accesos.** El SuperAdmin usa un JWT emitido por `auth`. El acceso de negocio usa OTP, una cookie `HttpOnly` de sesión y un token de acceso en memoria. `business-access` revalida la sesión y resuelve el alcance por negocio y módulo.
- **Una app web.** `src/app/modules.ts` registra la definición de cada módulo que aporta rutas. `ModuleRoutes` aplica carga diferida y `ModuleBoundary`. Las puertas públicas web están en `index.ts` o `public.ts`.
- **Proxy local.** Vite usa `API_URL` con `http://localhost:8080` como valor por defecto. Quita el prefijo `/api/<módulo>` y reenvía la ruta a `necto-api`. Los despliegues deben ofrecer un proxy equivalente o configurar las variables `VITE_*_API_URL`. Consulta el [ejemplo de entorno web](../packages/apps/web/modules/app/.env.example).

El mapa de dependencias, las reglas de composición y los límites del monolito se describen en [Arquitectura](arquitectura.md).

## 7. Flujo de ramas y PRs

Actualiza `origin/integration` antes de crear una rama de trabajo. Los PRs entran a `integration` por squash. El workflow promueve el commit a `main` y luego a `test`. La promoción a `production` se ejecuta manualmente después de aprobar `test`.

El [flujo de ramas](flujo-de-ramas.md) detalla comandos, prefijos, revisión y protección. Para publicar cambios en GitHub, aplica las autorizaciones indicadas en la [sección 1](#1-cómo-trabajar-con-este-equipo-reglas).

## 8. Levantar y verificar todo (runbook)

Desde la raíz del repo, con Node.js 22 o superior y Docker Compose. En una instalación nueva, copia los ejemplos y conserva los `.env` si ya existen.

**Windows y Git (D02).** El archivo `.gitattributes` fija finales LF para los scripts `.sh`, incluso con `core.autocrlf=true`. En una copia nueva, comprueba el script antes del primer arranque.

```bash
git ls-files --eol -- infra/mongo-init/01-create-service-users.sh
```

El resultado esperado es `i/lf`, `w/lf` y `attr/text eol=lf`. Si una copia anterior muestra `w/crlf`, guarda ese archivo con finales LF y repite la comprobación. Puedes mantener la configuración global de Git.

```bash
cp infra/.env.example infra/.env
cp packages/services/necto-api/.env.example packages/services/necto-api/.env
npm ci --prefix packages/services/necto-api
npm ci --prefix packages/apps/web/modules/app
```

1. Completa `MONGO_ROOT_PASSWORD` y `SUPER_ADMIN_AUTH_DB_PASSWORD` en `infra/.env`. Puedes generar cada contraseña con `openssl rand -hex 16`.
2. Configura `MONGODB_URI` en el `.env` del backend con el usuario `super_admin_auth` y el valor de `SUPER_ADMIN_AUTH_DB_PASSWORD`. Si cambias el puerto publicado de Mongo, usa el mismo puerto en la URI. Codifica los caracteres reservados de la contraseña en la URI.
3. Genera dos valores distintos de al menos 32 caracteres para `JWT_SECRET` y `OTP_SECRET`. Puedes ejecutar `openssl rand -hex 48` por cada secreto.
4. Para probar OTP localmente, fija `MAIL_SMTP_HOST=127.0.0.1`, `MAIL_SMTP_PORT=1025`, `MAIL_SMTP_SECURE=false`, `MAIL_SMTP_REQUIRE_TLS=false` y `MAIL_FROM=Necto <no-reply@necto.test>`. Con Mailpit, deja vacíos `MAIL_SMTP_USER` y `MAIL_SMTP_PASS`. `CORS_ORIGIN` y `PUBLIC_APP_URL` usan `http://localhost:6020` en el entorno habitual.

```bash
npm run db:up
```

En la rama de QA, MongoDB local usa el conjunto de réplicas de un nodo `rs0` para guardar juntos el pedido y el asiento de Caja. Docker Compose inicializa el nodo y comprueba que sea primario. Al pasar desde la instancia anterior, conserva las credenciales y el volumen, haz una copia de seguridad y ejecuta `npm run db:up` con la API detenida. Espera el estado `healthy` antes de iniciar la API. Incluye `directConnection=true&replicaSet=rs0` en la URI local (también en la de pruebas), especialmente si el puerto publicado difiere de 27017. Una instancia independiente no admite estas transacciones.

MongoDB solo ejecuta el script que crea `super_admin_auth` al inicializar un volumen vacío. Para repetir D02 usa una copia de QA con volumen nuevo y comprueba en `docker compose -f infra/docker-compose.yml logs mongo` que se ejecutó `01-create-service-users.sh`. Si hay otra instalación activa, separa el nombre del proyecto, los dos `container_name`, los puertos y el volumen. Conserva los volúmenes con datos.

Cuando MongoDB esté listo, inicia los dos procesos en terminales separadas. En un entorno de agentes usa sesiones de terminal que puedas mantener y detener individualmente.

```bash
npm run dev:api
npm run dev
```

| Comprobación | Dirección |
| --- | --- |
| Portada pública | `http://localhost:6020/` |
| Selector de acceso | `http://localhost:6020/acceso` |
| API directa | `http://localhost:8080/health` |
| API por proxy de Vite | `http://localhost:6020/api/super-admin-auth/health` |
| Mailpit | `http://127.0.0.1:8025` |
| SuperAdmin | `http://localhost:6020/super/register` y `/super/login` |
| Administrador y operador | `http://localhost:6020/business/access` |
| Panel interno de Necto | `http://localhost:6020/interno/clientes` |

Para validar el primer arranque, comprueba que la API directa y el proxy de Vite respondan HTTP 200. Inicia un registro de SuperAdmin con un correo de prueba y verifica el código recibido en Mailpit.

El SuperAdmin responde u omite la encuesta, abre el workspace y crea un negocio con el módulo y el correo del administrador. El administrador entra por OTP, guarda la base y configura el módulo desde «Mis módulos». Para probar un operador, agrega su correo y permisos en el módulo y entra con esa cuenta. Para verificar el MVP, comprueba que un negocio con Agendamiento pendiente y la base lista puede entrar al panel si sus módulos visibles ya están configurados.

Para abrir el panel interno sin iniciar sesión en desarrollo, inicia la API con `NODE_ENV=development NECTO_INTERNAL_LOCAL_ACCESS=true npm run dev:api` y la web con `NECTO_INTERNAL_LOCAL_ACCESS=true npm run dev`. Ambos servicios escuchan en `127.0.0.1` en este modo. Para probar el acceso habitual, desactiva el modo local y autoriza por ID de SuperAdmin mediante `NECTO_STAFF_ACCOUNT_IDS`. [Procedimiento de prueba](../packages/apps/web/modules/app/src/modules/necto-internal/README.md#prueba-local)

**Verificaciones del repo**

```bash
npm run typecheck
npm run lint
npm run build
npm run build:api
npm run test:api
npm test --prefix packages/apps/web/modules/app
```

- Detén `npm run dev:api` antes de `npm run build:api`, porque Nest regenera `dist/`.
- `NECTO_TEST_MONGODB_URI` habilita las pruebas de integración de MongoDB al ejecutar `npm run test:api`. Usa una base de pruebas. La suite web usa Vitest y las comprobaciones de navegador se hacen por separado.
- Para flujos que crean cuentas, negocios y citas, usa una base desechable o identifica los datos de prueba por sus IDs. `npm run db:down` detiene la infraestructura y conserva el volumen de MongoDB.

## 9. Contrato del backend

Las rutas completas, payloads y códigos de error están en el [README de `necto-api`](../packages/services/necto-api/README.md). Usa ese contrato junto con los controladores, servicios y pruebas del módulo.

| Área | Rutas y comportamiento |
| --- | --- |
| Auth | `POST /auth/super/register` inicia el registro (`202`). `register/verify` crea la cuenta y devuelve el token. `register/resend` reenvía. `POST /auth/super/login` y `GET /auth/super/me` completan el acceso del SuperAdmin. Desde el login, el dueño recupera su contraseña con `POST /auth/super/password-reset/request` y `POST /auth/super/password-reset/confirm`. El cambio y el consumo único del código requieren una transacción de MongoDB. |
| Onboarding | `/onboarding/profile/*` guarda el teléfono, los orígenes y el estado de la intro de la cuenta autenticada. |
| Negocios | `/businesses` gestiona los negocios que pertenecen al SuperAdmin. El alta usa `Idempotency-Key`. Las rutas de invitación reenvían el correo o generan un código temporal para su responsable vigente. `DELETE /businesses/:id` hace el **borrado lógico**: exige `{ confirmName }` con el nombre exacto, deja el negocio `paused` con `deletedAt`/`deletedBy`, lo oculta de todas las lecturas y publica `BusinessDeleted`, con el que `business-access` revoca sus códigos pendientes. |
| Acceso de negocio | `/business-access/otp/request` y `/otp/verify` autentican el correo y devuelven `accesses[]` según sus asignaciones. `/business-access/session` permite consultar, renovar por cookie en `/session/refresh` y cerrar con `DELETE`. |
| Base y dashboard | `/business-setup/businesses/:id` gestiona perfil, logo, horario y progreso. `GET /dashboard/businesses/:id` informa si la entrada es `setup` o `dashboard` y el estado de los módulos asignados. |
| WhatsApp | `/webhooks/whatsapp` recibe eventos firmados. Bajo `/business-setup/businesses/:businessId/integrations/whatsapp`, el administrador gestiona `/menu`, simula con `/menu/preview`, resuelve `/pending` y usa `POST /permissions/lookup` y `POST /permissions/revoke` para consultar permisos y registrar bajas. [Contrato](../packages/services/necto-api/README.md#canal-compartido-de-whatsapp). |
| Turnos | `/turnos/businesses/:id` configura filas, reglas y equipo. `/operation` y `/insights` operan con permisos y eventos SSE. La web pública `/turnos/survey/:token` consulta y responde con `GET/POST /turnos/surveys/:token`, sin cookies ni Bearer. El enlace vence y admite una sola respuesta. Si se pierde la confirmación, la web consulta el estado sin reenviar la valoración. El error `409 survey-closed` distingue `answered` de `expired` en `fields.reason[0]`. La consulta y los errores omiten la puntuación y el comentario. [Encuesta pública](../packages/apps/web/modules/app/src/modules/turnos/README.md#encuesta-pública). |
| Pedidos | `/pedidos/businesses/:id` guarda el asistente (borrador paralelo + `publishedSnapshot` al publicar) y el equipo (`canCollectCash`); `/operator` devuelve la vista acotada del operador; `/operation/:role/*` persiste pedidos, direcciones, transiciones, novedades de entrega, cancelaciones y libro de cobros en MongoDB aplicando políticas comerciales, permiso de caja, bloqueo optimista e idempotencia. La operación web abre en `/business/app/:id/pedidos/:section?` con RBAC por sección. En Transportadoras, Administración y Despacho cambian el estado de las recolecciones eventuales con `PATCH /operation/:role/pickups/:pickupId/status`. El estado y la nota vigente se reflejan en la vista y el CSV. Completada es definitiva. |
| Agendamiento (rutas inactivas en el MVP) | `GET/PUT /agendamiento/businesses/:id` gestiona configuración versionada. `POST …/complete` publica. `/operation/:role` expone agenda, citas, equipo administrativo, disponibilidad y analítica. |
| Panel interno | `GET /necto-internal/dashboard` trae clientes, negocios y casos. Las rutas de `/necto-internal/cases` abren casos, registran notas y permiten ejecutar acciones sobre los negocios de su cliente. `POST /necto-internal/cases/:id/account-email-change/request` envía un código al nuevo correo y `.../confirm` aplica el cambio. Las rutas usan la autorización interna o el acceso de pruebas de desarrollo en loopback. |

### Agendamiento (referencia para su reactivación)

- «Copiar enlace de reservas» en la operación comparte `/agendamiento/reservar/:businessId`. El canal público consulta `GET /agendamiento/public/:businessId`, pide horas libres en `GET …/slots` y crea citas pendientes con `POST …/appointments`. Requiere negocio activo, módulo habilitado y configuración publicada con profesionales. La duración se fija en el servidor. Si la modalidad es `both`, el cliente elige presencial o virtual. El comprobante no incluye datos de contacto ni notas.

- En `fix/agendamiento-idempotencia-reserva-publica`, el enlace público reutiliza `Idempotency-Key` si se pierde la respuesta. La cita guarda el comprobante original con una clave única por negocio. La pestaña puede recuperar el intento tras recargar sin guardar datos de contacto. En Chromium a 390 y 1366 px se descartó la primera respuesta 201 y se comprobó que el reintento recuperaba el mismo comprobante con una sola cita en Agenda y MongoDB. Ver [reservas públicas](../packages/services/necto-api/README.md#agendamiento--reservas-públicas).
- La configuración web abre en `/business/agendamiento/:id/:step?`. Sus cinco pasos guardan perfil, profesionales, reglas, operadores y revisión. El horario efectivo de la base sugiere franjas para los profesionales. Una configuración publicada conserva su estado al editarla.
- El administrador entra por `/business/app/:id/agendamiento/:section?`. El operador entra por `/business/operator/:id/agendamiento/:section?` y aterriza en su primera vista autorizada. Las vistas disponibles incluyen inicio, agenda, calendario, citas, disponibilidad y analítica. Equipo y configuración son administrativos.
- `agendamiento_appointments` usa un índice único de minutos reservados para rechazar cruces. Cancelar o marcar ausente libera la franja. Un cambio de horario que afectaría una cita vigente se rechaza. Las fechas y horas se interpretan en la zona del negocio.
- Consulta el [README del módulo web](../packages/apps/web/modules/app/src/modules/agendamiento/README.md) para rutas, permisos y recorrido por rol.

## 10. Frontend: patrones y diseño

El módulo web `access-entry` monta el selector público en `/acceso` con o sin sesión. La tarjeta «Soy dueño» abre `/super/login`. «Administro un negocio» y «Atiendo el día a día» abren `/business/access`, donde se resuelven los permisos. Las rutas desconocidas vuelven al selector. Los enlaces directos conservan los guards de sesión y onboarding que correspondan. Cada perfil se presenta con una escena vectorial propia, tres capacidades concretas y el método de autenticación (contraseña o código OTP).

En soporte, el cambio de correo de cuenta usa `SuperAdminEmailSupport` de `auth` y `BusinessSupportOperations` de `businesses`. Requiere MongoDB con transacciones y el transporte de correo configurado. El código vence a los 15 minutos, se bloquea tras cinco fallos y se puede reemplazar después de 60 segundos. La confirmación actualiza la cuenta, el historial y las asignaciones del titular con el correo anterior en una transacción. Conserva los administradores delegados y los correos de contacto. [Contrato y reintentos](../packages/services/necto-api/README.md#cambio-de-correo-de-cuenta-superadmin)

El panel `necto-internal` usa el diseño del workspace del SuperAdmin para la barra lateral, el encabezado y las superficies en tema claro y oscuro. Conserva la organización de vistas y fichas de `referencias html/necto-dashboard-clientes.html`. Usa controles de Elements y los datos de `necto-api` para calcular los estados y el seguimiento.

El selector incluye enlaces a la portada pública, ayuda y centro legal. Reutiliza el tema y el logotipo de Necto. Sus transiciones respetan la preferencia de movimiento reducido.

En el **workspace del SuperAdmin**, `/workspace` monta el **Inicio del workspace** (`WorkspaceHomePage`, sin `NectoFooter`) con barra central del **Asistente Necto**, cuadrícula 2×2 de tarjetas operativas con fotografías de estudio 3D (`public/images/workspace-home/`) y franja plegable de estado operativo; el **Directorio de negocios** pasa a `/workspace/businesses` (con estado vacío ilustrado con estudio 3D, tarjetas y ficha completa renovadas) y `/workspace/profile` muestra **Cuenta y seguridad** con datos reales de sesión, onboarding, preferencias por cuenta y dispositivo activo. El chat del workspace se integra como panel lateral derecho en `BaseAppShell` (`WorkspaceAssistantPanel` con expansión a pantalla completa, historial `Recientes` y preferencia `Memoria` por cuenta, adjuntos, dictado Web Speech y modo voz) acompañado de la píldora flotante `WorkspaceAssistantDock` que se oculta cuando el panel o la barra del Inicio están visibles. El asistente de creación/edición (`/workspace/businesses/new` y `/:id/edit`, `BusinessWizard`) usa un flujo editorial centrado de 3 pasos (Identidad con bloque fiscal opcional plegable, Módulos y Responsable inline sin modal).

En Turnos, «Configurar» abre `/business/turnos/:businessId` sin un paso fijo. El asistente consulta `progress.currentStep` del negocio antes de guardar progreso y retoma ese paso. Si no hay avance, comienza en Perfil de atención. Los enlaces a pasos concretos conservan su destino, incluida la revisión de un módulo ya configurado.

La [atención automática de Turnos](../packages/services/necto-api/README.md#sesiones-de-atención-automática) se controla por persona y fila desde `AutomaticPanel`. El servidor guarda la sesión en `turnos_automatic_sessions`. `TurnosStreamService` activa los plazos mientras haya una conexión de operación autorizada. El monitor de sala queda excluido. Al reconectar se revisan los llamados pendientes. La pausa de atención y la recepción de turnos son independientes. Cada fila permite configurar la demora, los rellamados, el sonido, la espera de clientes y el avance por ausencia. Los avisos conservan el inicio real de la atención.

En el [tablero de Turnos](../packages/apps/web/modules/app/src/modules/turnos/README.md#tablero-de-una-fila-manual), `TicketBoard` usa `@dnd-kit/core` para reordenar la espera, llamar y completar turnos por arrastre en modo manual. Las rutas de operación y administración aceptan `POST …/tickets/:ticketId/move` con `beforeTicketId` (o `null` para el final). MongoDB guarda la posición en `waitingPosition` y la API emite `ticket.moved`. El tablero, «Llamar siguiente» y la sala respetan el mismo orden. Reordenar y llamar al siguiente en modo manual requieren transacciones de MongoDB (réplica local `rs0`). La atención automática y los informes conservan la llegada real.

En ambos modos, `loadQueueBoard` reúne las respuestas de la fila antes de actualizar las columnas. Motion vincula las tarjetas por identificador de turno. El arrastre y los botones de las tarjetas manuales muestran una vista previa hasta que se consulta de nuevo la fila. Si la operación falla, se recupera el estado confirmado. Las [transiciones del tablero](../packages/apps/web/modules/app/src/modules/turnos/README.md#transiciones-del-tablero) respetan la preferencia de movimiento reducido.

En Turnos, el administrador habilita la pantalla en `/business/app/:businessId/turnos/display`. «Abrir pantalla de sala» abre `/business/app/:businessId/turnos/display/room` en otra pestaña sin el panel de gestión. Usa la sesión de `business-access` y las rutas protegidas `/insights/room-screen?view=display` y `/insights/events?view=display`. El ajuste `roomScreen.mode` conserva `shared` para negocios existentes. En `per-queue` se abre una pestaña por fila seleccionada con `queueId` en la URL, la consulta y los eventos. La API filtra los turnos por fila y la visibilidad del nombre. Un enlace de otra distribución o de una fila retirada deja de mostrar turnos. La tarjeta indica la fila real del llamado. El sonido necesita una acción en la pestaña. Ver el [README de Turnos](../packages/apps/web/modules/app/src/modules/turnos/README.md#pantalla-de-sala).

La portada de configuración base (`/business/setup/:businessId`) y sus 4 pasos (`data`, `schedule`, `category`, `review`) se unifican dentro de `BusinessWorkspaceShell` (sin `NectoFooter`) con estilos propios en `business-setup.css` y visuales de estudio 3D, conservando intactos todos los contratos del store, logo, horarios por módulo y perfil de Turnos. Los asistentes de Turnos, Pedidos y Agendamiento mantienen sus estilos en `src/css/business-configuration.css`. Cada paso de Turnos, Pedidos y Agendamiento incluye una explicación ilustrada vinculada a la configuración activa. Las escenas SVG usan la misma marca, órbitas, sellos y estilos de registro que `RegisterScenes` mediante `brand/SceneArt.tsx` y `brand/scene-art.css`. La configuración aprovecha el ancho de la ventana. En los asistentes de módulo, los pasos aparecen en una barra lateral en escritorio y en una franja horizontal en móvil. El formulario comparte el área de trabajo con la ilustración cuando hay espacio. En Turnos, la vista móvil de Reglas muestra primero la numeración y los umbrales. Las transiciones de rutas, relojes, fichas y tiquetes responden a los ajustes y respetan la preferencia de movimiento reducido. La vista de Reglas conserva el tiquete y los umbrales efectivos de la primera fila. Pedidos persiste sus ajustes (`pedidos_configurations`) y su operación de pedidos (`pedidos_orders`, `pedidos_order_counters`, `pedidos_customer_addresses`, `pedidos_payment_journal`) contra `necto-api` vía `/api/pedidos`, reporta su estado (`ready`/`pending`) desde el servidor al directorio de `business-setup` y arranca sin precarga automática de datos demo.

**Diseño de referencia:** `referencias html/necto-superlogin.html` (sección 11) y diseño NECTO en StockFlow. Dos columnas:
formulario a la izquierda y panel de marca a la derecha con matriz de puntos blancos que se iluminan al pasar el cursor sin animaciones continuas de fondo (`src/brand/InteractiveDotGrid.tsx`, compartida también con `business-access` sobre panel índigo/oscuro),
aros decorativos (`DecorativeCircles`), mensajes rotativos con transición escalonada (`RotatingBrandMessages`) y cinco ilustraciones vectoriales estáticas rotativas en `/super/register` (`RegisterScenes`, homólogas a `BrandScenes` en `/business/access`); en el paso del código del registro no hay panel (pantalla enfocada) y la escena del código va animada sobre el título (`src/brand/CodeVerificationArt.tsx`, prop `state` para la animación, parametrizada por prefijo de clases `na`/`sa` y usada también por el slide "codigo" de `BrandScenes`). Hooks compartidos entre módulos en `src/hooks/` (p. ej. `useTick`, cuenta atrás que se pausa con la pestaña oculta). Ambos módulos comparten enlaces cruzados bidireccionales (`AuthCrossLinks` y `EmailStep`).
Tema **claro** (panel naranja `#ff3f1a`) y **oscuro** (panel azul profundo `#190088`). Fuente **DM Sans** (300 a 700),
cargada **una sola vez** en `src/app/index.tsx` con `@fontsource/dm-sans/latin-*.css` (sin Google Fonts ni imports por módulo).

**Reglas de rendimiento** (aplicadas en todas las pantallas de acceso, configuración y bienvenida):
- Nada de bucles continuos: `requestAnimationFrame` solo mientras hay algo que mover (`InteractiveDotGrid` se detiene
  con el cursor quieto) y todo temporizador o rotación se pausa con la pestaña oculta (`document.hidden`) y respeta
  `prefers-reduced-motion` (`RotatingBrandMessages`, `BrandScenes`, `useTick(active)`).
- Animar solo `opacity` y `transform`: **no animes `filter`** (el `blur` de los mensajes rotativos se quitó por eso).
  `will-change` solo en lo que está en pantalla (`.ob-art-scene.is-active`, no `.is-past`). En equipos modestos
  (`isLowPowerDevice()`) `ArtStage` apaga los trazos animados.
- En SVG, leer geometría (`getBBox`) en una pasada antes de escribir animaciones.
- Las animaciones CSS sobre elementos SVG (`scale`, `translate`, `stroke-dashoffset`) corren en el hilo principal:
  recalculan estilo y layout en cada cuadro. Que sean cortas: `ArtStage` las pausa tras `settleMs` (14 s por
  defecto; 6 s en `/welcome/ready`) y en equipos modestos apaga destellos y trazos.
- `scrollbar-gutter: stable` solo en el workspace (`html:has(.ws-shell-inner)` en `src/css/base.css`): en las pantallas
  de pantalla completa el hueco reservado mostraba una franja gris a la derecha.
- `/welcome/ready` es una página quieta, con fondo blanco en tema claro: las formas de marca son decoración fija (`GeometryBackdrop`, en `.ob-decor`
  con `contain: strict`) que solo entra una vez con CSS, con parallax según el puntero (Web Animations de `translate`, unas 8 actualizaciones por segundo, sin bucle; no en pantallas táctiles ni con movimiento reducido). Se quitó el juego de formas (física en `requestAnimationFrame`)
  porque hacía lenta la app.
- Carga diferida: `LaunchSequence` solo se descarga en modo intro; los pasos de `/welcome/*` usan los loaders de
  `onboarding/pages/loaders.ts`, que además precargan el paso siguiente.
- Mientras se cargan datos se muestran **skeletons** (`src/components/skeleton/`, propio porque Elements no trae uno)
  con la forma del contenido, no textos tipo "Un momento…".

**Tokens de marca** (en `src/css/theme.css`): `necto` / `secondary-600` `#190088`, `necto-hover` `#17016c`,
`necto-dark` / `brand-500` / `necto-accent` `#ff3f1a`, `necto-dark-hover` / `brand-600` `#e5351a`,
`necto-link` / `accent-300` `#97d6df`, `gray-100` `#ececec`, `ink-body` `#212121`, `cream` `#efe6d3`.

Los botones «Escribir por WhatsApp» en Ayuda, «Continuar con mi correo» en el acceso al negocio y «Aceptar» en el aviso de cookies usan texto blanco sobre `brand-700` y cambian a `brand-800` al pasar el puntero. Para verificar el contraste, ejecuta la regla `color-contrast` de axe sobre esos controles en `/ayuda`, `/business/access` y `/super/login`, respectivamente. El mínimo es 4,5 a 1 en los tres.

**Cómo está hecho el módulo** (`src/modules/super-admin-auth`, README propio):
`SuperAdminAuthLayout` (layout compartido, el panel de marca no se reinicia al cambiar de pantalla),
`pages/`, `components/`, `api/` (cliente HTTP con timeout y errores tipados), `stores/` (sesión MobX en
`sessionStorage`, clave `super-admin-auth:session`), `validation.ts` (espejo de las reglas del backend),
`styles/auth-layout.css` (clases con prefijo `sa-`).

La escala tipográfica de marca usa DM Sans con pesos 300 (Light), 400 (Regular) y 700 (Bold), en tamaños 36 px (Bold), 24, 16, 14 y 12 px. Los títulos y encabezados usan azul profundo #190088 y el texto general #212121.

Los selectores segmentados de vistas usan DM Sans Regular 400 para las opciones y Bold 700 para la seleccionada, con el estado activo naranja (`brand-500`) con texto e iconos blancos (`#ffffff`) en ambos temas. El estilo compartido está en `src/css/view-selectors.css`; las opciones activas usan `necto-view-active`.

**Reglas de trabajo con Elements**
- **No modifiques** los archivos de `src/elements/`. El acabado propio se aplica con `className`
  desde el módulo.
- El tema oscuro usa la clase `.dark` en `<html>`, gestionada por `uiStore` (clave
  `webforge-ui-preferences` en `localStorage`). El tema por defecto es **claro**.
- `TermsCheckbox` usa `LegalSwitch` y abre `TermsAcceptanceModal` para leer y aceptar los términos.
- Los textos de la interfaz van en español; los mensajes del servicio se traducen a un aviso entendible.

**Cómo pedir un componente nuevo a Elements** (herramientas MCP `webiai-elements::*`, hay que cargarlas con
`tool_load` antes de usarlas):
1. `ui_lookup` para confirmar el nombre exacto y las variaciones.
2. `ui_implement` con `select` y luego `commit: true`, pasando `project_src_files` (lista de archivos
   existentes) para detectar solapamientos.
3. Descargar el `.tar.gz` de la URL que devuelve (**caduca en 30 minutos**) y extraerlo en `src/`.
4. Verificar los hashes MD5 del manifiesto y correr `tsc --noEmit`.
5. Si un archivo existente difiere del paquete, **no lo sobrescribas**.

## 11. Carpetas y repos de referencia

Son **solo para consultar**. No se versionan en este repo.

| Ubicación | Qué es | Cómo usarla |
|-----------|--------|-------------|
| `/workspaces/framework-modular/referencias html/` | Diseños HTML de referencia. Incluye `necto-configuracion-turnos.html`, `necto-dashboard-admin.html`, `necto-dashboard-turnos.html`, `necto-display-turnos.html` (pantalla de sala), `necto-login-admin.html`, `necto-workspace.html`, `necto-centro-legal.html`, `necto-agendamiento.html` (configuración y operación de administrador y operador), `necto-superlogin.html` (login y registro), `necto-dashboard-clientes.html` (panel interno de clientes y soporte), `necto-negocios-configuracion.html` (configuración inicial del negocio), `necto-onboardingBienvenida.html` (animación de bienvenida), `necto-telefono.html` y `necto-origen` (este último sin extensión). Está en `.gitignore`. | Ábrelos en el navegador para comparar el diseño. Los datos y las integraciones simuladas son material de referencia. |
| `/workspaces/Repo-prueba` | Repo de la persona: **Turnos** y **Agendamiento**. Remoto `STT-Software/STT-Necto-Turnos-Agendamiento`, rama `master`. Backend Express + Bun + DynamoDB con el SDK de WebIAI; frontend React con stores *mock* (localStorage). Tiene también un SuperAdmin/negocios/OTP *mock* y el backend de Referidos ya portado (`ReferidosDAO`) con su dominio de frontend, **sin pantallas de referidos**. | Referencia de **qué hacen** Turnos y Agendamiento. Docs útiles en `docs/`: `flujo-modulo-turnos.md`, `flujo-modulo-agendamiento.md`, `flujo-superadmin.md`, `correr-local.md`, `arquitectura-infraestructura.md`. **Su arquitectura es distinta** (WebIAI/DynamoDB); no la copies, tradúcela a la de este repo. |
| `/workspaces/_necto_referidos_src` | Clon superficial (`--depth 1`) y **solo lectura** de `STT-Software/necto_reservas_y_referidos` (rama `main`), repo del compañero: **Reservas** y **Referidos**. Backend: Lambda única con DynamoDB y JWT de Cognito. | Documentación de producto en `Docs/`: `Modulo-Referidos.md`, `Modulo-Reservas.md`, `Producto-Necto-MVP.md`. Referidos: backend en `packages/services/core/src/referrals/`, frontend en `packages/web/app/src/{domain,pages}/referrals/`. **No lo modifiques.** |

Acceso a repos privados: `gh repo clone STT-Software/<repo>` (usa el token de `gh`). `git clone` a
secas falla por autenticación.

Si una carpeta de referencia no existe en tu sesión (porque cambió el entorno), pídesela a la persona
o vuelve a clonarla; no inventes su contenido.

## 12. Herramientas del entorno y trampas conocidas

- **GitHub.** Revisa `git status` y la rama antes de editar. Si HTTPS necesita autenticación, usa el helper de `gh` en ese comando. Evita configurar credenciales o imprimir secretos.
- **Puerto web.** Si otro proyecto ocupa `6020`, Vite puede usar el siguiente puerto. Para elegirlo de forma explícita, usa `npm run dev --prefix packages/apps/web/modules/app -- --port 6021 --strictPort` y ajusta `CORS_ORIGIN` y `PUBLIC_APP_URL` cuando corresponda.
- **Proxy.** El prefijo de Vite distingue al cliente. Por ejemplo `/api/business-access/business-access/otp/request` se reenvía como `/business-access/otp/request`. Si llamas a la API directamente, usa su ruta sin el prefijo de Vite.
- **Navegador.** Espera a que termine la carga diferida antes de tomar capturas. Usa perfiles separados para ambos roles. En entornos con memoria compartida limitada, Chrome headless admite `--disable-dev-shm-usage`. Guarda solo las evidencias necesarias en el lugar autorizado.
- **Sesión.** El token del SuperAdmin se guarda en `sessionStorage`. El acceso de negocio conserva su token en memoria y puede renovar mediante la cookie de servidor. Una recarga o pestaña nueva puede ofrecer continuar con la sesión de negocio.
- **OTP.** Los límites de Nest y de `access_rate_limits` pueden producir `429` durante pruebas repetidas desde la misma IP. Un `202` durante el intervalo de reenvío puede corresponder al código vigente. Lee el correo más reciente en Mailpit y usa contadores limpios en una base de pruebas.
- **Cookies.** `COOKIE_CONSENT_ALWAYS_SHOW_ON_LOAD` sigue activo para comprobar el aviso en cada carga completa. La pestaña de sala omite la repetición si ya hay una decisión vigente. Acepta el aviso antes de comparar el diseño en el navegador.
- **MongoDB.** Los cambios de contraseña en el `.env` no se aplican a usuarios que ya existen en un volumen inicializado. Usa una base de prueba o recupera las credenciales del entorno antes de reinicializar. Eliminar un volumen borra sus datos. Mongoose tampoco elimina índices históricos de forma automática.
- **Pruebas del backend.** Si ejecutas `node --test` directamente, hazlo desde el servicio y conserva las comillas del glob. Los esquemas de Mongoose declaran tipos explícitos para funcionar con `tsx`. La compilación de Nest usa `tsconfig.build.json` y la ejecución de pruebas usa `tsx`.
- **WebIAI.** El scaffolding original se preparó en el repo cuando el registro de WebIAI devolvía un error. Inspecciona la herramienta disponible si necesitas instalar otro componente. La app y el backend se levantan con npm.

## 13. Decisiones tomadas, pendientes y diferidas

### Decisiones vigentes

- **Datos del negocio.** El SuperAdmin asigna jefe, módulos, moneda y zona horaria. El administrador puede editar el perfil operativo y el horario base. Los módulos calculan la herencia del horario al leerlo. La moneda y la zona horaria definen el contexto de la operación.
- **Renovación de sesión del negocio.** En Resumen, Turnos, Agendamiento y Pedidos, un 429 de `POST /business-access/session/refresh` muestra la espera y conserva la ruta. El cliente respeta `Retry-After` incluso al recargar la pestaña. Al vencer el plazo, la persona puede reintentar. Un fallo de conexión permite reintentar al recuperar la red.
- **Directorio de negocios.** Pausar o reanudar desde la ficha actualiza las tarjetas y el recuento del filtro seleccionado. Si desaparece la última página, el directorio muestra la última disponible. El selector superior conserva el portafolio completo.
- **Borrado de negocios.** Es **lógico**, no físico: el dueño confirma escribiendo el nombre exacto y el negocio queda `paused` con `deletedAt`/`deletedBy` en el mismo documento (no se borra nada de la base). `BusinessStatus` no gana estados nuevos: lo eliminado se reconoce por `deletedAt`, y `{ deletedAt: null }` también encuentra los documentos anteriores que no tienen el campo. Toda lectura y escritura de negocios vivos filtra por ese campo, así que desaparece de la lista, la ficha, el CSV, el directorio de otros módulos y de la configuración base. El evento `BusinessDeleted` es lo que permite a `business-access` revocar de inmediato invitaciones y códigos manuales pendientes, y con ellos el acceso del jefe y de los operadores (las sesiones abiertas caen en la siguiente petición). No hay restauración: si se necesita, es producto nuevo.
- **Acceso por correo.** Los módulos conservan sus propias asignaciones. El registro de fuentes permite a `business-access` resolverlas en cada petición. `404 email-not-assigned` informa que el correo carece de un acceso asignado. Los límites de OTP reducen el número de consultas.
- **Transferencias desde Soporte.** El negocio conserva su ID, configuración y datos. La transferencia rota la asignación que valida los códigos temporales del propietario. Las sesiones iniciadas con un código temporal vinculado a la asignación anterior pierden vigencia y un administrador delegado puede seguir entrando con su correo.
- **Turnos.** Administradores y operadores autorizados pueden atender simultáneamente un turno por fila. Cada tablero consulta `tickets/current?queueId=…`. Inicio y Equipo cuentan las atenciones simultáneas. Completar en automático llama al siguiente de esa misma fila. Al perder permisos se devuelven solo los turnos de las filas afectadas. En bases existentes, [migra el índice de atención](../packages/services/necto-api/README.md#migración-del-índice-de-atención-por-fila) con `npm run migrate:turnos-queues -- --apply` en el servicio tras comprobar el resultado en seco. Mongoose conserva el índice histórico que bloquea las demás filas.
- **Agendamiento.** Una vez publicado el módulo, las ediciones preservan el acceso operativo. La verificación de horarios y las escrituras de citas se coordinan por negocio en el proceso de la API. El índice de MongoDB evita reservas solapadas.
- **Correo.** Un proveedor puede aceptar un mensaje sin confirmar que llegó al buzón. En desarrollo, Mailpit captura los mensajes en local.

- **Cierre de jornada de Turnos.** El administrador revisa todas las filas, termina las atenciones en curso y confirma la cancelación de la espera con motivo «Cierre de jornada». El servidor guarda el resumen y el responsable, detiene las sesiones automáticas y bloquea la emisión hasta el siguiente día local o la reapertura manual. Cambiar de fecha sin cerrar conserva los turnos abiertos.

- **Estadísticas de Turnos.** El administrador consulta `/business/app/:businessId/turnos/statistics`. `GET /turnos/businesses/:businessId/insights/statistics` compara turnos emitidos en dos períodos consecutivos de igual duración en días locales. Acepta fila y hasta 92 días. Cada período tiene un límite independiente de 20 000 turnos. Si se supera se indica en pantalla y se oculta la comparación. El CSV reutiliza `/insights/tickets.csv` con las fechas y la fila visibles.

- **Seguimiento de Turnos.** El detalle y la confirmación del turno muestran la espera estimada, las simulaciones y el estado real de los avisos de WhatsApp por separado. El enlace privado de 24 horas abre `/turnos/seguimiento` con la clave en el fragmento. La vista del cliente consulta la API sin sesión y se actualiza cada 15 segundos. [Contrato y límites de la simulación](../packages/services/necto-api/README.md#seguimiento-y-simulación-de-whatsapp).

### Preguntas abiertas

- En Turnos, si las filas automáticas también avanzan al cancelar o marcar ausente, y cómo se repartirá SSE entre varias instancias si se escala el backend.
- En Turnos, si se envía una invitación al asignar operadores y qué proveedor de WhatsApp se usará para encuestas.
- En configuración base, si el administrador podrá editar moneda o zona horaria y si cambian los límites de descripción y franjas.
- En diseño, el tema por defecto y la unificación del logotipo que usa `super-admin-auth` con `brand/NectoLogo`.
- En despliegue, el proveedor SMTP de cada entorno y si se incorporan verificaciones automáticas de cada PR. La firma asimétrica del JWT se reconsideraría si una capacidad se separa en otro servicio.

La [sección 3](#3-estado-actual) recoge las capacidades pendientes del producto de forma separada.

## 14. Cómo retomar el trabajo

1. Lee este documento, `AGENTS.md` y los README de los módulos afectados.
2. Revisa `git status`, la rama actual y el historial reciente de `origin/integration`.
3. Si cambias comportamiento, levanta los servicios necesarios y verifica el recorrido con los roles afectados.
4. Actualiza el contrato y las guías que cambien. Registra lo que verificaste y los límites del cambio.

## 15. Mantener este documento

Actualiza la fecha y el commit de `origin/integration` del encabezado si cambia el estado compartido. Refleja módulos, rutas, herramientas, variables, decisiones y pendientes vigentes. Deja los detalles de las API y la UI en los README propietarios y enlázalos desde aquí.
