import { useEffect, useState, type ImgHTMLAttributes } from "react";
import type { CatalogStore } from "../stores/CatalogStore";

type Props = ImgHTMLAttributes<HTMLImageElement> & { store: CatalogStore; src: string; alt: string };

// Private drafts need a bearer token. Keep object URLs scoped to the mounted preview.
export function CatalogImage({ store, src, alt, ...props }: Props) {
  const id = src.startsWith("/pedidos/storefront/") ? src.split("/").at(-1) : undefined;
  const [preview, setPreview] = useState<{ id: string; url: string }>();
  useEffect(() => {
    if (!id) return;
    let active = true;
    let url: string | undefined;
    void store.fileBlob(id).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setPreview({ id, url });
    }).catch(() => {
      if (active) setPreview({ id, url: "" });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, store]);
  if (id && preview?.id !== id) return <span role="status" aria-label="Cargando imagen" className="block size-full animate-pulse bg-gray-200" />;
  if (id && !preview?.url) return <span className="text-xs text-gray-500">Imagen no disponible</span>;
  return <img {...props} alt={alt} src={id ? preview?.url : src} />;
}
