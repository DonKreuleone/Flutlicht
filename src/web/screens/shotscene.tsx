// Torszene als Einblendung über dem Spiel. Schütze, Torwart, Ball, Netz und Publikum werden aus Art und Ausgang der Chance gespielt.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { hashStr, type ShotInfo, type TickerLine } from '../../engine';

type Kit = [string, string];
const SKINS = ['#f1c9a5', '#e3b08a', '#c98d66', '#9a6442', '#6b4329'];
const KEEPER_COLS = ['#f2c230', '#ff7ab6', '#38c6e8', '#ff8c2a', '#b18cff'];

function rgb(c: string): [number, number, number] {
  const h = c.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h.padEnd(6, '0'), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function near(a: string, b: string): boolean { const x = rgb(a), y = rgb(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 140; }
function greenish(c: string): boolean { const [r, g, b] = rgb(c); return g > r + 25 && g > b + 10; }
export function kitOf(col: [string, string]): Kit { return greenish(col[0]) ? (greenish(col[1]) ? ['#ffffff', '#111111'] : [col[1], col[0]]) : col; }
function dark(c: string): boolean { const [r, g, b] = rgb(c); return r * 0.299 + g * 0.587 + b * 0.114 < 110; }

const ease = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const easeOut = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 - (1 - p) * (1 - p));
const clamp01 = (p: number) => Math.max(0, Math.min(1, p));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** Spielerfigur mit Füßen im Ursprung, etwa 60 Einheiten hoch. */
function Fig({ kit, skin, back, num, keeper, legA, legB, armA, armB }: { kit: Kit; skin: string; back?: boolean; num?: string; keeper?: boolean; legA?: React.Ref<SVGGElement>; legB?: React.Ref<SVGGElement>; armA?: React.Ref<SVGGElement>; armB?: React.Ref<SVGGElement> }) {
  const shorts = keeper ? '#222' : kit[1];
  const sock = kit[0];
  const trim = kit[1];
  const leg = (x: number, r?: React.Ref<SVGGElement>) => (
    <g transform={`translate(${x},-22)`}><g ref={r}>
      <rect x={-2.3} y={0} width={4.6} height={12} rx={2} fill={skin} />
      <rect x={-2.4} y={11} width={4.8} height={9} rx={1.6} fill={sock} />
      <rect x={-2.4} y={11} width={4.8} height={1.6} fill={trim} />
      <ellipse cx={0.6} cy={21} rx={3.4} ry={1.8} fill="#141414" />
    </g></g>
  );
  const arm = (x: number, side: number, r?: React.Ref<SVGGElement>) => (
    <g transform={`translate(${x},-47)`}><g ref={r}>
      <rect x={-2.2} y={-1} width={4.4} height={6} rx={2} fill={kit[0]} />
      <rect x={-1.9} y={4} width={3.8} height={13} rx={1.9} fill={keeper ? kit[0] : skin} />
      <circle cx={0} cy={18} r={keeper ? 2.9 : 1.9} fill={keeper ? '#f4f4f4' : skin} />
    </g></g>
  );
  return (
    <g>
      <ellipse cx={0} cy={0.8} rx={11} ry={2.6} fill="rgba(0,0,0,.28)" />
      {leg(-3.4, legA)}{leg(3.4, legB)}
      <rect x={-8} y={-30} width={16} height={10} rx={2.5} fill={shorts} />
      {arm(-9.4, -1, armA)}{arm(9.4, 1, armB)}
      <path d="M-8.5,-29 L-8.5,-46 Q-8,-50 -3,-50.5 L3,-50.5 Q8,-50 8.5,-46 L8.5,-29 Z" fill={kit[0]} />
      <path d="M-8.5,-46 Q-8,-50 -3,-50.5 L3,-50.5 Q8,-50 8.5,-46" fill="none" stroke={trim} strokeWidth={1.4} />
      {back && num && <text x={0} y={-35.5} fontSize={10} fontWeight={800} textAnchor="middle" fill={trim} fontFamily="var(--font-head, sans-serif)">{num}</text>}
      {!back && <rect x={-1.3} y={-50.5} width={2.6} height={3.2} fill={skin} />}
      <rect x={-2} y={-53} width={4} height={4} fill={skin} />
      <circle cx={0} cy={-57} r={5.6} fill={skin} />
      {back ? <path d="M-5.6,-57 A5.6,5.6 0 0 1 5.6,-57 L5.4,-55 Q0,-53.4 -5.4,-55 Z" fill="#2b2119" /> : <path d="M-5.6,-58 A5.6,5.6 0 0 1 5.6,-58 Q2,-60.5 -5.6,-58 Z" fill="#2b2119" />}
    </g>
  );
}

interface Pt { x: number; y: number; s: number }
interface Seg { t0: number; t1: number; a: Pt; b: Pt; arc: number; ease?: 'lin' | 'out' }
function ballAt(segs: Seg[], t: number): Pt & { idx: number } {
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i];
    if (t <= g.t1 || i === segs.length - 1) {
      const raw = clamp01((t - g.t0) / Math.max(1, g.t1 - g.t0));
      const p = g.ease === 'out' ? easeOut(raw) : raw;
      return { x: lerp(g.a.x, g.b.x, p), y: lerp(g.a.y, g.b.y, p) - g.arc * 4 * p * (1 - p), s: lerp(g.a.s, g.b.s, p), idx: i };
    }
  }
  return { ...segs[0].a, idx: 0 };
}

export interface ShotSceneProps {
  line: TickerLine;
  att: [string, string];
  def: [string, string];
  crowd: [string, string];
  attName: string;
  defName: string;
  speed: number;
  onDone: () => void;
}

const KIND_NAMES: Record<ShotInfo['kind'], string> = { normal: 'Großchance', head: 'Kopfball', fk: 'Freistoß', counter: 'Konter', pen: 'Elfmeter', og: 'Gefahr im Strafraum' };
const RES_NAMES: Record<ShotInfo['res'], string> = { tor: 'TOR!', gehalten: 'GEHALTEN!', vorbei: 'VORBEI!', drueber: 'DRÜBER!', pfosten: 'PFOSTEN!', latte: 'LATTE!' };

export function ShotScene({ line, att, def, crowd, attName, defName, speed, onDone }: ShotSceneProps) {
  const x = line.x!;
  const h = hashStr(`${line.m}|${line.text}`);
  const dir = h % 2 ? 1 : -1;
  const high = (h >> 3) % 3 === 0;
  const sf = [1.25, 1, 0.85, 0.7][Math.max(0, Math.min(3, speed))] ?? 1;
  const ak = kitOf(att);
  let dk = kitOf(def);
  if (near(ak[0], dk[0])) dk = [dk[1], dk[0]];
  const gkCol = KEEPER_COLS.find((c) => !near(c, ak[0]) && !near(c, dk[0])) ?? '#f2c230';
  const kKit: Kit = [gkCol, '#1b1b1b'];
  const skin = (n: string) => SKINS[hashStr(n) % SKINS.length];
  const num = String(7 + (hashStr(x.p) % 13));

  // Ablauf
  const kind = x.kind;
  const pen = kind === 'pen';
  const tk = (pen ? 950 : kind === 'head' ? 1200 : kind === 'fk' ? 1050 : 1100) * sf;
  const F = (pen ? 380 : kind === 'head' ? 360 : kind === 'fk' ? 640 : 430) * sf;
  const ti = tk + F;
  const res = x.res;
  const goal = res === 'tor';
  const total = ti + (goal ? 2100 : 1700) * sf;

  // Torwart
  const wrongWay = goal && (h >> 5) % 3 === 0;
  const kdir = wrongWay ? -dir : dir;
  const K0 = { x: 200, y: 128 };
  const ks = 0.62;
  let kdx = 0, kdy = 0, ka = 0, kjump = 0;
  if (res === 'gehalten') { kdx = dir * 24; ka = dir * (high ? 55 : 78); kdy = high ? -6 : 4; }
  else if (goal) { kdx = kdir * (wrongWay ? 24 : 13); ka = kdir * (wrongWay ? 72 : 40); kdy = high ? -4 : 3; }
  else if (res === 'pfosten' || res === 'vorbei') { kdx = dir * 20; ka = dir * 64; kdy = 2; }
  else { kdx = dir * 4; ka = dir * 8; kjump = 10; }
  const hipY = 27, armLen = 39;
  const rad = (ka * Math.PI) / 180;
  const hands = { x: K0.x + kdx + ks * armLen * Math.sin(rad), y: K0.y + kdy - ks * hipY - ks * armLen * Math.cos(rad) };
  const kStart = tk + (pen ? -40 : 40) * sf;
  const kDur = res === 'gehalten' ? F * 0.95 : F * (goal ? 1.15 : 1);

  // Ball
  const segs: Seg[] = useMemo(() => {
    const out: Seg[] = [];
    let kickPt: Pt;
    if (pen) kickPt = { x: 200, y: 181, s: 0.78 };
    else if (kind === 'fk') kickPt = { x: 196, y: 196, s: 0.9 };
    else if (kind === 'head') kickPt = { x: 206, y: 112, s: 0.72 };
    else kickPt = { x: 192, y: 205, s: 1 };
    if (kind === 'head') {
      out.push({ t0: 0, t1: tk * 0.55, a: { x: -20, y: 150, s: 1 }, b: { x: -20, y: 150, s: 1 }, arc: 0 });
      out.push({ t0: tk * 0.55, t1: tk, a: { x: -20, y: 150, s: 1 }, b: kickPt, arc: 34 });
    } else {
      out.push({ t0: 0, t1: tk, a: kickPt, b: kickPt, arc: 0 });
    }
    let T: Pt;
    if (res === 'tor') T = { x: 200 + dir * (high ? 40 : 37), y: high ? 90 : 121, s: 0.46 };
    else if (res === 'gehalten') T = { x: hands.x, y: hands.y, s: 0.48 };
    else if (res === 'pfosten') T = { x: 200 + dir * 50, y: high ? 92 : 112, s: 0.46 };
    else if (res === 'latte') T = { x: 200 + dir * 22, y: 82, s: 0.45 };
    else if (res === 'vorbei') T = { x: 200 + dir * 62, y: high ? 98 : 116, s: 0.44 };
    else T = { x: 200 + dir * 14, y: 64, s: 0.44 };
    const arc = kind === 'fk' ? 46 : pen ? 4 : kind === 'head' ? 6 : high ? 14 : 6;
    if (kind === 'og') {
      const mid: Pt = { x: 224, y: 146, s: 0.62 };
      out.push({ t0: tk, t1: tk + F * 0.55, a: kickPt, b: mid, arc: 6 });
      out.push({ t0: tk + F * 0.55, t1: ti, a: mid, b: T, arc: 4 });
    } else out.push({ t0: tk, t1: ti, a: kickPt, b: T, arc });
    const R = 480 * sf;
    if (res === 'tor') {
      const inNet: Pt = { x: lerp(T.x, 200, 0.18), y: T.y - 6, s: 0.38 };
      out.push({ t0: ti, t1: ti + 160 * sf, a: T, b: inNet, arc: 0, ease: 'out' });
      out.push({ t0: ti + 160 * sf, t1: ti + 520 * sf, a: inNet, b: { x: inNet.x, y: 110, s: 0.38 }, arc: -2 });
    } else if (res === 'gehalten') out.push({ t0: ti, t1: ti + R, a: T, b: { x: 200 + dir * 92, y: 160, s: 0.8 }, arc: 18, ease: 'out' });
    else if (res === 'pfosten') out.push({ t0: ti, t1: ti + R, a: T, b: { x: 200 + dir * 96, y: 178, s: 0.9 }, arc: 14, ease: 'out' });
    else if (res === 'latte') out.push({ t0: ti, t1: ti + R, a: T, b: { x: 200 + dir * 44, y: 26, s: 0.32 }, arc: 0, ease: 'out' });
    else if (res === 'vorbei') out.push({ t0: ti, t1: ti + R, a: T, b: { x: 200 + dir * 84, y: 102, s: 0.32 }, arc: 0 });
    else out.push({ t0: ti, t1: ti + R, a: T, b: { x: 200 + dir * 20, y: 30, s: 0.3 }, arc: 0 });
    return out;
  }, []);

  // Schütze
  const sh = pen ? { from: { x: 160, y: 214 }, to: { x: 188, y: 190 }, s: 0.9 }
    : kind === 'fk' ? { from: { x: 150, y: 232 }, to: { x: 184, y: 212 }, s: 1 }
      : kind === 'head' ? { from: { x: 192, y: 182 }, to: { x: 204, y: 172 }, s: 0.86 }
        : kind === 'counter' ? { from: { x: 30, y: 262 }, to: { x: 178, y: 212 }, s: 1.08 }
          : { from: { x: 70, y: 262 }, to: { x: 180, y: 212 }, s: 1.08 };
  const runStart = (pen ? 250 : kind === 'head' ? 500 : 150) * sf;

  const crowdDots = useMemo(() => {
    const out: { x: number; y: number; c: string; r: number; row: number }[] = [];
    let k = 0;
    for (let row = 0; row < 15; row++) {
      const y = 22 + row * 4.6;
      for (let i = 0; i < 82; i++) {
        k++;
        const v = hashStr(`c${k}`) % 100;
        const c = v < 46 ? crowd[0] : v < 64 ? crowd[1] : v < 78 ? att[0] : v < 90 ? '#2a2a33' : '#d9d0c0';
        out.push({ x: i * 5 + (row % 2) * 2.5 + ((hashStr(`j${k}`) % 10) / 10 - 0.5), y, c, r: 1.6 + (row / 15) * 0.6, row });
      }
    }
    return out;
  }, []);

  const root = useRef<HTMLDivElement>(null);
  const r = {
    cam: useRef<SVGGElement>(null), ball: useRef<SVGGElement>(null), shadow: useRef<SVGEllipseElement>(null), keeper: useRef<SVGGElement>(null), kPose: useRef<SVGGElement>(null),
    kArmA: useRef<SVGGElement>(null), kArmB: useRef<SVGGElement>(null), shooter: useRef<SVGGElement>(null), sLegA: useRef<SVGGElement>(null), sLegB: useRef<SVGGElement>(null),
    sArmA: useRef<SVGGElement>(null), sArmB: useRef<SVGGElement>(null), net: useRef<SVGGElement>(null), crowdA: useRef<SVGGElement>(null), crowdB: useRef<SVGGElement>(null),
    defs: useRef<SVGGElement>(null), ads: useRef<SVGGElement>(null), flash: useRef<SVGCircleElement>(null),
  };
  const [phase, setPhase] = useState<'run' | 'res'>('run');
  const doneRef = useRef(false);
  const finish = () => { if (!doneRef.current) { doneRef.current = true; onDone(); } };

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t0 = performance.now() - (reduce ? ti : 0);
    let raf = 0;
    let shown = false;
    const set = (el: SVGElement | null, tr: string) => { if (el) el.setAttribute('transform', tr); };
    const frame = (now: number) => {
      const t = now - t0;
      // Kamera
      const zoom = 1 + 0.1 * ease(clamp01((t - 200 * sf) / (tk - 200 * sf + 1)));
      let shx = 0, shy = 0;
      if (goal && t > ti && t < ti + 650 * sf) { const e = 1 - (t - ti) / (650 * sf); shx = Math.sin(t * 0.09) * 3 * e; shy = Math.cos(t * 0.11) * 2 * e; }
      set(r.cam.current, `translate(${200 + shx} ${150 + shy}) scale(${zoom}) translate(-200 -150)`);
      // Werbebanden
      set(r.ads.current, `translate(${-((t * 0.03) % 200)} 0)`);
      // Schütze
      const rp = clamp01((t - runStart) / Math.max(1, tk - runStart));
      const sx = lerp(sh.from.x, sh.to.x, easeOut(rp)), sy = lerp(sh.from.y, sh.to.y, easeOut(rp));
      const after = clamp01((t - tk) / (500 * sf));
      let jump = 0;
      if (kind === 'head') { const jp = clamp01((t - (tk - 260 * sf)) / (480 * sf)); jump = Math.sin(Math.PI * jp) * 15; }
      const fx = sx + (kind === 'head' ? 0 : 10 * easeOut(after)), fy = sy - jump - (kind === 'head' ? 0 : 6 * easeOut(after));
      set(r.shooter.current, `translate(${fx} ${fy}) scale(${sh.s * (1 - 0.06 * after)})`);
      const running = t > runStart && t < tk - 110 * sf && kind !== 'head';
      const sw = running ? Math.sin((t - runStart) / (58 * sf)) * 30 : 0;
      let kick = 0;
      if (kind !== 'head') { const kp = (t - (tk - 140 * sf)) / (300 * sf); if (kp > 0 && kp < 1.4) kick = kp < 0.45 ? -42 * (kp / 0.45) : -42 + 100 * easeOut((kp - 0.45) / 0.55); if (kp >= 1.4) kick = 10; }
      set(r.sLegA.current, `rotate(${sw})`);
      set(r.sLegB.current, `rotate(${kind === 'head' ? -jump * 1.4 : running ? -sw : kick})`);
      const armUp = kind === 'head' ? jump * 5 : 0;
      set(r.sArmA.current, `rotate(${running ? -sw * 0.8 : 20 + armUp})`);
      set(r.sArmB.current, `rotate(${running ? sw * 0.8 : -20 - armUp - (kick > 0 ? kick * 0.4 : 0)})`);
      // Torwart
      const kp = ease(clamp01((t - kStart) / kDur));
      const idle = t < kStart ? Math.sin(t / 140) * 1.2 : 0;
      const kx = K0.x + kdx * kp + idle * 2;
      const ky = K0.y + kdy * kp - Math.sin(Math.PI * Math.min(1, kp * 1.1)) * (6 + kjump) + (t < kStart ? -Math.abs(Math.sin(t / 140)) * 1.5 : 0);
      set(r.keeper.current, `translate(${kx} ${ky}) scale(${ks})`);
      set(r.kPose.current, `rotate(${ka * kp} 0 -${hipY})`);
      const ka2 = t < kStart ? 28 : 28 + kp * 140;
      set(r.kArmA.current, `rotate(${ka2})`);
      set(r.kArmB.current, `rotate(${-ka2})`);
      // Verteidiger
      const dp = clamp01((t - (tk - 120 * sf)) / (380 * sf));
      if (r.defs.current) {
        const kids = r.defs.current.children;
        for (let i = 0; i < kids.length; i++) {
          const el = kids[i] as SVGGElement;
          const bx = Number(el.dataset.x), by = Number(el.dataset.y), bs = Number(el.dataset.s), mode = el.dataset.m;
          if (mode === 'wall') el.setAttribute('transform', `translate(${bx} ${by - Math.sin(Math.PI * dp) * 11}) scale(${bs})`);
          else if (mode === 'slide') { const p = easeOut(clamp01((t - (tk - 520 * sf)) / (520 * sf))); el.setAttribute('transform', `translate(${bx - 34 * p} ${by + 16 * p}) scale(${bs}) rotate(${-24 * p})`); }
          else if (mode === 'jump') el.setAttribute('transform', `translate(${bx} ${by - Math.sin(Math.PI * clamp01((t - (tk - 200 * sf)) / (470 * sf))) * 12}) scale(${bs})`);
          else el.setAttribute('transform', `translate(${bx} ${by}) scale(${bs})`);
        }
      }
      // Ball
      const b = ballAt(segs, t);
      const spin = t * 0.9;
      set(r.ball.current, `translate(${b.x} ${b.y}) scale(${b.s}) rotate(${spin})`);
      const gy = b.y > 128 ? Math.max(b.y, lerp(b.y, 226, 0)) : 128;
      if (r.shadow.current) {
        const ground = Math.min(226, Math.max(118, b.idx === 0 ? b.y + 5 : lerp(segs[0].a.y + 5, 122, clamp01((t - tk) / F))));
        r.shadow.current.setAttribute('cx', String(b.x));
        r.shadow.current.setAttribute('cy', String(kind === 'head' && t < tk ? 200 : ground));
        r.shadow.current.setAttribute('rx', String(6 * b.s));
        r.shadow.current.setAttribute('opacity', String(res === 'drueber' || res === 'latte' ? Math.max(0, 0.35 - (t - tk) / 1500) : 0.35));
        void gy;
      }
      // Netz, Publikum, Aufprall
      if (goal && r.net.current) {
        const e = t > ti ? Math.exp(-(t - ti) / (260 * sf)) * Math.sin((t - ti) / (60 * sf)) : 0;
        const nx = segs[segs.length - 2].b.x, ny = segs[segs.length - 2].b.y;
        set(r.net.current, `translate(${nx} ${ny}) scale(${1 + 0.07 * Math.abs(e)} ${1 + 0.05 * Math.abs(e)}) translate(${-nx} ${-ny})`);
      }
      const cheer = goal && t > ti ? Math.abs(Math.sin((t - ti) / 110)) * 3.2 * Math.max(0.3, 1 - (t - ti) / 2600) : 0;
      const groan = !goal && t > ti && t < ti + 700 ? Math.sin(((t - ti) / 700) * Math.PI) * 1.2 : 0;
      set(r.crowdA.current, `translate(0 ${-cheer + groan})`);
      set(r.crowdB.current, `translate(0 ${-Math.abs(Math.sin((t - ti) / 130 + 1)) * (goal && t > ti ? 2.4 : 0) + groan})`);
      if (r.flash.current) {
        const fp = t > ti && (res === 'pfosten' || res === 'latte' || res === 'gehalten') ? Math.max(0, 1 - (t - ti) / 260) : 0;
        r.flash.current.setAttribute('opacity', String(fp));
        r.flash.current.setAttribute('cx', String(segs[segs.length - 1].a.x));
        r.flash.current.setAttribute('cy', String(segs[segs.length - 1].a.y));
      }
      if (!shown && t >= ti) { shown = true; setPhase('res'); }
      if (t >= total) { finish(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); finish(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, []);

  // Perspektivische Rasenstreifen
  const stripes: React.ReactNode[] = [];
  const vp = { x: 200, y: -260 };
  for (let i = -7; i <= 7; i++) {
    const xb0 = 200 + i * 64 - 32, xb1 = xb0 + 64;
    const f = (104 - vp.y) / (225 - vp.y);
    const xt0 = vp.x + (xb0 - vp.x) * f, xt1 = vp.x + (xb1 - vp.x) * f;
    stripes.push(<polygon key={i} points={`${xt0},104 ${xt1},104 ${xb1},225 ${xb0},225`} fill={i % 2 ? '#2f8f4e' : '#2a8247'} />);
  }
  const defenders: React.ReactNode[] = [];
  if (kind === 'fk') [0, 1, 2, 3].forEach((i) => defenders.push(<g key={i} data-x={180 + i * 13} data-y={168} data-s={0.68} data-m="wall"><Fig kit={dk} skin={skin(`w${i}${defName}`)} /></g>));
  else if (kind === 'normal') defenders.push(<g key="d" data-x={262} data-y={188} data-s={0.86} data-m="slide"><Fig kit={dk} skin={skin(`d${defName}`)} /></g>);
  else if (kind === 'head') defenders.push(<g key="d" data-x={226} data-y={176} data-s={0.84} data-m="jump"><Fig kit={dk} skin={skin(`h${defName}`)} back /></g>);
  else if (kind === 'og') defenders.push(<g key="d" data-x={230} data-y={152} data-s={0.66} data-m="stand"><Fig kit={dk} skin={skin(x.p)} /></g>);

  const score = line.score ? `${line.score[0]}:${line.score[1]}` : '';
  const resText = kind === 'og' && goal ? 'EIGENTOR!' : RES_NAMES[res];
  const resSub = goal ? `${x.p}${score ? ` · ${score}` : ''}${x.so ? ' · Elfmeterschießen' : ''}` : res === 'gehalten' && x.k ? `${x.k} pariert` : x.p;
  const cap = `${line.m}. Minute · ${x.so ? 'Elfmeterschießen' : KIND_NAMES[kind]} · ${attName}`;

  return (
    <div className="shot-ov" ref={root} onClick={finish} data-testid="shot-scene" role="dialog" aria-label={`${cap}. ${line.text}`}>
      <div className="shot-stage" onClick={(e) => { e.stopPropagation(); finish(); }}>
        <svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="ss-stand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d1424" /><stop offset="1" stopColor="#1f2a3f" /></linearGradient>
            <radialGradient id="ss-lamp"><stop offset="0" stopColor="#fffbe6" stopOpacity="1" /><stop offset=".3" stopColor="#fff3b8" stopOpacity=".5" /><stop offset="1" stopColor="#fff3b8" stopOpacity="0" /></radialGradient>
            <linearGradient id="ss-led" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0f1d3a" /><stop offset="1" stopColor="#09122a" /></linearGradient>
            <pattern id="ss-net" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0,0 L4,0 M0,0 L0,4" stroke="rgba(255,255,255,.55)" strokeWidth=".45" /></pattern>
            <radialGradient id="ss-vig"><stop offset=".6" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".45" /></radialGradient>
          </defs>
          <g ref={r.cam}>
            <rect x={-40} y={-40} width={480} height={150} fill="url(#ss-stand)" />
            <g ref={r.crowdA}>{crowdDots.filter((d) => d.row % 2 === 0).map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.c} />)}</g>
            <g ref={r.crowdB}>{crowdDots.filter((d) => d.row % 2 === 1).map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.c} />)}</g>
            <rect x={-40} y={-40} width={480} height={58} fill="#0a0f1c" />
            {[30, 120, 280, 370].map((lx) => <g key={lx}><rect x={lx - 9} y={4} width={18} height={6} rx={1} fill="#e8e6da" /><circle cx={lx} cy={8} r={34} fill="url(#ss-lamp)" /></g>)}
            {/* Banden */}
            <rect x={-40} y={92} width={480} height={13} fill="url(#ss-led)" />
            <g ref={r.ads} opacity={0.7}>
              {Array.from({ length: 6 }, (_, i) => (
                <text key={i} x={i * 200 - 20} y={102} fontSize={8} fontWeight={800} fill={i % 2 ? '#7fd8ff' : '#ffd34d'} fontFamily="var(--font-head, sans-serif)" letterSpacing=".12em">{i % 2 ? `${attName.toUpperCase()} · ${defName.toUpperCase()}` : 'FLUTLICHT · LIVE'}</text>
              ))}
            </g>
            <rect x={-40} y={104} width={480} height={1.2} fill="#000" opacity={0.5} />
            {/* Rasen */}
            {stripes}
            <g stroke="rgba(255,255,255,.88)" strokeWidth={1.1} fill="none">
              <line x1={-40} y1={128} x2={440} y2={128} />
              <polyline points="70,128 -9,165 409,165 330,128" />
              <line x1={-40} y1={191} x2={440} y2={191} />
              <path d="M150,191 Q200,206 250,191" />
            </g>
            <ellipse cx={200} cy={181} rx={2.4} ry={1.1} fill="#fff" />
            {/* Tor */}
            <polygon points="148,128 252,128 238,108 162,108" fill="rgba(0,0,0,.18)" />
            <g ref={r.net}>
              <polygon points="148,80 162,88 162,108 148,128" fill="url(#ss-net)" />
              <polygon points="252,80 238,88 238,108 252,128" fill="url(#ss-net)" />
              <polygon points="162,88 238,88 238,108 162,108" fill="url(#ss-net)" />
              <polygon points="148,80 252,80 238,88 162,88" fill="url(#ss-net)" />
              <path d="M162,88 L162,108 L238,108 L238,88" fill="none" stroke="rgba(255,255,255,.7)" strokeWidth={0.6} />
            </g>
            <g ref={r.keeper}><g ref={r.kPose}><Fig kit={kKit} skin={skin(x.k ?? defName)} keeper armA={r.kArmA} armB={r.kArmB} /></g></g>
            <g fill="#fbfbfb" stroke="rgba(0,0,0,.25)" strokeWidth={0.4}>
              <rect x={146} y={79} width={3.6} height={49.5} rx={1.6} />
              <rect x={250.4} y={79} width={3.6} height={49.5} rx={1.6} />
              <rect x={146} y={78.2} width={108} height={3.4} rx={1.6} />
            </g>
            <circle ref={r.flash} r={9} fill="#fff" opacity={0} />
            <g ref={r.defs}>{defenders}</g>
            <ellipse ref={r.shadow} rx={6} ry={1.8} fill="rgba(0,0,0,.35)" cx={-50} cy={-50} />
            <g ref={r.shooter} transform={`translate(${sh.from.x} ${sh.from.y}) scale(${sh.s})`}>
              <Fig kit={ak} skin={skin(x.p)} back num={num} legA={r.sLegA} legB={r.sLegB} armA={r.sArmA} armB={r.sArmB} />
            </g>
            <g ref={r.ball} transform={`translate(${segs[0].a.x} ${segs[0].a.y})`}>
              <circle r={4.6} fill="#fff" stroke="#1d1d1d" strokeWidth={0.5} />
              <path d="M0,-1.6 L1.5,-0.5 L0.9,1.3 L-0.9,1.3 L-1.5,-0.5 Z" fill="#1d1d1d" />
              <path d="M0,-4.5 L0,-1.6 M1.5,-0.5 L4.2,-1.4 M0.9,1.3 L2.6,3.7 M-0.9,1.3 L-2.6,3.7 M-1.5,-0.5 L-4.2,-1.4" stroke="#1d1d1d" strokeWidth={0.5} />
            </g>
          </g>
          <rect width={400} height={225} fill="url(#ss-vig)" pointerEvents="none" />
        </svg>
        <div className="shot-cap"><span className="shot-dot" style={{ background: ak[0] }} />{cap}</div>
        {phase === 'run' && <div className="shot-who">{kind === 'og' ? 'Flanke in den Strafraum' : kind === 'head' ? `Flanke auf ${x.p}` : `${x.p} ${pen ? 'tritt an' : kind === 'fk' ? 'legt sich den Ball zurecht' : 'zieht ab'}`}</div>}
        {phase === 'res' && <div className={`shot-res ${goal ? 'tor' : res}`}>{resText}<small>{resSub}</small></div>}
        <button className="shot-skip" onClick={(e) => { e.stopPropagation(); finish(); }} data-testid="shot-skip">Weiter ›</button>
      </div>
    </div>
  );
}
