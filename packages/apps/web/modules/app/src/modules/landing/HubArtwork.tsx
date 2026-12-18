import { NectoLogo } from "@/brand/NectoLogo";

const finishes = {
  porcelain: ["#fff", "#fff", "#e9eaff"],
  edge: ["#a6afe0", "#fcfdff", "#e9ebff", "#ced2fc", "#fcfcff", "#b5b9e9", "#b2b8ea", "#f4f7ff", "#959cd1"],
  glass: ["#b4b3ff", "#6665ff", "#4536e4", "#2415bd", "#8178ff", "#2714c6", "#1d009e", "#5649ff", "#201094"],
  indigo: ["#9286ff", "#5037ef", "#160085"],
  coral: ["#ffb484", "#ff5c24", "#ff3216"],
  enamel: ["#ff440c", "#ff7843", "#ff4009", "#f23a0a", "#ff936b", "#da2306", "#fa3900", "#ff9657", "#ff420f"],
  mint: ["#99ffe2", "#21d9ab", "#00a584"],
  sky: ["#93efff", "#399cff", "#2448dc"],
  gold: ["#fff7b8", "#ffbd38", "#f47b11"],
  rose: ["#ffbade", "#fa5382", "#b81660"],
  violet: ["#b899ff", "#8957ff", "#4c1ada"],
} as const;

// The center and the optional pieces share the same light source.
export function Materials() {
  return (
    <defs>
      {Object.entries(finishes).map(([name, stops]) => (
        <linearGradient key={name} id={`nx-${name}`} x2="100%" y2={stops.length > 3 ? "0%" : "80%"}>
          {stops.map((color, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={color} />)}
        </linearGradient>
      ))}
      <radialGradient id="nx-shadow">
        <stop stopColor="#190088" stopOpacity=".54" />
        <stop offset=".62" stopColor="#392ac3" stopOpacity=".17" />
        <stop offset="1" stopColor="#4f40db" stopOpacity="0" />
      </radialGradient>
      <path id="nx-face" d="M-180 0 Q-180-12-160-24 L-40-94 Q0-117 40-94 L160-24 Q200 0 160 24 L40 94 Q0 117-40 94 L-160 24 Q-180 12-180 0Z" />
    </defs>
  );
}

function Layer({ finish, depth }: { finish: "glass" | "edge" | "enamel"; depth: number }) {
  const top = { glass: "indigo", edge: "porcelain", enamel: "coral" }[finish];
  return (
    <>
      <use href="#nx-face" y={depth + 2} fill={`url(#nx-${finish})`} />
      <path d={`M-180 0H180v${depth}q0 12-20 24L40 ${94 + depth}q-40 23-80 0L-160 ${24 + depth}q-20-12-20-24Z`}
        fill={`url(#nx-${finish})`} />
      <use href="#nx-face" y={2} fill="#ffffff" opacity=".65" />
      <use href="#nx-face" fill={`url(#nx-${top})`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" />
    </>
  );
}

export function Hub() {
  return (
    <div className="nx-pivot" aria-hidden="true">
      <svg className="nx-floor" viewBox="-245 -150 490 300">
        <Layer finish="glass" depth={22} />
        <use href="#nx-face" transform="scale(.96)" fill="none" stroke="#9ba2ff" strokeWidth="2" />
      </svg>
      <svg className="nx-core" viewBox="-245 -150 490 300">
        <Layer finish="enamel" depth={17} />
        <use href="#nx-face" fill="none" stroke="#ffdfb8" strokeWidth="3" />
        <use href="#nx-face" fill="#9e1e00" opacity=".28" />
      </svg>
      <svg className="nx-cap" viewBox="-245 -150 490 300">
        <Layer finish="edge" depth={36} />
        <ellipse cy="5" rx="135" ry="67" fill="url(#nx-shadow)" opacity=".32" />
        <use href="#nx-face" transform="scale(.972)" fill="none" stroke="#fff" strokeWidth="2" />
        <g className="nx-mark">
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i} transform={`translate(0 ${-i * 1.6}) matrix(.94 .1 -.15 .69 -58 -56)`}>
              <NectoLogo variant="mark" width={148} height={148} />
            </g>
          ))}
        </g>
        <g transform="translate(103 80) skewY(-30)">
          {[-12, 0, 12].map(x => <circle key={x} cx={x} r="3.4" fill="#fff" stroke="#8d91da" />)}
          <circle className="nx-led" cx="-12" r="3.4" fill="#ff481a" />
        </g>
      </svg>
    </div>
  );
}

export function Pedestal() {
  return (
    <>
      <ellipse cy="18" rx="112" ry="62" fill="url(#nx-shadow)" />
      <g transform="scale(.49)">
        <Layer finish="edge" depth={31} />
        <ellipse cy="1" rx="151" ry="75" fill="url(#nx-shadow)" />
      </g>
    </>
  );
}

export function Referrals() {
  return (
    <g transform="translate(0 -42)">
      {[-40, 40, 0].map((x, index) => (
        <g key={x} transform={`translate(${x} ${x ? -19 : 0}) scale(${x ? .8 : 1})`}>
          <path d="M-34 21C-34-22 34-22 34 21Q34 36 0 36T-34 21" fill="#ab1a61" />
          <path d="M-34 15C-34-28 34-28 34 15Q34 30 0 30T-34 15" fill="url(#nx-rose)" />
          <circle cy="-29" r="22" fill="url(#nx-rose)" stroke="#ffbadc" strokeWidth="1.5" />
          {index === 2 && <path d="M-9 13H9M0 4V22" stroke="white" strokeWidth="5" strokeLinecap="round" />}
        </g>
      ))}
    </g>
  );
}

export function Appointment() {
  return (
    <g transform="translate(0 -54) skewY(10)">
      <ellipse cx="-6" cy="3" rx="50" ry="54" fill="#0955b9" />
      <ellipse cx="3" rx="50" ry="54" fill="url(#nx-sky)" stroke="#dafbff" strokeWidth="2" />
      <ellipse cx="3" rx="39" ry="42" fill="#f6fdff" />
      <path d="M3-27V0L21 10" stroke="#190088" strokeWidth="7" fill="none" strokeLinecap="round" />
      <circle cx="3" r="6" fill="#ff481a" />
    </g>
  );
}

export function Inventory() {
  return (
    <g transform="translate(0 -47)" stroke="#ffdd90" strokeLinejoin="round">
      {[-31, 31, 0].map(x => (
        <g key={x} transform={`translate(${x} ${x ? 12 : -38})`}>
          <path d="M-30-13L0-30L30-13V18L0 35L-30 18Z" fill="#e28205" />
          <path d="M-30-13L0-30L30-13L0 4Z" fill="#ffe692" />
          <path d="M-30-13L0 4V35L-30 18Z" fill="url(#nx-gold)" />
          <path d="M9 7L22 0" stroke="white" strokeWidth="4" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

export function Package() {
  return (
    <g transform="translate(0 -52)" strokeLinejoin="round" strokeWidth="2">
      <path d="M-57-30L0-62L57-30V28L0 61L-57 28Z" fill="#e4310a" stroke="#e4310a" />
      <path d="M-57-30L0-62L57-30L0 3Z" fill="#ff9156" stroke="#ff9156" />
      <path d="M-57-30L0 3V61L-57 28Z" fill="url(#nx-coral)" stroke="#ff5110" />
      <path d="M-36-42L21-9V12L29 3L37 3V-18L-20-51Z" fill="#fff3da" />
      <path d="M-47 7L-25 20M-47 15L-33 23" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

export function Calendar() {
  return (
    <g transform="translate(0 -55) skewY(-17)">
      <rect x="-44" y="-42" width="105" height="94" rx="19" fill="url(#nx-glass)" />
      <rect x="-53" y="-49" width="105" height="94" rx="18" fill="url(#nx-porcelain)" stroke="#cbceff" />
      <path d="M-53-14V-31Q-53-49-35-49H34Q52-49 52-31V-14Z" fill="url(#nx-indigo)" />
      <path d="M-27-60V-39M26-60V-39" stroke="#190088" strokeWidth="10" strokeLinecap="round" />
      {[-27, 0, 27].map(x => <path key={x} d={`M${x} 4v1m0 19v1`} stroke="#938ee3" strokeLinecap="round" strokeWidth="10" />)}
      <circle cx="0" cy="5" r="11" fill="#ff3f1a" />
    </g>
  );
}

export function Ticket() {
  return (
    <g transform="translate(0 -53) skewY(17)">
      <defs><path id="nx-ticket" d="M-62-23Q-62-39-46-39H46Q62-39 62-23V-12A12 12 0 0 0 62 12V23Q62 39 46 39H-46Q-62 39-62 23V12A12 12 0 0 0-62-12Z" /></defs>
      <use href="#nx-ticket" x="-6" y="7" fill="#370baa" />
      <use href="#nx-ticket" fill="url(#nx-violet)" stroke="#dacaff" />
      <path d="M26-38V38" stroke="#faf5ff" strokeWidth="3" strokeDasharray="5 5" />
      <path d="M-36-5H2M-36 8H-11" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
    </g>
  );
}
