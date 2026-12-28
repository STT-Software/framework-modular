# Centro legal

Las rutas públicas `/terminos`, `/privacidad` y `/cookies` muestran las tres políticas. La ruta
`/legal` lleva a Términos. El registro muestra los términos en un diálogo de aceptación. Los pies de acceso, workspace y negocio enlazan al centro legal.

## Preferencias de cookies

El aviso global permite aceptar todas las categorías o conservar solo las esenciales. El botón «Configurar cookies» de `/cookies` abre el gestor de preferencias. El store registra la versión de la política y la decisión en una cookie con vigencia de 180 días y en `localStorage` como respaldo.

`COOKIE_CONSENT_ALWAYS_SHOW_ON_LOAD` está activado para pruebas. En ese modo, el aviso reaparece al cargar la página aunque ya exista una decisión guardada. En la pestaña independiente de la sala de Turnos, `App.tsx` evita repetir el aviso cuando ya existe una decisión para la versión vigente. La primera decisión y las actualizaciones de la política conservan el aviso. [Implementación](stores/cookieConsent.store.ts) · [Pruebas](stores/cookieConsent.store.test.ts)

## Actualizar la copia descargable

El contenido, la versión y la fecha de vigencia de cada documento se mantienen en
`documents/legalDocuments.ts`. El botón **Imprimir** muestra los tres documentos con formato A4
y usa esa misma fuente. La copia incorpora el logotipo de Necto y se identifica como propuesta
para revisión mientras se definen las condiciones de pagos y suscripciones.

Al actualizar el contenido, abre `/terminos`, pulsa **Imprimir** y guarda como PDF en A4 con los
encabezados y pies del navegador desactivados. Guarda la copia con su nueva versión en
`public/legal/` y actualiza `LEGAL_PDF_NAME` en `paths.ts`. Comprueba que el archivo pueda
descargarse desde las tres rutas y que incluya todos los documentos.

## Pagos y suscripciones

Cuando exista un flujo de compra de suscripciones de Necto, enlaza las condiciones desde el
checkout y la confirmación o historial de la transacción. El artículo 50(d) prevé acceso para
consulta, impresión y descarga antes y después de la compra, y disponibilidad para imprimir o
descargar el resumen del pedido. La copia del centro legal contiene las políticas generales.
[Estatuto del Consumidor, artículo 50(d)](https://cancilleria.gov.co/sites/default/files/Normograma/docs/ley_1480_2011_pr001.htm#50)

La propuesta 1.1 de Términos y Privacidad refleja el alta con correo verificado, sin documento obligatorio y con teléfono personal opcional. Mantiene la política de cookies en su versión 1.0. La propuesta está pendiente de revisión antes de publicarse. Antes de publicar el flujo de
compra, revisa las cláusulas de la suscripción y alinea la política de cookies con la implementación.
La sesión del superadministrador se guarda en `sessionStorage`.
