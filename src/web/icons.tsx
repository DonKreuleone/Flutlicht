// Eigene, hochauflösende Vektor-Icons im klaren Stil klassischer Managerspiele.
// Berechtigt bereitgestellte Originalgrafiken können über custom/icons.json ersetzt werden (siehe docs/GRAFIKEN.md).
import React from 'react';

type P = { name: IconName; size?: number; className?: string; title?: string };

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const A = { fill: 'var(--icon-accent)', stroke: 'none' };

const PATHS = {
  office: <><rect x="3" y="11" width="18" height="3" rx="1" {...S} /><path d="M5 14v6M19 14v6" {...S} /><rect x="6" y="4" width="9" height="7" rx="1" {...S} /><path d="M10.5 11v0" {...S} /><circle cx="18" cy="8" r="2" style={A} /></>,
  squad: <><path d="M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z" {...S} /><path d="M10 13h4" {...S} /><path d="M9 17h6v4H9z" style={A} /></>,
  lineup: <><rect x="3" y="3" width="18" height="18" rx="2" {...S} /><path d="M3 12h18" {...S} /><circle cx="12" cy="12" r="3" {...S} /><circle cx="8" cy="7" r="1.6" style={A} /><circle cx="16" cy="7" r="1.6" style={A} /><circle cx="12" cy="17.5" r="1.6" style={A} /></>,
  training: <><path d="M12 3l5 15H7L12 3z" {...S} /><path d="M4 21h16" {...S} /><path d="M9.3 12h5.4" {...S} /><path d="M10.4 8.5h3.2L12 4z" style={A} /></>,
  transfer: <><path d="M4 8h13l-3-3M20 16H7l3 3" {...S} /><circle cx="20" cy="8" r="2" style={A} /><circle cx="4" cy="16" r="2" style={A} /></>,
  finance: <><ellipse cx="9" cy="7" rx="6" ry="2.5" {...S} /><path d="M3 7v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V7" {...S} /><path d="M3 11v4c0 1.4 2.7 2.5 6 2.5" {...S} /><circle cx="17" cy="16" r="4.5" {...S} /><path d="M17 14v4" style={{ ...S, stroke: 'var(--icon-accent)' }} /></>,
  stadium: <><path d="M2 10c3-3 17-3 20 0v8c-3 2-17 2-20 0z" {...S} /><path d="M2 10c3 2.5 17 2.5 20 0" {...S} /><path d="M6 4v5M18 4v5" {...S} /><circle cx="6" cy="4" r="1.6" style={A} /><circle cx="18" cy="4" r="1.6" style={A} /></>,
  club: <><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5l8-3z" {...S} /><path d="M12 2v20" {...S} /><path d="M12 5l5 2v4c0 3.5-2.3 6.3-5 7.7z" style={A} /></>,
  table: <><rect x="3" y="3" width="18" height="18" rx="2" {...S} /><path d="M3 9h18M3 15h18M9 3v18" {...S} /><rect x="4" y="4" width="4" height="4" style={A} /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" {...S} /><path d="M3 10h18M8 3v4M16 3v4" {...S} /><rect x="13" y="13" width="4" height="4" rx="1" style={A} /></>,
  news: <><path d="M4 5h13v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" {...S} /><path d="M17 9h3v10a2 2 0 0 1-2 2" {...S} /><path d="M7 13h7M7 16h7" {...S} /><rect x="7" y="8" width="7" height="3" style={A} /></>,
  cup: <><path d="M7 4h10v5a5 5 0 0 1-10 0z" {...S} /><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6" {...S} /><path d="M9.5 6h5v3a2.5 2.5 0 0 1-5 0z" style={A} /></>,
  help: <><circle cx="12" cy="12" r="9" {...S} /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" {...S} /><circle cx="12" cy="17" r="1.2" style={A} /></>,
  settings: <><circle cx="12" cy="12" r="3" style={A} /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" {...S} /><circle cx="12" cy="12" r="6" {...S} /></>,
  save: <><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" {...S} /><path d="M7 3v5h8V3M7 21v-7h10v7" {...S} /><rect x="12" y="4" width="2" height="3" style={A} /></>,
  cloud: <><path d="M7 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.5 1.5A3.5 3.5 0 0 1 17.5 18z" {...S} /><path d="M12 11v5M10 13l2-2 2 2" style={{ ...S, stroke: 'var(--icon-accent)' }} /></>,
  online: <><circle cx="8" cy="8" r="3" {...S} /><circle cx="17" cy="9" r="2.5" {...S} /><path d="M2 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14 15.5c.9-.6 1.9-1 3-1 2.8 0 5 2.2 5 5" {...S} /><circle cx="8" cy="8" r="1.4" style={A} /></>,
  next: <><circle cx="12" cy="12" r="9.5" {...S} /><path d="M10 8l6 4-6 4z" style={A} /></>,
  ball: <><circle cx="12" cy="12" r="9" {...S} /><path d="M12 7.5l4 2.9-1.5 4.7h-5L8 10.4z" style={A} /><path d="M12 7.5V3.2M16 10.4l4-1.5M14.5 15.1l2.5 3.6M9.5 15.1L7 18.7M8 10.4l-4-1.5" {...S} /></>,
  whistle: <><circle cx="9" cy="14" r="5" {...S} /><path d="M12 10l9-3v4l-7 2" {...S} /><circle cx="9" cy="14" r="2" style={A} /></>,
  card: <><rect x="6" y="3" width="11" height="16" rx="1.5" transform="rotate(10 12 11)" style={A} /><rect x="6" y="4" width="11" height="16" rx="1.5" {...S} /></>,
  injury: <><rect x="3" y="3" width="18" height="18" rx="4" {...S} /><path d="M12 7v10M7 12h10" style={{ ...S, stroke: 'var(--icon-accent)', strokeWidth: 3 }} /></>,
  scout: <><circle cx="7" cy="15" r="4" {...S} /><circle cx="17" cy="15" r="4" {...S} /><path d="M11 15h2M5 11l2-6h3l1 6M19 11l-2-6h-3l-1 6" {...S} /><circle cx="7" cy="15" r="1.6" style={A} /><circle cx="17" cy="15" r="1.6" style={A} /></>,
  youth: <><path d="M12 21v-8" {...S} /><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6z" style={A} /><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6zM12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5z" {...S} /></>,
  bank: <><path d="M3 9l9-5 9 5z" {...S} /><path d="M5 9v8M9.5 9v8M14.5 9v8M19 9v8M3 20h18" {...S} /><circle cx="12" cy="6.5" r="1.2" style={A} /></>,
  sponsor: <><path d="M2 11l4-4 4 2 2-1 4 2 4-2 2 3-6 6-3-1-2 2-3-1-6-6z" {...S} /><path d="M10 15l3-3" style={{ ...S, stroke: 'var(--icon-accent)' }} /></>,
  staff: <><circle cx="12" cy="8" r="4" {...S} /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" {...S} /><path d="M8 6.5c1-2.5 7-2.5 8 0z" style={A} /></>,
  board: <><rect x="3" y="7" width="18" height="13" rx="2" {...S} /><path d="M9 7V5h6v2M3 12h18" {...S} /><rect x="10.5" y="10.5" width="3" height="3" style={A} /></>,
  stats: <><path d="M3 21h18" {...S} /><rect x="5" y="12" width="3" height="7" {...S} /><rect x="10.5" y="7" width="3" height="12" style={A} /><rect x="16" y="3" width="3" height="16" {...S} /></>,
  export: <><path d="M12 15V3M8 7l4-4 4 4" {...S} /><path d="M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" {...S} /><rect x="9" y="17" width="6" height="2" style={A} /></>,
  import: <><path d="M12 3v12M8 11l4 4 4-4" {...S} /><path d="M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" {...S} /><rect x="9" y="17" width="6" height="2" style={A} /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14" {...S} /><path d="M10 11v6M14 11v6" {...S} /></>,
  edit: <><path d="M4 20l1-5L16 4l4 4L9 19z" {...S} /><path d="M14 6l4 4" style={{ ...S, stroke: 'var(--icon-accent)' }} /></>,
  check: <><path d="M4 12l5 5L20 6" {...S} /></>,
  warn: <><path d="M12 3l10 18H2z" {...S} /><path d="M12 10v5" {...S} /><circle cx="12" cy="18" r="1.2" style={A} /></>,
  star: <><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z" {...S} /></>,
  starFill: <><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z" style={A} /></>,
  back: <><path d="M15 5l-7 7 7 7" {...S} /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" {...S} /></>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16" {...S} /></>,
  pause: <><rect x="6" y="5" width="4" height="14" rx="1" style={A} /><rect x="14" y="5" width="4" height="14" rx="1" style={A} /></>,
  fast: <><path d="M3 6l8 6-8 6zM12 6l8 6-8 6z" style={A} /></>,
  play: <><path d="M7 5l12 7-12 7z" style={A} /></>,
  swap: <><path d="M7 4v14M4 15l3 3 3-3M17 20V6M14 9l3-3 3 3" {...S} /></>,
  plus: <><path d="M12 5v14M5 12h14" {...S} /></>,
  minus: <><path d="M5 12h14" {...S} /></>,
  info: <><circle cx="12" cy="12" r="9" {...S} /><path d="M12 11v6" {...S} /><circle cx="12" cy="7.5" r="1.3" style={A} /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" {...S} /><path d="M8 11V7a4 4 0 0 1 8 0v4" {...S} /><circle cx="12" cy="16" r="1.5" style={A} /></>,
  logout: <><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" {...S} /></>,
  medical: <><path d="M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11z" {...S} /><path d="M12 9v6M9 12h6" style={{ ...S, stroke: 'var(--icon-accent)' }} /></>,
  goal: <><path d="M3 20V6h18v14" {...S} /><path d="M3 10h18M3 14h18M8 6v14M13 6v14M18 6v14" {...S} strokeWidth={1} /><circle cx="15" cy="16" r="2.5" style={A} /></>,
  sub: <><path d="M8 4v12M5 13l3 3 3-3" style={{ ...S, stroke: 'var(--ok)' }} /><path d="M16 20V8M13 11l3-3 3 3" style={{ ...S, stroke: 'var(--bad)' }} /></>,
  data: <><ellipse cx="12" cy="5" rx="8" ry="3" {...S} /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" {...S} /><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" {...S} /><ellipse cx="12" cy="5" rx="4" ry="1.2" style={A} /></>,
  keyboard: <><rect x="2" y="6" width="20" height="12" rx="2" {...S} /><path d="M6 10h0M10 10h0M14 10h0M18 10h0M7 14h10" {...S} /></>,
} as const;

export type IconName = keyof typeof PATHS;

declare global {
  interface Window { __iconOverrides?: Record<string, string> }
}

export function Icon({ name, size = 22, className, title }: P) {
  const ov = typeof window !== 'undefined' ? window.__iconOverrides?.[name] : undefined;
  if (ov) return <img src={ov} width={size} height={size} alt={title ?? ''} className={className} />;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title ? <title>{title}</title> : null}
      {PATHS[name]}
    </svg>
  );
}

/** Generiertes Vereinswappen aus Vereinsfarben und Kürzel. Echte Wappen nur bei geklärten Rechten (Feld crest im Datensatz). */
export function Crest({ name, colors, size = 32, src }: { name: string; colors: [string, string]; size?: number; src?: string }) {
  if (src) return <img src={src} width={size} height={size} alt="" style={{ objectFit: 'contain' }} />;
  const words = name.replace(/[0-9.]/g, '').split(/\s+/).filter((w) => w.length > 2 && !/^(FC|SV|VfB|TSV|VfL|SC|FSV|Real|Club|City|Town|United)$/.test(w));
  const ini = (words.length >= 2 ? words[0][0] + words[1][0] : (words[0] ?? name).slice(0, 2)).toUpperCase();
  const [a, b] = colors;
  const light = (c: string) => {
    const h = c.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
    return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 150;
  };
  const id = 'c' + Math.abs([...name].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) | 0, 7)).toString(36);
  return (
    <svg viewBox="0 0 40 46" width={size} height={size * 1.15} aria-hidden="true" style={{ flex: 'none' }}>
      <defs>
        <clipPath id={id}><path d="M20 2l17 5v14c0 11-7.5 19.5-17 23C10.5 40.5 3 32 3 21V7z" /></clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="40" height="46" fill={a} />
        <path d="M0 0h20v46H0z" fill={b} opacity="0.9" />
        <rect y="26" width="40" height="20" fill={a} />
      </g>
      <path d="M20 2l17 5v14c0 11-7.5 19.5-17 23C10.5 40.5 3 32 3 21V7z" fill="none" stroke="rgba(0,0,0,.45)" strokeWidth="1.6" />
      <text x="20" y="22" textAnchor="middle" fontSize="12" fontWeight="800" fontFamily="var(--font-head)" fill={light(a) ? '#111' : '#fff'} stroke={light(a) ? '#fff' : '#000'} strokeWidth="0.6" paintOrder="stroke">{ini}</text>
    </svg>
  );
}
