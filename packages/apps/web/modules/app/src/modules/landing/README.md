# Landing pública de Necto

`/` monta la landing con carga diferida dentro de `ModuleBoundary`. La página es pública, tiene su propia navegación y usa el aviso de cookies de la aplicación. No necesita una sesión ni hace peticiones a `necto-api`.

## Rutas y dependencias

- El enlace «Ingresar» usa `ACCESS_ENTRY_PATH`, el contrato público de `access-entry`, y abre `/acceso`. El selector conserva los destinos `/super/login`, `/business/access` y el acceso al registro en `/super/register` desde el inicio de sesión de Dueño.
- Las solicitudes comerciales enlazan al Centro de ayuda mediante `HELP_PATH`, la exportación pública del módulo `help`. Es un canal de soporte oficial. La marca y los enlaces de contacto y legales del pie se comparten mediante `NectoLogo` y `NectoFooter` de `src/brand/`.
- Las escenas usan Elements y Heroicons. La landing y el pie usan DM Sans de la aplicación, servida localmente por `@fontsource/dm-sans`. La cabecera y el titular se cargan primero. El resto de las secciones se carga en paralelo y resuelve los enlaces directos al montarse. `previewData.ts` contiene datos ficticios para el panel y los seis módulos. Las conversaciones de ejemplo se definen en `scenes.ts`.

## Guía visual

Las variables de `landing.css` se limitan a `.necto-landing`. Los tamaños equivalen a 36, 24, 16, 14 y 12 px con la raíz de 16 px. Se expresan en rem para respetar las preferencias del navegador. Los títulos de 36 px usan DM Sans 700. Los demás tamaños admiten 300, 400 y 700.

Los encabezados usan azul profundo `#190088` y los párrafos usan `#212121`. El naranja `#FF3F1A` destaca la marca, el subrayado del titular y la señal animada. El cian `#97D6DF` y el crema `#EFE6D3` distinguen secciones y etiquetas. El gris `#ECECEC` se usa para bordes y texto sobre botones azules. Las superficies blancas y las transparencias mantienen el contraste. Las miniaturas del producto escalan con su contenedor y las ilustraciones conservan sus matices.

La portada ocupa como mínimo la altura visible menos la cabecera fija. En pantallas anchas, la cabecera y la portada comparten un ancho adaptable. En ventanas bajas se permite desplazar el contenido si hace falta. Para verificarlo, comparar 1896 × 946 y 1517 × 757 px, equivalentes al 100 % y 125 % en la misma ventana.

## Contenido comercial

`commercialData.ts` contiene tres opciones para orientar la consulta (un módulo, varios módulos o una selección a medida) y los campos editables de precios, prestaciones y preguntas frecuentes. Estas opciones no establecen tarifas ni inclusiones oficiales. Los valores pendientes aparecen como «Por confirmar». El plan central se preselecciona para el comparador. La elección de módulos de la propuesta se guarda en `sessionStorage` y arranca vacía en una sesión nueva.

Configura `VITE_NECTO_COMMERCIAL_EMAIL` en la web cuando Necto confirme el destinatario de demos, consultas y propuestas. El botón de correo prepara un borrador `mailto` con asunto y cuerpo codificados. Sin destinatario configurado, el borrador queda sin dirección y también se puede copiar. El usuario decide si lo completa y lo envía. El enlace de soporte se identifica como tal.

## Verificación

Desde la raíz, ejecuta `npm run dev`, abre `http://localhost:6020/` y responde al aviso de cookies. Las comprobaciones del módulo cubren las rutas públicas, el teclado en las pestañas, los pasos, los planes, los filtros, la selección de módulos y el borrador comercial.

## Portada interactiva

La portada presenta el texto y la ilustración sobre un fondo claro con un degradado cian. En móvil la ilustración queda bajo las acciones.

- `HubArtwork.tsx` dibuja el símbolo de Necto en relieve y los cuatro iconos. La señal parte del mensaje y pasa por la marca hasta el módulo correspondiente.
- `MotionStudio.tsx` coordina los ejemplos de `scenes.ts`. La animación de la respuesta marca el cambio al siguiente ejemplo cada 5,6 segundos, según `--cycle` en `motion.css`.
- Con movimiento reducido se muestra una escena estática. La reproducción espera al cierre del aviso de cookies. `useLoopMotion` suspende la reproducción al salir de pantalla o cambiar de pestaña.
- «Ver en acción» y la ilustración abren el ejemplo visible en `#modulos`. La escena de Agenda corresponde a Agendamiento.

## Ecosistema y pruebas de módulos

`Ecosystem.tsx` muestra los seis módulos en `#necto`. Al elegir uno, el trazo azul sale del módulo elegido y el naranja llega a otro a través de la marca. El texto explica una situación de trabajo. Son ejemplos de cómo el equipo puede combinar tareas y no implican sincronización automática entre servicios. El botón «Probar» conserva la elección al navegar.

`ProductTrial.tsx` presenta una tarea por módulo en `#modulos`. La selección usa el identificador del catálogo de `previewData.ts`. Las conexiones, las instrucciones y los resultados se definen en `moduleExamples.ts`. Las simulaciones de Casa Oliva usan estado local, sin llamadas a la API, mensajes externos ni datos persistentes. Referidos e Inventario son ejemplos ilustrativos del catálogo.

| Módulo | Acción y resultado |
| --- | --- |
| Referidos | Registrar la recomendación de Sofía y ver el vínculo con Ana. |
| Agendamiento | Elegir una hora y reservarla. «Ver en Citas» conserva el horario durante la visita. |
| Citas | Confirmar la asistencia de Sofía y ver el cambio en la agenda. |
| Turnos | Llamar al turno A-031 al módulo 2 y destacar el siguiente. |
| Pedidos | Marcar el pedido de Ana en camino y seguir el vehículo hasta esa etapa. |
| Inventario | Registrar una entrada de dos, cuatro o seis unidades y ver cómo cambia el saldo inicial de tres. |

La sección posterior `#plataforma` conserva las vistas ilustrativas de la interfaz. Las animaciones respetan la preferencia de movimiento reducido. El mapa se pausa al salir de pantalla.

## Prueba manual

1. Abrir la portada y resolver el aviso de cookies. Comprobar el menú móvil, cerrar con Escape y comprobar el foco en el botón de apertura.
2. Esperar al ejemplo de Agenda, abrir la ilustración y reservar a las 14:00. Pulsar «Ver en Citas», verificar la hora, confirmar la asistencia y repetir. Probar Pedidos y Turnos desde «Ver en acción». Recorrer con las flechas las pestañas de la plataforma.
3. Comprobar que se alternan los tres ejemplos y que la reproducción se suspende al cambiar de pestaña. Activar la preferencia de movimiento reducido y verificar que la pregunta y la respuesta se leen juntas.
4. Abrir y cerrar la solicitud de demo sin enviar correo. Elegir un módulo en la propuesta, recargar y revisar la selección. «Ingresar» debe abrir `/acceso`.
5. Comprobar el ancho de página en 320, 390, 768, 1280 y 1440 px. La tabla de comparación tiene desplazamiento propio.
6. Elegir los seis módulos en el mapa con teclado. Verificar el destino de cada enlace «Probar». En Inventario elegir +6 y comprobar que el saldo pasa de 3 a 9 y vuelve a 3 al repetir.
