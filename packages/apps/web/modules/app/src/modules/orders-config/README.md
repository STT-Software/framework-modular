# Pedidos (frontend)

`orders-config` contiene la configuración de Pedidos y su espacio de trabajo. La configuración, el equipo y las asignaciones de operadores se consultan y guardan mediante `necto-api`. Las pantallas de operación que gestionan ventas usan datos del navegador.

## Rutas

| Ruta | Uso |
|------|-----|
| `/business/pedidos/:businessId?/:step?` | Configuración de Pedidos para el administrador. |
| `/business/app/:businessId/pedidos/:section?/:id?` | Espacio de trabajo. El inicio usa `dashboard`. |
| `/business/pedidos/:businessId/operator` y `/business/pedidos/:businessId/dashboard` | Rutas anteriores que redirigen al espacio de trabajo. |
| `/catalogo-clientes/:businessId?` | Vista pública del catálogo con datos locales. |
| `/checkout/:ref?` | Demostración de pago que actualiza el pedido local. |

El administrador entra al asistente desde «Mis módulos». El operador entra con el código enviado a su correo y aterriza en el inicio de Pedidos. El servidor consulta su asignación para confirmar el acceso y devolver sus etapas de trabajo. [Acceso por correo](../business-access/README.md)

## Configuración y equipo

Los siete paneles del asistente cubren perfil, modalidades de entrega, confirmación, envíos y tiempos, pagos y políticas, operadores y revisión. [`wizard.ts`](wizard.ts) vincula los pasos de la interfaz con los identificadores de progreso de la API.

El administrador puede asignar operadores a Confirmación, Preparación y Despacho y gestionar el equipo desde el asistente o desde la sección «Operadores» de la operación. El guardado final actualiza el estado de preparación que consulta la configuración base. [Contrato de `necto-api`](../../../../../../../services/necto-api/README.md#módulo-pedidos)

## Operación y datos locales

La operación incluye gestión de pedidos, novedades, transportadoras, catálogo, conversaciones y analítica. Los stores de pedidos, novedades, recogidas, catálogo y conversaciones conservan sus datos en `localStorage` por negocio. El catálogo público y el checkout leen los datos guardados en el mismo navegador. El historial y los indicadores operativos se calculan a partir de esos datos.

Los mensajes y los cambios de pago que se ven en estas pantallas se simulan en el navegador. La sincronización de la operación con MongoDB, WhatsApp, StockFlow y la pasarela de pagos queda pendiente.

## Código y API

- [`index.ts`](index.ts) registra las rutas. [`pages/OrdersConfigPage.tsx`](pages/OrdersConfigPage.tsx) monta el asistente y [`operation/pages/PedidosOperationPage.tsx`](operation/pages/PedidosOperationPage.tsx) monta el espacio de trabajo.
- [`api/pedidosApi.ts`](api/pedidosApi.ts) usa `/api/pedidos` mediante Vite o `VITE_PEDIDOS_API_URL` en otros entornos.
- `business-access` aporta la sesión, `business-dashboard` el marco de operación y `workspace` los controles de soporte.
- Las pruebas de Vitest cubren la validación, los stores y las operaciones locales. [Pruebas de configuración](ordersConfig.store.test.ts) · [Pruebas de operación](operation/operation.test.ts)
