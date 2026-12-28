# Módulo de Centro de Ayuda (`/ayuda`)

El Centro de Ayuda de Necto carga los artículos Markdown mediante `import.meta.glob` en Vite. El parser procesa campos de frontmatter simples y listas, y el renderer convierte los bloques en JSX.

## Rutas

- `/ayuda` reúne la búsqueda, las guías y los canales de soporte. `/soporte` redirige aquí.
- `/ayuda/preguntas` y `/ayuda/preguntas/:categorySlug` muestran el directorio de artículos. `?q=...` conserva la búsqueda y `#article-id` abre un artículo específico.
- La cabecera consulta la sesión mediante la puerta pública de `super-admin-auth`. Cuando hay una sesión del dueño en esta pestaña, ofrece volver al workspace desde la portada y las preguntas frecuentes.
- La valoración «¿Te sirvió este artículo?» se mantiene en memoria durante la visita.

## Estructura

```text
src/modules/help/
├── content/articles/        # Artículos en Markdown (.md)
├── markdown/
│   ├── markdownParser.ts    # Parser de frontmatter + bloques/inlines con sanitización de URLs
│   └── markdownParser.test.ts
├── components/
│   ├── MarkdownRenderer.tsx # Renderiza el AST Markdown en JSX accesible
│   ├── HelpIcons.tsx        # Íconos monoline compartidos
│   ├── HelpHeroArt.tsx      # Ilustración editorial principal
│   └── HelpSceneArt.tsx     # Escenas vectoriales por guía/categoría y fondo ambiental
├── data/
│   ├── helpContent.ts       # Loader de .md, catálogo de categorías, guías y buscador unificado
│   └── helpContent.test.ts
├── pages/
│   ├── HelpPage.tsx         # Portada (/ayuda) con buscador en vivo, canales y guías
│   └── HelpFaqsPage.tsx     # Directorio (/ayuda/preguntas y /ayuda/preguntas/:categorySlug)
└── styles/help.css
```

## Cómo crear o editar un artículo en Markdown

1. Crea un archivo `.md` dentro de `content/articles/` (por ejemplo `pedidos-entregas.md`). Vite lo detecta automáticamente al compilar o en desarrollo — **no necesitas registrarlo manualmente** en ningún arreglo.
2. Agrega el bloque de frontmatter obligatorio al inicio del archivo:

```markdown
---
id: pedidos-entregas
category: modulo-pedidos
group: Operación diaria
order: 3
title: ¿Cómo configuro mis zonas de entrega?
excerpt: Resumen corto de una línea para la vista previa de la tarjeta.
readTime: 2 min
updatedAt: 2026-09-14
keywords: [pedidos, domicilio, zonas, entregas]
related: [pedidos-configuracion-inicial, pedidos-operadores-y-atajos]
---

Texto introductorio con **énfasis**, `etiquetas de interfaz` y [enlaces internos](/ayuda/preguntas/modulo-pedidos).

## Pasos recomendados

1. Primer paso claro.
2. Segundo paso claro.

> [!TIP]
> Consejo destacado en tono editorial cálido.

> [!NOTE]
> Nota informativa adicional para el operador.
```

### Categorías válidas (`category`)

- `gestion-de-cuenta`
- `negocios-y-espacios`
- `accesos-y-equipo`
- `modulo-pedidos`
- `modulo-turnos`
- `legal-y-privacidad`

### Sintaxis Markdown soportada

- Encabezados `##` y `###`
- Párrafos, listas ordenadas (`1.`) y listas con viñetas (`-` o `*`)
- Negritas (`**texto**`), código en línea (`` `texto` ``) y enlaces (`[etiqueta](url)` — rutas internas `/...`, anclas `#...`, `https://` y `mailto:`; esquemas peligrosos como `javascript:` o `data:` se bloquean automáticamente)
- Bloques destacados `> [!TIP]` (Consejo) y `> [!NOTE]` (Ten en cuenta)
- Separadores horizontales `---`

## WhatsApp del negocio

El artículo [Probar WhatsApp](content/articles/negocios-whatsapp.md) se abre en `/ayuda/preguntas/negocios-y-espacios#negocios-whatsapp`. Explica el acceso de administración desde **Configuración → Integraciones → WhatsApp**, las pruebas con línea ficticia y las preferencias por evento. La guía «Primeros pasos» y el artículo de creación de negocios también cubren la invitación cuando el dueño delega la administración.

## Canales de soporte

Los artículos de documentos legales, preferencias de cookies, seguridad de cuenta, estado del negocio, Accesos y Pedidos incluyen videotutoriales con capturas reales. Los MP4, las portadas y los subtítulos disponibles viven en `public/help/tutorials/`. El componente `ArticleTutorial` asocia cada archivo con su artículo y muestra un reproductor adaptable.

Las guías de registro y creación de negocios conservan los pasos escritos. La grabación `preparar-registro` pide un documento de identidad y se retiró del artículo. El tutorial de creación de negocios muestra los seis módulos y `featuredModules` lo mantiene oculto mientras alguno esté fuera del catálogo. Antes de publicar nuevas grabaciones, comprueba que reflejen el alta por correo y el paso opcional de WhatsApp.

Los datos de contacto (WhatsApp, correo, horarios y tiempos de respuesta) viven en una única fuente de verdad en [`src/brand/supportChannels.ts`](../../brand/supportChannels.ts), compartida con el footer y el widget de soporte del workspace.
