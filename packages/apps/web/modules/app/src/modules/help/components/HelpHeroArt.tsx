import { ArtCheckBadge, ArtMark, ArtOrbits, ArtSpark } from "@/brand/SceneArt";

/**
 * Original NECTO Help Center hero illustration following the project's
 * flat editorial geometry visual grammar (viewBox 0 0 460 350):
 * - Background orbits, 4-point sparkles, dotted connectors, and soft base shadow.
 * - Pure white (#FFFFFF) central support card with #dfe4ef 1.3px border, #190088
 *   monoline 1.5px icons, #FF3F1A action accent, #97D6DF cyan check badges, and ArtMark.
 */
export function HelpHeroArt() {
  return (
    <div className="config-art-stage help-art-stage" aria-hidden="true">
      <svg className="help-hero-svg" viewBox="0 0 460 350" fill="none">
        {/* Background: orbital pair, dotted connectors, sparkles and flat base shadow */}
        <ArtOrbits cx={230} cy={174} />
        <path
          className="sa-art-link"
          strokeDasharray="1 4"
          d="M114 140Q136 142 154 148M116 230Q138 228 156 218M344 134Q326 140 310 148M340 226Q322 222 308 214"
        />
        <ArtSpark cx={386} cy={78} size={13} />
        <ArtSpark cx={78} cy={104} size={11} />
        <ArtSpark cx={366} cy={272} size={10} />
        <ellipse className="sa-art-shadow" cx="232" cy="292" rx="116" ry="10" />

        {/* Central hero card: Necto Support Desk */}
        <g transform="rotate(-3 230 166)">
          <rect className="sa-art-card" x="150" y="64" width="160" height="202" rx="16" />

          {/* Header with NECTO mark tile */}
          <rect className="sa-art-orange-tint" x="164" y="80" width="28" height="28" rx="9" />
          <ArtMark x={168} y={84} size={20} />
          <text className="sa-art-label" x="200" y="91" fontSize="6">
            CENTRO DE AYUDA
          </text>
          <text className="sa-art-text" x="200" y="104" fontSize="11">
            Soporte Necto
          </text>

          {/* Calm search bar mockup */}
          <rect className="sa-art-soft" x="164" y="120" width="132" height="22" rx="8" />
          <circle className="sa-art-icon" cx="176" cy="131" r="4" />
          <path className="sa-art-icon" d="m179 134 2.8 2.8" />
          <rect className="sa-art-card" x="188" y="128" width="66" height="6" rx="3" />

          {/* Guided answer rows */}
          <line className="sa-art-rule" x1="164" y1="154" x2="296" y2="154" />

          <g>
            <circle className="sa-art-cyan-halo" cx="174" cy="171" r="7" />
            <circle className="sa-art-cyan" cx="174" cy="171" r="4.5" />
            <rect className="sa-art-soft" x="188" y="165" width="84" height="5.5" rx="2.75" />
            <rect className="sa-art-soft" x="188" y="174" width="56" height="4.5" rx="2.25" />
          </g>

          <g>
            <circle className="sa-art-cyan-halo" cx="174" cy="197" r="7" />
            <circle className="sa-art-cyan" cx="174" cy="197" r="4.5" />
            <rect className="sa-art-soft" x="188" y="191" width="92" height="5.5" rx="2.75" />
            <rect className="sa-art-soft" x="188" y="200" width="64" height="4.5" rx="2.25" />
          </g>

          {/* Bottom action pill */}
          <rect className="sa-art-orange" x="164" y="222" width="132" height="28" rx="9" />
          <text className="sa-art-on-accent" x="230" y="239" fontSize="8.5" fontWeight="700" textAnchor="middle">
            Guías y canales activos
          </text>
        </g>

        {/* Satellite 1 (upper-left): Chat conversation token */}
        <g transform="rotate(-7 88 144)">
          <rect className="sa-art-card" x="62" y="118" width="52" height="52" rx="15" />
          <path
            className="sa-art-icon"
            d="M78 138a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-5 4v-4h-2a2 2 0 0 1-2-2v-10Z"
          />
          <line className="sa-art-icon-accent" x1="83" y1="142" x2="93" y2="142" />
          <line className="sa-art-icon" x1="83" y1="146" x2="89" y2="146" />
        </g>

        {/* Satellite 2 (lower-left): Documentation / Guide book token */}
        <g transform="rotate(6 92 232)">
          <rect className="sa-art-card" x="66" y="206" width="52" height="52" rx="15" />
          <path
            className="sa-art-icon"
            d="M82 223h7c2 0 3.5 1.2 3.5 3v14c0-1.2-1.4-2-3.5-2h-7v-15Zm21 0h-7c-2 0-3.5 1.2-3.5 3v14c0-1.2 1.4-2 3.5-2h7v-15Z"
          />
        </g>

        {/* Satellite 3 (upper-right): Resolved toast with cyan ArtCheckBadge */}
        <g transform="rotate(5 358 128)">
          <rect className="sa-art-card" x="318" y="106" width="96" height="44" rx="14" />
          <ArtCheckBadge cx={338} cy={128} r={9} />
          <text className="sa-art-label" x="354" y="124" fontSize="5.5">
            ESTADO
          </text>
          <text className="sa-art-text" x="354" y="136" fontSize="8.5">
            Resuelto
          </text>
        </g>

        {/* Satellite 4 (lower-right): Direct channel / lightning token */}
        <g transform="rotate(-6 362 228)">
          <rect className="sa-art-card" x="336" y="202" width="52" height="52" rx="15" />
          <path className="sa-art-icon-accent" d="M364 217 354 230h8l-2 10 10-13h-8l2-10Z" />
        </g>
      </svg>
    </div>
  );
}
