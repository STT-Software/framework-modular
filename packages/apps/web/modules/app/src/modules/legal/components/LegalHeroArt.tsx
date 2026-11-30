export function LegalHeroArt() {
  return (
    <svg className="legal-art" viewBox="0 0 390 250" aria-hidden="true">
      <ellipse className="legal-orbit" cx="198" cy="129" rx="170" ry="70" transform="rotate(-18 198 129)" pathLength="1"/>
      <ellipse className="legal-orbit" cx="197" cy="126" rx="144" ry="86" transform="rotate(23 197 126)" pathLength="1"/>
      <path className="legal-ribbon" d="M46 170C81 188 135 180 170 161S244 110 300 102C320 99 341 100 358 104" pathLength="1"/>
      <circle cx="67" cy="172" r="5" fill="#97d6df"/><circle cx="310" cy="76" r="6" fill="#ff3f1a"/>
      <path d="M104 69v14m-7-7h14m213 87v12m-6-6h12" stroke="#e4d8ff" strokeWidth="2" strokeLinecap="round"/>
      <g className="legal-papers">
        <rect className="legal-page-back" x="135" y="45" width="111" height="145" rx="12" transform="rotate(-15 190 117)"/>
        <path className="legal-page-front" d="M157 42h65l29 29v111a10 10 0 0 1-10 10h-84a10 10 0 0 1-10-10V52a10 10 0 0 1 10-10Z"/>
        <path className="legal-page-fold" d="M222 42v21a8 8 0 0 0 8 8h21Z"/>
        <path className="legal-paper-line" d="M171 97h53m-53 15h42m-42 15h50m-50 15h28"/>
      </g>
      <g className="legal-stamp">
        <circle className="legal-medallion" cx="254" cy="168" r="26"/>
        <path className="legal-symbol legal-symbol-terms" d="m243 168 7 7 14-15"/>
        <path className="legal-symbol legal-symbol-privacy" d="M247 164v-4a7 7 0 0 1 14 0v4m-17 0h20v15h-20z"/>
        <path className="legal-symbol legal-symbol-cookies" d="M255 155a6 6 0 0 0 8 8 6 6 0 0 0 4 5 13 13 0 1 1-12-13zm-7 9h.1m-1 9h.1m10 1h.1"/>
      </g>
    </svg>
  );
}
