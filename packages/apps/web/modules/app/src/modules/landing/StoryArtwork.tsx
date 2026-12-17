import { ArtCheckBadge, ArtMark, ArtOrbits, ArtSpark } from "@/brand/SceneArt";
import { stories } from "./scenes";

function OrderArt() {
  return (
    <>
      <rect className="sa-art-soft" x="140" y="156" width="240" height="54" rx="10" />
      <g transform="translate(149 165)">
        <rect width="36" height="36" rx="8" className="sa-art-orange-tint" />
        <path className="sa-art-icon-accent" d="m8 12 10-5 10 5v12l-10 5-10-5z M8 12l10 5 10-5M18 17v12M13 9.5l10 5v5" />
      </g>
      <text x="195" y="181" fontSize="13" className="sa-art-text">Ana Violeta</text>
      <text x="195" y="196" fontSize="10" className="nx-detail">2 productos</text>
      <path d="M342 180h14m-6-6 6 6-6 6" className="sa-art-icon" />
      <path className="sa-art-wire" d="M160 232H356" />
      <path className="nx-progress" d="M160 232H356" pathLength="1" />
      {["Recibido", "Preparado", "En camino"].map((label, i) => (
        <g key={label} transform={`translate(${160 + 98 * i} 232)`}>
          <circle r="8" fill="white" className="sa-art-card" />
          <g className={i === 2 ? "nx-complete" : undefined}><ArtCheckBadge cx={0} cy={0} r={9} /></g>
          <text y="24" className="nx-detail" textAnchor="middle" fontSize="10">{label}</text>
        </g>
      ))}
    </>
  );
}

function ScheduleArt() {
  return (
    <>
      {["L", "M", "M", "J", "V"].map((day, i) => (
        <g key={i} transform={`translate(${140 + i * 49} 156)`}>
          <rect className={i === 2 ? "sa-art-ink" : "sa-art-soft"} width="43" height="55" rx="10" />
          <g textAnchor="middle" fill={i === 2 ? "white" : "var(--landing-brand)"}>
            <text x="21.5" y="19" fontSize="10">{day}</text>
            <text x="21.5" y="40" fontSize="16" fontWeight="700">{12 + i}</text>
          </g>
        </g>
      ))}
      {["09:00", "10:30", "14:00"].map((hour, i) => (
        <g key={hour} transform={`translate(${140 + 82 * i} 224)`}>
          <rect width="74" height="32" rx="16" className="sa-art-card" />
          {i === 1 && <rect className="sa-art-cyan nx-choice" width="74" height="32" rx="16" />}
          <text x="37" y="20" textAnchor="middle" fontSize="12" className="sa-art-text">{hour}</text>
        </g>
      ))}
    </>
  );
}

function QueueArt() {
  return (
    <>
      <rect x="140" y="156" width="240" height="100" rx="12" className="sa-art-soft" />
      <path d="M310 156v100" stroke="white" strokeWidth="3" strokeDasharray="5 5" />
      <text x="158" y="180" fontSize="10" className="sa-art-label">TURNO</text>
      <text x="156" y="218" fontSize="36" className="sa-art-text">A-031</text>
      <text x="158" y="239" fontSize="11" className="nx-detail">Atención general</text>
      <path className="sa-art-icon" strokeWidth="2" d="M343 190v-3m0 3c-13 0-8 14-14 19h28c-6-5-1-19-14-19Zm-4 24q4 7 8 0" />
      <path className="nx-ring sa-art-icon-accent" d="M326 189q-4 4-4 10m38-10q4 4 4 10M322 185q-6 6-6 15m48-15q6 6 6 15" />
    </>
  );
}

const views = [OrderArt, ScheduleArt, QueueArt];

export function StoryArtwork({ index }: { index: number }) {
  const story = stories[index];
  const View = views[index];
  return (
    <svg className="nx-art" viewBox="0 0 520 400" fill="none" aria-hidden="true">
      <g transform="translate(260 200) scale(1.21) translate(-230 -174)">
        <ArtOrbits />
        <g className="nx-orbiter"><circle cx="230" cy="42" r="4.2" className="sa-art-cyan" /></g>
      </g>
      <path className="sa-art-link" strokeDasharray="2 5" d="M62 275Q98 282 146 236M374 174Q437 179 452 133" />
      <g className="nx-sparks">
        <ArtSpark cx={47} cy={190} size={15} /><ArtSpark cx={392} cy={48} size={11} />
        <ArtSpark cx={478} cy={262} size={17} /><ArtSpark cx={140} cy={350} size={10} />
      </g>
      <ellipse className="sa-art-shadow" cx="263" cy="367" rx="140" ry="11" />
      <g transform="rotate(-3 260 203)">
        <g className="nx-window">
          <rect x="119" y="74" width="282" height="250" rx="21" className="sa-art-card" />
          <ArtMark x={141} y={100} size={30} />
          <text x="181" y="108" className="sa-art-label" fontSize="9.5">CASA OLIVA</text>
          <text x="181" y="129" className="sa-art-text" fontSize="17">{story.title}</text>
          {[359, 368, 377].map(x => <circle key={x} cx={x} cy="112" r="2" className="sa-art-ink" opacity=".26" />)}
          <path d="M140 143h240" className="sa-art-rule" />
          <View />
          <g className="nx-action">
            <rect className="sa-art-ink" x="140" y="272" width="240" height="35" rx="10" />
            <text x="260" y="294" fill="white" fontWeight="700" textAnchor="middle" fontSize="12">{story.action}</text>
          </g>
          <circle className="nx-click" cx="333" cy="292" r="18" stroke="white" strokeWidth="2" />
          <g className="nx-pointer">
            <path d="m332 290 11 28 5-10 12-2z" className="sa-art-orange" stroke="white" strokeLinejoin="round" strokeWidth="2.2" />
          </g>
        </g>
      </g>
      <g transform="rotate(5 137 64)">
        <g className="nx-inbox">
          <rect x="32" y="34" width="201" height="50" rx="14" className="sa-art-card" />
          <rect x="42" y="44" width="30" height="30" rx="8" className="sa-art-orange-tint" />
          <path d="M49 54q0-2 2-2h12q2 0 2 2v8q0 2-2 2h-6l-5 4v-4h-1q-2 0-2-2z M53 56h8m-8 4h5" className="sa-art-icon-accent" />
          <text x="81" y="55" fontSize="9" className="sa-art-label">NUEVO MENSAJE</text>
          <text x="81" y="71" fontSize="11" className="sa-art-text">{story.question}</text>
        </g>
      </g>
      <g transform="rotate(9 449 130)">
        <g className="nx-tile">
          <rect x="420" y="101" width="58" height="58" rx="16" className="sa-art-card" />
          <path className="sa-art-icon" d={[
            "M437 121h24l2 22h-28l2-22Zm6 4v-5a6 6 0 0 1 12 0v5",
            "M435 121q0-3 3-3h22q3 0 3 3v20q0 3-3 3h-22q-3 0-3-3ZM435 126h28m-21-12v8m14-8v8m-13 12 4 4 8-8",
            "M449 115a15 15 0 1 1-.1 0ZM449 120v11l7 4",
          ][index]} />
        </g>
      </g>
      <g transform="rotate(-9 69 272)">
        <g className="nx-tile nx-shop">
          <rect x="37" y="240" width="64" height="64" rx="17" className="sa-art-card" />
          <path className="sa-art-icon" d="M54 269v17h30v-17m-19 17v-11h8v11" />
          <path className="sa-art-icon-accent" d="M52 265l4-9h26l4 9q0 9-8.5 3-4.25 5-8.5 0-4.25 5-8.5 0Q52 274 52 265Zm9 0 2-9m6 9v-9m8 9-2-9" />
        </g>
      </g>
      <g transform="rotate(4 381 326)">
        <g className="nx-toast">
          <rect x="285" y="299" width="208" height="58" rx="15" className="sa-art-card" />
          <ArtCheckBadge cx={311} cy={328} r={15} />
          <text x="337" y="324" fontSize="13" className="sa-art-text">{story.result}</text>
          <text x="337" y="341" fontSize="10" className="nx-detail">{story.detail}</text>
        </g>
      </g>
    </svg>
  );
}
