# Framework Modular

Base común de **NECTO**. Una aplicación web React y un backend NestJS con MongoDB reúnen los módulos del equipo.

- [Arquitectura modular](docs/arquitectura.md)
- [Flujo de ramas y Pull Requests](docs/flujo-de-ramas.md)
- [Contexto para agentes y runbook](docs/ai-context.md). Lee este documento antes de trabajar en el repo.

## Estructura

```text
.
├── AGENTS.md                          Instrucciones para agentes
├── docs/                              Arquitectura, ramas y contexto del proyecto
├── infra/                             MongoDB y Mailpit de desarrollo
├── packages/services/necto-api/       Backend NestJS
│   └── src/{modules,platform}/        Capacidades y servicios transversales
└── packages/apps/web/modules/app/     Aplicación React, Vite y Tailwind
    └── src/{app,modules,elements}/    Registro de módulos, pantallas y componentes UI
```

## Correr en local

Requiere **Node.js 22 o superior** y **Docker Compose**. Desde la raíz, instala las dependencias y prepara los archivos `.env` siguiendo el [runbook](docs/ai-context.md#8-levantar-y-verificar-todo-runbook).

```bash
npm ci --prefix packages/services/necto-api
npm ci --prefix packages/apps/web/modules/app
npm run db:up
```

Cuando MongoDB esté listo, inicia `npm run dev:api` y `npm run dev` en terminales separadas.

| Servicio | Dirección local |
| --- | --- |
| App web | `http://localhost:6020` |
| API | `http://localhost:8080/health` |
| Correo de prueba | `http://127.0.0.1:8025` (Mailpit) |

La portada pública `/` presenta Necto y enlaza mediante «Ingresar» al selector de roles en `/acceso`. El SuperAdmin se registra en `/super/register` con verificación por correo y sin documento ni teléfono personal. Responder u omitir la encuesta permite entrar en `/workspace`. En bases anteriores, aplica la [migración de índices del perfil](packages/services/necto-api/README.md#migración-de-los-índices-del-perfil). El acceso posterior se hace desde `/super/login`. Los administradores y operadores entran por `/business/access` con un código por correo y eligen su espacio según los accesos asignados.

| Área | Documentación |
| --- | --- |
| Portada pública | [Landing de Necto](packages/apps/web/modules/app/src/modules/landing/README.md) |
| Backend y contratos HTTP | [necto-api](packages/services/necto-api/README.md) |
| Panel interno de Necto | [Directorio de SuperAdmins y soporte](packages/apps/web/modules/app/src/modules/necto-internal/README.md) |
| Acceso y configuración del negocio | [Acceso compartido](packages/apps/web/modules/app/src/modules/business-access/README.md) · [Configuración base](packages/apps/web/modules/app/src/modules/business-setup/README.md) · [Dashboard general](packages/apps/web/modules/app/src/modules/business-dashboard/README.md) |
| Módulos del MVP | [Turnos](packages/apps/web/modules/app/src/modules/turnos/README.md) · [Pedidos](packages/apps/web/modules/app/src/modules/orders-config/README.md) |
| Módulos ocultos | [Agendamiento](packages/apps/web/modules/app/src/modules/agendamiento/README.md), Reservas, Referidos e Inventario. [Disponibilidad y reactivación](docs/ai-context.md#3-estado-actual) |
| Documentos del producto | [Centro de ayuda](packages/apps/web/modules/app/src/modules/help/README.md) · [Centro legal](packages/apps/web/modules/app/src/modules/legal/README.md) |

## Verificaciones

```bash
npm run typecheck
npm run build
npm run build:api
npm run test:api
npm test --prefix packages/apps/web/modules/app
```

Las pruebas con MongoDB son opcionales y se habilitan con `NECTO_TEST_MONGODB_URI`. Usa una base dedicada a pruebas. Detén `npm run dev:api` antes de ejecutar `npm run build:api` porque Nest vuelve a generar `dist/`.

## Agregar un módulo

Define sus rutas en `src/modules/<módulo>` y registra su definición en `src/app/modules.ts`. Si tiene API, agrega el módulo al mismo `necto-api` desde `src/app.module.ts` y configura su cliente y proxy de desarrollo. El [paso a paso](docs/arquitectura.md#cómo-agregar-un-módulo) también cubre los contratos públicos y la documentación.

Las ramas de trabajo salen de `integration`. Los cambios llegan a esa rama mediante Pull Request.
