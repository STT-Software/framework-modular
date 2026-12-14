# Panel interno de Necto

El equipo de Necto consulta sus clientes y da seguimiento a sus casos de soporte desde `/interno/clientes`. El panel usa la barra lateral, las superficies y la tipografía del workspace como referencia visual. `referencias html/necto-dashboard-clientes.html` documenta la organización original de sus vistas.

| Vista | Ruta | Qué muestra |
| --- | --- | --- |
| Resumen | `/interno/clientes` | Cuentas que requieren atención, hitos de activación y módulos listos para operar. |
| Directorio | `/interno/clientes/directorio` | SuperAdmins con búsqueda por usuario o correo, filtros por avance, módulo y antigüedad, y orden por fecha. La ficha reúne el perfil, sus negocios, el estado de la configuración y sus casos. |
| Soporte | `/interno/clientes/soporte` | Casos pendientes, resueltos y de acceso a la cuenta. Desde un caso abierto se gestionan los negocios de la cuenta, con historial de cambios. |

## Acciones del negocio

Abre un caso pendiente y elige un negocio de su SuperAdmin. Registra el motivo y confirma la acción.

| Acción | Efecto |
| --- | --- |
| Cambiar correo de contacto | Actualiza el correo de atención del negocio. |
| Cambiar administrador | Asigna el nombre y correo nuevos para el acceso por código. Si cambia el correo, el acceso anterior al negocio se revoca y se tramita la invitación del nuevo responsable. |
| Transferir a otro SuperAdmin | Asigna el mismo negocio a una cuenta de SuperAdmin registrada. Exige confirmar el nombre comercial y conserva el ID, los módulos y sus datos. Si el dueño saliente administraba el negocio, el nuevo dueño asume esa función. Si había un administrador delegado, conserva su correo de acceso. |

Cada acción guarda el motivo, quién la ejecutó, cuándo y los valores anterior y nuevo. Si la respuesta se interrumpe, vuelve a abrir el caso y usa la opción para completar la acción pendiente. El caso admite el cierre después de que la acción quede registrada.

El restablecimiento de contraseña y la recuperación del correo de la cuenta de SuperAdmin son flujos distintos y siguen pendientes.

## Acceso

El acceso habitual usa la sesión de SuperAdmin. Si abres el panel sin sesión o la sesión vence, puedes iniciar sesión en la misma vista. `necto-api` valida en cada petición que el ID de la cuenta exista y esté en `NECTO_STAFF_ACCOUNT_IDS`. Esta variable pertenece al entorno del servidor y admite IDs separados por coma. Vacía, deja el panel sin cuentas autorizadas en el acceso habitual.

El cliente llama a `/api/necto-internal/necto-internal/*`. Vite elimina `/api/necto-internal` al enviar las peticiones al backend. Fuera del entorno local se puede usar un proxy equivalente o configurar la URL base con `VITE_NECTO_INTERNAL_API_URL`.

## Prueba local

Desde la raíz, levanta MongoDB y Mailpit con `npm run db:up`. Inicia estos procesos en dos terminales.

```bash
NODE_ENV=development NECTO_INTERNAL_LOCAL_ACCESS=true npm run dev:api
NECTO_INTERNAL_LOCAL_ACCESS=true npm run dev
```

Abre [el panel local](http://localhost:6020/interno/clientes). En este modo puedes consultar el directorio y crear o editar casos con los datos de MongoDB de desarrollo sin iniciar sesión. El historial de los casos identifica al actor como «Equipo local». La web y la API con esta configuración escuchan en `127.0.0.1`.

## Prueba con cuentas autorizadas

1. Levanta MongoDB, Mailpit, la API y la web. [Runbook del repositorio](../../../../../../../../docs/ai-context.md#8-levantar-y-verificar-todo-runbook)
2. Registra dos cuentas de SuperAdmin ficticias en `/super/register`. Confirma cada registro con el código de [Mailpit local](http://127.0.0.1:8025/).
3. Obtén el ID de la cuenta que representará al equipo de Necto. Está en `superAdmin.id` de la respuesta de inicio de sesión o de la confirmación de registro, o en `id` de `GET /auth/super/me` para la cuenta autenticada. Agrega ese ID a `NECTO_STAFF_ACCOUNT_IDS` en el `.env` de `necto-api` y reinicia la API.
4. Inicia los servicios con `NECTO_INTERNAL_LOCAL_ACCESS=false` o con la variable vacía. Abre el panel e inicia sesión con la cuenta autorizada. Comprueba que la segunda cuenta aparezca en el directorio y que su ficha refleje su onboarding y los negocios que hayas creado con ella.
5. Abre un caso desde la ficha de la segunda cuenta, guarda una nota y resuélvelo. Recarga el navegador y comprueba que el estado y el historial sigan disponibles.
6. En otro perfil de navegador, abre el panel sin sesión y después inicia sesión como la segunda cuenta. Comprueba que la vista solicite iniciar sesión en el primer caso y muestre acceso restringido en el segundo.

## Dependencias

- `@/modules/super-admin-auth` para la sesión de SuperAdmin.
- `@/modules/onboarding` para los nombres de las opciones de origen en la ficha.
- `necto-api` para la autorización, los datos del dashboard y las operaciones sobre casos. [Contrato HTTP](../../../../../../../services/necto-api/README.md#módulo-necto-internal)
