export function SelectionArt() {
  return (
    <g transform="rotate(-8 56 46)">
      <rect x="19" y="16" width="65" height="60" rx="14" fill="#261288" />
      <rect x="19" y="10" width="65" height="60" rx="14" fill="url(#guide-indigo)" />
      {[0, 1, 2, 3].map(i => (
        <rect key={i} x={30 + (i % 2) * 24} y={20 + Math.floor(i / 2) * 22} width="19" height="17" rx="5" fill="url(#guide-paper)" />
      ))}
      <circle cx="78" cy="63" r="19" fill="#cf320e" />
      <circle cx="78" cy="60" r="19" fill="url(#guide-coral)" />
      <path d="m69 60 6 6 12-13" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </g>
  );
}

export function ProposalArt() {
  return (
    <g transform="rotate(6 56 46)">
      <path d="M17 32 51 9Q56 5 61 9L95 32V69H17Z" fill="#c62d14" />
      <rect x="30" y="9" width="52" height="56" rx="7" fill="url(#guide-paper)" stroke="#dddfff" />
      <path d="M41 22H60M41 31H71M41 40H64" stroke="#6354d9" strokeWidth="4" strokeLinecap="round" />
      <path d="M17 32 56 56 95 32V70Q95 78 87 78H25Q17 78 17 70Z" fill="#db3612" />
      <path d="M17 32 56 55 95 32V66Q95 74 87 74H25Q17 74 17 66Z" fill="url(#guide-coral)" />
      <path d="M19 72 51 49Q56 45 61 49L93 72Q91 74 87 74H25Q21 74 19 72Z" fill="#ff6935" />
    </g>
  );
}

export function LaunchArt() {
  return (
    <g transform="rotate(38 56 45)">
      <path d="M44 37Q25 44 27 72L48 61M68 37Q87 44 85 72L64 61" fill="url(#guide-coral)" />
      <path d="M48 68Q47 78 56 87Q65 78 64 68" fill="#ff7d25" />
      <path d="M56 1Q27 24 43 65H69Q85 24 56 1Z" fill="url(#guide-indigo)" />
      <path d="M56 1Q47 8 43 19H69Q65 8 56 1Z" fill="#8074ff" />
      <circle cx="56" cy="34" r="11" fill="white" />
      <circle cx="56" cy="34" r="7" fill="#67d7fa" />
      <rect x="41" y="61" width="30" height="7" rx="3.5" fill="#251179" />
    </g>
  );
}
