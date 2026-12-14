import { ArtCheckBadge, ArtMark, ArtSpark } from "./SceneArt";
import "./workspace-scenes.css";

export type WorkspaceSceneId =
  | "create-business"
  | "configure-modules"
  | "team-access"
  | "guides-tutorials"
  | "schedule-hours";

/*
 * Shared Necto editorial vector scenes for Workspace, Business Wizard, and Business Setup.
 * Follows the exact SceneArt visual grammar of RegisterScenes, BrandScenes, and AccessEntryScenes:
 * flat editorial geometry, rounded cards (stroke 1.3), 1.5 round-cap icon strokes, Necto mark,
 * cyan check badges, and CSS-token colors adapting cleanly to light and dark themes.
 */

function StageOrbits({ angle }: { angle: number }) {
  return (
    <>
      <circle className="ws-art-orbit" cx="180" cy="100" r="78" />
      <ellipse
        className="ws-art-orbit-solid"
        cx="180"
        cy="100"
        rx="126"
        ry="52"
        transform={`rotate(${angle} 180 100)`}
      />
    </>
  );
}

function CreateBusinessScene() {
  return (
    <svg className="ws-art-svg" viewBox="0 0 360 196" fill="none" aria-hidden="true">
      <StageOrbits angle={-14} />
      <path className="ws-art-link" strokeDasharray="1.5 4.5" d="M68 128Q80 124 88 120M258 58Q264 52 272 50" />
      <ArtSpark cx={44} cy={46} size={10} />
      <ArtSpark cx={318} cy={150} size={9} />
      <ellipse className="ws-art-shadow" cx="174" cy="175" rx="96" ry="7" />

      <g className="ws-art-main">
        <g transform="rotate(-1.5 174 96)">
          <rect className="sa-art-card" x="78" y="26" width="192" height="138" rx="14" />

          {/* Header */}
          <rect className="sa-art-orange-tint" x="92" y="38" width="24" height="24" rx="7" />
          <ArtMark x={96} y={42} size={16} />
          <text className="sa-art-label" x="124" y="48" fontSize="6.3">
            NUEVO ESPACIO
          </text>
          <text className="sa-art-text" x="124" y="59" fontSize="9.5" fontWeight="700">
            Tu negocio
          </text>
          <line className="sa-art-rule" x1="92" y1="70" x2="256" y2="70" />

          {/* Identity row */}
          <rect className="sa-art-soft" x="92" y="78" width="164" height="24" rx="7" />
          <circle className="sa-art-cyan" cx="104" cy="90" r="3.5" />
          <text className="sa-art-text" x="114" y="93" fontSize="8" fontWeight="700">
            Casa Oliva
          </text>
          <rect className="ws-art-pill-cyan" x="212" y="83.5" width="38" height="13" rx="6.5" />
          <text className="sa-art-text" x="231" y="92.2" fontSize="6.1" textAnchor="middle">
            Listo
          </text>

          {/* Category pills */}
          <rect className="ws-art-pill-indigo" x="92" y="109" width="54" height="18" rx="9" />
          <text className="sa-art-text" x="119" y="120.5" fontSize="6.8" fontWeight="700" textAnchor="middle">
            Retail
          </text>
          <rect className="sa-art-soft" x="151" y="109" width="56" height="18" rx="9" />
          <text className="sa-art-text" x="179" y="120.5" fontSize="6.8" textAnchor="middle">
            Servicios
          </text>
          <rect className="sa-art-soft" x="212" y="109" width="44" height="18" rx="9" />
          <text className="sa-art-text" x="234" y="120.5" fontSize="6.8" textAnchor="middle">
            COP
          </text>

          {/* CTA footer */}
          <rect className="sa-art-orange" x="92" y="135" width="96" height="19" rx="9.5" />
          <text className="ws-art-on-orange" x="140" y="147" fontSize="7.3" fontWeight="700" textAnchor="middle">
            + Crear negocio
          </text>
          <text className="sa-art-label" x="254" y="147" fontSize="6.4" textAnchor="end">
            3 PASOS
          </text>
        </g>
      </g>

      {/* Top-right status satellite */}
      <g className="ws-art-float">
        <rect className="sa-art-card" x="248" y="24" width="84" height="42" rx="11" />
        <rect className="ws-art-icon-tile" x="257" y="34" width="22" height="22" rx="6.5" />
        <path className="sa-art-icon" d="M263 49v-6.5l5-3.5 5 3.5V49m-7 0v-3.5h4V49" />
        <text className="sa-art-label" x="285" y="42.5" fontSize="5.8">
          ESTADO
        </text>
        <text className="sa-art-text" x="285" y="53" fontSize="7.8" fontWeight="700">
          Activo
        </text>
        <ArtCheckBadge cx={328} cy={27} r={8.5} />
      </g>

      {/* Bottom-left pin token */}
      <g className="ws-art-float-alt">
        <rect className="sa-art-card" x="34" y="114" width="34" height="34" rx="10" />
        <path className="sa-art-icon" d="M51 138s5-4.5 5-8.5a5 5 0 1 0-10 0c0 4 5 8.5 5 8.5Z" />
        <circle className="sa-art-orange" cx="51" cy="129.5" r="1.8" />
      </g>
    </svg>
  );
}

function ConfigureModulesScene() {
  const modules = [
    { y: 76, label: "Pedidos", accent: "cyan" as const },
    { y: 103, label: "Turnos", accent: "orange" as const },
    { y: 130, label: "Agendamiento", accent: "cyan" as const },
  ];

  return (
    <svg className="ws-art-svg" viewBox="0 0 360 196" fill="none" aria-hidden="true">
      <StageOrbits angle={12} />
      <path className="ws-art-link" strokeDasharray="1.5 4.5" d="M52 62Q60 66 66 70M232 138Q240 138 244 138" />
      <ArtSpark cx={314} cy={44} size={10} />
      <ArtSpark cx={38} cy={148} size={9} />
      <ellipse className="ws-art-shadow" cx="164" cy="175" rx="96" ry="7" />

      <g className="ws-art-main">
        <g transform="rotate(1.2 152 96)">
          <rect className="sa-art-card" x="58" y="24" width="188" height="140" rx="14" />

          {/* Header */}
          <rect className="ws-art-icon-tile" x="72" y="36" width="24" height="24" rx="7" />
          <path className="sa-art-icon" d="M79 44h10m-10 4h10m-10 4h6" />
          <circle className="sa-art-orange" cx="87" cy="44" r="1.8" />
          <circle className="sa-art-cyan" cx="82" cy="48" r="1.8" />
          <text className="sa-art-label" x="104" y="46" fontSize="6.3">
            CONFIGURACIÓN
          </text>
          <text className="sa-art-text" x="104" y="57" fontSize="9.5" fontWeight="700">
            Módulos activos
          </text>
          <line className="sa-art-rule" x1="72" y1="68" x2="232" y2="68" />

          {modules.map(({ y, label, accent }) => (
            <g key={label}>
              <rect className="sa-art-soft" x="72" y={y} width="160" height="22" rx="7" />
              <circle
                className={accent === "orange" ? "sa-art-orange" : "sa-art-cyan"}
                cx="84"
                cy={y + 11}
                r="3.2"
              />
              <text className="sa-art-text" x="94" y={y + 13.8} fontSize="8">
                {label}
              </text>
              <rect
                className={accent === "orange" ? "sa-art-orange" : "sa-art-ink"}
                x="202"
                y={y + 5}
                width="22"
                height="12"
                rx="6"
              />
              <circle className="sa-art-on-accent" cx="218" cy={y + 11} r="4.1" />
            </g>
          ))}
        </g>
      </g>

      {/* Bottom-right modular badge */}
      <g className="ws-art-float">
        <rect className="sa-art-card" x="236" y="116" width="96" height="46" rx="11" />
        <rect className="sa-art-orange-tint" x="245" y="128" width="22" height="22" rx="6.5" />
        <rect className="sa-art-icon-accent" x="250" y="133" width="5" height="5" rx="1.2" />
        <rect className="sa-art-icon-accent" x="257" y="133" width="5" height="5" rx="1.2" />
        <rect className="sa-art-icon-accent" x="250" y="140" width="5" height="5" rx="1.2" />
        <rect className="sa-art-icon-accent" x="257" y="140" width="5" height="5" rx="1.2" />
        <text className="sa-art-label" x="274" y="136.5" fontSize="5.8">
          FLEXIBLE
        </text>
        <text className="sa-art-text" x="274" y="147.5" fontSize="8" fontWeight="700">
          A medida
        </text>
        <ArtCheckBadge cx={328} cy={119} r={8.5} />
      </g>

      {/* Top-left spark gear token */}
      <g className="ws-art-float-alt">
        <rect className="sa-art-card" x="20" y="42" width="34" height="34" rx="10" />
        <circle className="sa-art-icon" cx="37" cy="59" r="4.2" />
        <path className="sa-art-icon" d="M37 51.5v2m0 11v2m7.5-7.5h-2m-11 0h-2" />
      </g>
    </svg>
  );
}

function TeamAccessScene() {
  return (
    <svg className="ws-art-svg" viewBox="0 0 360 196" fill="none" aria-hidden="true">
      <StageOrbits angle={-11} />
      <path className="ws-art-link" strokeDasharray="1.5 4.5" d="M64 128Q72 124 78 122M256 56Q264 52 270 50" />
      <ArtSpark cx={46} cy={50} size={10} />
      <ArtSpark cx={316} cy={150} size={9} />
      <ellipse className="ws-art-shadow" cx="174" cy="175" rx="96" ry="7" />

      <g className="ws-art-main">
        <g transform="rotate(-1.2 174 96)">
          <rect className="sa-art-card" x="74" y="26" width="198" height="138" rx="14" />

          {/* Header */}
          <rect className="ws-art-icon-tile" x="88" y="38" width="24" height="24" rx="7" />
          <circle className="sa-art-icon" cx="100" cy="47.5" r="3" />
          <path className="sa-art-icon" d="M94.5 56c.7-2.6 2.8-4 5.5-4s4.8 1.4 5.5 4" />
          <text className="sa-art-label" x="120" y="48" fontSize="6.3">
            EQUIPO Y ACCESOS
          </text>
          <text className="sa-art-text" x="120" y="59" fontSize="9.5" fontWeight="700">
            Responsable
          </text>
          <line className="sa-art-rule" x1="88" y1="70" x2="258" y2="70" />

          {/* Assigned member row */}
          <rect className="sa-art-soft" x="88" y="78" width="170" height="32" rx="8" />
          <circle className="sa-art-ink" cx="104" cy="94" r="9.5" />
          <text className="sa-art-on-accent" x="104" y="97" fontSize="7.2" fontWeight="700" textAnchor="middle">
            AG
          </text>
          <text className="sa-art-text" x="120" y="91.5" fontSize="8" fontWeight="700">
            Ana Gómez
          </text>
          <text className="sa-art-label" x="120" y="102" fontSize="6.2">
            ADMIN · ACTIVA
          </text>
          <rect className="ws-art-pill-cyan" x="218" y="87" width="32" height="14" rx="7" />
          <text className="sa-art-text" x="234" y="96" fontSize="6.2" fontWeight="700" textAnchor="middle">
            OTP
          </text>

          {/* 6-digit OTP code bar */}
          <rect className="sa-art-soft" x="88" y="118" width="170" height="34" rx="8" />
          <text className="sa-art-label" x="98" y="131" fontSize="5.8">
            CÓDIGO TEMPORAL
          </text>
          {[0, 1, 2, 3, 4, 5].map((slot) => (
            <g key={slot}>
              <rect
                className="sa-art-card"
                x={98 + slot * 24}
                y="135"
                width="19"
                height="13"
                rx="3.5"
              />
              <circle
                className={slot < 4 ? "sa-art-ink" : "sa-art-orange"}
                cx={107.5 + slot * 24}
                cy="141.5"
                r="2.1"
              />
            </g>
          ))}
        </g>
      </g>

      {/* Top-right OTP verified satellite */}
      <g className="ws-art-float">
        <rect className="sa-art-card" x="248" y="24" width="84" height="40" rx="11" />
        <rect className="sa-art-orange-tint" x="257" y="33" width="22" height="22" rx="6.5" />
        <rect className="sa-art-icon-accent" x="261.5" y="38.5" width="13" height="10" rx="2" />
        <path className="sa-art-icon-accent" d="m262.5 39.8 5.5 4.2 5.5-4.2" />
        <text className="sa-art-label" x="285" y="42" fontSize="5.8">
          SIN CLAVE
        </text>
        <text className="sa-art-text" x="285" y="52.5" fontSize="7.8" fontWeight="700">
          Seguro
        </text>
        <ArtCheckBadge cx={328} cy={27} r={8.5} />
      </g>

      {/* Bottom-left shield token */}
      <g className="ws-art-float-alt">
        <rect className="sa-art-card" x="30" y="114" width="34" height="34" rx="10" />
        <path
          className="sa-art-icon"
          d="M47 124.5 53.5 127v4.8c0 4-2.8 6.8-6.5 8.2-3.7-1.4-6.5-4.2-6.5-8.2V127l6.5-2.5Z"
        />
      </g>
    </svg>
  );
}

function GuidesTutorialsScene() {
  return (
    <svg className="ws-art-svg" viewBox="0 0 360 196" fill="none" aria-hidden="true">
      <StageOrbits angle={14} />
      <path className="ws-art-link" strokeDasharray="1.5 4.5" d="M64 128Q72 124 78 122M258 58Q264 54 270 50" />
      <ArtSpark cx={44} cy={48} size={10} />
      <ArtSpark cx={318} cy={150} size={9} />
      <ellipse className="ws-art-shadow" cx="174" cy="175" rx="96" ry="7" />

      <g className="ws-art-main">
        <g transform="rotate(1.1 174 96)">
          <rect className="sa-art-card" x="76" y="26" width="196" height="138" rx="14" />

          {/* Header */}
          <rect className="ws-art-pill-cream" x="90" y="38" width="24" height="24" rx="7" />
          <path className="sa-art-icon" d="M97 46h10m-10 4h10m-10 4h6" />
          <text className="sa-art-label" x="122" y="48" fontSize="6.3">
            CENTRO DE AYUDA
          </text>
          <text className="sa-art-text" x="122" y="59" fontSize="9.5" fontWeight="700">
            Guías y videos
          </text>
          <line className="sa-art-rule" x1="90" y1="70" x2="258" y2="70" />

          {/* Video tutorial preview box */}
          <rect className="ws-art-video-frame" x="90" y="78" width="168" height="44" rx="9" />
          <circle className="sa-art-orange" cx="114" cy="100" r="11" />
          <path className="sa-art-on-accent" d="m111.5 95.5 7 4.5-7 4.5v-9Z" />
          <text className="sa-art-text" x="133" y="97" fontSize="8" fontWeight="700">
            Configura tu negocio
          </text>
          <text className="sa-art-label" x="133" y="108" fontSize="6.2">
            VIDEO · 2 MIN · SUBTÍTULOS
          </text>

          {/* Compact article links */}
          <rect className="sa-art-soft" x="90" y="129" width="81" height="23" rx="7" />
          <circle className="sa-art-cyan" cx="101" cy="140.5" r="3" />
          <text className="sa-art-text" x="109" y="143" fontSize="7.2" fontWeight="700">
            Primeros pasos
          </text>

          <rect className="sa-art-soft" x="177" y="129" width="81" height="23" rx="7" />
          <circle className="sa-art-orange" cx="188" cy="140.5" r="3" />
          <text className="sa-art-text" x="196" y="143" fontSize="7.2" fontWeight="700">
            Módulo Pedidos
          </text>
        </g>
      </g>

      {/* Top-right guides badge */}
      <g className="ws-art-float">
        <rect className="sa-art-card" x="248" y="24" width="84" height="40" rx="11" />
        <rect className="ws-art-icon-tile" x="257" y="33" width="22" height="22" rx="6.5" />
        <path className="sa-art-icon" d="M263.5 39.5h9v9.5l-4.5-2.5-4.5 2.5v-9.5Z" />
        <text className="sa-art-label" x="285" y="42" fontSize="5.8">
          PASO A PASO
        </text>
        <text className="sa-art-text" x="285" y="52.5" fontSize="7.8" fontWeight="700">
          Guías
        </text>
        <ArtCheckBadge cx={328} cy={27} r={8.5} />
      </g>

      {/* Bottom-left help token */}
      <g className="ws-art-float-alt">
        <rect className="sa-art-card" x="30" y="114" width="34" height="34" rx="10" />
        <circle className="sa-art-icon" cx="47" cy="131" r="7" />
        <path className="sa-art-icon" d="M45 129.2a2.1 2.1 0 0 1 4 .6c0 1.4-2 1.8-2 3m0 2.3h.01" />
      </g>
    </svg>
  );
}

function ScheduleHoursScene() {
  const days = ["L", "M", "X", "J", "V", "S"];
  return (
    <svg className="ws-art-svg" viewBox="0 0 360 196" fill="none" aria-hidden="true">
      <StageOrbits angle={-12} />
      <path className="ws-art-link" strokeDasharray="1.5 4.5" d="M64 128Q72 124 78 122M258 58Q264 54 270 50" />
      <ArtSpark cx={44} cy={48} size={10} />
      <ArtSpark cx={318} cy={150} size={9} />
      <ellipse className="ws-art-shadow" cx="174" cy="175" rx="96" ry="7" />

      <g className="ws-art-main">
        <g transform="rotate(-1 174 96)">
          <rect className="sa-art-card" x="76" y="26" width="196" height="138" rx="14" />

          {/* Header */}
          <rect className="sa-art-orange-tint" x="90" y="38" width="24" height="24" rx="7" />
          <circle className="sa-art-icon-accent" cx="102" cy="50" r="6" />
          <path className="sa-art-icon-accent" d="M102 47v3.2l2.2 1.3" />
          <text className="sa-art-label" x="122" y="48" fontSize="6.3">
            ATENCIÓN BASE
          </text>
          <text className="sa-art-text" x="122" y="59" fontSize="9.5" fontWeight="700">
            Horarios
          </text>
          <line className="sa-art-rule" x1="90" y1="70" x2="258" y2="70" />

          {/* Week day pills */}
          {days.map((day, idx) => {
            const active = idx < 5;
            return (
              <g key={day}>
                <rect
                  className={active ? "sa-art-ink" : "sa-art-soft"}
                  x={90 + idx * 28.5}
                  y="80"
                  width="23"
                  height="24"
                  rx="7"
                />
                <text
                  className={active ? "sa-art-on-accent" : "sa-art-text"}
                  x={101.5 + idx * 28.5}
                  y="95"
                  fontSize="7.8"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  {day}
                </text>
              </g>
            );
          })}

          {/* Active schedule slot */}
          <rect className="sa-art-soft" x="90" y="114" width="168" height="38" rx="9" />
          <text className="sa-art-text" x="102" y="129.5" fontSize="8.2" fontWeight="700">
            09:00 – 18:00
          </text>
          <rect className="ws-art-pill-cyan" x="206" y="120" width="42" height="14" rx="7" />
          <text className="sa-art-text" x="227" y="129" fontSize="6.2" fontWeight="700" textAnchor="middle">
            Abierto
          </text>
          <rect className="ws-art-track" x="102" y="139" width="144" height="5" rx="2.5" />
          <rect className="sa-art-orange" x="116" y="139" width="108" height="5" rx="2.5" />
        </g>
      </g>

      {/* Top-right status satellite */}
      <g className="ws-art-float">
        <rect className="sa-art-card" x="248" y="24" width="84" height="40" rx="11" />
        <rect className="ws-art-icon-tile" x="257" y="33" width="22" height="22" rx="6.5" />
        <rect className="sa-art-icon" x="262.5" y="39" width="11" height="10" rx="2" />
        <path className="sa-art-icon" d="M265.5 37v3m5-3v3m-8 2h11" />
        <text className="sa-art-label" x="285" y="42" fontSize="5.8">
          JORNADA
        </text>
        <text className="sa-art-text" x="285" y="52.5" fontSize="7.8" fontWeight="700">
          Al día
        </text>
        <ArtCheckBadge cx={328} cy={27} r={8.5} />
      </g>

      {/* Bottom-left clock token */}
      <g className="ws-art-float-alt">
        <rect className="sa-art-card" x="30" y="114" width="34" height="34" rx="10" />
        <circle className="sa-art-icon" cx="47" cy="131" r="7" />
        <path className="sa-art-icon" d="M47 127.5v3.8l2.6 1.5" />
      </g>
    </svg>
  );
}

interface WorkspaceSceneProps {
  scene: WorkspaceSceneId;
  className?: string;
}

export function WorkspaceScene({ scene, className = "" }: WorkspaceSceneProps) {
  return (
    <div
      className={`ws-art-stage${className ? ` ${className}` : ""}`}
      data-scene={scene}
      aria-hidden="true"
    >
      {scene === "create-business" && <CreateBusinessScene />}
      {scene === "configure-modules" && <ConfigureModulesScene />}
      {scene === "team-access" && <TeamAccessScene />}
      {scene === "guides-tutorials" && <GuidesTutorialsScene />}
      {scene === "schedule-hours" && <ScheduleHoursScene />}
    </div>
  );
}
