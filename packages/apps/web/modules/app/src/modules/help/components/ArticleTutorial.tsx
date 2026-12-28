import type { CSSProperties } from "react";
import { isModuleAvailable } from "@/config/moduleAvailability";

interface Tutorial {
  title: string;
  file: string;
  aspectRatio: string;
  captions?: boolean;
  featuredModules?: string[];
}

const tutorials: Partial<Record<string, Tutorial>> = {
  "legal-documentos-y-datos": {
    title: "Cómo descargar los documentos legales",
    file: "descargar-documentos",
    aspectRatio: "16 / 9",
  },
  "legal-cookies-y-privacidad": {
    title: "Cómo cambiar tus preferencias de cookies",
    file: "preferencias-cookies-breve",
    aspectRatio: "1080 / 960",
    captions: true,
  },
  "cuenta-registro": {
    title: "Prepara tu registro en Necto",
    file: "preparar-registro",
    aspectRatio: "832 / 1020",
    captions: true,
  },
  "cuenta-seguridad-y-cierre": {
    title: "Pide ayuda con tu cuenta",
    file: "soporte-cuenta",
    aspectRatio: "880 / 980",
    captions: true,
  },
  "negocios-crear-y-editar": {
    title: "Crea y edita un negocio",
    file: "negocios-crear",
    featuredModules: ["reservas", "turnos", "agendamiento", "referidos", "inventario", "pedidos"],
    aspectRatio: "1180 / 1080",
    captions: true,
  },
  "negocios-pausar-y-exportar": {
    title: "Pausa, reanuda y exporta un negocio",
    file: "negocios-estado",
    aspectRatio: "1180 / 1080",
    captions: true,
  },
  "accesos-otp-administradores": {
    title: "Entra con un código por correo",
    file: "accesos-otp",
    aspectRatio: "1180 / 1080",
    captions: true,
  },
  "pedidos-configuracion-inicial": {
    title: "Configura y publica Pedidos",
    file: "pedidos-configurar",
    aspectRatio: "1180 / 1080",
    captions: true,
  },
  "pedidos-operadores-y-atajos": {
    title: "Asigna operadores en Pedidos",
    file: "pedidos-operadores",
    aspectRatio: "1180 / 1080",
    captions: true,
  },
  "accesos-codigo-temporal": {
    title: "Genera y usa un código temporal",
    file: "accesos-temporal",
    aspectRatio: "1180 / 1080",
    captions: true,
  },
};

export function ArticleTutorial({ articleId }: { articleId: string }) {
  const tutorial = tutorials[articleId];
  if (!tutorial || tutorial.featuredModules?.some(id => !isModuleAvailable(id))) return null;

  const mediaUrl = `${import.meta.env.BASE_URL}help/tutorials/${tutorial.file}`;
  const style: CSSProperties = { aspectRatio: tutorial.aspectRatio };

  return (
    <figure className="hkb-article-tutorial">
      <figcaption>{tutorial.title}</figcaption>
      <video
        aria-label={tutorial.title}
        controls
        playsInline
        preload="none"
        poster={`${mediaUrl}.jpg`}
        style={style}
      >
        <source src={`${mediaUrl}.mp4`} type="video/mp4" />
        {tutorial.captions && (
          <track kind="captions" src={`${mediaUrl}.vtt`} srcLang="es" label="Español" />
        )}
        Tu navegador no puede reproducir este video. Consulta los pasos del artículo.
      </video>
    </figure>
  );
}
