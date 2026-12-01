import { ArtCheckBadge, ArtMark, ArtOrbits, ArtSpark } from "@/brand/SceneArt";
import type { HelpCategorySlug, HelpGuideTrack } from "../data/helpContent";

/**
 * Whisper-quiet ambient geometric background for Help Center pages (/ayuda & /ayuda/preguntas).
 * Keeps the exact calm NECTO cream/cyan/indigo tonality of the Legal Center, but with distinct
 * geometric figures (orbital arcs, compass diamond, minimal chat outline, and 4-point sparkles).
 */
export function HelpBackdrop() {
  return (
    <div className="help-bg-figures" aria-hidden="true">
      {/* Left margin figure: soft orbital ring + minimal rounded chat silhouette + sparkle */}
      <svg className="help-bg-fig help-bg-fig-left" viewBox="0 0 260 260" fill="none">
        <circle cx="130" cy="130" r="102" stroke="currentColor" strokeWidth="1.25" strokeDasharray="5 9" />
        <rect x="66" y="74" width="118" height="86" rx="28" stroke="currentColor" strokeWidth="1.4" />
        <path d="M92 160 76 184l34-18" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M98 110h54M98 128h36" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M206 54l3 7.5 7.5 3-7.5 3-3 7.5-3-7.5-7.5-3 7.5-3Z" fill="currentColor" />
      </svg>

      {/* Right margin figure: concentric tilted ellipses + geometric diamond node + sparkle */}
      <svg className="help-bg-fig help-bg-fig-right" viewBox="0 0 260 260" fill="none">
        <ellipse
          cx="130"
          cy="130"
          rx="112"
          ry="64"
          transform="rotate(-28 130 130)"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeDasharray="4 8"
        />
        <ellipse
          cx="130"
          cy="130"
          rx="84"
          ry="48"
          transform="rotate(24 130 130)"
          stroke="currentColor"
          strokeWidth="1.15"
        />
        <rect
          x="102"
          y="102"
          width="56"
          height="56"
          rx="16"
          transform="rotate(45 130 130)"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <circle cx="130" cy="130" r="10" stroke="currentColor" strokeWidth="1.4" />
        <path d="M52 194l2.5 6.5 6.5 2.5-6.5 2.5-2.5 6.5-2.5-6.5-6.5-2.5 6.5-2.5Z" fill="currentColor" />
      </svg>
    </div>
  );
}

/*
 * Explanatory flat editorial geometry vector scenes for the Necto Help Center.
 * Shared project visual grammar (viewBox="0 0 460 350"):
 * - Background: ArtOrbits + ArtSpark + dotted sa-art-link connectors + flat base shadow.
 * - Foreground: pure white (#FFFFFF) stylized UI cards (1.3px #dfe4ef border),
 *   1.5px monoline #190088 icons, #FF3F1A action accent, #97D6DF cyan check badges,
 *   and ArtMark where it adds brand context. No heavy gradients, no human figures.
 */

/** Knowledge base overview scene for /ayuda/preguntas directory header. */
export function HelpKnowledgeArt() {
  return (
    <div className="config-art-stage help-art-stage help-art-stage-compact" aria-hidden="true">
      <svg className="help-hero-svg" viewBox="0 0 460 350" fill="none">
        <ArtOrbits cx={230} cy={174} />
        <path
          className="sa-art-link"
          strokeDasharray="1 4"
          d="M112 148Q132 150 148 154M346 144Q328 148 312 154M336 232Q320 228 308 220"
        />
        <ArtSpark cx={386} cy={84} size={12} />
        <ArtSpark cx={76} cy={246} size={11} />
        <ellipse className="sa-art-shadow" cx="230" cy="292" rx="114" ry="10" />

        {/* Central categorized index card */}
        <g transform="rotate(-2.5 230 170)">
          <rect className="sa-art-card" x="148" y="68" width="164" height="196" rx="16" />
          <rect className="sa-art-orange-tint" x="162" y="84" width="26" height="26" rx="8" />
          <ArtMark x={166} y={88} size={18} />
          <text className="sa-art-label" x="196" y="94" fontSize="5.8">
            BASE DE CONOCIMIENTO
          </text>
          <text className="sa-art-text" x="196" y="106" fontSize="10.5">
            Temas Necto
          </text>

          {/* 3 mini category rows */}
          {[
            { y: 124, w1: 72, w2: 46, accent: false },
            { y: 162, w1: 86, w2: 58, accent: true },
            { y: 200, w1: 68, w2: 52, accent: false },
          ].map((row) => (
            <g key={row.y}>
              <rect
                className={row.accent ? "sa-art-orange-tint" : "sa-art-soft"}
                x="162"
                y={row.y}
                width="136"
                height="28"
                rx="9"
              />
              <circle
                className={row.accent ? "sa-art-orange" : "sa-art-cyan"}
                cx="176"
                cy={row.y + 14}
                r="4.5"
              />
              <rect className="sa-art-card" x="188" y={row.y + 8} width={row.w1} height="5" rx="2.5" />
              <rect className="sa-art-card" x="188" y={row.y + 16} width={row.w2} height="4" rx="2" />
            </g>
          ))}
        </g>

        {/* Left satellite: search lens token */}
        <g transform="rotate(-7 88 150)">
          <rect className="sa-art-card" x="62" y="124" width="52" height="52" rx="15" />
          <circle className="sa-art-icon" cx="86" cy="148" r="8.5" />
          <path className="sa-art-icon-accent" d="m92.5 154.5 5 5" />
        </g>

        {/* Upper-right satellite: verified answer badge */}
        <g transform="rotate(5 362 134)">
          <rect className="sa-art-card" x="320" y="112" width="96" height="44" rx="14" />
          <ArtCheckBadge cx={340} cy={134} r={9} />
          <text className="sa-art-label" x="356" y="130" fontSize="5.5">
            ARTÍCULOS
          </text>
          <text className="sa-art-text" x="356" y="142" fontSize="8.5">
            Por tema
          </text>
        </g>

        {/* Lower-right satellite: open guide token */}
        <g transform="rotate(-5 358 232)">
          <rect className="sa-art-card" x="332" y="206" width="52" height="52" rx="15" />
          <path
            className="sa-art-icon"
            d="M348 223h7c2 0 3.5 1.2 3.5 3v14c0-1.2-1.4-2-3.5-2h-7v-15Zm21 0h-7c-2 0-3.5 1.2-3.5 3v14c0-1.2 1.4-2 3.5-2h7v-15Z"
          />
        </g>
      </svg>
    </div>
  );
}

/** 1. Primeros pasos / Negocios y espacios: 3-step business creation + OTP invite. */
function WorkspaceSetupArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 350" fill="none">
      <ArtOrbits cx={230} cy={174} />
      <path
        className="sa-art-link"
        strokeDasharray="1 4"
        d="M112 152Q132 152 148 158M344 136Q326 144 310 152M336 232Q320 226 308 218"
      />
      <ArtSpark cx={386} cy={84} size={12} />
      <ArtSpark cx={76} cy={246} size={11} />
      <ellipse className="sa-art-shadow" cx="230" cy="292" rx="114" ry="10" />

      {/* Central 3-step setup card */}
      <g transform="rotate(-3 230 168)">
        <rect className="sa-art-card" x="148" y="64" width="164" height="202" rx="16" />
        <rect className="sa-art-orange-tint" x="162" y="80" width="28" height="28" rx="9" />
        <ArtMark x={166} y={84} size={20} />
        <text className="sa-art-label" x="198" y="91" fontSize="6">
          ASISTENTE
        </text>
        <text className="sa-art-text" x="198" y="104" fontSize="11">
          Nuevo negocio
        </text>

        {/* Step rows */}
        {[
          { y: 124, num: "1", label: "Identidad", done: true },
          { y: 162, num: "2", label: "Módulos", done: true },
          { y: 200, num: "3", label: "Jefe OTP", done: false },
        ].map((step) => (
          <g key={step.num}>
            <rect className="sa-art-soft" x="162" y={step.y} width="136" height="28" rx="9" />
            <circle
              className={step.done ? "sa-art-cyan" : "sa-art-orange"}
              cx="178"
              cy={step.y + 14}
              r="8"
            />
            <text
              className={step.done ? "sa-art-ink" : "sa-art-on-accent"}
              x="178"
              y={step.y + 17}
              fontSize="8.5"
              fontWeight="700"
              textAnchor="middle"
            >
              {step.num}
            </text>
            <text className="sa-art-text" x="194" y={step.y + 17.5} fontSize="9.5">
              {step.label}
            </text>
          </g>
        ))}

        {/* Bottom status line */}
        <rect className="sa-art-orange" x="162" y="238" width="136" height="16" rx="8" />
        <text className="sa-art-on-accent" x="230" y="249" fontSize="7.5" fontWeight="700" textAnchor="middle">
          Negocio activo en workspace
        </text>
      </g>

      {/* Left satellite: Store / business icon */}
      <g transform="rotate(-7 88 152)">
        <rect className="sa-art-card" x="62" y="126" width="52" height="52" rx="15" />
        <path
          className="sa-art-icon"
          d="M76 164h24M79 164v-15l9-5 9 5v15M85 154h1.5m4.5 0h1.5m-7.5 4.5h1.5m4.5 0h1.5"
        />
      </g>

      {/* Upper-right satellite: Active workspace toast */}
      <g transform="rotate(5 360 128)">
        <rect className="sa-art-card" x="318" y="106" width="96" height="44" rx="14" />
        <ArtCheckBadge cx={338} cy={128} r={9} />
        <text className="sa-art-label" x="354" y="124" fontSize="5.5">
          WORKSPACE
        </text>
        <text className="sa-art-text" x="354" y="136" fontSize="8.5">
          Configurado
        </text>
      </g>

      {/* Lower-right satellite: CSV / export token */}
      <g transform="rotate(-5 358 232)">
        <rect className="sa-art-card" x="332" y="206" width="52" height="52" rx="15" />
        <path className="sa-art-icon" d="M358 221v14m0 0-5-5m5 5 5-5M348 242h20" />
      </g>
    </svg>
  );
}

/** 2. Módulo de Pedidos: Catalog, delivery flow, SLA & dispatch. */
function OrdersGuideArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 350" fill="none">
      <ArtOrbits cx={230} cy={174} />
      <path
        className="sa-art-link"
        strokeDasharray="1 4"
        d="M114 148Q134 150 150 156M118 234Q138 228 154 218M344 138Q326 144 310 152"
      />
      <ArtSpark cx={386} cy={80} size={12} />
      <ArtSpark cx={76} cy={104} size={11} />
      <ellipse className="sa-art-shadow" cx="230" cy="292" rx="114" ry="10" />

      {/* Central Pedidos pipeline card */}
      <g transform="rotate(-2.5 230 168)">
        <rect className="sa-art-card" x="148" y="64" width="164" height="202" rx="16" />
        <rect className="sa-art-orange-tint" x="162" y="80" width="28" height="28" rx="9" />
        <ArtMark x={166} y={84} size={20} />
        <text className="sa-art-label" x="198" y="91" fontSize="6">
          OPERACIÓN
        </text>
        <text className="sa-art-text" x="198" y="104" fontSize="11">
          Flujo de Pedidos
        </text>

        {/* Stage progress strip */}
        <rect className="sa-art-soft" x="162" y="120" width="136" height="34" rx="10" />
        <circle className="sa-art-cyan" cx="182" cy="137" r="5" />
        <line className="sa-art-wire" x1="190" y1="137" x2="222" y2="137" />
        <circle className="sa-art-orange" cx="230" cy="137" r="5" />
        <line className="sa-art-wire" x1="238" y1="137" x2="270" y2="137" />
        <circle className="sa-art-cyan" cx="278" cy="137" r="5" />

        {/* Config rows */}
        <rect className="sa-art-soft" x="162" y="164" width="64" height="44" rx="10" />
        <text className="sa-art-label" x="172" y="180" fontSize="5.5">
          CATÁLOGO
        </text>
        <rect className="sa-art-card" x="172" y="187" width="42" height="5" rx="2.5" />
        <rect className="sa-art-card" x="172" y="196" width="30" height="4" rx="2" />

        <rect className="sa-art-soft" x="234" y="164" width="64" height="44" rx="10" />
        <text className="sa-art-label" x="244" y="180" fontSize="5.5">
          SLA / ENVÍO
        </text>
        <rect className="sa-art-orange-tint" x="244" y="187" width="38" height="12" rx="6" />
        <text className="sa-art-text" x="263" y="195.5" fontSize="7" textAnchor="middle">
          25 min
        </text>

        {/* Bottom CTA pill */}
        <rect className="sa-art-orange" x="162" y="220" width="136" height="30" rx="10" />
        <text className="sa-art-on-accent" x="230" y="238" fontSize="8.5" fontWeight="700" textAnchor="middle">
          Modalidades y pagos
        </text>
      </g>

      {/* Upper-left satellite: Package token */}
      <g transform="rotate(-7 88 148)">
        <rect className="sa-art-card" x="62" y="122" width="52" height="52" rx="15" />
        <path className="sa-art-icon" d="M77 143 88 137l11 6v12l-11 6-11-6v-12Zm0 0 11 6 11-6m-11 6v12" />
      </g>

      {/* Lower-left satellite: Payment card token */}
      <g transform="rotate(6 92 234)">
        <rect className="sa-art-card" x="66" y="208" width="52" height="52" rx="15" />
        <rect className="sa-art-icon" x="79" y="224" width="26" height="19" rx="3.5" />
        <line className="sa-art-icon-accent" x1="79" y1="230" x2="105" y2="230" />
      </g>

      {/* Upper-right satellite: Delivered check badge */}
      <g transform="rotate(5 360 132)">
        <rect className="sa-art-card" x="318" y="110" width="96" height="44" rx="14" />
        <ArtCheckBadge cx={338} cy={132} r={9} />
        <text className="sa-art-label" x="354" y="128" fontSize="5.5">
          PEDIDO
        </text>
        <text className="sa-art-text" x="354" y="140" fontSize="8.5">
          Despachado
        </text>
      </g>
    </svg>
  );
}

/** 3. Módulo de Turnos: Live queue ticket, priority rules & operators. */
function TurnosGuideArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 350" fill="none">
      <ArtOrbits cx={230} cy={174} />
      <path
        className="sa-art-link"
        strokeDasharray="1 4"
        d="M114 148Q134 150 150 156M344 136Q326 144 310 152M336 232Q320 226 308 218"
      />
      <ArtSpark cx={386} cy={82} size={12} />
      <ArtSpark cx={76} cy={246} size={11} />
      <ellipse className="sa-art-shadow" cx="230" cy="292" rx="114" ry="10" />

      {/* Central Queue Display Card */}
      <g transform="rotate(-3 230 168)">
        <rect className="sa-art-card" x="148" y="64" width="164" height="202" rx="16" />
        <rect className="sa-art-orange-tint" x="162" y="80" width="28" height="28" rx="9" />
        <ArtMark x={166} y={84} size={20} />
        <text className="sa-art-label" x="198" y="91" fontSize="6">
          ATENCIÓN EN SALA
        </text>
        <text className="sa-art-text" x="198" y="104" fontSize="11">
          Fila de Turnos
        </text>

        {/* Active ticket display */}
        <rect className="sa-art-orange-tint" x="162" y="120" width="136" height="62" rx="12" />
        <text className="sa-art-label" x="230" y="137" fontSize="6" textAnchor="middle">
          TURNO EN ATENCIÓN
        </text>
        <text className="sa-art-text" x="230" y="162" fontSize="22" fontWeight="700" textAnchor="middle">
          A-14
        </text>
        <text className="sa-art-label" x="230" y="175" fontSize="6" textAnchor="middle">
          MÓDULO 02
        </text>

        {/* Upcoming queue pills */}
        <rect className="sa-art-soft" x="162" y="192" width="64" height="26" rx="8" />
        <text className="sa-art-text" x="194" y="208" fontSize="9.5" textAnchor="middle">
          A-15
        </text>
        <rect className="sa-art-soft" x="234" y="192" width="64" height="26" rx="8" />
        <text className="sa-art-text" x="266" y="208" fontSize="9.5" textAnchor="middle">
          A-16
        </text>

        {/* Bottom operator status bar */}
        <rect className="sa-art-cyan" x="162" y="228" width="136" height="22" rx="9" />
        <text className="sa-art-ink" x="230" y="242" fontSize="8" fontWeight="700" textAnchor="middle">
          Reglas y prioridades activas
        </text>
      </g>

      {/* Left satellite: Clock / schedule token */}
      <g transform="rotate(-7 88 148)">
        <rect className="sa-art-card" x="62" y="122" width="52" height="52" rx="15" />
        <circle className="sa-art-icon" cx="88" cy="148" r="10.5" />
        <path className="sa-art-icon-accent" d="M88 142v6l4 2.5" />
      </g>

      {/* Upper-right satellite: Called check badge */}
      <g transform="rotate(5 360 130)">
        <rect className="sa-art-card" x="318" y="108" width="96" height="44" rx="14" />
        <ArtCheckBadge cx={338} cy={130} r={9} />
        <text className="sa-art-label" x="354" y="126" fontSize="5.5">
          OPERADOR
        </text>
        <text className="sa-art-text" x="354" y="138" fontSize="8.5">
          En atención
        </text>
      </g>

      {/* Lower-right satellite: Priority badge token */}
      <g transform="rotate(-5 358 232)">
        <rect className="sa-art-card" x="332" y="206" width="52" height="52" rx="15" />
        <path className="sa-art-icon" d="M350 226h16m-16 6h12m-12 6h8" />
      </g>
    </svg>
  );
}

/** 4. Accesos OTP y equipo: Passwordless 6-digit code & 10-min temporary code. */
function OtpAccessArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 350" fill="none">
      <ArtOrbits cx={230} cy={174} />
      <path
        className="sa-art-link"
        strokeDasharray="1 4"
        d="M114 148Q134 150 150 156M344 136Q326 144 310 152"
      />
      <ArtSpark cx={386} cy={82} size={12} />
      <ArtSpark cx={76} cy={246} size={11} />
      <ellipse className="sa-art-shadow" cx="230" cy="292" rx="114" ry="10" />

      <g transform="rotate(-2.5 230 168)">
        <rect className="sa-art-card" x="148" y="68" width="164" height="196" rx="16" />
        <rect className="sa-art-orange-tint" x="162" y="84" width="28" height="28" rx="9" />
        <ArtMark x={166} y={88} size={20} />
        <text className="sa-art-label" x="198" y="95" fontSize="6">
          ACCESO SEGURO
        </text>
        <text className="sa-art-text" x="198" y="108" fontSize="11">
          Código OTP
        </text>

        {/* 4 OTP digit boxes */}
        {[164, 198, 232, 266].map((x, idx) => (
          <g key={x}>
            <rect className="sa-art-soft" x={x} y="130" width="28" height="34" rx="8" />
            <text className="sa-art-text" x={x + 14} y="152" fontSize="14" fontWeight="700" textAnchor="middle">
              {idx === 0 ? "4" : idx === 1 ? "8" : idx === 2 ? "2" : "9"}
            </text>
          </g>
        ))}

        <rect className="sa-art-soft" x="164" y="178" width="130" height="24" rx="8" />
        <text className="sa-art-label" x="229" y="193" fontSize="6.5" textAnchor="middle">
          VIGENCIA TEMPORAL · 10 MIN
        </text>

        <rect className="sa-art-orange" x="164" y="216" width="130" height="28" rx="9" />
        <text className="sa-art-on-accent" x="229" y="233" fontSize="8.5" fontWeight="700" textAnchor="middle">
          Ingresar sin contraseña
        </text>
      </g>

      {/* Left satellite: Lock token */}
      <g transform="rotate(-7 88 148)">
        <rect className="sa-art-card" x="62" y="122" width="52" height="52" rx="15" />
        <rect className="sa-art-icon" x="78" y="147" width="20" height="14" rx="3" />
        <path className="sa-art-icon" d="M83 147v-4a5 5 0 1 1 10 0v4" />
        <circle className="sa-art-orange" cx="88" cy="154" r="2" />
      </g>

      {/* Upper-right satellite: Verified OTP badge */}
      <g transform="rotate(5 360 130)">
        <rect className="sa-art-card" x="318" y="108" width="96" height="44" rx="14" />
        <ArtCheckBadge cx={338} cy={130} r={9} />
        <text className="sa-art-label" x="354" y="126" fontSize="5.5">
          EQUIPO
        </text>
        <text className="sa-art-text" x="354" y="138" fontSize="8.5">
          Invitado
        </text>
      </g>
    </svg>
  );
}

/** 5. Gestión de cuenta: Verified profile & document identity. */
function AccountProfileArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 350" fill="none">
      <ArtOrbits cx={230} cy={174} />
      <path
        className="sa-art-link"
        strokeDasharray="1 4"
        d="M114 148Q134 150 150 156M344 136Q326 144 310 152"
      />
      <ArtSpark cx={386} cy={82} size={12} />
      <ArtSpark cx={76} cy={246} size={11} />
      <ellipse className="sa-art-shadow" cx="230" cy="292" rx="114" ry="10" />

      <g transform="rotate(-3 230 168)">
        <rect className="sa-art-card" x="148" y="68" width="164" height="196" rx="16" />
        <circle className="sa-art-orange-tint" cx="182" cy="102" r="18" />
        <circle className="sa-art-icon" cx="182" cy="98" r="5" />
        <path className="sa-art-icon" d="M172 112c1.4-4 4.5-6 10-6s8.6 2 10 6" />
        <text className="sa-art-label" x="210" y="96" fontSize="6">
          PERFIL PRINCIPAL
        </text>
        <text className="sa-art-text" x="210" y="109" fontSize="11">
          Tu cuenta
        </text>

        <rect className="sa-art-soft" x="164" y="136" width="132" height="24" rx="8" />
        <text className="sa-art-label" x="174" y="151" fontSize="6.5">
          CC · CE · PA · NIT
        </text>

        <rect className="sa-art-soft" x="164" y="170" width="132" height="24" rx="8" />
        <rect className="sa-art-card" x="174" y="179" width="76" height="6" rx="3" />

        <rect className="sa-art-cyan" x="164" y="212" width="132" height="26" rx="9" />
        <text className="sa-art-ink" x="230" y="228" fontSize="8.5" fontWeight="700" textAnchor="middle">
          Sesión protegida
        </text>
      </g>

      <g transform="rotate(-7 88 148)">
        <rect className="sa-art-card" x="62" y="122" width="52" height="52" rx="15" />
        <ArtMark x={76} y={136} size={24} />
      </g>

      <g transform="rotate(5 360 130)">
        <rect className="sa-art-card" x="318" y="108" width="96" height="44" rx="14" />
        <ArtCheckBadge cx={338} cy={130} r={9} />
        <text className="sa-art-label" x="354" y="126" fontSize="5.5">
          IDENTIDAD
        </text>
        <text className="sa-art-text" x="354" y="138" fontSize="8.5">
          Verificada
        </text>
      </g>
    </svg>
  );
}

/** 6. Legal y privacidad: Ley 1581 shield, terms document & cookie toggle. */
function LegalPrivacyArt() {
  return (
    <svg className="help-hero-svg" viewBox="0 0 460 350" fill="none">
      <ArtOrbits cx={230} cy={174} />
      <path
        className="sa-art-link"
        strokeDasharray="1 4"
        d="M114 148Q134 150 150 156M344 136Q326 144 310 152"
      />
      <ArtSpark cx={386} cy={82} size={12} />
      <ArtSpark cx={76} cy={246} size={11} />
      <ellipse className="sa-art-shadow" cx="230" cy="292" rx="114" ry="10" />

      <g transform="rotate(-2.5 230 168)">
        <rect className="sa-art-card" x="148" y="68" width="164" height="196" rx="16" />
        <rect className="sa-art-orange-tint" x="162" y="84" width="28" height="28" rx="9" />
        <ArtMark x={166} y={88} size={20} />
        <text className="sa-art-label" x="198" y="95" fontSize="6">
          TRANSPARENCIA
        </text>
        <text className="sa-art-text" x="198" y="108" fontSize="11">
          Centro legal
        </text>

        <rect className="sa-art-soft" x="164" y="128" width="132" height="58" rx="10" />
        <rect className="sa-art-card" x="176" y="140" width="84" height="6" rx="3" />
        <rect className="sa-art-card" x="176" y="152" width="104" height="5" rx="2.5" />
        <rect className="sa-art-card" x="176" y="163" width="72" height="5" rx="2.5" />

        {/* Cookie switch mockup */}
        <rect className="sa-art-soft" x="164" y="198" width="132" height="44" rx="10" />
        <text className="sa-art-text" x="176" y="224" fontSize="9">
          Ley 1581 · Cookies
        </text>
        <rect className="sa-art-ink" x="256" y="211" width="30" height="18" rx="9" />
        <circle className="sa-art-on-accent" cx="277" cy="220" r="6" />
      </g>

      {/* Left satellite: Shield token */}
      <g transform="rotate(-7 88 148)">
        <rect className="sa-art-card" x="62" y="122" width="52" height="52" rx="15" />
        <path className="sa-art-icon" d="M88 135 77 140v8c0 6.5 4.8 11.4 11 13 6.2-1.6 11-6.5 11-13v-8l-11-5Z" />
        <path className="sa-art-icon-accent" d="m84 148 3 3 5.5-5.5" />
      </g>

      {/* Upper-right satellite: Protected badge */}
      <g transform="rotate(5 360 130)">
        <rect className="sa-art-card" x="318" y="108" width="96" height="44" rx="14" />
        <ArtCheckBadge cx={338} cy={130} r={9} />
        <text className="sa-art-label" x="354" y="126" fontSize="5.5">
          DATOS
        </text>
        <text className="sa-art-text" x="354" y="138" fontSize="8.5">
          Protegidos
        </text>
      </g>
    </svg>
  );
}

/** Explanatory vector matched to each interactive guide track on /ayuda. */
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

/** Explanatory vector matched to each FAQ category on /ayuda/preguntas/:categorySlug. */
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
