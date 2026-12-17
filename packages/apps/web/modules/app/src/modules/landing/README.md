# Landing pública de Necto

`/` monta la landing con carga diferida dentro de `ModuleBoundary`. La página es pública, tiene su propia navegación y usa el aviso de cookies de la aplicación. No necesita una sesión ni hace peticiones a `necto-api`.

## Rutas y dependencias

- El enlace «Ingresar» usa `ACCESS_ENTRY_PATH`, el contrato público de `access-entry`, y abre `/acceso`. El selector conserva los destinos `/super/login`, `/business/access` y el acceso al registro en `/super/register` desde el inicio de sesión de Dueño.
- Las solicitudes comerciales enlazan al Centro de ayuda mediante `HELP_PATH`, la exportación pública del módulo `help`. Es un canal de soporte oficial. La marca y los enlaces de contacto y legales del pie se comparten mediante `NectoLogo` y `NectoFooter` de `src/brand/`.
- Las escenas usan Elements y Heroicons. La landing y el pie usan DM Sans de la aplicación, servida localmente por `@fontsource/dm-sans`. La cabecera y el titular se cargan primero. El resto de las secciones se carga en paralelo y resuelve los enlaces directos al montarse. `previewData.ts` contiene datos ficticios para el dashboard, los seis módulos y la vista de WhatsApp. Las vistas no acceden a servicios ni cuentas de WhatsApp.

## Contenido comercial

`commercialData.ts` contiene tres opciones para orientar la consulta (un módulo, varios módulos o una selección a medida) y los campos editables de precios, prestaciones y preguntas frecuentes. Estas opciones no establecen tarifas ni inclusiones oficiales. Los valores pendientes aparecen como «Por confirmar». El plan central se preselecciona para el comparador. La elección de módulos de la propuesta se guarda en `sessionStorage` y arranca vacía en una sesión nueva.

Configura `VITE_NECTO_COMMERCIAL_EMAIL` en la web cuando Necto confirme el destinatario de demos, consultas y propuestas. El botón de correo prepara un borrador `mailto` con asunto y cuerpo codificados. Sin destinatario configurado, el borrador queda sin dirección y también se puede copiar. El usuario decide si lo completa y lo envía. El enlace de soporte se identifica como tal.

## Verificación

Desde la raíz, ejecuta `npm run dev`, abre `http://localhost:6020/` y responde al aviso de cookies. Las comprobaciones del módulo cubren las rutas públicas, el teclado en las pestañas, los pasos, los planes, los filtros, la selección de módulos y el borrador comercial.

## Portada interactiva

La portada toma como referencia la coordinación del movimiento y los cambios de escena del [video de Viktor Oddy](https://x.com/viktoroddy/status/2131982279375507796). El dibujo se genera localmente. No se incrusta el video ni se carga contenido de X.

- `scenes.ts` relaciona Necto, Pedidos, Agenda y Turnos con sus identificadores de vista. La elección es manual y se mantiene durante la visita. «Ver en acción» lleva a `#necto`, donde el texto y la interfaz corresponden a la opción elegida. La vista general reutiliza la composición WebP del diseño de Necto. Las demás usan `ProductPreview`.
- `HubArtwork.tsx` construye una ilustración isométrica en SVG con la marca de `NectoLogo`. `MotionStudio.tsx` coordina las preguntas y respuestas de ejemplo. En Necto se alternan el pedido #1048, la cita del miércoles y el turno A-031. Al elegir un módulo se repite solo ese ejemplo y la vista inferior destaca su estado. La animación es ilustrativa y no envía mensajes.
- `motion.css` sincroniza la llegada del mensaje, el movimiento de las capas, la señal hacia el módulo y la confirmación. El ciclo dura 5,6 segundos. La perspectiva responde al ratón y la pieza central se aleja al salir de pantalla en navegadores con animaciones vinculadas al desplazamiento. Se puede pausar desde la portada. Al cambiar de pestaña o salir de pantalla, `useLoopMotion` suspende los bucles. Con movimiento reducido se oculta la pausa y la pregunta y la confirmación se muestran juntas.
- `cinema.css` contiene los estilos de portada y navegación. `editorial.css` adapta los bloques de producto, beneficios, planes y cierre. El proyecto mantiene el comparador, el configurador, las preguntas frecuentes y el pie compartido.
- La vista de WhatsApp y los módulos del recorrido son ilustraciones con datos de ejemplo. La disponibilidad comercial se consulta con el equipo de Necto.

## Prueba manual

1. Abrir la portada y resolver el aviso de cookies. Comprobar el menú móvil, cerrar con Escape y comprobar el foco en el botón de apertura.
2. Seleccionar cada escena y abrir «Ver en acción». Comprobar que muestra la herramienta correspondiente. Probar las flechas en las pestañas de plataforma.
3. Pausar y reanudar la animación. Activar la preferencia de movimiento reducido y comprobar que las cuatro escenas se pueden seleccionar.
4. Abrir y cerrar la solicitud de demo sin enviar correo. Elegir un módulo en la propuesta, recargar y revisar la selección. «Ingresar» debe abrir `/acceso`.
5. Comprobar el ancho de página en 320, 390, 768, 1280 y 1440 px. La tabla de comparación tiene desplazamiento propio.
