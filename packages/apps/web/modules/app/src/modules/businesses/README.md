# Módulo businesses (frontend)

Los **negocios** del superadmin: lista, asistente de creación y edición en 3 pasos, ficha, borrado y exportación. Habla con el módulo
`businesses` del backend (`necto-api`, ver su README para el contrato). El diseño sale de la referencia visual
`necto-negocio-completo` (carpeta `referencias html/`, ignorada por git).

No registra rutas propias: sus piezas se montan dentro del layout del [workspace](../workspace/README.md), que las importa por
`index.ts`. Así `workspace → businesses` es la única dirección (sin ciclos).

## Qué ofrece (`index.ts`)

| Pieza | Para qué |
|-------|----------|
| `businessesStore`, `PAGE_SIZE`, `SWITCHER_PAGE_SIZE` | Página actual de negocios con filtros aplicados **por el servidor**, porción sin filtros (`switcherItems` + `loadSwitcher()`, hasta `SWITCHER_PAGE_SIZE = 50`) para el selector superior y avisos, conteo total (lateral) y aviso tras guardar. `remove(id)` descuenta un negocio ya eliminado de ambas listas sin otra llamada. Se vacía al cerrar sesión. |
| `BusinessCard` | Tarjeta del directorio. |
| `BusinessDetailDialog` | Ficha con pestañas **Resumen**, **Módulos** y **Equipo** (teclado: flechas, Inicio y Fin). Pausar/reanudar, *Editar configuración* y **Zona de peligro** (al final de Resumen) para eliminar. |
| `BusinessWizard` | Flujo centrado de 3 pasos: Identidad (con bloque desplegable opcional de datos fiscales y contacto), Módulos y Responsable en línea con resumen antes de guardar. Sirve para crear y editar. |
| `businessesApi`, `BusinessesError` | Cliente HTTP (`/api/businesses`, que Vite redirige al backend; `VITE_BUSINESSES_API_URL` en otros entornos). |
| `downloadBlob`, `businessErrorMessage`, `CATEGORIES`, `categoryLabel`, `initialsOf`, `moduleInfo` | Utilidades y catálogo visual (incluye cálculo de iniciales `initialsOf`). |

## Comportamientos a tener en cuenta

- La ficha abre en Resumen por defecto y admite una pestaña inicial. En Equipo se puede copiar el enlace de acceso y reintentar la consulta de la invitación. El sitio web se abre en otra pestaña si tiene una dirección HTTP o HTTPS válida.
- Al cancelar o volver al directorio desde el asistente, se pide confirmación si quedan cambios en el borrador. «Seguir editando» conserva el paso y los datos.

- **Doble envío:** al crear, cada envío lleva una cabecera `Idempotency-Key` (un UUID por solicitud). Un doble clic o un reintento con
  los mismos datos reutiliza la clave y el servidor devuelve el mismo negocio; si los datos cambian, se genera otra.
- **Validación en dos lugares:** el formulario valida antes de enviar (nombre, teléfono, correos, sitio web, NIT, categoría) y, si el
  servidor rechaza un campo (`fields` en la respuesta `400`), lo marca en el paso que corresponde.
- **Responsable del negocio.** «Yo mismo» usa el nombre y correo de la cuenta autenticada y habilita el acceso directo desde el workspace. «Asignar a otra persona» solicita nombre y correo y envía la invitación OTP. Al editar se preselecciona la asignación actual y se avisa si el responsable anterior perderá el acceso.
- Los atajos de propietario usan los contratos públicos de `super-admin-auth` y `business-access`. El servidor comprueba la asignación en cada acceso. `OwnerBusinessButton` admite una ruta interna de destino que solo se usa tras obtener la sesión de administrador.
- **Teléfono del negocio.** Es un contacto opcional de la ficha. El asistente no lo toma del perfil personal ni lo usa para autorizar WhatsApp. El [workspace](../workspace/README.md) ofrece preparar la conexión después de crear el negocio.
- **Invitación (pestaña Equipo):** muestra lo que se sabe. *Aceptada por el proveedor* **no** significa *recibida*: el texto lo dice
  expresamente. Si falló, indica el motivo (por ejemplo, correo no configurado) y permite reenviar (respetando la espera de 60 s y
  el límite por hora que impone el servidor). Mientras el envío está en curso se consulta unas veces más.
- **Código temporal (ficha → Equipo → "Generar código temporal"):** provisional mientras el correo real no esté listo. Muestra el código **una
  sola vez** (el servidor no lo guarda legible), con "Copiar código", la hora en que vence y la advertencia de que quien lo tenga entra como
  el jefe. Vive solo en el panel: al cerrar la ficha o cambiar de pestaña desaparece; si se pierde, se genera otro (reemplaza al anterior).
- **Pausar** bloquea el acceso de administradores y operadores a ese negocio hasta reanudarlo. Los accesos a otros negocios dependen de sus respectivas asignaciones.
- **Eliminar** (ficha → Resumen → *Zona de peligro*) es un **borrado lógico** y **no se deshace desde el workspace**: pide escribir
  el nombre exacto del negocio y el botón destructivo sigue deshabilitado hasta que coincida. Se envía `DELETE /businesses/:id` con
  `{ confirmName }` y el servidor responde `204` sin cuerpo (por eso el cliente no lee JSON); allí el documento se conserva con
  `deletedAt`/`deletedBy` y se publica `BusinessDeleted`. Al confirmar, el negocio desaparece de la lista, el selector y el CSV, y el
  servidor bloquea de inmediato el acceso de su responsable y de sus operadores y revoca los códigos pendientes. La ficha se cierra y
  el directorio muestra el aviso; si la página quedó vacía, vuelve a la anterior.
- **Exportar CSV:** se pide al servidor con el token (no es un enlace directo) y se guarda como archivo; respeta los filtros.
- **Módulos:** el catálogo visual (nombre, descripción, color e icono) vive en `catalog.ts`; los identificadores son los que acepta el
  servidor. En el MVP se puede elegir Turnos, Pedidos, ambos o ninguno. El formulario envía solo las opciones disponibles. Al editar, el servidor conserva las asignaciones anteriores que estén ocultas.
- `Select` de Elements no es controlado: al limpiar filtros se vuelve a montar con una `key` nueva.

## Estructura

```
businesses/
├── index.ts            Puerta pública
├── types.ts · catalog.ts · draft.ts · draft.test.ts · errors.ts · download.ts   Tipos, catálogo visual, borrador y validación del formulario (con pruebas Vitest), textos de error
├── api/businessesApi.ts
├── stores/
│   ├── businesses.store.ts         Estado del directorio, conteo total y porción sin filtros (`switcherItems` / `loadSwitcher`)
│   └── businesses.store.test.ts    Pruebas unitarias (Vitest) de la porción del selector, concurrencia, invalidación, reinicio y borrado
├── components/         BusinessCard, BusinessDetailDialog, DeleteBusinessDialog, InvitationPanel, BusinessWizard, ModuleIcon, StatusBadge
└── styles/
    ├── businesses.css          Prefijos `bs-` y `ws-business-*` para el directorio, la ficha y estados compartidos
    └── business-wizard.css     Prefijo `bs-wiz-*` para el asistente centrado de 3 pasos; usa las variables `--ws-*` del workspace
```

## Dependencias

- **Otro módulo**, solo por su puerta pública: `super-admin-auth` aporta la sesión y las preferencias regionales para mostrar las horas de las invitaciones y los códigos temporales.
- **Elements:** `Button`, `Input`, `Select` y `Label`; los demás controles (categorías, módulos, interruptores) son propios.
- **Base común:** `brand/NectoLogo`. **Backend:** rutas `/businesses/*` (necto-api).
