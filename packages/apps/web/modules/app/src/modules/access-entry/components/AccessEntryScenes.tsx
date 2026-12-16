import { ArtCheckBadge, ArtMark, ArtSpark } from "@/brand/SceneArt";

export type AccessRole = "owner" | "admin" | "operator";

/*
 * Editorial vector compositions for the three choices in the role selector.
 * Shares the exact Necto visual language of RegisterScenes (/super/register) and BrandScenes (/business/access):
 * flat editorial geometry, rounded cards (stroke 1.3), 1.5 round-cap icon strokes, the Necto mark where it adds
 * meaning, cyan check badges, and CSS-token colors so light and dark themes adapt cleanly with zero raster images.
 */

function StageOrbits({ angle }: { angle: number }) {
  return (
    <>
      <circle className="ae-art-orbit" cx="180" cy="100" r="78" />
      <ellipse
        className="ae-art-orbit-solid"
        cx="180"
        cy="100"
        rx="126"
        ry="52"
        transform={`rotate(${angle} 180 100)`}
      />
    </>
  );
}

function OwnerScene() {
  return (
    <svg className="ae-art-svg" viewBox="0 0 360 196" fill="none" aria-hidden="true">
      <StageOrbits angle={-14} />
      <path className="ae-art-link" strokeDasharray="1.5 4.5" d="M68 128Q80 124 88 120M258 58Q264 52 272 50" />
      <ArtSpark cx={44} cy={46} size={10} />
      <ArtSpark cx={318} cy={150} size={9} />
      <ellipse className="ae-art-shadow" cx="174" cy="175" rx="96" ry="7" />

      {/* Main workspace portfolio card */}
      <g className="ae-art-main">
        <g transform="rotate(-1.5 174 96)">
          <rect className="sa-art-card" x="78" y="26" width="192" height="138" rx="14" />

          {/* Header */}
          <rect className="sa-art-orange-tint" x="92" y="38" width="24" height="24" rx="7" />
          <ArtMark x={96} y={42} size={16} />
          <text className="sa-art-label" x="124" y="48" fontSize="6.3">
            WORKSPACE
          </text>
          <text className="sa-art-text" x="124" y="59" fontSize="9.5" fontWeight="700">
            Mis negocios
          </text>
          <line className="sa-art-rule" x1="92" y1="70" x2="256" y2="70" />

          {/* Business row 1 */}
          <rect className="sa-art-soft" x="92" y="78" width="164" height="23" rx="7" />
          <circle className="sa-art-cyan" cx="104" cy="89.5" r="3.5" />
          <text className="sa-art-text" x="114" y="92.5" fontSize="8">
            Casa Oliva
          </text>
          <rect className="ae-art-pill-cyan" x="216" y="83" width="34" height="13" rx="6.5" />
          <text className="sa-art-text" x="233" y="91.8" fontSize="6.2" textAnchor="middle">
            Activo
          </text>

          {/* Business row 2 */}
          <rect className="sa-art-soft" x="92" y="106" width="164" height="23" rx="7" />
          <circle className="sa-art-ink" cx="104" cy="117.5" r="3.5" />
          <text className="sa-art-text" x="114" y="120.5" fontSize="8">
            Café Norte
          </text>
          <rect className="ae-art-pill-cyan" x="216" y="111" width="34" height="13" rx="6.5" />
          <text className="sa-art-text" x="233" y="119.8" fontSize="6.2" textAnchor="middle">
            Activo
          </text>

          {/* Primary action footer */}
          <rect className="sa-art-orange" x="92" y="136" width="88" height="18" rx="9" />
          <text className="sa-art-on-accent" x="136" y="147.5" fontSize="7.2" fontWeight="600" textAnchor="middle">
            + Nuevo negocio
          </text>
          <text className="sa-art-label" x="254" y="147.5" fontSize="6.5" textAnchor="end">
            2 ACTIVOS
          </text>
        </g>
      </g>

      {/* Top-right credential satellite */}
      <g className="ae-art-float">
        <rect className="sa-art-card" x="248" y="24" width="82" height="42" rx="11" />
        <rect className="ae-art-icon-tile" x="257" y="34" width="22" height="22" rx="6.5" />
        <path
          className="sa-art-icon"
          d="M266 47a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm2.5-3h5.5m-2 0v2.5"
        />
        <text className="sa-art-label" x="285" y="42.5" fontSize="5.8">
          CUENTA
        </text>
        <text className="sa-art-text" x="285" y="53" fontSize="7.8" fontWeight="600">
          Dueño
        </text>
        <ArtCheckBadge cx={326} cy={27} r={8.5} />
      </g>

      {/* Bottom-left lock token */}
      <g className="ae-art-float-alt">
        <rect className="sa-art-card" x="34" y="114" width="34" height="34" rx="10" />
        <rect className="sa-art-icon" x="45" y="130" width="12" height="9" rx="2.5" />
        <path className="sa-art-icon" d="M48 130v-2.8a3 3 0 0 1 6 0v2.8" />
      </g>
    </svg>
  );
}

function AdminScene() {
  const modules = [
    { y: 76, label: "Pedidos", accent: "cyan" as const },
    { y: 103, label: "Turnos", accent: "orange" as const },
    { y: 130, label: "Agendamiento", accent: "cyan" as const },
  ];

  return (
    <svg className="ae-art-svg" viewBox="0 0 360 196" fill="none" aria-hidden="true">
      <StageOrbits angle={12} />
      <path className="ae-art-link" strokeDasharray="1.5 4.5" d="M52 62Q60 66 66 70M232 138Q240 138 244 138" />
      <ArtSpark cx={314} cy={44} size={10} />
      <ArtSpark cx={38} cy={148} size={9} />
      <ellipse className="ae-art-shadow" cx="164" cy="175" rx="96" ry="7" />

      {/* Main module configuration card */}
      <g className="ae-art-main">
        <g transform="rotate(1.2 152 96)">
          <rect className="sa-art-card" x="58" y="24" width="188" height="140" rx="14" />

          {/* Header */}
          <rect className="ae-art-icon-tile" x="72" y="36" width="24" height="24" rx="7" />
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

          {/* Module switch rows */}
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

      {/* Bottom-right OTP access satellite */}
      <g className="ae-art-float">
        <rect className="sa-art-card" x="236" y="116" width="96" height="46" rx="11" />
        <rect className="sa-art-orange-tint" x="245" y="128" width="22" height="22" rx="6.5" />
        <rect className="sa-art-icon-accent" x="249.5" y="133.5" width="13" height="10" rx="2" />
        <path className="sa-art-icon-accent" d="m250.5 134.8 5.5 4.2 5.5-4.2" />
        <text className="sa-art-label" x="274" y="136.5" fontSize="5.8">
          SIN CLAVE
        </text>
        <text className="sa-art-text" x="274" y="147.5" fontSize="8" fontWeight="700">
          Código OTP
        </text>
        <ArtCheckBadge cx={328} cy={119} r={8.5} />
      </g>

      {/* Top-left team token */}
      <g className="ae-art-float-alt">
        <rect className="sa-art-card" x="20" y="42" width="34" height="34" rx="10" />
        <circle className="sa-art-icon" cx="37" cy="54.5" r="3.4" />
        <path className="sa-art-icon" d="M30.5 65.5c.8-3 3.4-4.7 6.5-4.7s5.7 1.7 6.5 4.7" />
      </g>
    </svg>
  );
}

function OperatorScene() {
  return (
    <svg className="ae-art-svg" viewBox="0 0 360 196" fill="none" aria-hidden="true">
      <StageOrbits angle={-11} />
      <path className="ae-art-link" strokeDasharray="1.5 4.5" d="M64 128Q72 124 78 122M266 56Q272 52 278 50" />
      <ArtSpark cx={46} cy={50} size={10} />
      <ArtSpark cx={316} cy={150} size={9} />
      <ellipse className="ae-art-shadow" cx="176" cy="175" rx="98" ry="7" />

      {/* Main daily operation workflow card */}
      <g className="ae-art-main">
        <g transform="rotate(-1.2 174 96)">
          <rect className="sa-art-card" x="72" y="26" width="204" height="138" rx="14" />

          {/* Header */}
          <rect className="sa-art-orange-tint" x="86" y="38" width="24" height="24" rx="7" />
          <path className="sa-art-icon-accent" d="M93.5 50.5 96.8 53.8 103 46.8" />
          <text className="sa-art-label" x="118" y="48" fontSize="6.3">
            OPERACIÓN DIARIA
          </text>
          <text className="sa-art-text" x="118" y="59" fontSize="9.5" fontWeight="700">
            Flujo en curso
          </text>
          <line className="sa-art-rule" x1="86" y1="70" x2="262" y2="70" />

          {/* Stage pipeline pills */}
          <rect className="ae-art-pill-cyan" x="86" y="79" width="54" height="24" rx="8" />
          <text className="sa-art-text" x="113" y="93.5" fontSize="7" fontWeight="600" textAnchor="middle">
            Confirmar
          </text>
          <path className="sa-art-wire" d="M142 91h4" />

          <rect className="sa-art-orange" x="148" y="79" width="54" height="24" rx="8" />
          <text className="sa-art-on-accent" x="175" y="93.5" fontSize="7" fontWeight="600" textAnchor="middle">
            Preparar
          </text>
          <path className="sa-art-wire" d="M204 91h4" />

          <rect className="sa-art-soft" x="210" y="79" width="52" height="24" rx="8" />
          <text className="sa-art-text" x="236" y="93.5" fontSize="7" textAnchor="middle">
            Despacho
          </text>

          {/* Active order ticket */}
          <rect className="sa-art-soft" x="86" y="114" width="176" height="38" rx="9" />
          <text className="sa-art-text" x="98" y="129.5" fontSize="8.2" fontWeight="700">
            Pedido #1042
          </text>
          <rect className="sa-art-orange-tint" x="194" y="120" width="58" height="14" rx="7" />
          <text className="ae-art-accent-text" x="223" y="129" fontSize="6.1" fontWeight="600" textAnchor="middle">
            En curso
          </text>
          <rect className="ae-art-track" x="98" y="139" width="154" height="5" rx="2.5" />
          <rect className="sa-art-orange" x="98" y="139" width="102" height="5" rx="2.5" />
        </g>
      </g>

      {/* Top-right live status satellite */}
      <g className="ae-art-float">
        <rect className="sa-art-card" x="248" y="24" width="82" height="40" rx="11" />
        <rect className="ae-art-icon-tile" x="257" y="33" width="22" height="22" rx="6.5" />
        <path
          className="sa-art-icon"
          d="M263.5 41.5h9a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H267l-3.5 2.5v-2.5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z"
        />
        <text className="sa-art-label" x="285" y="42" fontSize="5.8">
          EN VIVO
        </text>
        <text className="sa-art-text" x="285" y="52.5" fontSize="7.8" fontWeight="600">
          Al día
        </text>
        <ArtCheckBadge cx={326} cy={27} r={8.5} />
      </g>

      {/* Bottom-left SLA clock token */}
      <g className="ae-art-float-alt">
        <rect className="sa-art-card" x="30" y="114" width="34" height="34" rx="10" />
        <circle className="sa-art-icon" cx="47" cy="131" r="7" />
        <path className="sa-art-icon" d="M47 127.5v3.8l2.6 1.5" />
      </g>
    </svg>
  );
}

export function AccessEntryScene({ role }: { role: AccessRole }) {
  return (
    <div className="ae-art-stage" data-role={role} aria-hidden="true">
      {role === "owner" ? <OwnerScene /> : role === "admin" ? <AdminScene /> : <OperatorScene />}
    </div>
  );
}

