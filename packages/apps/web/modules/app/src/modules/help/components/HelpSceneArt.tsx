import { ArtCheckBadge, ArtMark, ArtSpark } from "@/brand/SceneArt";
import type { HelpCategorySlug, HelpGuideTrack } from "../data/helpContent";

/**
 * Authentic NECTO geometric brand backdrop for Help Center pages (/ayuda & /ayuda/preguntas).
 * Uses the official NECTO brand shapes (ring, capsule, wave, arc, quarter, dots, plus, disc)
 * in serene, clearly visible palette tones around the viewport margins.
 */
export function HelpBackdrop() {
  return (
    <div className="help-bg-figures" aria-hidden="true">
      {/* Top-left indigo ring */}
      <svg className="help-geo help-geo-ring" viewBox="0 0 160 160" fill="none">
        <circle cx="80" cy="80" r="56" stroke="currentColor" strokeWidth="18" />
      </svg>

      {/* Top-right tilted cyan capsule */}
      <svg className="help-geo help-geo-capsule" viewBox="0 0 220 110" fill="none">
        <rect
          x="16"
          y="22"
          width="188"
          height="66"
          rx="33"
          fill="currentColor"
          transform="rotate(-14 110 55)"
        />
      </svg>

      {/* Mid-left coral-orange arc */}
      <svg className="help-geo help-geo-arc" viewBox="0 0 140 140" fill="none">
        <path
          d="M26 108 A58 58 0 0 1 114 34"
          stroke="currentColor"
          strokeWidth="18"
          strokeLinecap="round"
        />
      </svg>

      {/* Mid-right cyan sinusoidal wave */}
      <svg className="help-geo help-geo-wave" viewBox="0 0 180 48" fill="none">
        <path
          d="M10 24 C24 6 40 6 54 24 S84 42 98 24 S128 6 142 24 S162 40 172 24"
          stroke="currentColor"
          strokeWidth="10"
          strokeLinecap="round"
        />
      </svg>

      {/* Lower-left cyan quarter-circle */}
      <svg className="help-geo help-geo-quarter" viewBox="0 0 140 140" fill="none">
        <path d="M18 122 V26 A96 96 0 0 1 114 122 Z" fill="currentColor" />
      </svg>

      {/* Lower-right indigo triple diagonal dots */}
      <svg className="help-geo help-geo-dots" viewBox="0 0 120 70" fill="none">
        <circle cx="24" cy="46" r="10" fill="currentColor" />
        <circle cx="60" cy="35" r="10" fill="currentColor" />
        <circle cx="96" cy="24" r="10" fill="currentColor" />
      </svg>

      {/* Subtle coral-orange plus accent */}
      <svg className="help-geo help-geo-plus" viewBox="0 0 72 72" fill="none">
        <path
          d="M36 12 V60 M12 36 H60"
          stroke="currentColor"
          strokeWidth="12"
          strokeLinecap="round"
        />
      </svg>

      {/* Subtle warm cream disc */}
      <svg className="help-geo help-geo-disc" viewBox="0 0 180 180" fill="none">
        <circle cx="90" cy="90" r="82" fill="currentColor" />
      </svg>
    </div>
  );
}

/**
 * Distinct 2x2 modular knowledge-grid map for /ayuda/preguntas header.
 */
export function HelpKnowledgeArt() {
  return (
    <div className="config-art-stage help-art-stage help-art-stage-compact" aria-hidden="true">
      <svg className="help-hero-svg" viewBox="0 0 460 320" fill="none">
        <ellipse className="sa-art-orbit" cx="230" cy="162" rx="184" ry="118" />
        <ArtSpark cx={392} cy={62} size={12} />
        <ArtSpark cx={64} cy={238} size={11} />
        <ellipse className="sa-art-shadow" cx="230" cy="274" rx="132" ry="9" />

        {/* 2x2 Category Map Tiles */}
        <g>
          <rect className="sa-art-card" x="94" y="66" width="126" height="86" rx="16" />
          <rect className="sa-art-orange-tint" x="110" y="82" width="24" height="24" rx="8" />
          <ArtMark x={113} y={85} size={18} />
          <text className="sa-art-text" x="142" y="98" fontSize="9.5">
            Negocios
          </text>
          <rect className="sa-art-soft" x="110" y="116" width="90" height="6" rx="3" />
          <rect className="sa-art-soft" x="110" y="128" width="62" height="5" rx="2.5" />
        </g>

        <g>
          <rect className="sa-art-card" x="238" y="66" width="126" height="86" rx="16" />
          <circle className="sa-art-cyan-halo" cx="262" cy="94" r="12" />
          <circle className="sa-art-cyan" cx="262" cy="94" r="7" />
          <text className="sa-art-text" x="282" y="98" fontSize="9.5">
            Accesos OTP
          </text>
          <rect className="sa-art-soft" x="254" y="116" width="90" height="6" rx="3" />
          <rect className="sa-art-soft" x="254" y="128" width="68" height="5" rx="2.5" />
        </g>

        <g>
          <rect className="sa-art-card" x="94" y="168" width="126" height="86" rx="16" />
          <circle className="sa-art-orange" cx="118" cy="196" r="7" />
          <text className="sa-art-text" x="134" y="200" fontSize="9.5">
            Pedidos
          </text>
          <rect className="sa-art-soft" x="110" y="218" width="88" height="6" rx="3" />
          <rect className="sa-art-soft" x="110" y="230" width="58" height="5" rx="2.5" />
        </g>

        <g>
          <rect className="sa-art-card" x="238" y="168" width="126" height="86" rx="16" />
          <ArtCheckBadge cx={262} cy={196} r={9} />
          <text className="sa-art-text" x="280" y="200" fontSize="9.5">
            Turnos y Legal
          </text>
          <rect className="sa-art-soft" x="254" y="218" width="92" height="6" rx="3" />
          <rect className="sa-art-soft" x="254" y="230" width="64" height="5" rx="2.5" />
        </g>

        {/* Connecting center node */}
        <circle className="sa-art-card" cx="229" cy="160" r="18" />
        <circle className="sa-art-icon" cx="227" cy="158" r="5.5" />
        <path className="sa-art-icon-accent" d="m231.5 162.5 3.5 3.5" />
      </svg>
    </div>
  );
}

/** 1. Horizontal 3-step business creation flow diagram (Primeros pasos / Negocios). */
function WorkspaceSetupArt() {
  const steps = [
    { x: 52, num: "1", title: "Identidad", sub: "NIT · Moneda", fill: "sa-art-cyan", text: "sa-art-ink" },
    { x: 182, num: "2", title: "Módulos", sub: "Pedidos · Turnos", fill: "sa-art-cyan", text: "sa-art-ink" },
    { x: 312, num: "3", title: "Jefe OTP", sub: "Sin contraseña", fill: "sa-art-orange", text: "sa-art-on-accent" },
  ];

  return (
    <svg className="help-hero-svg" viewBox="0 0 460 300" fill="none">
      <path className="sa-art-orbit" d="M40 156H420" />
      <ArtSpark cx={394} cy={56} size={11} />
      <ArtSpark cx={64} cy={236} size={10} />
      <ellipse className="sa-art-shadow" cx="230" cy="252" rx="158" ry="9" />

      {/* Connecting dashed arrows between the 3 nodes */}
      <path className="sa-art-link" strokeDasharray="3 4" d="M150 156h30M280 156h30" />

      {steps.map((step) => (
        <g key={step.num}>
          <rect className="sa-art-card" x={step.x} y="96" width="98" height="120" rx="16" />
          <circle className={step.fill} cx={step.x + 49} cy="128" r="14" />
          <text className={step.text} x={step.x + 49} y="132.5" fontSize="11" fontWeight="700" textAnchor="middle">
            {step.num}
          </text>
          <text className="sa-art-text" x={step.x + 49} y="166" fontSize="10.5" textAnchor="middle">
            {step.title}
          </text>
          <text className="sa-art-label" x={step.x + 49} y="184" fontSize="6.5" textAnchor="middle">
            {step.sub}
          </text>
          <rect className="sa-art-soft" x={step.x + 18} y="196" width="62" height="6" rx="3" />
        </g>
      ))}

      {/* Top badge */}
      <rect className="sa-art-card" x="152" y="34" width="156" height="40" rx="14" />
      <ArtMark x={166} y={44} size={20} />
      <text className="sa-art-text" x="196" y="58" fontSize="9.5">
        Workspace Necto
      </text>
      <ArtCheckBadge cx={290} cy={54} r={8} />
    </svg>
  );
}

/** 2. Horizontal 3-column Kanban pipeline diagram (Módulo de Pedidos). */
function OrdersGuideArt() {
  const columns = [
    { x: 64, label: "RECIBIDO", dot: "sa-art-cyan" },
    { x: 180, label: "PREPARANDO", dot: "sa-art-orange" },
    { x: 296, label: "DESPACHADO", dot: "sa-art-cyan" },
  ];

  return (
    <svg className="help-hero-svg" viewBox="0 0 460 300" fill="none">
      <ArtSpark cx={396} cy={52} size={11} />
      <ArtSpark cx={62} cy={244} size={10} />
      <ellipse className="sa-art-shadow" cx="230" cy="256" rx="164" ry="9" />

      {/* Outer board shell */}
      <rect className="sa-art-card" x="48" y="48" width="364" height="194" rx="18" />
      <rect className="sa-art-orange-tint" x="64" y="64" width="24" height="24" rx="8" />
      <ArtMark x={67} y={67} size={18} />
      <text className="sa-art-text" x="96" y="80" fontSize="10.5">
        Tablero de Pedidos
      </text>

      {/* SLA pill top-right */}
      <rect className="sa-art-orange-tint" x="310" y="66" width="86" height="22" rx="11" />
      <text className="sa-art-text" x="353" y="80" fontSize="7.5" textAnchor="middle">
        SLA · 25 min
      </text>

      {/* 3 Kanban columns */}
      {columns.map((col) => (
        <g key={col.label}>
          <rect className="sa-art-soft" x={col.x} y="102" width="102" height="124" rx="12" />
          <circle className={col.dot} cx={col.x + 14} cy="118" r="4" />
          <text className="sa-art-label" x={col.x + 24} y="120.5" fontSize="6">
            {col.label}
          </text>
          <rect className="sa-art-card" x={col.x + 10} y="132" width="82" height="36" rx="8" />
          <rect className="sa-art-soft" x={col.x + 18} y="142" width="52" height="5" rx="2.5" />
          <rect className="sa-art-soft" x={col.x + 18} y="152" width="34" height="4" rx="2" />
          <rect className="sa-art-card" x={col.x + 10} y="176" width="82" height="36" rx="8" />
          <rect className="sa-art-soft" x={col.x + 18} y="186" width="46" height="5" rx="2.5" />
          <rect className="sa-art-soft" x={col.x + 18} y="196" width="60" height="4" rx="2" />
        </g>
      ))}
    </svg>
  );
}

/** 3. Widescreen waiting-room display monitor diagram (Módulo de Turnos). */
function TurnosGuideArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 300" fill="none">
      <ArtSpark cx={394} cy={52} size={11} />
      <ArtSpark cx={64} cy={238} size={10} />
      <ellipse className="sa-art-shadow" cx="230" cy="258" rx="154" ry="9" />

      {/* Widescreen display panel */}
      <rect className="sa-art-card" x="56" y="48" width="348" height="186" rx="18" />
      <path className="sa-art-wire" d="M230 234v18M188 252h84" />

      {/* Left live ticket spotlight */}
      <rect className="sa-art-orange-tint" x="74" y="68" width="186" height="146" rx="14" />
      <text className="sa-art-label" x="167" y="92" fontSize="7" textAnchor="middle">
        TURNO EN ATENCIÓN
      </text>
      <text className="sa-art-text" x="167" y="142" fontSize="34" fontWeight="700" textAnchor="middle">
        A-14
      </text>
      <rect className="sa-art-orange" x="117" y="162" width="100" height="28" rx="10" />
      <text className="sa-art-on-accent" x="167" y="179" fontSize="9.5" fontWeight="700" textAnchor="middle">
        Módulo 02
      </text>

      {/* Right upcoming queue list */}
      <text className="sa-art-label" x="278" y="82" fontSize="6.5">
        SIGUIENTES EN FILA
      </text>
      {[
        { y: 94, code: "A-15", tag: "Caja" },
        { y: 134, code: "P-03", tag: "Preferencial" },
        { y: 174, code: "A-16", tag: "Asesoría" },
      ].map((row) => (
        <g key={row.code}>
          <rect className="sa-art-soft" x="276" y={row.y} width="110" height="32" rx="9" />
          <text className="sa-art-text" x="290" y={row.y + 20} fontSize="10.5">
            {row.code}
          </text>
          <text className="sa-art-label" x="374" y={row.y + 19} fontSize="6.5" textAnchor="end">
            {row.tag}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** 4. Horizontal passwordless OTP + 10-min temporary code diagram. */
function OtpAccessArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 300" fill="none">
      <ArtSpark cx={392} cy={56} size={11} />
      <ellipse className="sa-art-shadow" cx="230" cy="248" rx="148" ry="9" />

      <rect className="sa-art-card" x="70" y="64" width="320" height="168" rx="18" />
      <rect className="sa-art-orange-tint" x="92" y="84" width="34" height="34" rx="10" />
      <rect className="sa-art-icon" x="101" y="100" width="16" height="11" rx="2.5" />
      <path className="sa-art-icon" d="M105 100v-3.5a4 4 0 1 1 8 0V100" />
      <text className="sa-art-label" x="138" y="96" fontSize="6.5">
        ACCESO SIN CONTRASEÑA
      </text>
      <text className="sa-art-text" x="138" y="111" fontSize="12">
        Código temporal OTP
      </text>

      {/* 6 OTP digit boxes */}
      {["4", "8", "2", "9", "1", "6"].map((digit, idx) => (
        <g key={idx}>
          <rect className="sa-art-soft" x={92 + idx * 46} y="136" width="38" height="44" rx="10" />
          <text
            className="sa-art-text"
            x={92 + idx * 46 + 19}
            y="164"
            fontSize="16"
            fontWeight="700"
            textAnchor="middle"
          >
            {digit}
          </text>
        </g>
      ))}

      <rect className="sa-art-cyan" x="92" y="194" width="150" height="22" rx="11" />
      <text className="sa-art-ink" x="167" y="208" fontSize="8" fontWeight="700" textAnchor="middle">
        Vigencia: 10 minutos
      </text>
      <ArtCheckBadge cx={354} cy={100} r={10} />
    </svg>
  );
}

/** 5. Horizontal verified identity credential diagram (Gestión de cuenta). */
function AccountProfileArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 300" fill="none">
      <ArtSpark cx={392} cy={56} size={11} />
      <ellipse className="sa-art-shadow" cx="230" cy="248" rx="146" ry="9" />

      <rect className="sa-art-card" x="76" y="66" width="308" height="164" rx="18" />
      <circle className="sa-art-orange-tint" cx="136" cy="148" r="34" />
      <circle className="sa-art-icon" cx="136" cy="138" r="10" />
      <path className="sa-art-icon" d="M118 164c3-8 9-12 18-12s15 4 18 12" />

      <text className="sa-art-label" x="190" y="106" fontSize="6.5">
        IDENTIDAD VERIFICADA
      </text>
      <text className="sa-art-text" x="190" y="124" fontSize="13">
        Cuenta Necto
      </text>
      <rect className="sa-art-soft" x="190" y="138" width="166" height="22" rx="7" />
      <text className="sa-art-label" x="202" y="152" fontSize="7">
        DOCUMENTO: CC · CE · PA · NIT
      </text>
      <rect className="sa-art-soft" x="190" y="170" width="120" height="22" rx="7" />
      <text className="sa-art-text" x="202" y="184" fontSize="8">
        Sesión protegida
      </text>
      <ArtCheckBadge cx={356} cy={100} r={10} />
    </svg>
  );
}

/** 6. Horizontal shield + document + cookie control diagram (Legal y privacidad). */
function LegalPrivacyArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 300" fill="none">
      <ArtSpark cx={392} cy={56} size={11} />
      <ellipse className="sa-art-shadow" cx="230" cy="248" rx="148" ry="9" />

      <rect className="sa-art-card" x="70" y="64" width="320" height="168" rx="18" />

      {/* Left shield badge */}
      <rect className="sa-art-soft" x="92" y="86" width="96" height="124" rx="14" />
      <path
        className="sa-art-icon"
        d="M140 112 118 122v16c0 14 9.5 24 22 28 12.5-4 22-14 22-28v-16l-22-10Z"
      />
      <path className="sa-art-icon-accent" d="m132 140 6 6 12-12" />
      <text className="sa-art-label" x="140" y="192" fontSize="6.5" textAnchor="middle">
        LEY 1581
      </text>

      {/* Right policies + switch summary */}
      <text className="sa-art-text" x="208" y="106" fontSize="12">
        Centro legal Necto
      </text>
      <rect className="sa-art-soft" x="208" y="120" width="160" height="26" rx="8" />
      <text className="sa-art-label" x="220" y="136" fontSize="7">
        TÉRMINOS · PRIVACIDAD · PDF A4
      </text>

      <rect className="sa-art-soft" x="208" y="156" width="160" height="44" rx="10" />
      <text className="sa-art-text" x="220" y="182" fontSize="9.5">
        Cookies transparentes
      </text>
      <rect className="sa-art-ink" x="326" y="169" width="32" height="18" rx="9" />
      <circle className="sa-art-on-accent" cx="349" cy="178" r="6" />
    </svg>
  );
}

/** Explanatory workflow diagram matched to each interactive guide track on /ayuda. */
export function HelpGuideArt({ guideId }: { guideId: HelpGuideTrack["id"] }) {
  return (
    <div className="config-art-stage help-guide-art-stage" aria-hidden="true">
      {guideId === "primeros-pasos" ? (
        <WorkspaceSetupArt />
      ) : guideId === "pedidos" ? (
        <OrdersGuideArt />
      ) : (
        <TurnosGuideArt />
      )}
    </div>
  );
}

/** Explanatory domain diagram matched to each FAQ category on /ayuda/preguntas/:categorySlug. */
export function HelpCategoryArt({ slug }: { slug: HelpCategorySlug }) {
  return (
    <div className="config-art-stage help-category-art-stage" aria-hidden="true">
      {slug === "gestion-de-cuenta" ? (
        <AccountProfileArt />
      ) : slug === "negocios-y-espacios" ? (
        <WorkspaceSetupArt />
      ) : slug === "accesos-y-equipo" ? (
        <OtpAccessArt />
      ) : slug === "modulo-pedidos" ? (
        <OrdersGuideArt />
      ) : slug === "modulo-turnos" ? (
        <TurnosGuideArt />
      ) : (
        <LegalPrivacyArt />
      )}
    </div>
  );
}
