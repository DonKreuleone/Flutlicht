// Isometrische Ansicht von Stadion und Vereinsgelände. Alles wird aus den Ausbaustufen des Vereins gezeichnet.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BUILDS, capacity, hashSeed, type BuildKind, type Club } from '../../engine';
import { useApp } from '../store';
import { facilityInfo } from './facility';

const C = 0.866;
const S = 0.5;
type V3 = [number, number, number];
const P = (x: number, y: number, z = 0): [number, number] => [(x - y) * C, (x + y) * S - z];
const pts = (a: V3[]) => a.map(([x, y, z]) => P(x, y, z).map((n) => n.toFixed(1)).join(',')).join(' ');

function shade(hex: string, f: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0'), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}
function greenish(c: string): boolean {
  const n = parseInt(c.replace('#', '').padEnd(6, '0'), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return g > r + 25 && g > b + 10;
}

/** Quader oder Keil mit Höhen je Ecke [x0y0, x1y0, x1y1, x0y1]. Sichtbar sind Deckfläche, Seite y1 und Seite x1. */
function Prism({ x0, y0, x1, y1, h, top, side, z = 0, stroke = 'rgba(0,0,0,.18)', opacity }: { x0: number; y0: number; x1: number; y1: number; h: [number, number, number, number]; top: string; side?: string; z?: number; stroke?: string; opacity?: number }) {
  const sd = side ?? top;
  return (
    <g opacity={opacity} stroke={stroke} strokeWidth={0.35} strokeLinejoin="round">
      <polygon points={pts([[x0, y0, z + h[0]], [x1, y0, z + h[1]], [x1, y1, z + h[2]], [x0, y1, z + h[3]]])} fill={top} />
      <polygon points={pts([[x0, y1, z], [x1, y1, z], [x1, y1, z + h[2]], [x0, y1, z + h[3]]])} fill={shade(sd, -0.18)} />
      <polygon points={pts([[x1, y0, z], [x1, y1, z], [x1, y1, z + h[2]], [x1, y0, z + h[1]]])} fill={shade(sd, -0.34)} />
    </g>
  );
}
const Box = (p: { x: number; y: number; w: number; d: number; h: number; top: string; side?: string; z?: number; opacity?: number }) =>
  <Prism x0={p.x} y0={p.y} x1={p.x + p.w} y1={p.y + p.d} h={[p.h, p.h, p.h, p.h]} top={p.top} side={p.side} z={p.z} opacity={p.opacity} />;
const Flat = ({ x, y, w, d, fill, z = 0, stroke, sw, dash, opacity }: { x: number; y: number; w: number; d: number; fill: string; z?: number; stroke?: string; sw?: number; dash?: string; opacity?: number }) =>
  <polygon points={pts([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]])} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} opacity={opacity} />;

/** Text auf einer Fassade, die nach +y zeigt (verläuft entlang x). */
function FacadeTextY({ x, y, z, len, text, size, fill }: { x: number; y: number; z: number; len: number; text: string; size: number; fill: string }) {
  const [ex, ey] = P(x, y, z);
  return <text transform={`matrix(${C},${S},0,1,${ex.toFixed(1)},${ey.toFixed(1)})`} x={len / 2} y={0} fontSize={size} fontWeight={800} textAnchor="middle" fill={fill} fontFamily="var(--font-head, sans-serif)" letterSpacing=".04em" textLength={text.length * size * 0.62 > len * 0.92 ? len * 0.92 : undefined} lengthAdjust="spacingAndGlyphs">{text}</text>;
}
/** Text auf einer Fassade, die nach +x zeigt (verläuft entlang -y). */
function FacadeTextX({ x, y, z, len, text, size, fill }: { x: number; y: number; z: number; len: number; text: string; size: number; fill: string }) {
  const [ex, ey] = P(x, y, z);
  return <text transform={`matrix(${C},${-S},0,1,${ex.toFixed(1)},${ey.toFixed(1)})`} x={len / 2} y={0} fontSize={size} fontWeight={800} textAnchor="middle" fill={fill} fontFamily="var(--font-head, sans-serif)" textLength={text.length * size * 0.62 > len * 0.92 ? len * 0.92 : undefined} lengthAdjust="spacingAndGlyphs">{text}</text>;
}

function Tree({ x, y, s = 1, tone = 0 }: { x: number; y: number; s?: number; tone?: number }) {
  const [bx, by] = P(x, y, 0);
  const [cx, cy] = P(x, y, 9 * s);
  const col = ['#3f7d3a', '#4b8a3f', '#356f37'][tone % 3];
  return (
    <g>
      <ellipse cx={bx + 2} cy={by + 1} rx={5 * s} ry={2.4 * s} fill="rgba(0,0,0,.18)" />
      <rect x={bx - 0.7} y={by - 6 * s} width={1.4} height={6 * s} fill="#6b4a2f" />
      <ellipse cx={cx} cy={cy} rx={5.2 * s} ry={5.6 * s} fill={col} />
      <ellipse cx={cx - 1.4 * s} cy={cy - 1.8 * s} rx={2.6 * s} ry={2.4 * s} fill={shade(col, 0.18)} />
    </g>
  );
}
function Car({ x, y, col, rot }: { x: number; y: number; col: string; rot?: boolean }) {
  return rot ? <Box x={x} y={y} w={2.2} d={4.2} h={1.6} top={col} /> : <Box x={x} y={y} w={4.2} d={2.2} h={1.6} top={col} />;
}
const CAR_COLS = ['#d64545', '#2f6fd6', '#e8e8e8', '#2b2b2b', '#9aa3ad', '#f0b429', '#3b8f5a', '#7a4fd0', '#ffffff', '#5c6670'];

function Crane({ x, y, h = 55, label }: { x: number; y: number; h?: number; label: string }) {
  const [bx, by] = P(x, y, 0);
  const [tx, ty] = P(x, y, h);
  const [jx, jy] = P(x + 26, y - 4, h);
  const [kx, ky] = P(x - 9, y + 1, h);
  return (
    <g pointerEvents="none">
      <Flat x={x - 6} y={y - 6} w={12} d={12} fill="none" stroke="#f08c00" sw={0.9} dash="2 1.5" />
      <line x1={bx} y1={by} x2={tx} y2={ty} stroke="#f2b705" strokeWidth={2.2} />
      <line x1={bx} y1={by} x2={tx} y2={ty} stroke="#8a6a00" strokeWidth={2.2} strokeDasharray="1 2" />
      <line x1={kx} y1={ky} x2={jx} y2={jy} stroke="#f2b705" strokeWidth={1.6} />
      <rect x={kx - 2} y={ky - 1} width={4} height={3} fill="#555" />
      <line x1={jx - 4} y1={jy + 2} x2={jx - 4} y2={jy + 16} stroke="#333" strokeWidth={0.5} className="sv-hook" />
      <rect x={tx - 2.2} y={ty - 1} width={4.4} height={3.4} fill="#e9e9e9" stroke="#333" strokeWidth={0.3} />
      <g transform={`translate(${bx},${by + 6})`}>
        <rect x={-22} y={-5} width={44} height={9} rx={4.5} fill="#f08c00" />
        <text x={0} y={1.8} fontSize={5.2} textAnchor="middle" fill="#fff" fontWeight={700}>{label}</text>
      </g>
    </g>
  );
}

/** Platzhalter für noch nicht gebaute Anlagen. */
function Plot({ x, y, w, d, label }: { x: number; y: number; w: number; d: number; label: string }) {
  const [cx, cy] = P(x + w / 2, y + d / 2, 0);
  return (
    <g>
      <Flat x={x} y={y} w={w} d={d} fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.85)" sw={0.7} dash="2.5 2" />
      <circle cx={cx} cy={cy - 2} r={4.2} fill="rgba(255,255,255,.92)" />
      <path d={`M${cx - 2.2},${cy - 2}h4.4M${cx},${cy - 4.2}v4.4`} stroke="#2a6b3a" strokeWidth={1.1} />
      <text x={cx} y={cy + 7} fontSize={4.6} textAnchor="middle" fill="#fff" fontWeight={700} style={{ paintOrder: 'stroke' }} stroke="rgba(0,0,0,.35)" strokeWidth={1.2}>{label}</text>
    </g>
  );
}

function Mast({ x, y, on, night }: { x: number; y: number; on: boolean; night: boolean }) {
  const [bx, by] = P(x, y, 0);
  const [tx, ty] = P(x, y, 72);
  return (
    <g>
      <line x1={bx} y1={by} x2={tx} y2={ty} stroke="#8b939c" strokeWidth={1.6} />
      <rect x={tx - 5} y={ty - 4} width={10} height={5} rx={0.8} fill={on && night ? '#fffbe0' : '#c9ced4'} stroke="#59616a" strokeWidth={0.4} />
      {[-3, 0, 3].map((d) => <circle key={d} cx={tx + d} cy={ty - 1.5} r={0.9} fill={on && night ? '#fff' : '#87909a'} />)}
      {on && night && <circle cx={tx} cy={ty - 1.5} r={16} fill="url(#sv-glow)" />}
    </g>
  );
}

/** Fläche einer Fassade, die nach +y zeigt. Inhalt in lokalen Einheiten: u entlang x, v nach unten ab Höhe z. */
function FaceY({ x, y, z, children }: { x: number; y: number; z: number; children: React.ReactNode }) {
  const [ex, ey] = P(x, y, z);
  return <g transform={`matrix(${C},${S},0,1,${ex.toFixed(2)},${ey.toFixed(2)})`}>{children}</g>;
}
/** Fläche einer Fassade, die nach +x zeigt. u verläuft entlang −y. */
function FaceX({ x, y, z, children }: { x: number; y: number; z: number; children: React.ReactNode }) {
  const [ex, ey] = P(x, y, z);
  return <g transform={`matrix(${C},${-S},0,1,${ex.toFixed(2)},${ey.toFixed(2)})`}>{children}</g>;
}
/** Fensterraster auf einer Fassade. */
function Windows({ w, h, cols, rows, lit, pad = 1.2, col = '#a9cbe0' }: { w: number; h: number; cols: number; rows: number; lit?: boolean; pad?: number; col?: string }) {
  const out: React.ReactNode[] = [];
  const cw = (w - pad * 2) / cols, rh = (h - pad * 2) / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const on = lit && ((r * 7 + c * 3) % 5 !== 0);
    out.push(<rect key={`${r}-${c}`} x={pad + c * cw + cw * 0.15} y={pad + r * rh + rh * 0.18} width={cw * 0.7} height={rh * 0.62} fill={on ? '#ffd98a' : col} opacity={on ? 1 : 0.85} />);
  }
  return <>{out}</>;
}
function House({ x, y, w, d, h, roof, wall }: { x: number; y: number; w: number; d: number; h: number; roof: string; wall: string }) {
  const r = Math.min(w, d) * 0.45;
  return (
    <g stroke="rgba(0,0,0,.18)" strokeWidth={0.3}>
      <Box x={x} y={y} w={w} d={d} h={h} top={wall} side={wall} />
      <polygon points={pts([[x, y, h], [x + w, y, h], [x + w, y + d / 2, h + r], [x, y + d / 2, h + r]])} fill={shade(roof, -0.2)} />
      <polygon points={pts([[x, y + d / 2, h + r], [x + w, y + d / 2, h + r], [x + w, y + d, h], [x, y + d, h]])} fill={roof} />
      <polygon points={pts([[x + w, y, h], [x + w, y + d, h], [x + w, y + d / 2, h + r]])} fill={shade(wall, -0.3)} />
      <FaceY x={x} y={y + d} z={h}><rect x={w * 0.2} y={h * 0.3} width={w * 0.18} height={h * 0.3} fill="#9fc3db" /><rect x={w * 0.6} y={h * 0.3} width={w * 0.18} height={h * 0.3} fill="#9fc3db" /></FaceY>
    </g>
  );
}
function Bus({ x, y, col, rot }: { x: number; y: number; col: string; rot?: boolean }) {
  const w = rot ? 3.2 : 11, d = rot ? 11 : 3.2;
  return (
    <g>
      <Box x={x} y={y} w={w} d={d} h={3.6} top="#f2f2f2" side={col} />
      {!rot && <FaceY x={x} y={y + d} z={3.4}><rect x={0.6} y={0.4} width={9.8} height={1.2} fill="#2c3e50" opacity={0.8} /></FaceY>}
    </g>
  );
}
function Flag({ x, y, col, h = 14 }: { x: number; y: number; col: [string, string]; h?: number }) {
  const [bx, by] = P(x, y, 0);
  const [tx, ty] = P(x, y, h);
  return (
    <g>
      <line x1={bx} y1={by} x2={tx} y2={ty} stroke="#c9ced4" strokeWidth={0.5} />
      <g className="sv-flag" style={{ transformOrigin: `${tx}px ${ty}px` }}>
        <path d={`M${tx},${ty} q1.5,-0.6 3,0 t3,0 v2.6 q-1.5,0.6 -3,0 t-3,0 z`} fill={col[0]} />
        <path d={`M${tx},${ty + 1} q1.5,-0.6 3,0 t3,0 v0.6 q-1.5,0.6 -3,0 t-3,0 z`} fill={col[1]} />
      </g>
    </g>
  );
}

/** Senkrechter Zylinder, etwa ein Rampenturm. */
function Cyl({ x, y, r, h, z = 0, fill, stripe, cap }: { x: number; y: number; r: number; h: number; z?: number; fill: string; stripe?: string; cap?: string }) {
  const [bx, by] = P(x, y, z);
  const [tx, ty] = P(x, y, z + h);
  const rx = r * 1.2247, ry = r * 0.7071;
  const n = Math.max(2, Math.floor(h / 5));
  return (
    <g>
      <path d={`M${bx - rx},${by} L${tx - rx},${ty} A${rx},${ry} 0 0 0 ${tx + rx},${ty} L${bx + rx},${by} A${rx},${ry} 0 0 1 ${bx - rx},${by} Z`} fill={fill} stroke="rgba(0,0,0,.2)" strokeWidth={0.3} />
      <path d={`M${bx},${by + ry} L${tx},${ty + ry} A${rx},${ry} 0 0 0 ${tx + rx},${ty} L${bx + rx},${by} A${rx},${ry} 0 0 1 ${bx},${by + ry} Z`} fill="rgba(0,0,0,.14)" />
      {stripe && Array.from({ length: n }, (_, i) => {
        const y0 = by - (i + 0.2) * (h / n);
        return <path key={i} d={`M${bx - rx},${y0} A${rx},${ry} 0 0 0 ${bx + rx},${y0 - (h / n) * 0.9}`} fill="none" stroke={stripe} strokeWidth={1.1} />;
      })}
      <ellipse cx={tx} cy={ty} rx={rx} ry={ry} fill={cap ?? shade(fill, 0.15)} stroke="rgba(0,0,0,.2)" strokeWidth={0.3} />
    </g>
  );
}

/** Pokal-Skulptur auf einem Sockel. */
function Trophy({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const [bx, by] = P(x, y, 3);
  return (
    <g pointerEvents="none">
      <Box x={x - 2.5} y={y - 2.5} w={5} d={5} h={3} top="#e6e1d6" side="#d1cbbd" />
      <g transform={`translate(${bx},${by}) scale(${s})`}>
        <path d="M-1.6,0 h3.2 l-0.5,-1.4 h-2.2 z" fill="#b8860b" />
        <path d="M-0.5,-1.4 h1 v-2.6 h-1 z" fill="#d4a017" />
        <path d="M-3.4,-10.5 h6.8 c0,3.6 -1.4,6.2 -3.4,6.6 c-2,-0.4 -3.4,-3 -3.4,-6.6 z" fill="url(#sv-gold)" />
        <path d="M-3.4,-9.6 c-2,0 -2.2,2.6 -0.4,3.2 M3.4,-9.6 c2,0 2.2,2.6 0.4,3.2" fill="none" stroke="#d4a017" strokeWidth={0.6} />
      </g>
    </g>
  );
}

/** Springbrunnen mit Wasserfontäne. */
function Fountain({ x, y, r }: { x: number; y: number; r: number }) {
  const [cx, cy] = P(x, y, 0);
  const [jx, jy] = P(x, y, 7);
  return (
    <g pointerEvents="none">
      <ellipse cx={cx} cy={cy} rx={r * 1.2247 + 1} ry={r * 0.7071 + 0.6} fill="#c9c2b2" />
      <ellipse cx={cx} cy={cy} rx={r * 1.2247} ry={r * 0.7071} fill="#5cb6e0" />
      <ellipse cx={cx} cy={cy} rx={r * 0.6} ry={r * 0.35} fill="#8fd3f2" opacity={0.8} />
      {[-1, 1].map((d) => <path key={d} className="sv-jet" d={`M${cx},${jy + 2} q${d * 3},-2 ${d * 5},${cy - jy - 2}`} fill="none" stroke="#e6f7ff" strokeWidth={0.6} opacity={0.9} />)}
      <line x1={cx} y1={cy} x2={jx} y2={jy} stroke="#e6f7ff" strokeWidth={0.9} className="sv-jet" />
    </g>
  );
}

export interface StadiumViewProps {
  club: Club;
  selected?: BuildKind | null;
  onSelect?: (k: BuildKind) => void;
  compact?: boolean;
  /** Zusätzliche Bedienelemente in der Detailansicht eines Objekts, etwa der Ausbau. */
  detailExtra?: (k: BuildKind) => React.ReactNode;
}

/** Tribünentiefe aus der Zahl der Plätze auf dieser Seite. */
function depthFor(cap: number): number {
  return cap <= 0 ? 4 : Math.min(36, 5 + Math.sqrt(cap) * 0.12);
}
/** Höhe der Tribüne. Große Tribünen werden nach oben steiler. */
function heightFor(d: number, cap: number): number {
  if (cap <= 0) return 2.5;
  return d <= 22 ? d * 0.6 : 13.2 + (d - 22) * 0.95;
}

type VB = [number, number, number, number];
const GX = 340, GY = 330;
const FULL: VB = [-300, -40, 600, 388];
const COMPACT: VB = [-200, 26, 400, 232];

function clampVB(v: VB): VB {
  const w = Math.max(80, Math.min(FULL[2], v[2]));
  const h = (w * FULL[3]) / FULL[2];
  const x = Math.max(FULL[0] - w * 0.25, Math.min(FULL[0] + FULL[2] - w * 0.75, v[0]));
  const y = Math.max(FULL[1] - h * 0.25, Math.min(FULL[1] + FULL[3] - h * 0.75, v[1]));
  return [x, y, w, h];
}

export function StadiumView({ club, selected, onSelect, compact, detailExtra }: StadiumViewProps) {
  const app = useApp();
  const g = app.game;
  const s = club.stadium;
  const [night, setNight] = useState(false);
  const [matchday, setMatchday] = useState(true);
  const [big, setBig] = useState(false);
  const [focus, setFocus] = useState<BuildKind | null>(null);
  const interactive = !compact;
  const base: VB = compact ? COMPACT : FULL;
  const [vb, setVbState] = useState<VB>(base);
  const vbRef = useRef<VB>(base);
  const anim = useRef<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const setVb = (v: VB) => { vbRef.current = v; setVbState(v); };
  const animateTo = (target: VB) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    const from = vbRef.current;
    const t0 = performance.now();
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = (t: number) => {
      const k = reduce ? 1 : Math.min(1, (t - t0) / 480);
      const e = 1 - Math.pow(1 - k, 3);
      setVb(from.map((f, i) => f + (target[i] - f) * e) as VB);
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };
  useEffect(() => () => { if (anim.current) cancelAnimationFrame(anim.current); }, []);

  const seat = greenish(club.col[0]) ? (greenish(club.col[1]) ? '#d9d9d9' : club.col[1]) : club.col[0];
  const seat2 = club.col[1] && club.col[1].toLowerCase() !== seat.toLowerCase() ? club.col[1] : '#ffffff';
  const rnd = useMemo(() => (k: string | number) => (hashSeed(club.id.length * 7 + 3, String(k), club.id) % 10000) / 10000, [club.id]);
  const pid = club.id.replace(/[^a-zA-Z0-9]/g, '');

  // ---------- Geometrie des Stadions ----------
  const PX0 = 115, PX1 = 185, PY0 = 117, PY1 = 163;
  const longCap = (s.seated + s.vip) / 2;
  const endCap = s.standing / 2;
  const dN = depthFor(longCap), dS = depthFor(longCap), dW = depthFor(endCap), dE = depthFor(endCap);
  const HN = heightFor(dN, longCap), HS = heightFor(dS, longCap), HW = heightFor(dW, endCap), HE = heightFor(dE, endCap);
  const cap = capacity(club);
  const closed = cap >= 42000;
  const grand = cap >= 60000;
  const temple = cap >= 90000;
  const coverFrac = s.seated > 0 ? Math.min(1, s.covered / s.seated) : 0;
  const vipFrac = Math.min(1, s.vip / 4000);
  const conc = { x0: PX0 - dW - 7, y0: PY0 - dN - 7, x1: PX1 + dE + 7, y1: PY1 + dS + 7 };
  const roofH = Math.max(HN, HS, HW, HE) + (grand ? 7 : 5);
  const plazaY0 = conc.y1, plazaY1 = Math.max(conc.y1 + 14, 224);
  const roadW = [7, 10, 20][s.road];
  const rY = GY - 4 - roadW;

  // Anker für Baukräne und Detailansicht: x, y, Höhe, Breite des Ausschnitts
  const stadiumW = Math.max(200, (conc.x1 - conc.x0 + conc.y1 - conc.y0) * 0.95);
  const train = s.trainingCenter, bw = [0, 22, 32, 44][train];
  const rehaX = train > 0 ? 140 + bw + 2 : 166;
  const anchors: Record<BuildKind, [number, number, number, number]> = {
    steh: [PX0 - dW / 2, 140, HW / 2, stadiumW * 0.8], sitz: [150, 140, roofH / 2, stadiumW], dach: [150, 140, roofH, stadiumW], vip: [150, PY0 - dN / 2, HN / 2, stadiumW * 0.75],
    rasen: [150, 140, 0, stadiumW * 0.7], flutlicht: [150, 140, roofH, stadiumW], anzeige: [PX0 - dW, 140, roofH, stadiumW * 0.8],
    fanshop: [262, 166, 6, 130], gastro: [32, 108, 5, 120], parken: [150, 244, 0, 300], strasse: [170, rY + roadW / 2, 0, 330],
    jugendzentrum: [42, 32, 4, 150], trainingszentrum: [200, 32, 4, 230], hotel: [266, 86, 26, 160], museum: [306, 130, 9, 130], reha: [rehaX + 8, 50, 3, 110],
  };
  const focusVB = (k: BuildKind): VB => {
    const [x, y, z, w] = anchors[k];
    const [cx, cy] = P(x, y, z);
    const h = (w * FULL[3]) / FULL[2];
    const wide = (boxRef.current?.clientWidth ?? 0) >= 760 && !compact;
    return clampVB([cx - w * (wide ? 0.62 : 0.5), cy - h * 0.5, w, h]);
  };
  const dragged = useRef(false);
  const pick = (k: BuildKind) => {
    if (dragged.current) return;
    onSelect?.(k);
    if (!interactive) return;
    setFocus(k);
    animateTo(focusVB(k));
  };
  const closeFocus = () => { setFocus(null); animateTo(base); };
  useEffect(() => {
    if (!interactive || !selected) return;
    setFocus(selected);
    const t = setTimeout(() => animateTo(focusVB(selected)), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);
  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setBig(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [big]);

  // ---------- Verschieben und Zoomen ----------
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gest = useRef<{ sx: number; sy: number; vb: VB; dist: number; moved: boolean } | null>(null);
  const zoomAt = (factor: number, clientX?: number, clientY?: number) => {
    const el = svgRef.current;
    const v = vbRef.current;
    const r = el?.getBoundingClientRect();
    const fx = r && clientX !== undefined ? (clientX - r.left) / r.width : 0.5;
    const fy = r && clientY !== undefined ? (clientY - r.top) / r.height : 0.5;
    const w = Math.max(80, Math.min(FULL[2], v[2] * factor));
    const h = (w * FULL[3]) / FULL[2];
    setVb(clampVB([v[0] + (v[2] - w) * fx, v[1] + (v[3] - h) * fy, w, h]));
  };
  useEffect(() => {
    const el = svgRef.current;
    if (!el || !interactive) return;
    const onWheel = (e: WheelEvent) => {
      if (!big && !e.ctrlKey && vbRef.current[2] >= FULL[2] - 1) return;
      e.preventDefault();
      if (anim.current) cancelAnimationFrame(anim.current);
      zoomAt(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive, big]);
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const list = [...ptrs.current.values()];
    const dist = list.length >= 2 ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) : 0;
    const cx = list.reduce((a, p) => a + p.x, 0) / list.length, cy = list.reduce((a, p) => a + p.y, 0) / list.length;
    gest.current = { sx: cx, sy: cy, vb: vbRef.current, dist, moved: list.length > 1 ? true : false };
    if (list.length === 1) dragged.current = false;
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const gs = gest.current;
    if (!gs || !ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const list = [...ptrs.current.values()];
    const cx = list.reduce((a, p) => a + p.x, 0) / list.length, cy = list.reduce((a, p) => a + p.y, 0) / list.length;
    const r = svgRef.current!.getBoundingClientRect();
    const scale = gs.vb[2] / r.width;
    if (!gs.moved && Math.hypot(cx - gs.sx, cy - gs.sy) < 6) return;
    // Mit einem Finger in der Gesamtansicht scrollt die Seite weiter
    if (!gs.moved && list.length < 2 && e.pointerType === 'touch' && !big && gs.vb[2] >= FULL[2] - 1) return;
    if (!dragged.current) { dragged.current = true; gs.moved = true; try { svgRef.current!.setPointerCapture(e.pointerId); } catch { /* egal */ } if (anim.current) cancelAnimationFrame(anim.current); }
    let w = gs.vb[2];
    if (list.length >= 2 && gs.dist > 0) {
      const d = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      w = Math.max(80, Math.min(FULL[2], (gs.vb[2] * gs.dist) / Math.max(20, d)));
    }
    const h = (w * FULL[3]) / FULL[2];
    const fx = (gs.sx - r.left) / r.width, fy = (gs.sy - r.top) / r.height;
    const nx = gs.vb[0] + (gs.vb[2] - w) * fx - (cx - gs.sx) * scale;
    const ny = gs.vb[1] + (gs.vb[3] - h) * fy - (cy - gs.sy) * scale;
    setVb(clampVB([nx, ny, w, h]));
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size === 0) {
      gest.current = null;
      if (dragged.current) setTimeout(() => { dragged.current = false; }, 80);
    } else {
      const list = [...ptrs.current.values()];
      gest.current = { sx: list[0].x, sy: list[0].y, vb: vbRef.current, dist: 0, moved: true };
    }
  };

  const sel = focus ?? selected ?? null;
  const clickable = interactive || !!onSelect;
  const hot = (k: BuildKind, el: React.ReactNode, key?: string) => (
    <g key={key ?? k} className={`sv-hot${sel === k ? ' sv-sel' : ''}`} data-testid={`sv-${k}`} role={clickable ? 'button' : undefined} aria-label={clickable ? BUILDS[k].name : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? (e) => { e.stopPropagation(); pick(k); } : undefined}
      onKeyDown={clickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(k); } } : undefined}>{el}</g>
  );

  const rows = (x0: number, y0: number, x1: number, y1: number, h: [number, number, number, number], n: number, alongX: boolean, col: string, z = 0) => {
    const out: React.ReactNode[] = [];
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const a: V3 = alongX ? [x0, y0 + (y1 - y0) * t, z + h[0] + (h[3] - h[0]) * t] : [x0 + (x1 - x0) * t, y0, z + h[0] + (h[1] - h[0]) * t];
      const b: V3 = alongX ? [x1, y0 + (y1 - y0) * t, z + h[1] + (h[2] - h[1]) * t] : [x0 + (x1 - x0) * t, y1, z + h[3] + (h[2] - h[3]) * t];
      const [ax, ay] = P(...a); const [bx2, by2] = P(...b);
      out.push(<line key={i} x1={ax} y1={ay} x2={bx2} y2={by2} stroke={col} strokeWidth={0.4} />);
    }
    return out;
  };
  const crowdTop = (x0: number, y0: number, x1: number, y1: number, h: [number, number, number, number], z = 0) =>
    matchday ? <polygon points={pts([[x0, y0, z + h[0]], [x1, y0, z + h[1]], [x1, y1, z + h[2]], [x0, y1, z + h[3]]])} fill={`url(#sv-crowd-${pid})`} opacity={0.9} pointerEvents="none" /> : null;
  const terrace = '#b8b2a5';
  const bank = '#7fae5f';

  type D = { key: number; el: React.ReactNode };
  const items: D[] = [];
  const add = (key: number, el: React.ReactNode) => items.push({ key, el });
  const shadows: string[] = [];
  /** Schlagschatten eines Quaders auf dem Boden, Sonne von hinten links. */
  const shadow = (x: number, y: number, w: number, d: number, h: number) => {
    const dx = h * 0.55, dy = h * 0.18;
    shadows.push(pts([[x, y, 0], [x + w, y, 0], [x + w + dx, y + dy, 0], [x + w + dx, y + d + dy, 0], [x + dx, y + d + dy, 0], [x, y + d, 0]]));
  };
  shadow(conc.x0 + 6, conc.y0 + 6, conc.x1 - conc.x0 - 12, conc.y1 - conc.y0 - 12, closed ? roofH : Math.max(HN, HS) * 0.8);

  // ---------- Tribünen ----------
  // Haupttribüne im Norden mit bis zu drei Rängen und Logenbändern
  {
    const x0 = PX0, x1 = PX1, y0 = PY0 - dN, y1 = PY0;
    const tiers = longCap <= 0 ? 1 : dN > 25 ? 3 : dN > 15 ? 2 : 1;
    const col = longCap <= 0 ? bank : seat;
    const vx0 = 150 - 35 * vipFrac, vx1 = 150 + 35 * vipFrac;
    const glass = night ? '#ffe7a8' : '#a9dcff';
    // Ränge von hinten nach vorn: Anteil an der Tiefe und Höhenbereich
    const spec: { f0: number; f1: number; z0: number; z1: number }[] = tiers === 3
      ? [{ f0: 0.64, f1: 1, z0: HN * 0.62 + 3.4, z1: HN }, { f0: 0.34, f1: 0.64, z0: HN * 0.3 + 3, z1: HN * 0.62 }, { f0: 0, f1: 0.34, z0: 1.5, z1: HN * 0.3 }]
      : tiers === 2 ? [{ f0: 0.52, f1: 1, z0: HN * 0.42 + 3.5, z1: HN }, { f0: 0, f1: 0.52, z0: 1.5, z1: HN * 0.42 }] : [{ f0: 0, f1: 1, z0: 1.5, z1: HN }];
    add(x0 + y0 + 1, (
      <g key="n">
        {hot('sitz', <>
          {spec.map((t, i) => {
            const ya = y1 - dN * t.f1, yb = y1 - dN * t.f0;
            const zb = i === spec.length - 1 ? 0 : spec[i + 1].z1;
            const h: [number, number, number, number] = [t.z1 - zb, t.z1 - zb, t.z0 - zb, t.z0 - zb];
            return (
              <g key={i}>
                <Prism x0={x0} y0={ya} x1={x1} y1={yb} h={h} z={zb} top={i % 2 ? shade(col, 0.08) : col} side="#8f969d" />
                {rows(x0, ya, x1, yb, h, Math.max(3, Math.round((yb - ya) / 2.6)), true, shade(col, -0.25), zb)}
                {longCap > 0 && crowdTop(x0, ya, x1, yb, h, zb)}
                {i < spec.length - 1 && <polygon points={pts([[x0, yb, t.z0 - 3.2], [x1, yb, t.z0 - 3.2], [x1, yb, t.z0], [x0, yb, t.z0]])} fill="#232a35" />}
              </g>
            );
          })}
        </>, 'sitzN')}
        {s.vip > 0 && hot('vip', <>
          {spec.slice(0, -1).map((t, i) => {
            const yb = y1 - dN * t.f0;
            return <polygon key={i} points={pts([[vx0, yb, t.z0 - 2.8], [vx1, yb, t.z0 - 2.8], [vx1, yb, t.z0 - 0.4], [vx0, yb, t.z0 - 0.4]])} fill={glass} stroke="#3d6f99" strokeWidth={0.4} style={night ? { filter: 'drop-shadow(0 0 1.5px #ffd970)' } : undefined} />;
          })}
          {tiers === 1 && <polygon points={pts([[vx0, y1 - dN * 0.55, 1.5 + (HN - 1.5) * 0.55], [vx1, y1 - dN * 0.55, 1.5 + (HN - 1.5) * 0.55], [vx1, y1 - dN * 0.7, 1.9 + (HN - 1.5) * 0.7], [vx0, y1 - dN * 0.7, 1.9 + (HN - 1.5) * 0.7]])} fill="#a9dcff" stroke="#3d6f99" strokeWidth={0.5} />}
        </>, 'vipN')}
      </g>
    ));
    if (!closed && coverFrac > 0) add(x0 + y0 + 3, hot('dach', <Prism x0={150 - 35 * coverFrac} y0={y0 - 1} x1={150 + 35 * coverFrac} y1={y1 + 3} h={[1.2, 1.2, 1.2, 1.2]} z={HN + 5} top="rgba(225,230,236,.82)" side="#8c96a0" />, 'dachN'));
  }
  // Westkurve: große Stehplatzwand der eigenen Fans
  {
    const x0 = PX0 - dW, x1 = PX0, y0 = PY0, y1 = PY1;
    const h: [number, number, number, number] = [HW, 1.5, 1.5, HW];
    add(x0 + y0 + 2, hot('steh', (
      <g>
        <Prism x0={x0} y0={y0} x1={x1} y1={y1} h={h} top={endCap > 0 ? terrace : bank} side="#9aa1a8" />
        {endCap > 0 && rows(x0, y0, x1, y1, h, Math.max(3, Math.round(dW / 1.6)), false, 'rgba(0,0,0,.22)')}
        {endCap > 0 && matchday && <polygon points={pts([[x0, y0, HW], [x1, y0, 1.5], [x1, y1, 1.5], [x0, y1, HW]])} fill={`url(#sv-fans-${pid})`} opacity={0.95} pointerEvents="none" />}
        {endCap > 0 && matchday && dW > 10 && (
          <g pointerEvents="none">
            <polygon points={pts([[x0 + dW * 0.12, y0 + (y1 - y0) * 0.18, HW * 0.88 + 0.2], [x0 + dW * 0.6, y0 + (y1 - y0) * 0.18, HW * 0.4 + 0.9], [x0 + dW * 0.6, y0 + (y1 - y0) * 0.82, HW * 0.4 + 0.9], [x0 + dW * 0.12, y0 + (y1 - y0) * 0.82, HW * 0.88 + 0.2]])} fill={seat} opacity={0.9} />
            <polygon points={pts([[x0 + dW * 0.3, y0 + (y1 - y0) * 0.38, HW * 0.7 + 0.4], [x0 + dW * 0.45, y0 + (y1 - y0) * 0.38, HW * 0.55 + 0.6], [x0 + dW * 0.45, y0 + (y1 - y0) * 0.62, HW * 0.55 + 0.6], [x0 + dW * 0.3, y0 + (y1 - y0) * 0.62, HW * 0.7 + 0.4]])} fill={seat2} opacity={0.95} />
          </g>
        )}
      </g>
    ), 'stehW'));
    if (!closed && s.board) add(x0 + y0 + 4, hot('anzeige', (
      <g>
        <Box x={x0 - 1} y={128} w={2.5} d={24} h={14} z={HW} top="#2b2f36" side="#3a3f47" />
        <FaceX x={x0 + 1.5} y={150.5} z={HW + 12.5}><rect x={0} y={0} width={21} height={11} fill="#0d1a2b" /><text x={10.5} y={5.4} fontSize={3.6} fontWeight={800} textAnchor="middle" fill="#ffd34d">{club.short.slice(0, 10).toUpperCase()}</text><text x={10.5} y={9.4} fontSize={2.6} textAnchor="middle" fill="#7fd8ff">2 : 1</text></FaceX>
      </g>
    ), 'anzW'));
  }
  // Fassadenhaut in Vereinsfarben für größere Stadien, nachts leuchtend
  const skin = cap >= 25000;
  const skinGlow = night ? { filter: `drop-shadow(0 0 2.5px ${seat})` } : undefined;
  // Osttribüne (Gästeblock mit Rückseite)
  {
    const x0 = PX1, x1 = PX1 + dE, y0 = PY0, y1 = PY1;
    const h: [number, number, number, number] = [1.5, HE, HE, 1.5];
    add(x0 + y0 + 40, hot('steh', (
      <g>
        <Prism x0={x0} y0={y0} x1={x1} y1={y1} h={h} top={endCap > 0 ? terrace : bank} side="#a4aab1" />
        {endCap > 0 && HE > 5 && <FaceX x={x1} y={y1} z={HE}>
          {skin ? <g style={skinGlow}><rect x={0} y={0} width={y1 - y0} height={HE} fill={`url(#sv-skin-${pid})`} /><rect x={0} y={HE * 0.08} width={y1 - y0} height={1.4} fill={seat2} opacity={0.9} /></g> : <>
            {Array.from({ length: Math.floor((y1 - y0) / 4) }, (_, i) => <rect key={i} x={i * 4 + 0.6} y={HE * 0.2} width={2.6} height={HE * 0.55} fill={i % 2 ? '#b9c2cb' : '#cfd6dd'} />)}
            <rect x={0} y={HE * 0.08} width={y1 - y0} height={1.2} fill={seat} />
          </>}
        </FaceX>}
      </g>
    ), 'stehE'));
  }
  // Gegengerade im Süden: Rückseite mit Stadionnamen und Eingängen
  {
    const x0 = PX0, x1 = PX1, y0 = PY1, y1 = PY1 + dS;
    const h: [number, number, number, number] = [1.5, 1.5, HS, HS];
    const band = Math.min(7, HS * 0.32), fs = Math.min(5.2, HS * 0.27);
    add(x0 + y1 + 30, hot('sitz', (
      <g>
        <Prism x0={x0} y0={y0} x1={x1} y1={y1} h={h} top={longCap > 0 ? seat : bank} side="#b3b8be" />
        {HS > 4 && <FaceY x={x0} y={y1} z={HS}>
          {skin ? <g style={skinGlow}><rect x={0} y={0} width={x1 - x0} height={HS} fill={`url(#sv-skin-${pid})`} />
            {Array.from({ length: 5 }, (_, i) => <rect key={i} x={6 + i * 13.5} y={HS - 3.4} width={6} height={3.4} fill="#1d232c" />)}
          </g> : Array.from({ length: 14 }, (_, i) => <rect key={i} x={i * 5 + 0.8} y={HS * 0.45} width={3.2} height={HS * 0.42} fill={i % 3 === 1 ? '#3b4048' : '#d9dee3'} opacity={0.9} />)}
          <rect x={0} y={HS * 0.06} width={x1 - x0} height={band} fill={skin ? 'rgba(10,14,22,.82)' : seat} />
          <text x={(x1 - x0) / 2} y={HS * 0.06 + band * 0.78} fontSize={fs} fontWeight={900} textAnchor="middle" fill={skin ? (night ? '#fff6d5' : '#ffffff') : seat2} letterSpacing=".06em" textLength={Math.min((x1 - x0) * 0.92, s.name.length * fs * 0.62)} lengthAdjust="spacingAndGlyphs" style={skin && night ? { filter: 'drop-shadow(0 0 1.2px #ffd970)' } : undefined}>{s.name.toUpperCase()}</text>
        </FaceY>}
      </g>
    ), 'sitzS'));
    if (!closed && coverFrac > 0) add(x0 + y1 + 31, hot('dach', <Prism x0={150 - 35 * coverFrac} y0={y0 - 3} x1={150 + 35 * coverFrac} y1={y1 + 1} h={[1.2, 1.2, 1.2, 1.2]} z={HS + 5} top="rgba(225,230,236,.9)" side="#8c96a0" />, 'dachS'));
  }
  // Ecken, Dachring, Pylone und Videowürfel bei großen Stadien
  const ro = { x0: PX0 - dW - 1, y0: PY0 - dN - 1, x1: PX1 + dE + 1, y1: PY1 + dS + 1 };
  if (closed) {
    const cH = Math.min(HN, HW);
    add(PX0 - dW + PY0 - dN, hot('sitz', <><Prism x0={PX0 - dW} y0={PY0 - dN} x1={PX0} y1={PY0} h={[cH, HN * 0.9, 1.5, HW * 0.9]} top={seat} side="#9aa1a8" />{crowdTop(PX0 - dW, PY0 - dN, PX0, PY0, [cH, HN * 0.9, 1.5, HW * 0.9])}</>, 'cNW'));
    add(PX1 + PY0 - dN + 3, hot('sitz', <Prism x0={PX1} y0={PY0 - dN} x1={PX1 + dE} y1={PY0} h={[HN * 0.9, cH, HE * 0.9, 1.5]} top={seat} side="#9aa1a8" />, 'cNE'));
    add(PX0 - dW + PY1 + 35, hot('sitz', <Prism x0={PX0 - dW} y0={PY1} x1={PX0} y1={PY1 + dS} h={[HW * 0.9, 1.5, HS * 0.9, cH]} top={seat} side="#b3b8be" />, 'cSW'));
    add(PX1 + PY1 + 60, hot('sitz', <Prism x0={PX1} y0={PY1} x1={PX1 + dE} y1={PY1 + dS} h={[1.5, HE * 0.9, cH, HS * 0.9]} top={seat} side="#b3b8be" />, 'cSE'));
    // Pylone mit Seilen tragen das Dach bei großen Arenen
    if (grand) {
      const corners: [number, number, number][] = [[ro.x0 - 4, ro.y0 - 4, 0], [ro.x1 + 4, ro.y0 - 4, 1], [ro.x0 - 4, ro.y1 + 4, 2], [ro.x1 + 4, ro.y1 + 4, 3]];
      const inn = { x0: PX0 - 6, y0: PY0 - 6, x1: PX1 + 6, y1: PY1 + 6 };
      for (const [x, y, i] of corners) {
        const top = roofH + 30;
        const [bx, by] = P(x, y, 0); const [tx, ty] = P(x, y, top);
        const ix = i % 2 ? inn.x1 : inn.x0, iy = i < 2 ? inn.y0 : inn.y1;
        const targets: [number, number][] = [[ix, iy], [i % 2 ? ro.x1 : ro.x0, iy], [ix, i < 2 ? ro.y0 : ro.y1]];
        add(x + y + (i === 3 ? 120 : i === 0 ? -2 : 60), (
          <g key={`py${i}`} pointerEvents="none">
            {targets.map(([a, b], k) => { const [px, py] = P(a, b, roofH); return <line key={k} x1={tx} y1={ty + 2} x2={px} y2={py} stroke="#d8dde3" strokeWidth={0.45} />; })}
            <path d={`M${bx - 1.6},${by} L${tx - 0.6},${ty} L${tx + 0.6},${ty} L${bx + 1.6},${by} Z`} fill="#eef1f4" stroke="#9aa3ad" strokeWidth={0.3} />
            <circle cx={tx} cy={ty} r={1.3} fill={night ? '#ff5a4f' : '#c9ced4'} style={night ? { filter: 'drop-shadow(0 0 2px #ff5a4f)' } : undefined} />
          </g>
        ));
      }
    }
    // Umlaufendes Dach mit lichtdurchlässigen Feldern, Flutlicht in der Dachkante
    const ri = 6;
    const inner = { x0: PX0 - ri, y0: PY0 - ri, x1: PX1 + ri, y1: PY1 + ri };
    const roofCov = coverFrac > 0.05;
    const membrane = grand ? '#f4f6f8' : '#e8ecf0';
    if (roofCov) add(PX1 + PY1 + 70, hot('dach', (
      <g pointerEvents="visiblePainted">
        <polygon points={pts([[ro.x0, ro.y0, roofH], [ro.x1, ro.y0, roofH], [inner.x1, inner.y0, roofH], [inner.x0, inner.y0, roofH]])} fill={membrane} opacity={0.88} />
        <polygon points={pts([[ro.x0, ro.y0, roofH], [inner.x0, inner.y0, roofH], [inner.x0, inner.y1, roofH], [ro.x0, ro.y1, roofH]])} fill={shade(membrane, -0.04)} opacity={0.88} />
        {grand && [0.25, 0.5, 0.75].map((t) => { const x = ro.x0 + (ro.x1 - ro.x0) * t; const [a, b] = P(x, ro.y0, roofH); const [c, d] = P(x, inner.y0, roofH); return <line key={`m${t}`} x1={a} y1={b} x2={c} y2={d} stroke="#c7cfd7" strokeWidth={0.5} pointerEvents="none" />; })}
        <polygon points={pts([[inner.x0, inner.y1, roofH], [inner.x1, inner.y1, roofH], [ro.x1, ro.y1, roofH], [ro.x0, ro.y1, roofH]])} fill="url(#sv-glass)" opacity={night ? 0.32 : 0.5} pointerEvents="none" />
        <polygon points={pts([[inner.x1, inner.y0, roofH], [ro.x1, ro.y0, roofH], [ro.x1, ro.y1, roofH], [inner.x1, inner.y1, roofH]])} fill="url(#sv-glass)" opacity={night ? 0.32 : 0.5} pointerEvents="none" />
        {[0.2, 0.4, 0.6, 0.8].map((t) => { const x = inner.x0 + (inner.x1 - inner.x0) * t; const [a, b] = P(x, inner.y1, roofH); const [c, d] = P(x + (x - 150) * 0.15, ro.y1, roofH); return <line pointerEvents="none" key={`t${t}`} x1={a} y1={b} x2={c} y2={d} stroke="#cfd6dd" strokeWidth={0.6} />; })}
        <path d={`M${pts([[inner.x0, inner.y0, roofH], [inner.x1, inner.y0, roofH], [inner.x1, inner.y1, roofH], [inner.x0, inner.y1, roofH]]).split(' ').join(' L')} Z`} fill="none" stroke={s.lights && night ? '#fff6c8' : '#f4f6f8'} strokeWidth={s.lights ? 1.6 : 1} />
        <path d={`M${pts([[ro.x0, ro.y1, roofH], [ro.x1, ro.y1, roofH], [ro.x1, ro.y0, roofH]]).split(' ').join(' L')}`} fill="none" stroke={grand ? seat : '#8c96a0'} strokeWidth={grand ? 1.8 : 1.2} style={grand && night ? { filter: `drop-shadow(0 0 2px ${seat})` } : undefined} />
        {[0.1, 0.35, 0.65, 0.9].map((t) => { const x = ro.x0 + (ro.x1 - ro.x0) * t; const [a, b] = P(x, ro.y1, roofH); const [c, d] = P(x, ro.y1, HS); return <line key={`s${t}`} x1={a} y1={b} x2={c} y2={d} stroke="#9aa3ad" strokeWidth={0.8} />; })}
        {[0.15, 0.5, 0.85].map((t) => { const y = ro.y0 + (ro.y1 - ro.y0) * t; const [a, b] = P(ro.x1, y, roofH); const [c, d] = P(ro.x1, y, HE); return <line key={`e${t}`} x1={a} y1={b} x2={c} y2={d} stroke="#9aa3ad" strokeWidth={0.8} />; })}
        {s.lights && night && <path d={`M${pts([[inner.x0, inner.y0, roofH], [inner.x1, inner.y0, roofH], [inner.x1, inner.y1, roofH], [inner.x0, inner.y1, roofH]]).split(' ').join(' L')} Z`} fill="none" stroke="#fffbe6" strokeWidth={4} opacity={0.35} />}
      </g>
    ), 'roofRing'));
    // Videowürfel über dem Mittelkreis oder Tafeln auf dem Dach
    if (s.board && grand) {
      const cz = roofH - 12;
      add(PX1 + PY1 + 65, hot('anzeige', (
        <g>
          {([[146, 136], [154, 136], [146, 144], [154, 144]] as const).map(([x, y], i) => { const [a, b] = P(x, y, cz + 7); const [c, d] = P(x + (x - 150) * 4, y + (y - 140) * 4, roofH); return <line key={i} x1={a} y1={b} x2={c} y2={d} stroke="#59616a" strokeWidth={0.35} />; })}
          <Box x={146} y={136} w={8} d={8} h={7} z={cz} top="#1b1f26" side="#2a2f37" />
          <FaceY x={146} y={144} z={cz + 6.6}><rect x={0.4} y={0.2} width={7.2} height={5.8} fill="#0b1626" /><text x={4} y={2.8} fontSize={1.9} fontWeight={900} textAnchor="middle" fill="#ffd34d">{club.short.slice(0, 6).toUpperCase()}</text><text x={4} y={5.2} fontSize={1.7} fontWeight={800} textAnchor="middle" fill="#7fd8ff">2:1</text></FaceY>
          <FaceX x={154} y={144} z={cz + 6.6}><rect x={0.4} y={0.2} width={7.2} height={5.8} fill="#0b1626" /><text x={4} y={3.8} fontSize={1.9} fontWeight={900} textAnchor="middle" fill={night ? '#ff7ad9' : '#4fd1ff'}>GOAL</text></FaceX>
        </g>
      ), 'cube'));
    } else if (s.board) add(PX1 + PY1 + 71, hot('anzeige', (
      <g>
        {([[PX0 - dW / 2, PY0 - dN / 2], [PX1 + dE / 2, PY1 + dS / 2]] as const).map(([x, y], i) => (
          <g key={i}>
            <Box x={x - 6} y={y - 1} w={12} d={2} h={7} z={roofH + 1} top="#2b2f36" side="#3a3f47" />
            <FaceY x={x - 6} y={y + 1} z={roofH + 8}><rect x={0.4} y={0.4} width={11.2} height={6.2} fill="#0d1a2b" /><text x={6} y={4.2} fontSize={2.6} fontWeight={800} textAnchor="middle" fill="#ffd34d">{club.short.slice(0, 8).toUpperCase()}</text></FaceY>
          </g>
        ))}
      </g>
    ), 'anzRoof'));
  }
  // Rampentürme an den Ecken eines Fußballtempels
  if (temple) {
    const tw: [number, number][] = [[conc.x0 - 4, conc.y0 - 4], [conc.x1 + 4, conc.y0 - 4], [conc.x0 - 4, conc.y1 + 4], [conc.x1 + 4, conc.y1 + 4]];
    tw.forEach(([x, y], i) => add(x + y + 0.8, hot('sitz', <Cyl x={x} y={y} r={5.2} h={roofH - 2} fill="#d7dadf" stripe="#9aa3ad" cap={seat} />, `tower${i}`)));
  }
  // Flutlichtmasten bei offenen Stadien
  const masts: [number, number][] = [[PX0 - dW - 4, PY0 - dN - 4], [PX1 + dE + 4, PY0 - dN - 4], [PX0 - dW - 4, PY1 + dS + 4], [PX1 + dE + 4, PY1 + dS + 4]];
  if (s.lights && !closed) masts.forEach(([x, y], i) => add(x + y + 0.5, hot('flutlicht', <Mast x={x} y={y} on={s.lights} night={night} />, `mast${i}`)));
  else if (!s.lights && clickable) add(masts[0][0] + masts[0][1], hot('flutlicht', <Plot x={masts[0][0] - 6} y={masts[0][1] - 6} w={10} d={10} label="Flutlicht" />, 'mastplot'));
  if (!s.board && clickable) add(conc.x0 + 140, hot('anzeige', <Plot x={conc.x0 - 14} y={132} w={10} d={14} label="Anzeigetafel" />, 'anzplot'));
  if (closed && coverFrac <= 0.05 && clickable) add(400, hot('dach', <Plot x={PX0 + 20} y={PY0 + 12} w={30} d={20} label="Dach" />, 'dachplot'));

  // ---------- Erlebniswelt rechts: Hotel, Museum, Fanwelt ----------
  const shopLvl = s.shop, mus = s.museum ?? 0, hotelLvl = s.hotel ?? 0;
  {
    // Hotelturm mit Lobby, ab Stufe 2 Zwillingsturm mit Skybridge und Hubschrauberlandeplatz
    const hx = 252, hy = 72, tw = 24, td = 18;
    const floors = [0, 10, 17][hotelLvl];
    const hh = floors * 3.3;
    if (hotelLvl > 0) { shadow(hx, hy, tw, td, hh); if (hotelLvl >= 2) shadow(hx + 30, hy + 4, 14, 12, 40); }
    add(hx + hy + 44, hot('hotel', hotelLvl === 0 ? <Plot x={hx} y={hy} w={tw} d={td} label="Hotel" /> : (
      <g>
        {hotelLvl >= 2 && <>
          <Box x={hx + 30} y={hy + 4} w={14} d={12} h={40} top="#e3edf3" side="#cfdde6" />
          <FaceY x={hx + 30} y={hy + 16} z={40}><Windows w={14} h={40} cols={4} rows={12} lit={night} col="#86b2cc" /></FaceY>
          <FaceX x={hx + 44} y={hy + 16} z={40}><Windows w={12} h={40} cols={3} rows={12} lit={night} col="#7aa6c2" /></FaceX>
          <Box x={hx + tw} y={hy + 7} w={6} d={4} h={3} z={30} top="#cfe6f2" side="#a9cfe3" />
        </>}
        <Box x={hx} y={hy} w={tw} d={td} h={hh} top="#e9e4dc" side="#f4f1ec" />
        <FaceY x={hx} y={hy + td} z={hh}><Windows w={tw} h={hh} cols={6} rows={floors} lit={night} col="#8db6cf" /><rect x={0} y={0} width={tw} height={1.4} fill={seat} /></FaceY>
        <FaceX x={hx + tw} y={hy + td} z={hh}><Windows w={td} h={hh} cols={5} rows={floors} lit={night} col="#7aa6c2" /></FaceX>
        <Box x={hx - 0.5} y={hy - 0.5} w={tw + 1} d={td + 1} h={3.2} z={hh} top={shade(seat, -0.2)} side={seat} />
        <FaceY x={hx} y={hy + td + 0.5} z={hh + 3}><text x={tw / 2} y={2.4} fontSize={2.4} fontWeight={900} textAnchor="middle" fill={night ? '#fff6d5' : seat2} style={night ? { filter: 'drop-shadow(0 0 1px #ffd970)' } : undefined}>{club.short.toUpperCase().slice(0, 12)} HOTEL</text></FaceY>
        {hotelLvl >= 2 && (() => { const [cx, cy] = P(hx + tw / 2, hy + td / 2, hh + 3.3); return <g><ellipse cx={cx} cy={cy} rx={8} ry={4.6} fill="#3a4250" /><ellipse cx={cx} cy={cy} rx={6.2} ry={3.6} fill="none" stroke="#f4c430" strokeWidth={0.5} /><text x={cx} y={cy + 1.2} fontSize={3.4} fontWeight={900} textAnchor="middle" fill="#fff">H</text></g>; })()}
        <Box x={hx - 4} y={hy + td} w={tw + 8} d={8} h={6} top="#d9d3c8" side="#e8f3f9" />
        <FaceY x={hx - 4} y={hy + td + 8} z={6}><rect x={1} y={1.2} width={tw + 6} height={4.6} fill={night ? '#ffe2a0' : '#bfe0f2'} /><rect x={(tw + 8) / 2 - 3} y={2.4} width={6} height={3.6} fill="#2c3440" /></FaceY>
        <Box x={hx + tw / 2 - 5} y={hy + td + 8} w={10} d={4} h={0.6} z={5} top={seat} side={seat} />
      </g>
    )));
    // Museum: Glaskubus, ab Stufe 2 Hall of Fame mit Kristalldach und Pokal-Skulptur
    const mx = 292, my = 114;
    const mw = mus >= 2 ? 32 : 24, md = mus >= 2 ? 28 : 22, mh = mus >= 2 ? 16 : 12;
    if (mus > 0) shadow(mx, my, mw, md, mh);
    add(mx + my + mw + md, hot('museum', mus === 0 ? <Plot x={mx} y={my} w={22} d={20} label="Museum" /> : (
      <g>
        <Box x={mx} y={my} w={mw} d={md} h={mh} top="#d6e6f2" side="#9cc2dd" />
        <FaceY x={mx} y={my + md} z={mh}><Windows w={mw} h={mh} cols={Math.round(mw / 3)} rows={3} col="#7fb0d4" lit={night} /><rect x={0} y={0} width={mw} height={2} fill={seat} /></FaceY>
        <FaceX x={mx + mw} y={my + md} z={mh}><rect x={1} y={2.6} width={md - 2} height={4.2} fill="rgba(10,20,35,.8)" /><text x={md / 2} y={5.8} fontSize={3} fontWeight={900} textAnchor="middle" fill={night ? '#ffe7a8' : '#ffffff'}>{mus >= 2 ? 'HALL OF FAME' : 'MUSEUM'}</text></FaceX>
        {mus >= 2 && <>
          <polygon points={pts([[mx + 4, my + 4, mh], [mx + mw - 4, my + 4, mh], [mx + mw / 2, my + md / 2, mh + 11]])} fill="rgba(200,230,250,.85)" stroke="#7fb0d4" strokeWidth={0.4} />
          <polygon points={pts([[mx + mw - 4, my + 4, mh], [mx + mw - 4, my + md - 4, mh], [mx + mw / 2, my + md / 2, mh + 11]])} fill="rgba(150,200,235,.9)" stroke="#7fb0d4" strokeWidth={0.4} />
          <polygon points={pts([[mx + 4, my + md - 4, mh], [mx + mw - 4, my + md - 4, mh], [mx + mw / 2, my + md / 2, mh + 11]])} fill="rgba(175,215,242,.9)" stroke="#7fb0d4" strokeWidth={0.4} style={night ? { filter: 'drop-shadow(0 0 2px #ffe7a8)' } : undefined} />
        </>}
      </g>
    )));
    if (mus >= 2) add(mx - 6 + my + md + 10, <Trophy key="trophy" x={mx - 6} y={my + md + 6} s={1.1} />);
    // Fanshop, ab Stufe 3 große Fanwelt mit Riesentrikot
    const sx = 238, sy = 156;
    const sd = [[0, 0, 0], [16, 12, 6], [28, 16, 9], [44, 24, 13]][shopLvl];
    if (shopLvl > 0) shadow(sx, sy, sd[0], sd[1], sd[2]);
    add(sx + sy + 10, hot('fanshop', shopLvl === 0 ? <Plot x={sx} y={sy} w={24} d={16} label="Fanshop" /> : (
      <g>
        <Box x={sx} y={sy} w={sd[0]} d={sd[1]} h={sd[2]} top={shade(seat, 0.1)} side="#ece8e0" />
        <Box x={sx - 0.5} y={sy - 0.5} w={sd[0] + 1} d={sd[1] + 1} h={1.4} z={sd[2]} top={seat} side={seat} />
        <FaceY x={sx} y={sy + sd[1]} z={sd[2]}>
          <rect x={1} y={sd[2] * 0.48} width={sd[0] - 2} height={sd[2] * 0.48} fill={night ? '#ffe9b8' : '#bfe3f7'} opacity={0.95} />
          <text x={sd[0] / 2} y={sd[2] * 0.36} fontSize={Math.min(3.8, sd[2] * 0.3)} fontWeight={900} textAnchor="middle" fill={seat2 === seat ? '#fff' : seat2}>{shopLvl === 3 ? 'FANWELT' : 'FANSHOP'}</text>
        </FaceY>
        {shopLvl >= 3 && <FaceX x={sx + sd[0]} y={sy + sd[1]} z={sd[2]}>
          <g transform={`translate(${sd[1] / 2},${sd[2] * 0.5})`}>
            <path d="M-5,-4.5 l2.4,-1.6 h5.2 l2.4,1.6 l2,2.6 l-2,1.4 l-1,-1 v6.4 h-8 v-6.4 l-1,1 l-2,-1.4 z" fill={seat} stroke={seat2} strokeWidth={0.4} />
            <text x={0} y={2} fontSize={3.6} fontWeight={900} textAnchor="middle" fill={seat2}>10</text>
          </g>
        </FaceX>}
      </g>
    )));
    if (shopLvl >= 2 || mus || hotelLvl) add(conc.x1 + 150, <g key="bridge"><Box x={conc.x1 - 2} y={140} w={Math.max(4, sx - conc.x1 + 2)} d={4} h={3.2} z={6} top="#dbe7ef" side={night ? '#ffe2a0' : '#9fc1d8'} /><Box x={(conc.x1 + sx) / 2} y={140} w={1.2} d={1.2} h={6} top="#9aa3ad" /></g>);
  }

  // ---------- Gastronomie links mit Biergarten ----------
  {
    const x = 14, y = 92;
    const lvl = s.food;
    let el: React.ReactNode;
    if (lvl === 0) el = <Plot x={x} y={y} w={24} d={18} label="Gastronomie" />;
    else if (lvl === 1) el = (
      <g>
        <Box x={x + 4} y={y + 4} w={11} d={7} h={5} top="#f4e3c3" side="#efe6d6" />
        <FaceY x={x + 4} y={y + 11} z={5}><text x={5.5} y={2.6} fontSize={2.4} fontWeight={800} textAnchor="middle" fill="#a8432a">IMBISS</text></FaceY>
        {[[x + 19, y + 6], [x + 19, y + 13], [x + 8, y + 15]].map(([ux, uy], i) => { const [a, b] = P(ux, uy, 5); const [c, d] = P(ux, uy, 0); return <g key={i}><line x1={c} y1={d} x2={a} y2={b} stroke="#555" strokeWidth={0.4} /><ellipse cx={a} cy={b} rx={4} ry={2} fill={i % 2 ? '#d94b3d' : '#f2f2f2'} /></g>; })}
      </g>
    );
    else {
      const w = lvl === 2 ? 24 : 34, d = lvl === 2 ? 16 : 20, h = lvl === 2 ? 8 : 11;
      shadow(x, y, w, d, h);
      el = (
        <g>
          {lvl === 3 && <><Flat x={x} y={y + d} w={w} d={16} fill="#c9a77c" />
            {Array.from({ length: 8 }, (_, i) => <Box key={i} x={x + 2 + (i % 4) * 8} y={y + d + 3 + Math.floor(i / 4) * 6} w={6} d={1.6} h={1.2} top="#8a5a3c" />)}
            {Array.from({ length: 6 }, (_, i) => { const [a, b] = P(x + 2 + i * 6, y + d + 15, 5); return <circle key={`l${i}`} cx={a} cy={b} r={0.6} fill={night ? '#ffe39a' : '#f2f2f2'} style={night ? { filter: 'drop-shadow(0 0 1.5px #ffd970)' } : undefined} />; })}
            <Tree x={x + w + 3} y={y + d + 6} s={0.9} tone={1} /><Tree x={x + w + 3} y={y + d + 14} s={0.8} tone={2} /></>}
          <Box x={x} y={y} w={w} d={d} h={h} top="#8a5a3c" side="#efe6d6" />
          {lvl === 3 && <polygon points={pts([[x, y, h], [x + w, y, h], [x + w, y + d / 2, h + 5], [x, y + d / 2, h + 5]])} fill="#6f4630" />}
          {lvl === 3 && <polygon points={pts([[x, y + d / 2, h + 5], [x + w, y + d / 2, h + 5], [x + w, y + d, h], [x, y + d, h]])} fill="#8a5a3c" />}
          <FaceY x={x} y={y + d} z={h}>
            <rect x={2} y={h * 0.5} width={w - 4} height={h * 0.45} fill="#ffe7b0" opacity={night ? 1 : 0.75} />
            <text x={w / 2} y={h * 0.38} fontSize={Math.min(3.6, h * 0.33)} fontWeight={800} textAnchor="middle" fill="#5a3320">{lvl === 3 ? 'VEREINSHEIM' : 'RESTAURANT'}</text>
          </FaceY>
          {[[x + 4, y + d + 2.5], [x + 12, y + d + 2.5], [x + 20, y + d + 2.5]].map(([ux, uy], i) => { const [a, b] = P(ux, uy, 4.5); const [c, dd] = P(ux, uy, 0); return <g key={i}><line x1={c} y1={dd} x2={a} y2={b} stroke="#555" strokeWidth={0.4} /><ellipse cx={a} cy={b} rx={3.4} ry={1.7} fill={i % 2 ? seat : '#f2f2f2'} /></g>; })}
        </g>
      );
    }
    add(x + y + 24, hot('gastro', el));
  }

  // ---------- Trainingsgelände hinten rechts mit Leistungszentrum und Reha ----------
  {
    const nP = train + 1;
    const pitchesT = Array.from({ length: nP }, (_, i) => [134 + i * 38, 8] as const);
    const bh = train >= 3 ? 12 : train >= 2 ? 9 : 6;
    if (train > 0) shadow(140, 42, bw, 16, bh);
    const el = (
      <g>
        {pitchesT.map(([x, y], i) => (
          <g key={i}>
            <Flat x={x} y={y} w={34} d={24} fill={i % 2 ? '#5aa04a' : '#62a850'} />
            {Array.from({ length: 6 }, (_, k) => <Flat key={k} x={x + k * 5.66} y={y} w={2.83} d={24} fill="rgba(255,255,255,.05)" />)}
            <Flat x={x + 1.5} y={y + 1.5} w={31} d={21} fill="none" stroke="rgba(255,255,255,.85)" sw={0.5} />
            <line x1={P(x + 17, y + 1.5)[0]} y1={P(x + 17, y + 1.5)[1]} x2={P(x + 17, y + 22.5)[0]} y2={P(x + 17, y + 22.5)[1]} stroke="rgba(255,255,255,.85)" strokeWidth={0.5} />
            <Box x={x + 0.6} y={y + 10} w={0.6} d={4} h={1.6} top="#fff" /><Box x={x + 32.8} y={y + 10} w={0.6} d={4} h={1.6} top="#fff" />
            {matchday && i === 0 && Array.from({ length: 8 }, (_, k) => { const [a, b] = P(x + 6 + (k % 4) * 7, y + 6 + Math.floor(k / 4) * 10, 1.2); return <circle key={k} cx={a} cy={b} r={0.9} fill={k % 2 ? seat : '#fff'} />; })}
          </g>
        ))}
        {train > 0 && <>
          <Box x={140} y={42} w={bw} d={16} h={bh} top={train >= 3 ? '#cfe2ec' : '#dfe5ea'} side={train >= 3 ? '#e4f1f7' : '#f3f3f0'} />
          <FaceY x={140} y={58} z={bh}>{train >= 3 ? <><rect x={0.5} y={0.5} width={bw - 1} height={bh - 1} fill={night ? '#ffe2a0' : '#9fcbe3'} opacity={0.9} />{Array.from({ length: Math.floor(bw / 4) }, (_, i) => <rect key={i} x={i * 4 + 3.6} y={0} width={0.5} height={bh} fill="#e9f2f7" />)}</> : <Windows w={bw} h={bh} cols={Math.round(bw / 4)} rows={train >= 2 ? 2 : 1} lit={night} col="#9ec3da" />}</FaceY>
          <FaceX x={140 + bw} y={58} z={bh}><text x={8} y={3.6} fontSize={train >= 3 ? 2 : 2.6} fontWeight={900} textAnchor="middle" fill="#3c4a57">{train >= 3 ? 'LEISTUNGSZENTRUM' : 'TRAINING'}</text></FaceX>
          {train >= 3 && <Flat x={142} y={44} w={bw - 4} d={12} z={bh} fill="#7fb66a" />}
        </>}
        {train >= 3 && <><Box x={232} y={40} w={32} d={22} h={9} top="#c8d3dc" side="#e9edf0" /><polygon points={pts([[232, 40, 9], [264, 40, 9], [264, 51, 14], [232, 51, 14]])} fill="#b7c4cf" /><polygon points={pts([[232, 51, 14], [264, 51, 14], [264, 62, 9], [232, 62, 9]])} fill="#d3dde5" /></>}
      </g>
    );
    add(60, hot('trainingszentrum', train === 0 ? <g>{el}<Plot x={140} y={42} w={22} d={14} label="Trainingszentrum" /></g> : el));
    // Reha- und Fitnesszentrum mit Therapiebecken
    const reha = s.reha ?? 0;
    const rx = rehaX, ry = 44, rw = reha >= 2 ? 22 : 14;
    if (reha > 0) shadow(rx, ry, rw, 12, 7);
    add(rx + ry + 5, hot('reha', reha === 0 ? <Plot x={rx} y={ry} w={16} d={12} label="Reha-Zentrum" /> : (
      <g>
        {reha >= 2 && <><Flat x={rx} y={ry + 13} w={18} d={7} fill="#5fb8e6" stroke="#fff" sw={0.6} /><Flat x={rx + 2} y={ry + 14.5} w={14} d={4} fill="#8fd3f2" opacity={0.7} /></>}
        <Box x={rx} y={ry} w={rw} d={12} h={7} top="#e6f2f0" side="#d4ebe7" />
        <FaceY x={rx} y={ry + 12} z={7}><rect x={1} y={2.4} width={rw - 2} height={3.8} fill={night ? '#c9fff4' : '#8fd1c8'} /><text x={rw / 2} y={2} fontSize={1.9} fontWeight={900} textAnchor="middle" fill="#1e5b54">REHA</text></FaceY>
      </g>
    )));
  }

  // ---------- Nachwuchsleistungszentrum hinten links ----------
  {
    const lvl = s.youthCenter;
    if (lvl > 0) shadow(50, 14, lvl >= 2 ? 22 : 14, lvl >= 2 ? 16 : 10, lvl >= 2 ? 9 : 5);
    const el = lvl === 0 ? <Plot x={24} y={18} w={30} d={22} label="Jugendzentrum" /> : (
      <g>
        <Flat x={12} y={12} w={32} d={22} fill="#68a84f" />
        <Flat x={13.5} y={13.5} w={29} d={19} fill="none" stroke="rgba(255,255,255,.85)" sw={0.5} />
        {lvl >= 3 && <>
          <Flat x={12} y={38} w={32} d={22} fill="#62a24b" /><Flat x={13.5} y={39.5} w={29} d={19} fill="none" stroke="rgba(255,255,255,.85)" sw={0.5} />
          <Prism x0={12} y0={7} x1={44} y1={11.5} h={[4.5, 4.5, 1, 1]} top={seat} side="#9aa1a8" />
          <Box x={12} y={6} w={32} d={1.2} h={1.2} z={5.6} top="rgba(225,230,236,.9)" side="#8c96a0" />
        </>}
        {matchday && Array.from({ length: 10 }, (_, k) => { const [a, b] = P(16 + (k % 5) * 5.5, 16 + Math.floor(k / 5) * 12, 1); return <circle key={k} cx={a} cy={b} r={0.8} fill={k % 3 ? '#ffd34d' : seat} />; })}
        <Box x={50} y={14} w={lvl >= 2 ? 22 : 14} d={lvl >= 2 ? 16 : 10} h={lvl >= 2 ? 9 : 5} top="#e7c98f" side="#f6efe2" />
        <FaceY x={50} y={lvl >= 2 ? 30 : 24} z={lvl >= 2 ? 9 : 5}><Windows w={lvl >= 2 ? 22 : 14} h={lvl >= 2 ? 9 : 5} cols={lvl >= 2 ? 6 : 4} rows={lvl >= 2 ? 2 : 1} lit={night} col="#b9d3e2" /></FaceY>
        <FaceX x={lvl >= 2 ? 72 : 64} y={lvl >= 2 ? 30 : 24} z={lvl >= 2 ? 9 : 5}><text x={(lvl >= 2 ? 16 : 10) / 2} y={3} fontSize={lvl >= 2 ? 2.8 : 2} fontWeight={800} textAnchor="middle" fill="#7a5320">{lvl >= 3 ? 'NLZ' : 'JUGEND'}</text></FaceX>
        {lvl >= 2 && <House x={50} y={38} w={18} d={10} h={7} roof="#a4452f" wall="#f1e6d4" />}
      </g>
    );
    add(70, hot('jugendzentrum', el));
  }

  // ---------- Stadtrand und Bäume ----------
  const houses: [number, number][] = [[2, 236], [2, 252], [2, 268], [2, 284], [18, 292], [324, 2], [308, 2], [292, 2]];
  houses.forEach(([x, y], i) => add(x + y, <House key={`h${i}`} x={x} y={y} w={10} d={9} h={5 + (i % 3)} roof={['#a4452f', '#6b4c3b', '#8a3b2b'][i % 3]} wall={['#f1e6d4', '#e8e2d8', '#efe9df'][i % 3]} />));
  const occupied = (x: number, y: number) =>
    (x > conc.x0 - 14 && x < conc.x1 + 14 && y > conc.y0 - 14 && y < plazaY1 + 4) ||
    (x > 10 && x < 72 && y > 86 && y < 140) || (x > 6 && x < 80 && y > 4 && y < 66) || (x > 128 && x < 300 && y > 4 && y < 68) ||
    (x > 226 && x < 336 && y > 64 && y < 190) || (y > 210 && y < GY) || (x > 286 && y < 14);
  for (let i = 0; i < 110; i++) {
    const t = rnd(`t${i}`);
    const u = rnd(`u${i}`);
    let x: number; let y: number;
    const edge = i % 6;
    if (edge === 0) { x = 3 + u * 8; y = 70 + t * 150; }
    else if (edge === 1) { x = 90 + t * 200; y = 2 + u * 5; }
    else if (edge === 2) { x = 300 + u * 36; y = 192 + t * 16; }
    else if (edge === 3) { x = 84 + t * 40; y = 66 + u * 12; }
    else if (edge === 4) { x = 20 + t * 50; y = 146 + u * 60; }
    else { x = 226 + t * 110; y = 192 + u * 16; }
    if (occupied(x, y)) continue;
    add(x + y, <Tree key={`tr${i}`} x={x} y={y} s={0.75 + rnd(`s${i}`) * 0.5} tone={i} />);
  }

  // ---------- Laufende Baustellen ----------
  s.builds.forEach((b) => {
    const [x, y] = anchors[b.kind];
    add(x + y + 100, <Crane key={`cr-${b.kind}`} x={x} y={y} label={`Bau · noch ${b.left} W.`} />);
  });

  items.sort((a, b) => a.key - b.key);

  // ---------- Rasen, Banden, Spieler ----------
  const pc = ['#8b9a4c', '#7aa04a', '#5ea04a', '#4a9a48', '#3e9447', '#358f46'][Math.max(0, Math.min(5, s.pitch))];
  const stripes: React.ReactNode[] = [];
  for (let i = 0; i < 10; i++) stripes.push(<Flat key={i} x={PX0 + i * 7} y={PY0} w={7} d={PY1 - PY0} fill={i % 2 ? shade(pc, 0.07) : pc} />);
  const patches = s.pitch <= 2 ? Array.from({ length: (3 - s.pitch) * 4 }, (_, i) => [PX0 + 6 + rnd(`p${i}`) * 58, PY0 + 4 + rnd(`q${i}`) * 38] as const) : [];
  const circle = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return P(150 + Math.cos(a) * 6.5, 140 + Math.sin(a) * 6.5).join(','); }).join(' ');
  const boardCols: [string, string][] = (club.boards ?? []).length ? (club.boards ?? []).map((b) => b.col) : [[seat, seat2]];
  const boardsN: React.ReactNode[] = [];
  const boardsW: React.ReactNode[] = [];
  for (let i = 0; i < 10; i++) {
    const c = boardCols[i % boardCols.length];
    const x = PX0 + 2 + i * 6.6;
    boardsN.push(<g key={`bn${i}`}><Box x={x} y={PY0 - 2.2} w={6.2} d={0.4} h={1.3} top={c[0]} side={c[0]} /><FaceY x={x} y={PY0 - 1.8} z={1.3}><rect x={1.2} y={0.45} width={3.8} height={0.4} fill={c[1]} /></FaceY></g>);
  }
  for (let i = 0; i < 7; i++) {
    const c = boardCols[(i + 3) % boardCols.length];
    const y = PY0 + 2 + i * 6.2;
    boardsW.push(<g key={`bw${i}`}><Box x={PX0 - 2.2} y={y} w={0.4} d={5.8} h={1.3} top={c[0]} side={c[0]} /><FaceX x={PX0 - 1.8} y={y + 5.8} z={1.3}><rect x={1.2} y={0.45} width={3.4} height={0.4} fill={c[1]} /></FaceX></g>);
  }
  const players = matchday ? (() => {
    const xy = [[5, 50], [25, 15], [20, 38], [20, 62], [25, 85], [48, 15], [44, 40], [44, 60], [48, 85], [70, 40], [70, 60]];
    const out: React.ReactNode[] = [];
    xy.forEach(([dx, dy], i) => {
      const [a, b] = P(PX0 + dx * 0.34, PY0 + 3 + dy * 0.4, 0.9);
      out.push(<circle key={`h${i}`} cx={a} cy={b} r={0.95} fill={seat} stroke={seat2} strokeWidth={0.25} />);
      const [c, d] = P(PX1 - dx * 0.34, PY1 - 3 - dy * 0.4, 0.9);
      out.push(<circle key={`a${i}`} cx={c} cy={d} r={0.95} fill="#f4f4f4" stroke="#333" strokeWidth={0.25} />);
    });
    const [ba, bb] = P(152, 138, 0.8);
    out.push(<circle key="ball" cx={ba} cy={bb} r={0.55} fill="#fff" stroke="#111" strokeWidth={0.2} />);
    return out;
  })() : null;

  // ---------- Parkplätze ----------
  const lots: [number, number, number, number][] = s.parking === 0 ? [] : s.parking === 1 ? [[26, 222, 62, 44]] : [[26, 222, 62, 44], [222, 222, 62, 44]];
  const garage = s.parking >= 3;
  if (garage) lots.forEach(([x, y, w, d]) => shadow(x + 4, y + 4, w - 8, d - 8, 13));

  const searchlights = night && cap >= 80000;
  const [vx, vy, vw, vh] = vb;
  const zoomedIn = vw < FULL[2] - 1;
  const info = focus && interactive ? facilityInfo(g, club, focus) : null;
  const fountainY = conc.y1 + (plazaY1 - conc.y1) * 0.55;
  return (
    <div ref={boxRef} className={`sv${night ? ' night' : ''}${big ? ' big' : ''}${zoomedIn ? ' zoomed' : ''}${info ? ' has-detail' : ''}${compact ? ' compact' : ''}`} data-testid="stadium-view">
      <svg ref={svgRef} viewBox={`${vx.toFixed(2)} ${vy.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`} preserveAspectRatio={compact ? 'xMidYMid slice' : 'xMidYMid meet'} role="img" aria-label={`Ansicht von ${s.name} mit ${cap.toLocaleString('de-DE')} Plätzen`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onClick={() => { if (!dragged.current && focus) closeFocus(); }}>
        <defs>
          <radialGradient id="sv-glow"><stop offset="0" stopColor="#fffbe6" stopOpacity=".95" /><stop offset=".35" stopColor="#fff2b0" stopOpacity=".45" /><stop offset="1" stopColor="#fff2b0" stopOpacity="0" /></radialGradient>
          <radialGradient id="sv-pitchglow"><stop offset="0" stopColor="#fff7d1" stopOpacity=".55" /><stop offset="1" stopColor="#fff7d1" stopOpacity="0" /></radialGradient>
          <linearGradient id="sv-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={night ? '#070f2a' : '#9fd0f0'} /><stop offset=".6" stopColor={night ? '#1a2a58' : '#d9eefa'} /><stop offset="1" stopColor={night ? '#2b2f5e' : '#f3f9fc'} /></linearGradient>
          <linearGradient id="sv-ground" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a6d27c" /><stop offset=".5" stopColor="#93c46c" /><stop offset="1" stopColor="#7fb35c" /></linearGradient>
          <linearGradient id="sv-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff1a8" /><stop offset=".45" stopColor="#f4c430" /><stop offset="1" stopColor="#a87a06" /></linearGradient>
          <linearGradient id="sv-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".5" stopColor="#d6ecf7" /><stop offset="1" stopColor="#a9cfe6" /></linearGradient>
          <linearGradient id="sv-beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#fffbe6" stopOpacity=".55" /><stop offset="1" stopColor="#fffbe6" stopOpacity="0" /></linearGradient>
          <pattern id={`sv-crowd-${pid}`} width="3.2" height="2.4" patternUnits="userSpaceOnUse">
            <circle cx="0.6" cy="0.6" r="0.5" fill={seat} /><circle cx="2.2" cy="0.8" r="0.5" fill={seat2} /><circle cx="1.4" cy="1.8" r="0.5" fill="#e7d3c0" /><circle cx="2.9" cy="2" r="0.45" fill={seat} />
          </pattern>
          <pattern id={`sv-fans-${pid}`} width="2.4" height="2" patternUnits="userSpaceOnUse">
            <circle cx="0.5" cy="0.5" r="0.5" fill={seat} /><circle cx="1.7" cy="0.6" r="0.5" fill={seat} /><circle cx="1.1" cy="1.5" r="0.5" fill={seat2} />
          </pattern>
          <pattern id={`sv-skin-${pid}`} width="5" height="3.4" patternUnits="userSpaceOnUse">
            <rect width="5" height="3.4" fill={shade(seat, night ? -0.1 : -0.45)} />
            <path d="M0,1.7 L2.5,0.1 L5,1.7 L2.5,3.3 Z" fill={night ? shade(seat, 0.25) : seat} opacity={night ? 1 : 0.92} />
            <path d="M0,1.7 L2.5,0.1 L5,1.7 L2.5,3.3 Z" fill="none" stroke={shade(seat, 0.55)} strokeWidth="0.22" />
          </pattern>
        </defs>
        <rect x={-400} y={-120} width={800} height={600} fill="url(#sv-sky)" />
        {/* Gelände */}
        <polygon points={pts([[0, 0, 0], [GX, 0, 0], [GX, GY, 0], [0, GY, 0]])} fill="url(#sv-ground)" />
        <polygon points={pts([[0, GY, 0], [GX, GY, 0], [GX, GY, -8], [0, GY, -8]])} fill="#6b5a43" />
        <polygon points={pts([[GX, 0, 0], [GX, GY, 0], [GX, GY, -8], [GX, 0, -8]])} fill="#5a4a36" />
        <polygon points={pts([[0, GY, -2.2], [GX, GY, -2.2], [GX, GY, -3], [0, GY, -3]])} fill="#4f402f" />
        {/* Wege, Vorplatz und Erlebnisplatz */}
        <Flat x={conc.x0} y={conc.y0} w={conc.x1 - conc.x0} d={conc.y1 - conc.y0} fill="#ddd7ca" />
        <Flat x={conc.x0 - 3} y={conc.y0 - 3} w={conc.x1 - conc.x0 + 6} d={conc.y1 - conc.y0 + 6} fill="none" stroke="#cfc8b8" sw={1.2} />
        <Flat x={grand ? 118 : 132} y={plazaY0} w={grand ? 64 : 36} d={plazaY1 - plazaY0} fill="#d3ccbd" />
        {grand && Array.from({ length: 8 }, (_, i) => <Flat key={`pl${i}`} x={118} y={plazaY0 + i * ((plazaY1 - plazaY0) / 8)} w={64} d={0.3} fill="#c4bcab" />)}
        <Flat x={146} y={plazaY1} w={8} d={rY - plazaY1} fill="#8d8f93" />
        <Flat x={10} y={136} w={conc.x0 - 10} d={3} fill="#ddd7ca" />
        <Flat x={60} y={60} w={4} d={conc.y0 - 60} fill="#ddd7ca" />
        <Flat x={180} y={62} w={4} d={conc.y0 - 62} fill="#ddd7ca" />
        <Flat x={conc.x1} y={150} w={234 - conc.x1} d={4} fill="#ddd7ca" />
        {(hotelLvl > 0 || mus > 0 || shopLvl >= 2) && <Flat x={234} y={66} w={98} d={124} fill="#e2dccd" opacity={0.85} />}
        {/* Parkplätze und Parkhäuser */}
        {hot('parken', (
          <g>
            {s.parking === 0 && <><Flat x={60} y={226} w={40} d={30} fill="#b9b07c" />{[0, 1, 2, 3, 4].map((i) => <Car key={i} x={64 + i * 7} y={234 + (i % 2) * 8} col={CAR_COLS[Math.floor(rnd(`c0${i}`) * 10)]} rot />)}</>}
            {lots.map(([x, y, w, d], li) => {
              const per = Math.floor(w / 4.8);
              return garage ? (
                <g key={li}>
                  {[0, 1, 2, 3].map((k) => <Box key={k} x={x + 4} y={y + 4} w={w - 8} d={d - 8} h={k === 3 ? 0.8 : 3.4} z={k * 3.4} top={k === 3 ? '#7b8087' : '#9aa0a7'} side={k % 2 ? '#c9ced4' : '#b9bfc6'} />)}
                  <FaceY x={x + 4} y={y + d - 4} z={13}>{[0, 1, 2].map((k) => <rect key={k} x={1} y={1.2 + k * 3.4} width={w - 10} height={1.6} fill={night ? '#ffe39a' : '#3b4048'} opacity={0.75} />)}</FaceY>
                  <g transform="translate(0,-11)">{Array.from({ length: per * 2 }, (_, k) => rnd(`gc${li}-${k}`) < 0.75 ? <Car key={k} x={x + 6 + (k % per) * ((w - 14) / per)} y={k < per ? y + 7 : y + d - 13} col={CAR_COLS[Math.floor(rnd(`gcc${li}-${k}`) * 10)]} rot /> : null)}</g>
                  <g transform={`translate(${P(x + w - 4, y + 4, 16)[0]},${P(x + w - 4, y + 4, 16)[1]})`}><rect x={-3.5} y={-3.5} width={7} height={7} rx={1.4} fill="#1f5fae" stroke="#fff" strokeWidth={0.4} /><text x={0} y={2.2} fontSize={5} fontWeight={900} textAnchor="middle" fill="#fff">P</text></g>
                </g>
              ) : (
                <g key={li}>
                  <Flat x={x} y={y} w={w} d={d} fill="#6d7177" />
                  {Array.from({ length: per }, (_, k) => <line key={k} x1={P(x + 2 + k * 4.8, y + 2)[0]} y1={P(x + 2 + k * 4.8, y + 2)[1]} x2={P(x + 2 + k * 4.8, y + 10)[0]} y2={P(x + 2 + k * 4.8, y + 10)[1]} stroke="#e8e8e8" strokeWidth={0.35} />)}
                  {Array.from({ length: per }, (_, k) => <line key={`b${k}`} x1={P(x + 2 + k * 4.8, y + d - 12)[0]} y1={P(x + 2 + k * 4.8, y + d - 12)[1]} x2={P(x + 2 + k * 4.8, y + d - 2)[0]} y2={P(x + 2 + k * 4.8, y + d - 2)[1]} stroke="#e8e8e8" strokeWidth={0.35} />)}
                  {Array.from({ length: per * 2 }, (_, k) => rnd(`car${li}-${k}`) < (matchday ? 0.9 : 0.35) ? <Car key={k} x={x + 3 + (k % per) * 4.8} y={k < per ? y + 3.5 : y + d - 11} col={CAR_COLS[Math.floor(rnd(`cc${li}-${k}`) * 10)]} rot /> : null)}
                  <g transform={`translate(${P(x + 3, y + d / 2)[0]},${P(x + 3, y + d / 2)[1]})`}><rect x={-3} y={-3} width={6} height={6} rx={1.2} fill="#1f5fae" /><text x={0} y={2} fontSize={4.4} fontWeight={800} textAnchor="middle" fill="#fff">P</text></g>
                </g>
              );
            })}
            {s.parking < 2 && clickable && <Plot x={s.parking === 0 ? 26 : 222} y={226} w={36} d={28} label="Parkplatz" />}
          </g>
        ), 'park')}
        {/* Straße */}
        {hot('strasse', (
          <g>
            <Flat x={0} y={rY} w={GX} d={roadW} fill={s.road === 0 ? '#8a8172' : '#4d5156'} />
            {s.road === 1 && Array.from({ length: 34 }, (_, i) => <Flat key={i} x={i * 10 + 2} y={rY + roadW / 2 - 0.3} w={5} d={0.6} fill="#f2f2f2" />)}
            {s.road >= 1 && <><Flat x={0} y={rY + 0.6} w={GX} d={0.4} fill="#f2f2f2" /><Flat x={0} y={rY + roadW - 1} w={GX} d={0.4} fill="#f2f2f2" /></>}
            {s.road === 2 && <>
              <Flat x={0} y={rY + roadW / 2 - 1.2} w={GX} d={2.4} fill="#6f9a52" />
              {Array.from({ length: 34 }, (_, i) => <React.Fragment key={i}><Flat x={i * 10 + 2} y={rY + roadW / 4 - 0.3} w={5} d={0.6} fill="#f2f2f2" /><Flat x={i * 10 + 6} y={rY + roadW * 0.75 - 0.3} w={5} d={0.6} fill="#f2f2f2" /></React.Fragment>)}
              <polygon points={pts([[100, rY, 0], [146, rY - 14, 0], [146, rY - 8, 0], [112, rY, 0]])} fill="#4d5156" />
              <polygon points={pts([[200, rY, 0], [154, rY - 14, 0], [154, rY - 8, 0], [188, rY, 0]])} fill="#4d5156" />
              <Box x={178} y={rY - 3} w={0.8} d={0.8} h={11} top="#777" />
              <FaceY x={168} y={rY - 3} z={16}><rect x={0} y={0} width={20} height={6} fill="#1f5fae" stroke="#fff" strokeWidth={0.4} /><text x={10} y={4} fontSize={3} fontWeight={800} textAnchor="middle" fill="#fff">STADION</text></FaceY>
            </>}
            <g className="sv-cars">
              {Array.from({ length: [1, 3, 5][s.road] }, (_, i) => (
                <g key={i} className={`sv-car sv-car${i % 2}`} style={{ animationDelay: `${-i * 3.1}s` }}>
                  {i === 2 && matchday ? <Bus x={i % 2 ? GX : -12} y={rY + roadW * 0.55} col={seat} /> : <Car x={i % 2 ? GX : -10} y={rY + (i % 2 ? roadW * 0.15 : roadW * 0.6)} col={CAR_COLS[(i * 3 + 1) % 10]} />}
                </g>
              ))}
            </g>
            {s.road === 0 && Array.from({ length: 16 }, (_, i) => <Tree key={i} x={i * 22 + 4} y={rY - 3} s={0.7} tone={i} />)}
          </g>
        ), 'road')}
        {/* Schatten */}
        <g fill="rgba(20,40,20,.17)" pointerEvents="none">{shadows.map((p, i) => <polygon key={i} points={p} />)}</g>
        {/* Haltestelle mit Shuttlebussen am Spieltag */}
        {matchday && <g><Flat x={120} y={rY - 8} w={22} d={6} fill="#bfb8a8" /><Bus x={122} y={rY - 7.2} col={seat} /><Bus x={20} y={178} col="#e0a800" rot /><Bus x={26} y={178} col={seat} rot /></g>}
        {/* Vorplatz: Brunnen, Denkmal, Fanmeile */}
        {cap >= 40000 && <Fountain x={150} y={fountainY} r={grand ? 7 : 5} />}
        {cap >= 30000 && <Trophy x={grand ? 126 : 136} y={plazaY1 - 6} s={grand ? 1.1 : 0.85} />}
        {matchday && grand && Array.from({ length: 6 }, (_, i) => {
          const x = i < 3 ? 120 : 174, y = plazaY0 + 4 + (i % 3) * 7;
          return <g key={`st${i}`} pointerEvents="none"><Box x={x} y={y} w={5} d={4} h={2.6} top="#f2f2f2" side={i % 2 ? seat : '#d94b3d'} /><polygon points={pts([[x - 0.5, y - 0.5, 2.6], [x + 5.5, y - 0.5, 2.6], [x + 2.5, y + 2, 4.6]])} fill={i % 2 ? seat : '#d94b3d'} /></g>;
        })}
        {/* Eingang mit Torbogen und Fahnen */}
        {(() => {
          const gx = grand ? 134 : 140, gw = grand ? 32 : 20, gy = plazaY1 - 3, gh = grand ? 12 : 9;
          return (
            <g pointerEvents="none">
              <Box x={gx} y={gy} w={1.4} d={1.4} h={gh} top="#9aa3ad" /><Box x={gx + gw - 1.4} y={gy} w={1.4} d={1.4} h={gh} top="#9aa3ad" />
              <Box x={gx} y={gy} w={gw} d={1.4} h={3} z={gh} top={seat} side={seat} />
              <FaceY x={gx} y={gy + 1.4} z={gh + 3}><text x={gw / 2} y={2.3} fontSize={grand ? 2.4 : 1.9} fontWeight={900} textAnchor="middle" fill={seat2}>{club.short.toUpperCase().slice(0, 16)}</text></FaceY>
              {Array.from({ length: grand ? 10 : 6 }, (_, i) => <Flag key={i} x={(grand ? 120 : 128) + (i % 2) * (grand ? 60 : 44)} y={plazaY0 + 2 + Math.floor(i / 2) * 5} col={[seat, seat2]} h={grand ? 16 : 13} />)}
            </g>
          );
        })()}
        {/* Fans auf dem Weg ins Stadion */}
        {matchday && Array.from({ length: grand ? 40 : 26 }, (_, i) => {
          const fromLot = lots[i % Math.max(1, lots.length)] ?? [60, 226, 40, 30];
          const [fx, fy] = P(fromLot[0] + fromLot[2] / 2 + (rnd(`fx${i}`) - 0.5) * 20, fromLot[1] + fromLot[3] / 2, 0.8);
          const [tx, ty] = P(150 + (rnd(`tx${i}`) - 0.5) * 24, plazaY0 + 3, 0.8);
          const dur = 9 + rnd(`d${i}`) * 7;
          return (
            <circle key={`f${i}`} r={0.85} fill={i % 3 ? seat : seat2} stroke="rgba(0,0,0,.35)" strokeWidth={0.2} pointerEvents="none">
              <animateTransform attributeName="transform" type="translate" values={`${fx} ${fy}; ${tx} ${ty}`} dur={`${dur.toFixed(1)}s`} begin={`-${(rnd(`b${i}`) * dur).toFixed(1)}s`} repeatCount="indefinite" />
            </circle>
          );
        })}
        {/* Spielfeld */}
        {hot('rasen', (
          <g>
            <Flat x={PX0 - 3} y={PY0 - 3} w={PX1 - PX0 + 6} d={PY1 - PY0 + 6} fill={shade(pc, -0.12)} />
            {stripes}
            {patches.map(([x, y], i) => <ellipse key={i} cx={P(x, y)[0]} cy={P(x, y)[1]} rx={3 + rnd(`r${i}`) * 3} ry={1.6 + rnd(`r${i}`) * 1.4} fill="#a08a5a" opacity={0.75} />)}
            <g fill="none" stroke="rgba(255,255,255,.9)" strokeWidth={0.45}>
              <polygon points={pts([[PX0 + 1, PY0 + 1, 0], [PX1 - 1, PY0 + 1, 0], [PX1 - 1, PY1 - 1, 0], [PX0 + 1, PY1 - 1, 0]])} />
              <polyline points={pts([[150, PY0 + 1, 0], [150, PY1 - 1, 0]])} />
              <polygon points={circle} />
              <polyline points={pts([[PX0 + 1, 128, 0], [PX0 + 12, 128, 0], [PX0 + 12, 152, 0], [PX0 + 1, 152, 0]])} />
              <polyline points={pts([[PX1 - 1, 128, 0], [PX1 - 12, 128, 0], [PX1 - 12, 152, 0], [PX1 - 1, 152, 0]])} />
            </g>
            <Box x={PX0 - 0.4} y={136.5} w={0.8} d={7} h={2.6} top="#fff" />
            <Box x={PX1 - 0.4} y={136.5} w={0.8} d={7} h={2.6} top="#fff" />
            <Box x={136} y={PY0 - 2.6} w={8} d={1.4} h={1.4} top="#3a4250" /><Box x={156} y={PY0 - 2.6} w={8} d={1.4} h={1.4} top="#3a4250" />
            {boardsN}{boardsW}
            {players}
          </g>
        ), 'pitch')}
        {items.map((i) => i.el)}
        {/* Wolken */}
        {!night && [0, 1, 2, 3].map((i) => (
          <g key={`cl${i}`} opacity={0.4} pointerEvents="none">
            <ellipse cx={0} cy={0} rx={16 + i * 4} ry={5 + i} fill="#fff" />
            <ellipse cx={10} cy={-3} rx={10} ry={4.5} fill="#fff" />
            <animateTransform attributeName="transform" type="translate" values={`${-360 + i * 40} ${-20 + i * 9}; ${360} ${-20 + i * 9 + 18}`} dur={`${70 + i * 25}s`} begin={`-${i * 30}s`} repeatCount="indefinite" />
          </g>
        ))}
        {night && <rect x={-400} y={-120} width={800} height={600} fill="#0a1433" opacity={0.48} pointerEvents="none" />}
        {night && s.lights && <ellipse cx={P(150, 140)[0]} cy={P(150, 140)[1]} rx={72} ry={44} fill="url(#sv-pitchglow)" pointerEvents="none" style={{ mixBlendMode: 'screen' }} />}
        {night && s.lights && !closed && masts.map(([x, y], i) => { const [tx, ty] = P(x, y, 72); return <circle key={i} cx={tx} cy={ty - 1.5} r={14} fill="url(#sv-glow)" pointerEvents="none" />; })}
        {night && s.lights && closed && ([[PX0, PY0], [PX1, PY0], [PX0, PY1], [PX1, PY1]] as const).map(([x, y], i) => { const [tx, ty] = P(x, y, roofH); return <circle key={`rl${i}`} cx={tx} cy={ty} r={16} fill="url(#sv-glow)" pointerEvents="none" />; })}
        {night && hotelLvl > 0 && (() => { const [a, b] = P(264, 80, [0, 33, 56][hotelLvl]); return <circle cx={a} cy={b} r={20} fill="url(#sv-glow)" opacity={0.35} pointerEvents="none" />; })()}
        {searchlights && ([[conc.x0 - 6, conc.y1 + 6, -1], [conc.x1 + 6, conc.y1 + 6, 1], [conc.x0 - 6, conc.y0 - 6, -1], [conc.x1 + 6, conc.y0 - 6, 1]] as const).map(([x, y, dir], i) => {
          const [bx, by] = P(x, y, 0);
          return <g key={`sl${i}`} pointerEvents="none" style={{ transformOrigin: `${bx}px ${by}px`, mixBlendMode: 'screen' }} className={`sv-beam sv-beam${i % 2}`}><polygon points={`${bx - 1},${by} ${bx + 1},${by} ${bx + dir * 40 + 14},${by - 220} ${bx + dir * 40 - 14},${by - 220}`} fill="url(#sv-beam)" /></g>;
        })}
      </svg>
      <div className="sv-tools">
        <button className={`chip${night ? '' : ' on'}`} onClick={() => setNight(false)} data-testid="sv-day">Tag</button>
        <button className={`chip${night ? ' on' : ''}`} onClick={() => setNight(true)} data-testid="sv-night">Abend</button>
        <button className={`chip${matchday ? ' on' : ''}`} onClick={() => setMatchday(!matchday)} data-testid="sv-matchday">Spieltag</button>
        {!compact && <button className="chip" onClick={() => { setFocus(null); animateTo(zoomedIn ? base : focusVB('sitz')); }} data-testid="sv-zoom">{zoomedIn ? 'Gesamtes Gelände' : 'Stadion näher'}</button>}
        {!compact && <button className={`chip${big ? ' on' : ''}`} onClick={() => setBig(!big)} data-testid="sv-big">{big ? 'Schließen' : 'Großansicht'}</button>}
      </div>
      {!compact && (
        <div className="sv-zoombtns">
          <button onClick={() => zoomAt(0.7)} aria-label="Hineinzoomen">+</button>
          <button onClick={() => zoomAt(1 / 0.7)} aria-label="Herauszoomen" disabled={!zoomedIn}>−</button>
        </div>
      )}
      {!info && <div className="sv-cap small"><b>{s.name}</b> · {cap.toLocaleString('de-DE')} Plätze{!compact && <span className="sv-hint"> · Objekt antippen für Details</span>}</div>}
      {info && focus && (
        <aside className="sv-detail" data-testid="sv-detail" onClick={(e) => e.stopPropagation()}>
          <button className="sv-detail-x" onClick={closeFocus} aria-label="Detailansicht schließen" data-testid="sv-detail-close">×</button>
          <div className="sv-detail-kicker">{info.kicker}</div>
          <h3>{info.title}</h3>
          {info.level && <div className="sv-pips" aria-label={`Stufe ${info.level[0]} von ${info.level[1]}`}>{Array.from({ length: info.level[1] }, (_, i) => <i key={i} className={i < info.level![0] ? 'on' : ''} />)}</div>}
          <dl>{info.lines.map(([l, v]) => <React.Fragment key={l}><dt>{l}</dt><dd>{v}</dd></React.Fragment>)}</dl>
          <p>{info.effect}</p>
          {s.builds.filter((b) => b.kind === focus).map((b) => <div key={b.kind} className="sv-detail-build">Im Bau, fertig in {b.left} {b.left === 1 ? 'Woche' : 'Wochen'}</div>)}
          {detailExtra?.(focus)}
        </aside>
      )}
    </div>
  );
}
