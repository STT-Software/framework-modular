import { ArtCheckBadge, ArtMark, ArtOrbits, ArtSpark } from "@/brand/SceneArt";

/**
 * Hero illustration for /ayuda: landscape support console framed by NECTO's
 * flat editorial geometry (viewBox 0 0 460 350).
 */
export function HelpHeroArt() {
  return (
    <div className="config-art-stage help-art-stage" aria-hidden="true">
      <svg className="help-hero-svg" viewBox="0 0 460 350" fill="none">
        <ArtOrbits cx={230} cy={176} />
        <path
          className="sa-art-link"
          strokeDasharray="1 4"
          d="M96 122Q120 124 140 132M368 230Q346 226 326 218"
        />
        <ArtSpark cx={392} cy={84} size={13} />
        <ArtSpark cx={72} cy={246} size={11} />
        <ellipse className="sa-art-shadow" cx="230" cy="284" rx="134" ry="10" />

        {/* Wide landscape Help Console */}
        <g transform="rotate(-1.5 230 178)">
          <rect className="sa-art-card" x="98" y="96" width="264" height="164" rx="18" />

          {/* Top window bar */}
          <rect className="sa-art-orange-tint" x="114" y="112" width="26" height="26" rx="8" />
          <ArtMark x={118} y={116} size={18} />
          <text className="sa-art-label" x="148" y="122" fontSize="6">
            CENTRO DE AYUDA
          </text>
          <text className="sa-art-text" x="148" y="135" fontSize="11">
            Soporte Necto
          </text>

          {/* Live status pill */}
          <rect className="sa-art-soft" x="282" y="114" width="64" height="22" rx="11" />
          <circle className="sa-art-cyan" cx="294" cy="125" r="3.5" />
          <text className="sa-art-text" x="303" y="128" fontSize="7.5">
            En línea
          </text>

          {/* Search strip */}
          <rect className="sa-art-soft" x="114" y="150" width="232" height="28" rx="10" />
          <circle className="sa-art-icon" cx="130" cy="164" r="4.5" />
          <path className="sa-art-icon" d="m133.5 167.5 3 3" />
          <rect className="sa-art-card" x="146" y="160.5" width="118" height="7" rx="3.5" />
          <rect className="sa-art-orange" x="294" y="155" width="46" height="18" rx="6" />
          <text className="sa-art-on-accent" x="317" y="167" fontSize="7" fontWeight="700" textAnchor="middle">
            Buscar
          </text>

          {/* Two side-by-side quick-answer cards inside the console */}
          <rect className="sa-art-soft" x="114" y="190" width="110" height="54" rx="12" />
          <circle className="sa-art-cyan" cx="130" cy="206" r="5" />
          <rect className="sa-art-card" x="142" y="203" width="64" height="6" rx="3" />
          <rect className="sa-art-card" x="124" y="218" width="84" height="5" rx="2.5" />
          <rect className="sa-art-card" x="124" y="228" width="56" height="5" rx="2.5" />

          <rect className="sa-art-soft" x="236" y="190" width="110" height="54" rx="12" />
          <circle className="sa-art-orange" cx="252" cy="206" r="5" />
          <rect className="sa-art-card" x="264" y="203" width="64" height="6" rx="3" />
          <rect className="sa-art-card" x="246" y="218" width="84" height="5" rx="2.5" />
          <rect className="sa-art-card" x="246" y="228" width="62" height="5" rx="2.5" />
        </g>

        {/* Upper-left chat satellite */}
        <g transform="rotate(-6 78 112)">
          <rect className="sa-art-card" x="52" y="86" width="52" height="52" rx="15" />
          <path
            className="sa-art-icon"
            d="M68 106a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-5 4v-4h-2a2 2 0 0 1-2-2v-10Z"
          />
          <line className="sa-art-icon-accent" x1="73" y1="110" x2="83" y2="110" />
        </g>

        {/* Upper-right verified toast */}
        <g transform="rotate(4 374 96)">
          <rect className="sa-art-card" x="326" y="74" width="96" height="44" rx="14" />
          <ArtCheckBadge cx={346} cy={96} r={9} />
          <text className="sa-art-label" x="362" y="92" fontSize="5.5">
            GUÍAS
          </text>
          <text className="sa-art-text" x="362" y="104" fontSize="8.5">
            Al día
          </text>
        </g>
      </svg>
    </div>
  );
}
