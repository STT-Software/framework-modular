# Landing pública de Necto

`/` monta la landing con carga diferida dentro de `ModuleBoundary`. La página es pública, tiene su propia navegación y usa el aviso de cookies de la aplicación. No necesita una sesión ni hace peticiones a `necto-api`.

## Rutas y dependencias

- El enlace «Ingresar» usa `ACCESS_ENTRY_PATH`, el contrato público de `access-entry`, y abre `/acceso`. El selector conserva los destinos `/super/login`, `/business/access` y el acceso al registro en `/super/register` desde el inicio de sesión de Dueño.
- Las solicitudes comerciales enlazan al Centro de ayuda mediante `HELP_PATH`, la exportación pública del módulo `help`. Es un canal de soporte oficial. La marca y los enlaces de contacto y legales del pie se comparten mediante `NectoLogo` y `NectoFooter` de `src/brand/`.
- Las escenas usan Elements y Heroicons. La landing y el pie usan DM Sans de la aplicación, servida localmente por `@fontsource/dm-sans`. La cabecera y el titular se cargan primero. El resto de las secciones se carga en paralelo y resuelve los enlaces directos al montarse. `previewData.ts` contiene datos ficticios para el panel y los seis módulos. Las conversaciones de ejemplo se definen en `scenes.ts`.

## Guía visual

Las variables de `landing.css` se limitan a `.necto-landing`. Los tamaños equivalen a 36, 24, 16, 14 y 12 px con la raíz de 16 px. Se expresan en rem para respetar las preferencias del navegador. La portada usa un titular fluido en DM Sans 700 con un subrayado SVG. Los títulos de sección usan 36 px en escritorio. Los demás tamaños admiten 300, 400 y 700.

Los encabezados usan azul profundo `#190088` y los párrafos usan `#212121`. El naranja `#FF3F1A` destaca la marca, el subrayado del titular y la señal animada. El cian `#97D6DF` y el crema `#EFE6D3` distinguen secciones y etiquetas. El gris `#ECECEC` se usa para bordes y texto sobre botones azules. Las superficies blancas y las transparencias mantienen el contraste. Las miniaturas del producto escalan con su contenedor y las ilustraciones conservan sus matices.

La portada ocupa como mínimo la altura visible menos la cabecera fija. En pantallas anchas, la cabecera y la portada comparten un ancho adaptable. En ventanas bajas se permite desplazar el contenido si hace falta. Para verificarlo, comparar 1896 × 946 y 1517 × 757 px, equivalentes al 100 % y 125 % en la misma ventana.

## Contenido comercial

`commercialData.ts` contiene tres opciones para orientar la consulta (un módulo, varios módulos o una selección a medida) y los campos editables de precios, prestaciones y preguntas frecuentes. Estas opciones no establecen tarifas ni inclusiones oficiales. Los valores pendientes aparecen como «Por confirmar». El comparador se abre a petición desde «Comparar opciones de plan» o con `#comparar-planes`. Empieza sin un plan marcado y resaltar una columna no modifica la propuesta. La elección de módulos de la propuesta se guarda en `sessionStorage` y arranca vacía en una sesión nueva.

Configura `VITE_NECTO_COMMERCIAL_EMAIL` en la web cuando Necto confirme el destinatario de demos, consultas y propuestas. El botón de correo prepara un borrador `mailto` con asunto y cuerpo codificados. Sin destinatario configurado, el borrador queda sin dirección y también se puede copiar. El usuario decide si lo completa y lo envía. El enlace de soporte se identifica como tal.

## Verificación

Desde la raíz, ejecuta `npm run dev`, abre `http://localhost:6020/` y responde al aviso de cookies. Las comprobaciones del módulo cubren las rutas públicas, el teclado en las pestañas, los pasos, los planes, los filtros, la selección de módulos y el borrador comercial.

## Portada interactiva

La portada combina el titular y la ilustración isométrica sobre un fondo claro. Una capa de `silk.svg` atraviesa el límite entre la cámara de portada y el fondo índigo de las pruebas. El degradado al pie de la cámara converge en el mismo color que el inicio de la sección siguiente. En móvil la ilustración queda bajo las acciones.

- `HubArtwork.tsx` dibuja el símbolo en capas y los seis iconos. En `MotionStudio.tsx`, cada botón añade o quita un módulo. Solo los elegidos tienen una conexión naranja y una marca de verificación. Añadir un módulo también abre su ejemplo al ir a «Probar módulos».
- `useProposal.ts` comparte la selección con `#propuesta`, la demo y el cierre. En una pestaña nueva sin selección guardada, la portada empieza sin conexiones. Al desplazarse, se muestra un ejemplo temporal en cian con Turnos y Pedidos. Al elegir un módulo se retira el ejemplo. El resumen y el cierre solo muestran lo añadido. Motion para React anima el selector de la demo y los cambios en el resumen.
- Lenis suaviza los pasos de la rueda únicamente en la landing, respeta la preferencia de movimiento reducido y mantiene el desplazamiento táctil nativo. La inercia se detiene al pulsar, usar el teclado o cambiar de ancla. Al salir de la ruta se destruye la instancia. El símbolo usa tres SVG independientes para que el navegador pueda componerlos por separado.
- En navegadores con líneas de tiempo de desplazamiento, `cinema.css` centra la composición, cambia la luz y separa las capas del símbolo en escritorio desde 901 × 650 px. Hasta 900 px de ancho la portada se desplaza normalmente y las capas se separan al salir. `editorial.css` acompaña la transición al panel y al cierre. Con movimiento reducido o sin soporte para esas líneas de tiempo, los controles siguen disponibles sin los efectos de cámara.

## Pruebas de módulos y ecosistema

La demo `#modulos` sigue a la portada. El panel se endereza al entrar en pantalla en navegadores con animaciones vinculadas al desplazamiento. Al recibir el foco, en pantallas de hasta 850 px o con movimiento reducido se presenta de frente. En Pedidos, Agenda y Turnos retoma la consulta del cliente y muestra la respuesta al completar la tarea. Desde el resultado se puede añadir ese módulo al plan sin sustituir los demás. El resumen de `#propuesta` permite quitar cada módulo. La selección es local y el borrador se prepara por separado.

`Ecosystem.tsx` muestra una situación de trabajo y un par de módulos en `#necto`. Reutiliza los símbolos SVG de la portada. Las flechas recorren seis ejemplos sin reproducción automática. El enlace «Probar» abre la tarea correspondiente. La flecha de conexión tarda 360 ms y no implica sincronización entre servicios.

`ProductTrial.tsx` presenta una tarea por módulo en `#modulos`. La selección usa el identificador del catálogo de `previewData.ts`. Las conexiones, las instrucciones y los resultados se definen en `moduleExamples.ts`. Las simulaciones usan estado local, sin llamadas a la API, mensajes externos ni datos persistentes. Referidos e Inventario son ejemplos ilustrativos del catálogo.

| Módulo | Acción y resultado |
| --- | --- |
| Referidos | Registrar la recomendación de Sofía y ver el vínculo con Ana. |
| Agendamiento | Elegir una hora y reservarla. «Ver en Citas» conserva el horario durante la visita. |
| Citas | Confirmar la asistencia de Sofía y ver el cambio en la agenda. |
| Turnos | Llamar al turno A-031 al módulo 2 y destacar el siguiente. |
| Pedidos | Marcar el pedido de Ana en camino y seguir el vehículo hasta esa etapa. |
| Inventario | Registrar una entrada de dos, cuatro o seis unidades y ver cómo cambia el saldo inicial de tres. |

En `#plataforma`, el panel general ilustra Pedidos y Citas. Cada vista individual presenta solo el módulo de ejemplo. Recorrer las pestañas, las parejas de módulos o las simulaciones conserva la selección de la propuesta. Las animaciones respetan la preferencia de movimiento reducido. Los beneficios se explican en cada pestaña. El enlace anterior `#beneficios` lleva a esta sección.

En `#como-funciona` se muestran los tres pasos de «Cómo empezar» en una lista numerada. Las instrucciones se leen sin pulsar nada. La selección se hace en «Arma tu plan» o desde la portada y las pruebas de módulos.

## Prueba manual

1. Abrir la portada y resolver el aviso de cookies. En WebKit, Chromium y Firefox, abrir el menú con un toque a 390 × 820 px y con un clic a 768 × 820 px. Pulsar Escape de inmediato y comprobar que el menú se cierra y que el botón «Abrir menú» tiene el foco. Repetir al abrir con Enter y al pulsar Escape desde un enlace del menú.
2. Comenzar sin selección. Añadir Agendamiento en la portada y comprobar que solo se dibuja su conexión. Pulsar «Probar módulos», reservar a las 14:00 y abrir «Ver en Citas». Confirmar la hora y comprobar que Citas sigue fuera de la propuesta.
3. Mover la rueda en ambos sentidos, pulsar «Ver mi plan» durante el desplazamiento y comprobar que se detiene en el configurador. Volver al inicio, revisar el cierre y recorrer con las flechas las pestañas de la plataforma. Con movimiento reducido, comprobar que la portada no se fija y los módulos se pueden añadir y quitar.
4. Abrir y cerrar la solicitud de demo sin enviar correo. Elegir un módulo en la propuesta, recargar y revisar la selección. «Ingresar» debe abrir `/acceso`.
5. Comprobar que las curvas crucen sin corte de la portada a las pruebas. Revisar el ancho de página en 320, 390, 768, 1280 y 1440 px. La tabla de comparación tiene desplazamiento propio.
6. Recorrer los seis ejemplos con los controles de anterior y siguiente usando el teclado. Verificar el destino de cada enlace «Probar». En Inventario elegir +6 y comprobar que el saldo pasa de 3 a 9 y vuelve a 3 al repetir.
7. Completar el pedido de Ana, añadir Pedidos al plan y seleccionar otro módulo en el configurador. Quitar Pedidos desde el resumen y comprobar que el otro módulo sigue seleccionado al recargar la pestaña.
