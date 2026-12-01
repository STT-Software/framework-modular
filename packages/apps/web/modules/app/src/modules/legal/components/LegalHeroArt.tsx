import { ArtCheckBadge, ArtMark, ArtOrbits, ArtSpark } from "@/brand/SceneArt";
import type { LegalDocumentId } from "../paths";

interface LegalHeroArtProps {
  documentId: LegalDocumentId;
}

/**
 * NECTO Flat Editorial Geometry hero art for /terminos, /privacidad, and /cookies.
 * Strict SceneArt language on viewBox="0 0 460 350":
 * - Layered ArtOrbits + ArtSpark + flat ground shadow.
 * - Centerpiece pure-white card (#FFFFFF in light & dark) with subtle tilt and ArtMark.
 * - Flanking rounded-square satellites (rx="18") linked by dotted curves + cyan ArtCheckBadge.
 */
export function LegalHeroArt({ documentId }: LegalHeroArtProps) {
  return (
    <svg
      className="legal-art"
      viewBox="0 0 460 350"
      fill="none"
      aria-hidden="true"
    >
      {/* Layer 1: Shared orbital backdrop, sparkles, cyan orb & base shadow */}
      <ArtOrbits cx={230} cy={174} />
      <path className="sa-art-link" strokeDasharray="2 5" d="M112 138 Q138 158 162 162" />
      <path className="sa-art-link" strokeDasharray="2 5" d="M352 128 Q326 146 298 154" />
      <ArtSpark cx={86} cy={74} size={16} />
      <ArtSpark cx={386} cy={238} size={13} />
      <circle className="sa-art-cyan-halo" cx="102" cy="246" r="12" />
      <circle className="sa-art-cyan" cx="102" cy="246" r="5.5" />
      <ellipse className="sa-art-shadow" cx="230" cy="302" rx="126" ry="10" />

      {/* Layer 2: Document-specific centerpiece white card (#FFFFFF even in dark mode) */}
      {documentId === "terms" && (
        <>
          <g transform="rotate(-4 230 172)">
            <rect className="sa-art-card" x="148" y="64" width="164" height="210" rx="18" />
            <rect className="sa-art-orange-tint" x="166" y="82" width="34" height="34" rx="11" />
            <ArtMark x={173} y={89} size={20} />
            <text className="sa-art-label" x="210" y="95" fontSize="6.5">
              ACUERDO NECTO
            </text>
            <text className="sa-art-text" x="210" y="110" fontSize="11.5" fontWeight="700">
              Términos v1.0
            </text>
            <line className="sa-art-rule" x1="166" y1="128" x2="294" y2="128" />

            {/* Clean clause blocks */}
            <rect className="sa-art-soft" x="166" y="142" width="128" height="8" rx="4" />
            <rect className="sa-art-soft" x="166" y="158" width="106" height="8" rx="4" />
            <rect className="sa-art-soft" x="166" y="178" width="128" height="8" rx="4" />
            <rect className="sa-art-soft" x="166" y="194" width="92" height="8" rx="4" />

            {/* Acceptance bar at footer */}
            <rect className="sa-art-card" x="166" y="218" width="128" height="38" rx="12" />
            <text className="sa-art-label" x="178" y="233" fontSize="6">
              ESTADO
            </text>
            <text className="sa-art-text" x="178" y="246" fontSize="9.5" fontWeight="700">
              Vigente y claro
            </text>
            <ArtCheckBadge cx={277} cy={237} r={8.5} />
          </g>

          {/* Left satellite: Legal clauses token */}
          <g transform="rotate(-11 86 134)">
            <rect className="sa-art-card" x="57" y="105" width="58" height="58" rx="18" />
            <rect className="sa-art-icon" x="75" y="121" width="22" height="26" rx="4" />
            <path className="sa-art-icon" d="M80 129 H92 M80 135 H92 M80 141 H87" />
            <ArtCheckBadge cx={112} cy={108} r={6.5} />
          </g>

          {/* Right satellite: Signature / agreement pen token */}
          <g transform="rotate(9 376 124)">
            <rect className="sa-art-card" x="348" y="96" width="56" height="56" rx="18" />
            <path className="sa-art-icon" d="M366 134 L385 115 L390 120 L371 139 L364 140 Z" />
            <path className="sa-art-icon-accent" d="M364 142 H390" />
          </g>
        </>
      )}

      {documentId === "privacy" && (
        <>
          <g transform="rotate(-4 230 172)">
            <rect className="sa-art-card" x="148" y="64" width="164" height="210" rx="18" />
            {/* Central shield framing NECTO mark */}
            <path
              className="sa-art-orange-tint"
              d="M230 82 L262 93 V118 C262 138 249 151 230 158 C211 151 198 138 198 118 V93 Z"
            />
            <path
              className="sa-art-icon"
              d="M230 82 L262 93 V118 C262 138 249 151 230 158 C211 151 198 138 198 118 V93 Z"
            />
            <ArtMark x={218} y={104} size={24} />
            <ArtCheckBadge cx={260} cy={92} r={8.5} />

            <text className="sa-art-label" x="230" y="180" fontSize="6.5" textAnchor="middle">
              PROTECCIÓN DE DATOS
            </text>
            <text className="sa-art-text" x="230" y="196" fontSize="12" fontWeight="700" textAnchor="middle">
              Privacidad v1.0
            </text>
            <line className="sa-art-rule" x1="168" y1="210" x2="292" y2="210" />
            <rect className="sa-art-soft" x="176" y="224" width="108" height="28" rx="14" />
            <ArtCheckBadge cx={191} cy={238} r={6.5} />
            <text className="sa-art-text" x="204" y="241" fontSize="8.5" fontWeight="700">
              Tus datos bajo control
            </text>
          </g>

          {/* Left satellite: Lock token */}
          <g transform="rotate(-11 86 134)">
            <rect className="sa-art-card" x="57" y="105" width="58" height="58" rx="18" />
            <rect className="sa-art-icon" x="75" y="132" width="22" height="16" rx="4" />
            <path className="sa-art-icon" d="M80 132 V127 A6 6 0 0 1 92 127 V132" />
            <circle className="sa-art-orange" cx="86" cy="140" r="2.2" />
          </g>

          {/* Right satellite: Rights / key token */}
          <g transform="rotate(9 376 124)">
            <rect className="sa-art-card" x="348" y="96" width="56" height="56" rx="18" />
            <circle className="sa-art-icon" cx="370" cy="124" r="6" />
            <path className="sa-art-icon" d="M376 124 H390 M385 124 V129 M389 124 V128" />
          </g>
        </>
      )}

      {documentId === "cookies" && (
        <>
          <g transform="rotate(-4 230 172)">
            <rect className="sa-art-card" x="148" y="64" width="164" height="210" rx="18" />
            <rect className="sa-art-orange-tint" x="166" y="82" width="32" height="32" rx="10" />
            <ArtMark x={172} y={88} size={20} />
            <text className="sa-art-label" x="208" y="94" fontSize="6.5">
              PREFERENCIAS
            </text>
            <text className="sa-art-text" x="208" y="109" fontSize="11.5" fontWeight="700">
              Cookies v1.0
            </text>
            <line className="sa-art-rule" x1="166" y1="126" x2="294" y2="126" />

            {/* Row 1: Essential */}
            <rect className="sa-art-soft" x="166" y="138" width="128" height="46" rx="12" />
            <text className="sa-art-text" x="178" y="157" fontSize="9.5" fontWeight="700">
              Esenciales
            </text>
            <text className="sa-art-label" x="178" y="170" fontSize="6">
              SIEMPRE ACTIVAS
            </text>
            <ArtCheckBadge cx={277} cy={161} r={8.5} />

            {/* Row 2: Preferences */}
            <rect className="sa-art-card" x="166" y="194" width="128" height="46" rx="12" />
            <text className="sa-art-text" x="178" y="213" fontSize="9.5" fontWeight="700">
              Preferencias
            </text>
            <text className="sa-art-label" x="178" y="226" fontSize="6">
              TEMA E INTERFAZ
            </text>
            <rect className="sa-art-orange" x="256" y="210" width="26" height="14" rx="7" />
            <circle className="sa-art-on-accent" cx="275" cy="217" r="5" />

            <rect className="sa-art-soft" x="166" y="252" width="84" height="5" rx="2.5" />
          </g>

          {/* Left satellite: Session shield token */}
          <g transform="rotate(-11 86 134)">
            <rect className="sa-art-card" x="57" y="105" width="58" height="58" rx="18" />
            <path
              className="sa-art-icon"
              d="M86 120 L99 124.5 V134 C99 142.5 93.5 148 86 151 C78.5 148 73 142.5 73 134 V124.5 Z"
            />
            <path className="sa-art-icon" d="M81.5 135.5 L84.5 138.5 L91 131.5" />
            <ArtCheckBadge cx={112} cy={108} r={6.5} />
          </g>

          {/* Right satellite: Controls sliders token */}
          <g transform="rotate(9 376 124)">
            <rect className="sa-art-card" x="348" y="96" width="56" height="56" rx="18" />
            <path className="sa-art-icon" d="M364 116 H388 M364 124 H388 M364 132 H388" />
            <circle className="sa-art-card" cx="371" cy="116" r="3.2" />
            <circle className="sa-art-orange" cx="381" cy="124" r="3.2" />
            <circle className="sa-art-card" cx="373" cy="132" r="3.2" />
          </g>
        </>
      )}
    </svg>
  );
}
