import { moduleInfo } from "@/modules/businesses";

/**
 * Renders a module or category icon tinted by its catalog color token.
 * SVG path markup comes strictly from the internal module/category catalog.
 */
export function ModuleIcon({ id, color, icon }: { id?: string; color?: string; icon?: string }) {
  const info = id ? moduleInfo(id) : undefined;
  const paint = color ?? info?.color;
  const paths = icon ?? info?.icon;
  if (!paths) return null;

  return (
    <span className="bs-module-icon" data-color={paint} aria-hidden="true">
      <svg viewBox="0 0 24 24" dangerouslySetInnerHTML={{ __html: paths }} />
    </span>
  );
}
