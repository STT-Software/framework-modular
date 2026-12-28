# Pedidos (frontend)

`orders-config` contiene la configuración de Pedidos y su espacio de trabajo operativo. La configuración, el equipo, las asignaciones de operadores y la operación principal de pedidos (creación, transiciones de etapa, logística, programación, intentos fallidos de entrega, cancelaciones, direcciones de clientes y cierres de pago) se consultan y persisten en MongoDB mediante `necto-api`.

## Rutas

| Ruta | Uso |
|------|-----|
| `/business/pedidos/:businessId?/:step?` | Configuración de Pedidos para el administrador. |
| `/business/app/:businessId/pedidos/:section?/:id?` | Espacio de trabajo operativo. El inicio usa `dashboard`. |
| `/business/pedidos/:businessId/operator` y `/business/pedidos/:businessId/dashboard` | Rutas anteriores que redirigen al espacio de trabajo. |
| `/catalogo-clientes/:businessId?` | Tienda del negocio con el catálogo publicado en el servidor. |
| `/checkout?org=…&receipt=…` | Verifica el comprobante y muestra el simulador de pago. También admite la ruta anterior de tienda con código y referencia. |

El administrador entra al asistente desde «Mis módulos». El operador entra con el código enviado a su correo y aterriza en el inicio de Pedidos. El servidor consulta su asignación en cada petición para confirmar el acceso y hacer cumplir sus etapas autorizadas. [Acceso por correo](../business-access/README.md)

La navegación lateral mantiene **Inicio** independiente. Después presenta **Operación** (Pedidos, Novedades de entrega, Envíos y recolecciones y Conversaciones), **Comercial** (Seguimiento de ventas, Catálogo y Analítica) y **Administración** (Negocios y Operadores). Usa Heroicons y el mismo orden en escritorio, móvil y el desplegable contraído del módulo. Cada perfil ve sus opciones autorizadas, sin grupos vacíos; **Negocios** conserva el acceso al selector de negocios y **Seguimiento de ventas** enlaza directo a `conversations?vista=seguimiento`. Las tres secciones se pueden contraer por separado y conservan su estado al navegar, recargar o alternar entre la barra expandida y el menú contraído.

En **Inicio**, el operador cuenta con un buscador directo de pedidos en todos los estados, contadores clicables limitados a sus etapas asignadas (con accesos a Programados e Historial) y el resumen de configuración y etapas plegado por defecto para evitar saturación visual. Quienes solo tienen la etapa de Despacho entran a Pedidos directamente en la lista de «Listos para despacho».

## Configuración y equipo

Los siete paneles del asistente cubren perfil, modalidades de entrega, confirmación, envíos y tiempos, pagos y políticas, operadores y revisión. [`wizard.ts`](wizard.ts) vincula los pasos de la interfaz con los identificadores de progreso de la API. Al publicar (`POST /complete`), el servidor congela una instantánea (`publishedSnapshot`) para la operación en curso mientras permite editar borradores en paralelo (`hasPublishedPolicy`, `hasUnpublishedDraft`).

### Publicar la configuración

1. En la primera configuración, comprueba los datos sugeridos y abre **Revisión**. **Publicar configuración** habilita la operación y abre Inicio de Pedidos. La tienda requiere también un catálogo publicado y al menos una modalidad de venta en línea (domicilio o retiro). Si eliges solo atención en sitio, la revisión te avisa y el enlace público informa que los pedidos en línea están desactivados.
2. Al editar, **Cambios sin guardar** indica datos locales. Al cambiar de paso se guardan las secciones válidas. **Borrador guardado** indica que la operación y la tienda siguen usando la publicación anterior. El equipo y sus permisos se actualizan inmediatamente al guardar cada operador.
3. Revisa el resumen y selecciona **Publicar cambios**. Si las reglas coinciden con la versión activa, el botón **Ir a Pedidos** abre la operación directamente.
4. Si otra sesión cambió el borrador, el asistente detiene el guardado o la publicación. Copia los cambios locales que quieras conservar antes de recargar. Revisa la versión actual y vuelve a aplicar lo necesario.

El administrador puede asignar operadores a Confirmación, Preparación y Despacho, otorgar o revocar explícitamente el permiso de caja (`canCollectCash`, con trazabilidad `cashGrant` / `cashRevokedAt` y distintivo «Caja»), y gestionar el equipo desde el asistente o desde la sección «Operadores» de la operación. La publicación actualiza el estado de preparación que consulta la configuración base. [Contrato de `necto-api`](../../../../../../../services/necto-api/README.md#módulo-pedidos)

En Chromium con la API, MongoDB y Mailpit locales se verificaron la primera publicación, el rechazo de cambios desactualizados y la recarga, la conservación de la versión de tienda al editar permisos y el paso de atención solo en sitio a retiro. Se recorrieron los siete pasos a 390 píxeles de ancho y se comprobó el resumen de Administración en escritorio.

## Operación persistida en servidor y módulos locales

Los permisos de acción se derivan del rol y de las etapas vigentes del actor, separadamente del permiso de Caja:

| Acción | Acceso |
| --- | --- |
| Crear, confirmar, programar o activar pedidos manualmente | Administrador o Confirmación. |
| Cancelar pedidos | Administrador o Confirmación, respetando `cancellationLimit`; en camino, solo administrador. |
| Editar logística y registrar novedades de entrega | Administrador o Despacho; cancelar una entrega en camino sigue reservado al administrador. |
| Consultar, abrir y solucionar novedades | Administrador, Confirmación o Despacho. |
| Guardar direcciones | Administrador, Confirmación o Despacho. |
| Crear un pedido pagado, registrar pagos y consultar el libro de pagos | Administrador o Caja; crear sigue requiriendo además Confirmación. |
| Abrir conversaciones o el panel de chat | Administrador o Confirmación. |
| Configuración de Conversaciones y acceso a Catálogo | Solo administrador, también mediante URL directa. |

Los precios, cargos, flete y efectivo admiten hasta dos decimales. «Paga con» y «Monto recibido» calculan la diferencia en centavos y bloquean la confirmación si falta dinero. Por ejemplo, tres unidades de $ 25.000,15 suman $ 75.000,45 y dejan $ 0,05 de cambio al recibir $ 75.000,50.

«Pagado» se deshabilita al crear sin Caja; «Confirmar ya» requiere Confirmación o administrador. Las acciones de programación, cancelación y logística siguen las mismas reglas en tarjetas, lista y modales. Los permisos se actualizan al recargar el espacio operativo desde el servidor. Al editar un operador sin enviar `stages`, se conservan sus etapas actuales; las tres etapas por defecto solo se aplican a altas nuevas y una lista vacía sigue siendo inválida.

- **Persistido en MongoDB (`necto-api`):** el espacio operativo carga los pedidos, direcciones guardadas de clientes, libro de pagos y política publicada (`policy`) desde `/pedidos/businesses/:businessId/operation/:role`. Un negocio nuevo inicia vacío (`[]`), sin precarga automática de datos ficticios de pedidos, incidencias ni conversaciones.
- **Recogidas de transportadoras**. Las transportadoras habilitadas, la favorita y el envío propio se toman únicamente de la política publicada de Pedidos. Solo los administradores ven «Configurar transportadoras». El enlace abre «Envíos y tiempos» en el asistente. Publica los cambios para aplicarlos a los filtros, las nuevas recogidas, las programaciones fijas y los pedidos. Se retiraron el modal de preferencias y su almacenamiento local. Al abrir la sección, [PickupStore](operation/stores/PickupStore.ts) lee las recogidas eventuales y programaciones fijas desde `GET /pedidos/businesses/:businessId/operation/:role/pickups`. El administrador y quienes tengan Despacho pueden crear recolecciones y crear, editar, pausar o reactivar programaciones. En la tabla y las tarjetas móviles, «Cambiar estado» muestra los destinos permitidos para cada eventual y envía `PATCH /pedidos/businesses/:businessId/operation/:role/pickups/:pickupId/status`. Una Programada puede pasar a Asignada, Con novedad o Completada. Una Asignada puede pasar a Con novedad o Completada. Desde Con novedad se puede volver a Programada o Asignada, o completar la recolección. La fecha y el horario se conservan. Completada es definitiva. Cada cambio reemplaza la nota anterior por la nueva (opcional, hasta 300 caracteres) o la elimina si se deja vacía. La respuesta actualiza la vista, los contadores, los filtros y el CSV de las filas visibles con el estado en español y su nota. La API devuelve el código `REC-001` y los días ordenados de lunes a domingo. Una edición conserva el estado activo o pausado. La vista muestra carga, listas vacías y errores, bloquea el doble envío y reutiliza la clave de la creación eventual al reintentar. Se ignoran los datos de demostración y las claves locales anteriores.
- **Políticas comerciales y 7 transportadoras unificadas:** `OrdersStore` hidrata `policy` y `actorCanCollectCash` desde el servidor, derivando las transportadoras activas y favorita de las 7 transportadoras canónicas (`Servientrega`, `Coordinadora`, `Inter Rapidísimo`, `Envía`, `TCC`, `Deprisa`, `Domina`) más `Envío propio` (`hasOwnCourier`), filtrando medios de pago permitidos, calculando tarifa automática de envío (`fixed`, `free_from`, `to_confirm`), validando pedido mínimo, bloqueando creación no programada fuera de horario cuando `outOfHoursPolicy === "reject"`, avisando cuando `requirePrepaymentBeforePrep` exige pago previo y aplicando `cancellationLimit`.
- **RBAC por sección y permiso de caja:** [`operation/sections.ts`](operation/sections.ts) (`canAccessPedidosSection`) filtra la navegación lateral y protege las rutas directas con una vista de «Acceso restringido» según rol y etapas (`admin`, `confirmation`, `preparation`, `dispatch`). La gestión de columnas personalizadas del tablero Kanban es exclusiva de administradores, y el registro de pagos o cierre de entrega con cobro pendiente exige permiso de caja (`admin` o `canCollectCash`), mostrando `authorizedBy` y `cashCustodian` en el comprobante.
- **Integridad operativa y seguridad:** cada mutación envía `expectedVersion` (recargando ante `409 stale-order`), las operaciones críticas (`POST /orders`, `POST /close-delivery`, `POST /payment`) envían `Idempotency-Key`, y nunca se almacenan claves API de modelos de IA en el navegador (`ConversationsStore` depura cualquier `apiKey` heredada de `localStorage`). Se eliminó el archivo sin uso `SettingsPage.tsx`.
- **Columnas compartidas del tablero Kanban.** Administración y operadores reciben `boardLayout` al cargar la operación. Hasta el primer cambio se muestran las cinco columnas del perfil activo. Solo Administración puede crear, renombrar, cambiar colores, mover o eliminar columnas personalizadas y editar o mover las cinco obligatorias. Se admiten hasta 15 en total, con nombres de 1 a 40 caracteres únicos sin distinguir mayúsculas ni tildes. El orden es visual y las columnas adicionales no crean etapas de pedido. Cada cambio envía el diseño completo y su versión a `PUT /pedidos/businesses/:businessId/operation/:role/board-layout`. Ante un conflicto se recarga el tablero para revisarlo antes de reintentar. Las otras sesiones ven el cambio al recargar. Las preferencias anteriores del navegador se ignoran y no se importan.
- **Integraciones pendientes.** La integración productiva con WhatsApp, Messenger, Instagram, modelos de IA, StockFlow y la pasarela de pagos sigue pendiente.

### Despacho y entrega

Desde la tarjeta, el menú de la lista o el detalle, elige **Confirmar entrega** y comprueba quién recibe el pedido. Para domicilio, primero pasa de Listo a En camino. En retiro y consumo en sitio, confirma desde Listo.

| Estado de pago | Quién puede cerrar | Resultado |
| --- | --- | --- |
| Pagado | Administración o Despacho | Comprobante de entrega sin otro cobro. |
| Pendiente | Administración o Despacho con Caja | Comprueba el importe recibido y el cambio. La entrega registra el cobro y genera un comprobante. |

Si tienes Despacho sin Caja y falta el pago, pide a una persona con Caja que lo registre. Actualiza y vuelve a abrir la entrega. Si Caja cambia el pedido mientras el formulario está abierto, revisa la versión actual antes de confirmar.

Si falla la conexión al cerrar, la web consulta el pedido. Si la consulta tampoco responde, pulsa **Verificar entrega** para volver a consultar el comprobante. Evita cobrar de nuevo. El detalle conserva el comprobante, la fecha, el responsable y quién recibió el pedido.

Verificado en Chromium con la API y MongoDB locales en vistas de escritorio y móvil. Se probaron las tres modalidades, los permisos de Despacho y Caja, la pérdida de respuesta al confirmar y un cobro simultáneo desde el detalle de Conversaciones. En los siete pedidos entregados, el neto de Caja coincidió con el total de cada pedido.

### Caja y reembolsos

En Gestión de pedidos, el administrador y los operadores con permiso de Caja pueden registrar el cobro completo desde la tarjeta, la lista o el detalle. El detalle muestra los movimientos, su responsable, el comprobante y el neto del pedido. Un cierre de entrega que ya estaba pagado aporta cero al neto.

- **Registrar cobro** confirma el importe recibido. Si el pedido ya está pagado, Caja rechaza un segundo ingreso.
- **Revertir cobro** corrige un registro erróneo en un pedido abierto. Escribe el motivo. Se conserva el ingreso, se agrega una salida vinculada al comprobante y el pedido vuelve a quedar pendiente de pago.
- **Reembolsos pendientes** aparece cuando hay pedidos cancelados que se pagaron, incluso por una entrega fallida. Abre el pedido, comprueba la devolución al cliente y elige **Registrar reembolso**. Escribe el motivo y confirma. El registro descuenta el total del pedido sin incluir el cambio entregado, cierra el pendiente y mantiene el pedido cancelado. La salida de dinero es independiente del retorno de productos.

El registro es manual y total. El sistema no envía dinero al cliente ni procesa devoluciones parciales. Ante un fallo de conexión, revisa el historial antes de continuar y evita entregar el dinero otra vez. Si el neto histórico y el pedido discrepan, revisa los comprobantes con Administración. Los movimientos anteriores se conservan.

La comprobación local con Chromium, la API y MongoDB cubrió cobro, intento duplicado, reversión y nuevo cobro, cancelación desde el detalle y reembolso desde la lista. En móvil se verificaron la pérdida de respuesta al guardar la salida y los permisos con y sin Caja. Dos solicitudes simultáneas desde Administración y Caja dejaron una sola salida vinculada al cobro original.

### Recuperar un pedido manual

En «Nuevo pedido», si se pierde la respuesta al registrar una venta pagada o pendiente, pulsa **Verificar pedido** antes de volver a cobrar. La consulta recupera el comprobante si el servidor guardó el pedido. Si la consulta falla, vuelve a verificar. Si el servidor aún no encuentra la venta, revisa el formulario y vuelve a registrarla. Se reutiliza la clave del intento anterior por si la solicitud inicial llega con retraso.

Al cerrar el formulario o recargar la misma pestaña, vuelve a abrir «Nuevo pedido» para verificar. La pestaña conserva únicamente la clave de la operación por negocio, rol y operador en `sessionStorage`. Tras una recarga tendrás que rellenar el formulario si el pedido nunca llegó al servidor. Si el navegador bloquea el almacenamiento, verifica antes de recargar o salir del módulo. Una venta confirmada libera la clave para poder registrar otra compra idéntica.

### Confirmación y preparación

- La confirmación automática deja el pedido en **Confirmado**. Los pedidos con flete superior al tope activo o con comprobante obligatorio esperan revisión. En modo agente, el equipo confirma manualmente mientras WhatsApp siga sin conexión.
- Para confirmar una transferencia con comprobante obligatorio, abre el detalle, verifica el comprobante fuera de Necto e introduce la referencia. La tarjeta, la lista y el arrastre al estado Confirmado abren el mismo formulario. La referencia aparece en Historial. El pago se registra por separado en Caja.
- Con pago previo obligatorio, el equipo de Preparación puede iniciar el pedido solo después del cobro. Al pasar de Confirmado a En preparación empieza el tiempo objetivo de preparación. Al terminar, marca el pedido como Listo.
- La lista, el tablero y el detalle avisan de urgencia, retraso de preparación y confirmación vencida. **Solo alertar** permite confirmar después del plazo. **Cancelar automáticamente** cierra el pedido desde el servidor y deja pendiente el reembolso si ya estaba pagado. No se envían avisos externos. Los pedidos anteriores sin estas reglas no reciben plazos retroactivos.

### Pedidos programados

`ScheduledOrdersWorker` revisa los vencimientos en `necto-api` cada 10 segundos, incluso con todas las pestañas cerradas. Al activarse, sale de Programados y pasa a Confirmado si corresponde la confirmación automática. En los demás casos pasa a Nuevo y comienza el plazo de confirmación si aplica. La cuenta atrás es informativa. Si llega a cero, se muestra «Pendiente de activación» hasta recibir el estado del servidor. Gestión de pedidos lo consulta cada 15 segundos con la pestaña visible, al recuperar el foco o la conexión y al pulsar Actualizar.

El administrador y los operadores con Confirmación pueden adelantarlo con **Activar ahora**. Solo esta acción manual envía `PATCH /orders/:orderId/schedule` con `scheduledFor: null` y la versión actual. [Reglas de activación](../../../../../../../services/necto-api/README.md#activación-de-pedidos-programados)

### Novedades de entrega

En un pedido a domicilio listo o en camino, pulsa «Reportar novedad» y elige el motivo y el resultado. Un reintento vuelve a Listo y queda pendiente en Novedades. Una cancelación queda solucionada. El detalle del pedido cuenta cada intento una sola vez.

La bandeja consulta `GET /incidents` al entrar y al pulsar «Actualizar novedades». La fila abre el historial por guía y «Gestionar» abre la ficha por identificador. Al gestionar una pendiente, el servidor registra la apertura. Indica la solución, quién recibe y una observación de 10 a 50 caracteres. Para cambiar de ciudad puedes indicar la nueva calle por separado. «Solucionar» actualiza la ficha del pedido y su historial. Las fechas de reintento son instrucciones registradas para el equipo.

[IncidentStore](operation/stores/IncidentStore.ts) usa exclusivamente la API. Las claves antiguas del navegador se ignoran, sin importación ni borrado. Si cambia la versión, se recargan el pedido y la bandeja para revisar la decisión antes de reintentar. [Contrato de Novedades](../../../../../../../services/necto-api/README.md#novedades-de-entrega)

## Publicación y compra

Cada negocio empieza con **0 productos**. Cambiar el perfil conserva el catálogo. «Cargar productos de ejemplo» agrega al borrador los ejemplos del perfil que falten por nombre. Cada alta, edición, cambio de disponibilidad, eliminación, importación y creación de carpeta guarda el borrador en el servidor. El indicador de cambios compara los productos del borrador con la última publicación.

En «Seleccionar archivos» elige o crea una carpeta y sube imágenes PNG, JPG o WebP de hasta 2 MB cada una. La biblioteca es privada. Para eliminar una imagen en uso, quítala primero de los productos y publica el cambio. Los borradores y archivos antiguos del navegador no se leen ni se importan.

«Guardar y Publicar» actualiza la tienda. Si otra sesión modificó el catálogo, cierra el editor, pulsa «Recargar catálogo» y revisa la versión actual antes de repetir el cambio. [Contrato del borrador y las fotos](../../../../../../../services/necto-api/README.md#borrador-y-fotos-del-catálogo)

La tienda solo lee el catálogo publicado y omite productos no disponibles. Un enlace sin negocio o sin publicación no muestra productos de ejemplo. La tienda usa los precios y modalidades vigentes. Si cambia la versión durante una compra, hay que revisar de nuevo el carrito.

### Confirmación de la compra

Completa «Nombre completo» y «Teléfono / WhatsApp» en el carrito. El nombre necesita al menos 2 caracteres sin contar espacios y el teléfono de 7 a 15 dígitos. Para «Domicilio», escribe la dirección completa con calle, número, barrio, apartamento o referencia y ciudad. En «Retiro» aparece el nombre del negocio y no se envía una dirección. El formulario empieza vacío e ignora los antiguos parámetros de contacto y entrega del enlace.

Si un dato es inválido, corrígelo en el campo señalado. Una respuesta 400 por datos del comprador descarta el intento pendiente. Cambiar los datos de contacto o entrega invalida el comprobante mostrado. Los espacios al principio y al final no cambian la compra.

«Confirmar pedido» envía el carrito una sola vez mientras se espera la respuesta. El comprobante y el QR aparecen cuando la tienda recibe la referencia del servidor, advirtiendo expresamente que el pago en línea (tarjeta o PSE) es una demostración sin cobro real ni registro en Caja antes de abrir el checkout y antes de pulsar los botones de simulación. «Continuar comprando» inicia un carrito vacío.

Si se corta la conexión, vence la espera o el servicio responde con un error 5xx, el pedido pudo haberse registrado. Pulsa «Verificar pedido» antes de volver a comprar. Si recargaste la misma pestaña, reconstruye el carrito con los mismos productos, variantes, cantidades, modalidad, promoción y datos de contacto y entrega. Puedes agregar los productos en otro orden. Si la tienda ya registró el pedido, devuelve su comprobante original. Si el envío nunca llegó, se procesa con las versiones originales del catálogo y las condiciones de compra.

La pestaña guarda en `sessionStorage` la clave de idempotencia por negocio, las dos versiones y una huella SHA-256. No guarda el carrito ni los datos personales en texto plano. Si el navegador bloquea el almacenamiento o no permite calcular la huella, verifica sin recargar la página. Un carrito distinto queda bloqueado hasta que recuperes el anterior o elijas «Descartar intento pendiente». Descartarlo no cancela una compra ya registrada.

Una confirmación o un rechazo definitivo elimina el intento pendiente. La tienda solo atribuye un rechazo al horario, al mínimo o a cambios de disponibilidad y condiciones cuando la API lo indica. Si el negocio configuró un mensaje fuera de horario, también se muestra.

### Consulta y pago

Gestión de pedidos actualiza al entrar, al recuperar el foco y la conexión (`online`), y comprueba los cambios cada 15 segundos mientras la pestaña está visible. Si se interrumpe la conexión al registrar un cobro, la tarjeta muestra un estado temporal **«Verificando pago»**, avisa que el pago pudo haberse guardado sin sugerir un cobro adicional y reconcilia con el servidor; al reintentar manualmente reutiliza la misma `Idempotency-Key` para conservar un único asiento en Caja. El simulador de pago consulta el importe por identificador de pedido y empieza con la casilla de privacidad vacía. Solo Caja puede registrar un cobro real.

En el detalle, **Mensajes y chat** muestra a administración y a los operadores con Confirmación hasta ocho respuestas y avisos recientes del hilo del contacto, del más reciente al más antiguo. El contador refleja esa lista. El código distingue los mensajes vinculados al pedido. Se excluyen los avisos de otros pedidos, las notas internas y los mensajes entrantes. «Abrir chat local» abre el hilo completo o permite iniciarlo. Los mensajes se guardan en MongoDB sin envío a WhatsApp ni a otros canales de Meta. Novedades conserva el recuento de unidades recuperadas y enviadas por intento de entrega.

En Gestión de pedidos, el buscador consulta todos los estados (activos, programados e historial) por cliente, código con o sin guiones, teléfono, guía, transportadora (incluido «Envío propio»), mensajero y productos, guardando el término en el estado de navegación sin escribir datos del cliente en la URL. El selector alterna entre **Tablero** (`vista=tablero`, compatible con `inicio`/`kanban`) y **Lista** (`vista=lista`, con grupo **Historial**, subfiltros por etapa en la URL y diseño responsivo por contenedor por debajo de 980 px). Abrir y cerrar el detalle de un pedido desde la lista conserva la búsqueda, los filtros y la posición mediante el historial del navegador. Las etiquetas internas (`own_courier`, `SIN-GUIA-*`) se muestran como «Envío propio» y «Sin guía». En Lista, el CSV superior incluye el grupo y el subfiltro activos. Novedades de entrega conserva los parámetros `estado` (repetible) y `orden` al recargar. El tablero y las tablas se desplazan dentro de su contenedor.

## Código y API

- [`index.ts`](index.ts) registra las rutas. [`pages/OrdersConfigPage.tsx`](pages/OrdersConfigPage.tsx) monta el asistente y [`operation/pages/PedidosOperationPage.tsx`](operation/pages/PedidosOperationPage.tsx) monta el espacio de trabajo.
- [`api/pedidosApi.ts`](api/pedidosApi.ts) consume la configuración (`/pedidos/businesses/:businessId/*`) y [`api/pedidosOperationApi.ts`](api/pedidosOperationApi.ts) consume la operación (`/pedidos/businesses/:businessId/operation/:role/*`), ambos usando `/api/pedidos` mediante Vite o `VITE_PEDIDOS_API_URL` en otros entornos.
- `business-access` aporta la sesión, `business-dashboard` el marco de operación y `workspace` los controles de soporte.
- Las pruebas de Vitest cubren la validación, la configuración, el arranque sin datos ficticios y los flujos persistidos contra la API operativa. [Pruebas de configuración](ordersConfig.store.test.ts) · [Pruebas de operación](operation/operation.test.ts)

### Conversaciones de Pedidos

La bandeja y el seguimiento muestran WhatsApp, Facebook Messenger e Instagram con el icono de cada canal. [ConversationsStore](operation/stores/ConversationsStore.ts) carga los hilos y la configuración de MongoDB al abrir Conversaciones o el chat rápido. La bandeja comienza vacía. No se importan los hilos locales anteriores. La única lectura de la configuración local heredada sirve para retirar posibles claves `apiKey`. En consultas de pago, el asistente local y la vista previa responden únicamente con los medios habilitados en la política publicada del negocio (o indican dónde verificarlos si no hay ninguno activo), respetando plantillas personalizadas por el administrador.

La bandeja, el chat rápido y el simulador funcionan en **modo local de demostración**. Los mensajes quedan registrados en la consola sin entrega a WhatsApp ni a otros canales de Meta. En Configuración, el número comercial se guarda como referencia y Modelo muestra el motor de reglas local (`local-rules`), sin proveedores externos de IA ni claves API. Los tres canales siguen disponibles con `whatsappConnected: false`.

En **Información → Seguimiento comercial → Etapa CRM** se puede elegir una etapa manual o volver a la automática. El administrador y los operadores con Confirmación comparten mensajes, notas internas, actividad, responsable, lectura, favoritos, notas del contacto y ajustes de seguimiento y CRM. La API valida los permisos en cada solicitud. Solo el administrador puede cambiar plantillas, preguntas frecuentes, horarios y respuestas automáticas. Los comprobantes y avisos se registran en el hilo asociado al pedido. Si falla el registro en el chat, el pedido conserva su estado.

#### Pedidos desde el chat y comprobantes

En **Conversaciones → Más opciones de interacción → Crear pedido**, el teléfono queda fijado al contacto. Usa **Pedidos → Nuevo pedido** para vender a otra persona. El chat rápido, los avisos y el comprobante mantienen el hilo de origen aunque el mismo teléfono escriba por otro canal. Si el pedido se creó fuera del chat se prioriza la oportunidad vinculada y después el hilo más reciente del teléfono. La comparación distingue los prefijos internacionales y admite el móvil colombiano con o sin +57.

En el comprobante, **Guardar comprobante en el chat local** registra el resumen en la consola. El mensaje y la pantalla avisan que tanto el enlace como el QR abren una demostración sin cobro. La URL contiene solo el negocio y la referencia pública. Los pedidos internos anteriores sin referencia y los ya pagados permiten copiar el resumen sin enlace. Al abrir un enlace anterior sin referencia, de un pedido ya cobrado o cancelado, se solicita uno vigente.

#### Importes en COP

El catálogo, el carrito, el comprobante, el checkout y la operación usan `formatCOP` de `operation/domain/order.ts`. Las operaciones de `domain/money.ts` normalizan a centavos antes de sumar. El descuento del 10 % se redondea al centavo más cercano antes de evaluar el envío gratis. Al confirmar, el comprobante muestra el total de la API.

#### Seguimiento comercial

Las columnas y «Valor abierto» cuentan cada pedido principal una vez. Dos pedidos de $ 30.000,30 suman $ 60.000,60 tanto en una misma etapa como en etapas diferentes. Dos pedidos de $ 30.000 suman $ 60.000. La estimación manual se mantiene en pesos enteros.

En **Pedidos → Conversaciones → Seguimiento**, el administrador y los operadores con Confirmación comparten el mismo tablero. Cada oportunidad corresponde a una venta en un hilo. El seguimiento del negocio, la etapa CRM del contacto y el estado de atención del chat son independientes.

1. **Abrir.** El primer mensaje entrante de un hilo nuevo inicia el seguimiento. Un hilo anterior puede aparecer en su etapa calculada. Usa «Abrir oportunidad» para empezar a guardar su historial. Para una recompra usa «Nueva oportunidad» y selecciona el chat por nombre, canal y teléfono. Solo puede haber una abierta por hilo.
2. **Mover.** Arrastra la tarjeta o entra en «Gestionar oportunidad», elige «Mover a» y confirma con «Mover». También puedes fijar la etapa actual. Los mensajes posteriores pueden cambiar la sugerencia. Para volver a calcular la etapa pulsa «Volver a automático». «Limpiar filtros» solo cambia la vista.
3. **Programar.** Selecciona responsable, escribe la próxima acción y elige fecha y hora en la zona del negocio. También puedes asignar solo un responsable. Una acción vencida permanece visible hasta que se complete, reprograme o cierre la oportunidad. El historial conserva las fechas anteriores.
4. **Vincular.** Los pedidos que se iniciaron en ese hilo aparecen primero con «De este chat». Selecciona el pedido principal y pulsa «Vincular». Si cambias la selección, debes vincularla antes de marcar la venta como ganada. La coincidencia por teléfono propone candidatos. El importe solo entra en el total de abiertas al confirmar el vínculo, mientras el pedido siga vigente. El mismo pedido no se puede contar en dos oportunidades.
5. **Resolver.** Con el pago completo registrado en Pedidos se puede confirmar «Ganada». Para «Perdida» escribe un motivo. Ambas acciones finalizan la tarea pendiente. Si el pedido sigue activo, revisa su operación por separado en Pedidos.
6. **Revisar.** En «Resultados» abre el historial. Si un cobro o pedido ya no respalda una venta ganada, revisa el aviso. Un administrador puede reabrir con motivo si no hay otra oportunidad abierta. La corrección queda registrada y no restaura la tarea anterior.

##### Conexiones con Agenda

**Fuera del MVP.** Mientras Agendamiento esté oculto, el tablero omite las consultas de citas, sus vínculos y su indicador. Los datos previos se conservan. El comportamiento siguiente corresponde al módulo habilitado.

En **Conversaciones → Seguimiento → Gestionar oportunidad → Citas de Agenda** aparecen las próximas citas del mismo teléfono a las que tiene acceso la persona. Comprueba profesional y horario antes de pulsar **Vincular cita**. Una coincidencia de teléfono no crea un vínculo automático. **Quitar vínculo** conserva la reserva. La tarjeta muestra la próxima cita vinculada. Se pueden vincular citas de más de siete días, que entran en el indicador cuando se acerca la fecha.

El indicador aplica los filtros de las tarjetas y cuenta una sola vez una cita vinculada en dos canales. Se actualiza al volver a la pestaña, cada minuto mientras el tablero está visible o al pulsar **Actualizar agenda**. Una cita cancelada deja de aparecer al consultar. «Sin conexión con Agenda» indica que se necesita el módulo publicado y acceso a Agenda o Calendario para los profesionales correspondientes. Un cero indica una consulta válida sin citas vinculadas dentro del intervalo. Ante un fallo de consulta se muestra un aviso y se puede reintentar.

La web consume el contrato de Pedidos y no importa código del módulo web de Agendamiento.

##### Asistencia del pipeline

En **Conversaciones → Seguimiento → Asistencia**, el administrador puede activar o desactivar la función para el negocio. En **Gestionar oportunidad**, pulsa **Solicitar sugerencia**. Se necesitan cinco mensajes del cliente y un minuto desde el último. Para volver a analizar se requieren tres mensajes nuevos y tres minutos desde el análisis anterior.

Revisa la etapa, el motivo y la confianza. Aceptar o corregir fija la etapa manualmente. Descartar la deja intacta. Puedes pausar por oportunidad. Una señal débil requiere revisión manual. Si cambió el hilo o la configuración, actualiza antes de decidir. «Ya transferí» sugiere revisar el pago en Caja y conserva el estado del cobro.

El panel del administrador agrupa propuestas por etapa sugerida, incluidas las que quedaron sin decisión. Muestra aceptaciones, correcciones explícitas, descartes y tiempo medio de revisión sobre el historial completo. Una corrección sirve como señal de error. Las reglas son locales, sin coste de proveedor ni envío de mensajes a un modelo externo.

##### Automatización del pipeline

1. En **Conversaciones → Seguimiento → Asistencia**, activa la asistencia del negocio. El modo inicial es **A solicitud**.
2. Elige **Al recibir mensajes**. Deja cada destino en **Solo sugerir** durante la evaluación. Puedes escribir una frase exacta por etapa. Por ejemplo, «Acabo de consignar» para Validación de pago.
3. Pulsa **Guardar automatización**. El próximo mensaje del cliente que reúna los mínimos de tiempo y contexto programa un análisis. El tablero se actualiza cada 30 segundos cuando está visible y no hay paneles abiertos. También puedes pulsar **Actualizar**.
4. Revisa el historial de las oportunidades y los totales por etapa. Las correcciones muestran casos donde el equipo prefirió otro destino. Los movimientos automáticos se cuentan aparte de las aceptaciones humanas.
5. Tras evaluar las reglas, elige por etapa **Mover con confianza alta** o **Mover con confianza media o alta**, confirma la autorización y guarda. Una señal débil, una etapa fijada o un pedido vinculado requieren revisión humana. Las reglas no acreditan pagos.
6. Para detener la automatización de un caso, pulsa **Pausar en esta oportunidad**. Para todo el negocio, guarda **A solicitud** o pulsa **Desactivar asistencia**. Al desactivar se eliminan las reglas y se invalidan los análisis pendientes. El historial se conserva.

**Prueba de control.** Envía cinco mensajes de ejemplo con la frase configurada al final. Comprueba el análisis después del minuto de espera. Repite con un hilo distinto y fija una etapa antes de vencer el minuto. Debe conservarse la decisión humana.

##### Gestión del pipeline

Los indicadores se calculan sobre el último listado autorizado. La bandeja y Seguimiento se sincronizan cada 30 segundos con la pestaña visible y al recuperar el foco o la conexión. Durante la edición de una oportunidad se actualizan los datos de pago sin sustituir el hilo. Usa «Actualizar» para consultar los cambios de inmediato. Los hilos anteriores a la fase 1 que aún no tienen oportunidad se señalan por separado. No cuentan como ventas ni oportunidades abiertas hasta abrir su seguimiento.

| Indicador | Lectura |
| --- | --- |
| Abiertas | Cada oportunidad abierta visible se cuenta una vez. Un cliente puede tener otras compras ya resueltas. |
| Valor abierto | Se suma el pedido principal vigente o, en su ausencia, la estimación guardada en «Gestionar oportunidad». Solo se admiten pesos enteros. Una estimación de cero se cuenta como importe conocido. Dejar el campo vacío elimina la estimación. Este valor no representa ingresos. |
| Vencidas | Acciones pendientes con fecha anterior a la hora actual. Una oportunidad sin tarea queda fuera de este contador. |
| Citas a 7 días (solo con Agendamiento habilitado) | Citas distintas, pendientes o confirmadas, vinculadas a oportunidades abiertas visibles desde ahora hasta antes de la misma hora local dentro de siete días. |
| Tasa de cierre | Ganadas divididas entre ganadas más perdidas, en porcentaje. Si no hay resultados se muestra «Sin cierres». Reabrir una venta la retira del cálculo y conserva el historial. |
| Resultados | Ganadas y perdidas por fecha de resolución, excluyendo las abiertas. |

**Filtros.** Combina búsqueda, canal, responsable y etapas. Las fechas de apertura y la próxima acción solo afectan las abiertas. Las fechas de cierre afectan los resultados y su tasa. Los intervalos incluyen ambos días en la zona del negocio. Sin fechas se consulta todo el historial. Los resultados conservan la etapa y el responsable comercial que tenían al cerrarse. Limpiar filtros no modifica oportunidades.

**Personalización.** Como administrador, entra en «Etapas». Cambia nombres y colores y reordena con arrastre o flechas. Revisa el resumen y publica para todo el negocio. «Descartar» deja intacta la configuración publicada. «Restablecer» recupera el diseño inicial en el borrador. Si otro administrador publica primero, actualiza y vuelve a revisar. El orden visual no modifica la etapa inicial, los porcentajes, los identificadores de las reglas ni el historial. Los operadores con Confirmación ven el diseño publicado al actualizar.

**Caso de control.** Cuatro abiertas, tres con importes de 80.000, 100.000 y 140.000 COP y una sin estimar, deben mostrar 320.000 COP y una sin estimar. Si una acción está atrasada debe aparecer una vencida. Tres ganadas y dos perdidas en el periodo dan 60 % de cierre, independientemente de las cuatro abiertas. La integración con citas, las etapas adicionales y la exportación quedan fuera de esta entrega.

**Comprobación con dos sesiones.** Abre la misma tarjeta como administrador y como operador con Confirmación. Guarda un cambio en la primera sesión e intenta guardar en la segunda. Se muestra un conflicto. Pulsa «Actualizar» para recargar hilos y pedidos, revisa el historial y decide si aún corresponde el cambio. No hay sincronización en tiempo real. Un operador con solo Despacho no puede acceder.

Los nombres de canal corresponden a una simulación. WhatsApp Cloud API, Messenger, Instagram y los proveedores de IA siguen pendientes. Las sugerencias y respuestas automáticas usan reglas locales. No se envían mensajes fuera de Necto.

 La bandeja permite buscar por contacto, teléfono o LID y filtrar por lectura o atención pendiente. Abre un chat para responder. El estado bajo el nombre permite asignarlo; el menú de más opciones permite tomarlo, cerrarlo o crear un pedido. En el compositor, el selector «Responder / Nota interna» cambia el destino del texto y «Herramientas del mensaje» reúne adjuntos, plantillas y sugerencias IA. El botón de información abre los datos del contacto, el historial de pedidos y el seguimiento comercial. Selecciona una respuesta de la IA o su indicador **IA** junto a la hora para ver su trazabilidad. Los eventos de asignación y estado se consultan en «Actividad del chat», desplegable al inicio de los mensajes. La lectura usa DM Sans a 16 px, interlineado amplio, tonos neutros y menos etiquetas, siguiendo el criterio del aviso de cookies. En **Configuración**, el resumen muestra el estado de las nueve secciones del canal y el asistente. Las tarjetas ocupan todo el ancho y usan Heroicons. El buscador, junto al selector de vistas en escritorio, filtra por nombre y descripción sin distinguir mayúsculas ni tildes; en pantallas estrechas pasa a la siguiente fila. También permite buscar otra sección mientras editas, conservando el borrador. Abre una sección desde su tarjeta y usa «Volver al resumen» para regresar a los resultados; los cambios del borrador se conservan al navegar entre secciones. En **Configuración → Herramientas de prueba → Simular cliente** puedes iniciar un hilo con nombre, teléfono y canal o enviar mensajes entrantes a una conversación seleccionada. Estos mensajes quedan en la bandeja. El espacio de prueba del borrador solo previsualiza respuestas.
