import type { CSSProperties } from "react";
import { SOURCE_GLYPHS, type SourceId } from "../sources";
import { ArtCheckBadge, ArtMark, ArtOrbits, ArtSpark, ArtStage, Pop } from "./artPrimitives";

/*
 * Illustrations of the optional question and the closing screen, in the same language as the intro art (artPrimitives,
 * `ob-art-*` classes): the pieces enter one by one and a few small loops (floating tokens and data flowing
 * along the dotted links) bring them to life, then rest after a while (`ArtStage`).
 */

/*
 * The Necto hub in the center and the channels around it on the orbit (the same line glyphs as the choice cards),
 * each joined to the hub by a dotted link whose data flows into Necto. Instagram is the highlighted one (orange tile
 * and check) as an example.
 */
const SOURCE_HUB = { x: 230, y: 168 };
const SOURCE_TOKENS: { id: SourceId; x: number; y: number }[] = [
  { id: "instagram", x: 92, y: 112 },
  { id: "tiktok", x: 230, y: 54 },
  { id: "facebook", x: 368, y: 112 },
  { id: "youtube", x: 368, y: 228 },
  { id: "whatsapp", x: 230, y: 290 },
  { id: "linkedin", x: 92, y: 228 },
];
const SOURCE_HIGHLIGHT: SourceId = "instagram";
/** Token half size and hub half size: links run edge to edge. */
const TOKEN_R = 25;
const HUB_R = 42;

function sourceLink(x: number, y: number): string {
  const dx = SOURCE_HUB.x - x;
  const dy = SOURCE_HUB.y - y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const sx = x + ux * TOKEN_R;
  const sy = y + uy * TOKEN_R;
  const ex = SOURCE_HUB.x - ux * HUB_R;
  const ey = SOURCE_HUB.y - uy * HUB_R;
  return `M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`;
}

export function SourceArt() {
  return (
    <ArtStage start={0.3}>
      <svg className="ob-scene-art" viewBox="0 0 460 350" fill="none">
        <ArtOrbits ring cy={170} />
        <path
          className="ob-art-link ob-flow-dots"
          style={{ "--d": "1.4s" } as CSSProperties}
          strokeDasharray="1 4"
          d={SOURCE_TOKENS.map((t) => sourceLink(t.x, t.y)).join("")}
        />
        <ArtSpark cx={150} cy={40} size={12} />
        <ArtSpark cx={420} cy={170} size={10} />
        <ArtSpark cx={40} cy={170} size={11} />
        <ellipse className="ob-art-shadow" cx="230" cy="330" rx="120" ry="9" />

        {SOURCE_TOKENS.map((t, i) => {
          const on = t.id === SOURCE_HIGHLIGHT;
          return (
            <Pop key={t.id} order={1 + i}>
              <g className="ob-float" style={{ "--d": i % 3 } as CSSProperties}>
                <g transform={`translate(${t.x} ${t.y}) rotate(${i % 2 === 0 ? -8 : 7})`}>
                  <rect className="ob-art-card" x="-25" y="-25" width="50" height="50" rx="16" />
                  <rect
                    className={on ? "ob-art-orange-tint" : "ob-art-soft"}
                    x="-16"
                    y="-16"
                    width="32"
                    height="32"
                    rx="10"
                  />
                  <g className={on ? "ob-art-icon-accent" : "ob-art-icon"} transform="translate(-12 -12)">
                    {SOURCE_GLYPHS[t.id]}
                  </g>
                  {on ? <ArtCheckBadge cx={21} cy={-21} r={7} /> : null}
                </g>
              </g>
            </Pop>
          );
        })}

        <Pop order={0}>
          <rect className="ob-art-card" x="194" y="132" width="72" height="72" rx="20" />
          <ArtMark x={213} y={151} size={34} />
        </Pop>
        <Pop order={7}>
          <rect className="ob-art-card" x="166" y="214" width="128" height="26" rx="13" />
          <ArtCheckBadge cx={180} cy={227} r={6} />
          <text className="ob-art-text" x="191" y="230" fontSize="7.5">
            ¿Cómo nos conociste?
          </text>
        </Pop>
      </svg>
    </ArtStage>
  );
}

/* ── Ready · the profile is complete (around the logo) ────────────────────────── */

/* The account and workspace are ready, regardless of whether the survey was skipped. */
/** Entrance of the closing art (starts at 2.5 s) plus a short moment of life. */
const READY_SETTLE_MS = 6_000;

export function ReadyArt() {
  return (
    // A closing screen should settle: the loops only accompany the entrance, then rest.
    <ArtStage start={2.5} settleMs={READY_SETTLE_MS} className="ob-ready-art">
      <svg className="ob-scene-art" viewBox="0 0 760 240" fill="none">
        <path
          className="ob-art-link ob-flow-dots"
          style={{ "--d": "3.2s" } as CSSProperties}
          strokeDasharray="1 4"
          d="M206 98Q220 104 228 112M556 142Q544 134 534 128M168 178Q196 160 226 146"
        />
        <ArtSpark cx={250} cy={26} size={14} />
        <ArtSpark cx={514} cy={218} size={11} />
        <ArtSpark cx={60} cy={58} size={10} />
        <ArtSpark cx={714} cy={74} size={12} />

        {/* Verified email */}
        <Pop order={0}>
          <g className="ob-float" style={{ "--d": 0 } as CSSProperties}>
            <g transform="rotate(-6 122 82)">
              <rect className="ob-art-card" x="38" y="52" width="168" height="60" rx="16" />
              <rect className="ob-art-orange-tint" x="50" y="64" width="36" height="36" rx="11" />
              <rect className="ob-art-icon-accent" x="57" y="74" width="22" height="16" rx="3" />
              <path className="ob-art-icon-accent" d="m58 76 10 7 10-7" />
              <text className="ob-art-label" x="96" y="78" fontSize="7.5">
                CORREO
              </text>
              <text className="ob-art-text" x="96" y="95" fontSize="12">
                Verificado
              </text>
              <ArtCheckBadge cx={204} cy={54} r={9} />
            </g>
          </g>
        </Pop>

        {/* Owner account */}
        <Pop order={1}>
          <g className="ob-float" style={{ "--d": 1 } as CSSProperties}>
            <g transform="rotate(5 640 142)">
              <rect className="ob-art-card" x="556" y="112" width="168" height="60" rx="16" />
              <rect className="ob-art-soft" x="568" y="124" width="36" height="36" rx="11" />
              <circle className="ob-art-icon" cx="586" cy="137.5" r="4.5" />
              <path className="ob-art-icon" d="M577 151a9 7 0 0 1 18 0Z" />
              <text className="ob-art-label" x="614" y="138" fontSize="7.5">
                CUENTA
              </text>
              <text className="ob-art-text" x="614" y="155" fontSize="12">
                Lista
              </text>
              <ArtCheckBadge cx={722} cy={114} r={9} />
            </g>
          </g>
        </Pop>

        {/* The workspace, ready */}
        <Pop order={2}>
          <g className="ob-float" style={{ "--d": 2 } as CSSProperties}>
            <g transform="translate(140 192) rotate(-10)">
              <rect className="ob-art-card" x="-30" y="-30" width="60" height="60" rx="19" />
              <path className="ob-art-icon" d="M-12-1v12h24V-1M-14-1l3.2-9.5h21.6L14-1ZM-3.5 11V4.5h7V11" />
              <circle className="ob-art-cyan" cx="24" cy="-24" r="5" />
            </g>
          </g>
        </Pop>

        <Pop order={3}>
          <circle className="ob-art-cyan-halo ob-halo-pulse" cx="610" cy="58" r="11.5" />
          <circle className="ob-art-cyan" cx="610" cy="58" r="5.5" />
        </Pop>
      </svg>
    </ArtStage>
  );
}
