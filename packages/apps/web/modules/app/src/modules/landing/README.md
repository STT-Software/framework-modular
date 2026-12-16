# Landing pública de Necto

`/` monta la landing con carga diferida dentro de `ModuleBoundary`. La página es pública, tiene su propia navegación y usa el aviso de cookies de la aplicación. No necesita una sesión ni hace peticiones a `necto-api`.

## Rutas y dependencias

- El enlace «Ingresar» usa `ACCESS_ENTRY_PATH`, el contrato público de `access-entry`, y abre `/acceso`. El selector conserva los destinos `/super/login`, `/business/access` y el acceso al registro en `/super/register` desde el inicio de sesión de Dueño.
- Las solicitudes comerciales enlazan al Centro de ayuda mediante `HELP_PATH`, la exportación pública del módulo `help`. Es un canal de soporte oficial. La marca y los enlaces de contacto y legales del pie se comparten mediante `NectoLogo` y `NectoFooter` de `src/brand/`.
- Las escenas usan Elements y Heroicons. La landing y el pie usan DM Sans de la aplicación, servida localmente por `@fontsource/dm-sans`. La cabecera y el titular se cargan primero. El resto de las secciones se carga en paralelo y resuelve los enlaces directos al montarse. `previewData.ts` contiene datos ficticios para el dashboard, los seis módulos y la vista de WhatsApp. Las vistas no acceden a servicios ni cuentas de WhatsApp.

## Contenido comercial

`commercialData.ts` contiene los nombres de muestra y los campos editables de planes, precios, prestaciones y preguntas frecuentes. Los valores pendientes aparecen como «Por confirmar». El plan central se preselecciona para el comparador. La elección de módulos de la propuesta se guarda en `sessionStorage` y arranca vacía en una sesión nueva.

Configura `VITE_NECTO_COMMERCIAL_EMAIL` en la web cuando Necto confirme el destinatario de demos, consultas y propuestas. El botón de correo prepara un borrador `mailto` con asunto y cuerpo codificados. Sin destinatario configurado, el borrador queda sin dirección y también se puede copiar. El usuario decide si lo completa y lo envía. El enlace de soporte se identifica como tal.

## Verificación

Desde la raíz, ejecuta `npm run dev`, abre `http://localhost:6020/` y responde al aviso de cookies. Las comprobaciones del módulo cubren las rutas públicas, el teclado en las pestañas, los pasos, los planes, los filtros, la selección de módulos y el borrador comercial.

La revisión visual usa los cortes de 1432 px y las medidas del paquete `NECTO-Figma`, exportado del [frame 1:1126](https://www.figma.com/design/xHHtQrsTd5IqAA34mvOv9u/prototipo-landing-page?node-id=1-1126). La portada conserva una sola imagen WebP responsive. Al resolver el aviso de cookies y entrar el dashboard en pantalla, el SVG superpone el trazado de actividad de Figma, las barras y el aviso de conversación sobre áreas recortadas del WebP. El dashboard, los gráficos de actividad, el pulso del módulo seleccionado, la secuencia de WhatsApp y el cierre se repiten mientras están visibles. Al salir de pantalla o cambiar de pestaña se pausan y al volver continúan desde el mismo punto. Con movimiento reducido se muestra directamente el arte final. Los pasos y las pestañas solo cambian por interacción. La plataforma y el cierre reutilizan vectores de ese paquete. El contenido y los controles se componen en React. La adaptación móvil apila el contenido y limita el desplazamiento horizontal al comparador. Las tarjetas del cierre flotan alrededor del mensaje, con un brillo de fondo y un pulso en el icono de WhatsApp. El pie usa `NectoFooter` con fondo blanco, logotipo a color y el botón «Volver arriba». La personalización se limita a la landing en `closing.css`.
