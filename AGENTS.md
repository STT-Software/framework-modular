# Instrucciones para agentes de IA

**Antes de hacer cualquier cosa en este repo, lee [`docs/ai-context.md`](docs/ai-context.md).**
Es el documento más importante del proyecto: estado actual, reglas del equipo, cómo levantar todo,
carpetas de referencia y trampas conocidas. Está escrito para retomar el trabajo en una sesión nueva.

Reglas críticas (el detalle está en ese documento):

- Habla con la persona en **español**. El **código va en inglés**; la interfaz y la documentación, en español.
- **No hagas commit, push ni abras PR si no te lo piden.** Los PRs van a `integration`, nunca a `main`, `test` ni `production`.
- No crees ramas por tu cuenta. Los cambios funcionales se trabajan **end to end** con backend, frontend y documentación en la misma rama. Las ramas `docs/` son para documentación.
- Monolito modular "screaming": **un solo backend** (`necto-api`) con capacidades de negocio en `modules/<modulo>/` e infraestructura en `platform/`. Los imports entre módulos backend usan su `public.ts` y se comprueban con `npm run test:api`. En la web, usa las puertas públicas `index.ts` o `public.ts` en `src/modules/`.
- La UI se construye con **Elements** y no se modifican sus archivos (`src/elements/`).
- **Verifica antes de afirmar** (navegador y servicios reales) y limpia tus datos de prueba.
- Si cambias el estado del proyecto, **actualiza `docs/ai-context.md`** en el mismo PR.
