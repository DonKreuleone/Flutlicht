// Wiederverwendbare Bausteine der Oberfläche.
import React, { useEffect, useState } from 'react';
import { Icon, Crest, type IconName } from './icons';
import { S, openPlayer, openClub, go, useApp } from './store';
import { fmtMoney, posGroup, overall, type Game, type Player, type Pos, knowledge, age } from '../engine';

export function Btn(p: { children?: React.ReactNode; onClick?: () => void; kind?: 'primary' | 'flood' | 'danger' | 'ghost' | ''; small?: boolean; big?: boolean; icon?: IconName; disabled?: boolean; title?: string; type?: 'button' | 'submit'; className?: string; testid?: string }) {
  const cls = ['btn', p.kind ?? '', p.small ? 'small' : '', p.big ? 'big' : '', !p.children ? 'icon' : '', p.className ?? ''].join(' ');
  return (
    <button type={p.type ?? 'button'} className={cls} onClick={p.onClick} disabled={p.disabled} title={p.title} aria-label={p.title} data-testid={p.testid}>
      {p.icon && <Icon name={p.icon} size={p.small ? 18 : 20} />}
      {p.children}
    </button>
  );
}

export function Card(p: { title?: React.ReactNode; icon?: IconName; children: React.ReactNode; right?: React.ReactNode; flush?: boolean; className?: string; testid?: string }) {
  return (
    <section className={`card ${p.flush ? 'flush' : ''} ${p.className ?? ''}`} data-testid={p.testid}>
      {p.title && (p.flush ? (
        <div className="card-head">{p.icon && <Icon name={p.icon} />}<h3 className="grow">{p.title}</h3>{p.right}</div>
      ) : (
        <div className="row" style={{ marginBottom: 10 }}>{p.icon && <Icon name={p.icon} />}<h3 className="grow" style={{ margin: 0 }}>{p.title}</h3>{p.right}</div>
      ))}
      {p.children}
    </section>
  );
}

export function Modal(p: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; wide?: boolean; testid?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const all = document.querySelectorAll('.overlay');
      if (all[all.length - 1] === ref.current) p.onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [p.onClose]);
  return (
    <div className="overlay" ref={ref} data-testid={p.testid} onClick={(e) => { if (e.target === e.currentTarget) p.onClose(); }} role="dialog" aria-modal="true">
      <div className="modal" style={p.wide ? { maxWidth: 980 } : undefined}>
        <div className="modal-head"><h2>{p.title}</h2><Btn icon="close" kind="ghost" onClick={p.onClose} title="Schließen" /></div>
        {p.children}
      </div>
    </div>
  );
}

export function Money({ v, signed }: { v: number; signed?: boolean }) {
  return <span className={`num ${signed ? (v < 0 ? 'bad' : v > 0 ? 'ok' : '') : v < 0 ? 'bad' : ''}`}>{signed && v > 0 ? '+' : ''}{fmtMoney(v)}</span>;
}

/** Stärkestufen mit deutlich unterscheidbaren Farben, von Weltklasse bis schwach. */
export const STRENGTH_STEPS: [number, string, string][] = [
  [82, 's0', 'Weltklasse'], [75, 's1', 'Spitze'], [68, 's2', 'Stark'], [62, 's3', 'Solide'], [56, 's4', 'Mittel'], [50, 's5', 'Schwach'], [0, 's6', 'Sehr schwach'],
];
export function strengthClass(v: number): string {
  for (const [min, cls] of STRENGTH_STEPS) if (v >= min) return cls;
  return 's6';
}
/** Kleine Legende der Stärkefarben. */
export function StrengthLegend() {
  return (
    <div className="str-legend" aria-label="Farben der Spielerstärke">
      {STRENGTH_STEPS.map(([min, cls, l], i) => <span key={cls} className={`strength ${cls}`} title={l}>{i === STRENGTH_STEPS.length - 1 ? `<${STRENGTH_STEPS[i - 1][0]}` : `${min}+`}<em>{l}</em></span>)}
    </div>
  );
}
export function Strength({ v, lo, hi }: { v: number; lo?: number; hi?: number }) {
  if (lo !== undefined && hi !== undefined && lo !== hi) return <span className={`strength ${strengthClass(v)}`} title={`Schätzung ${lo} bis ${hi}`}>{lo}-{hi}</span>;
  return <span className={`strength ${strengthClass(v)}`}>{Math.round(v)}</span>;
}

export function PosTag({ pos }: { pos: Pos }) {
  return <span className={`tag pos ${posGroup(pos)}`}>{pos}</span>;
}

export function ClubName({ g, id, short, noCrest, plain }: { g: Game; id: string; short?: boolean; noCrest?: boolean; plain?: boolean }) {
  const c = g.clubs[id];
  if (!c) return <span className="muted">vereinslos</span>;
  const inner = <>{!noCrest && <Crest name={c.name} colors={c.col} size={18} src={c.crest} />}<span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{short ? c.short : c.name}</span></>;
  if (plain) return <span className="row nowrap" style={{ gap: 6, display: 'inline-flex' }}>{inner}</span>;
  return <span className="row nowrap clublink" style={{ gap: 6, display: 'inline-flex' }} role="button" tabIndex={0} title={`Kader von ${c.name}`} data-club-link={id}
    onClick={(e) => { e.stopPropagation(); openClub(id); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); openClub(id); } }}>{inner}</span>;
}

/** Vereinsname als Text, der die Vereinsansicht öffnet. */
export function ClubLink({ g, id, short, children }: { g: Game; id: string; short?: boolean; children?: React.ReactNode }) {
  const c = g.clubs[id];
  if (!c) return <span>{children}</span>;
  return <span className="clublink" role="button" tabIndex={0} data-club-link={id} title={`Kader von ${c.name}`}
    onClick={(e) => { e.stopPropagation(); openClub(id); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); openClub(id); } }}>{children ?? (short ? c.short : c.name)}</span>;
}

export function PlayerLink({ p }: { p: Player }) {
  return <button className="btn ghost small" style={{ padding: 0, minHeight: 0, fontWeight: 600 }} onClick={(e) => { e.stopPropagation(); openPlayer(p.id); }}>{p.first ? `${p.first[0]}. ` : ''}{p.last}</button>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string, number?][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, l, n]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}{n ? <> <span className="badge">{n}</span></> : null}</button>)}
    </div>
  );
}

export function Seg<T extends string | number>({ options, value, onChange, label }: { options: [T, string][]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([k, l]) => <button key={String(k)} role="radio" aria-checked={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

export function Notice({ kind = 'info', children, icon }: { kind?: 'info' | 'warn' | 'bad' | 'ok'; children: React.ReactNode; icon?: IconName }) {
  return <div className={`notice ${kind}`}><Icon name={icon ?? (kind === 'bad' || kind === 'warn' ? 'warn' : kind === 'ok' ? 'check' : 'info')} size={20} /><div className="grow">{children}</div></div>;
}

export function Bar({ v, max = 100, str, label }: { v: number; max?: number; str?: boolean; label?: React.ReactNode }) {
  const pct = Math.max(0, Math.min(100, (v / max) * 100));
  const lab = label !== undefined ? <b className="bar-num">{label}</b> : null;
  if (str) return <div className={`bar str ${strengthClass(v)}${lab ? ' labeled' : ''}`}><i style={{ width: `${pct}%` }} />{lab}</div>;
  return <div className={`bar ${pct >= 75 ? 'hi' : pct >= 50 ? '' : pct >= 30 ? 'lo' : 'vlo'}${lab ? ' labeled' : ''}`}><i style={{ width: `${pct}%` }} />{lab}</div>;
}
/** Fitnessbalken mit der Zahl im Balken. */
export function FitBar({ v }: { v: number }) {
  return <span title={`Fitness ${Math.round(v)} von 100`} className="fitbar"><Bar v={v} label={Math.round(v)} /></span>;
}

export function Form({ f }: { f: ('S' | 'U' | 'N')[] }) {
  return <span className="form">{f.map((x, i) => <i key={i} className={x}>{x}</i>)}</span>;
}

export function KPI({ v, l }: { v: React.ReactNode; l: string }) {
  return <div className="kpi"><span className="v">{v}</span><span className="l">{l}</span></div>;
}

export function MoneyInput({ value, onChange, label, step = 50_000 }: { value: number; onChange: (v: number) => void; label: string; step?: number }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => setTxt(String(value)), [value]);
  return (
    <label className="field"><span>{label}</span>
      <div className="row nowrap">
        <Btn small icon="minus" onClick={() => onChange(Math.max(0, value - step))} title="Weniger" />
        <input type="number" inputMode="numeric" min={0} step={step} value={txt} onChange={(e) => { setTxt(e.target.value); const n = Number(e.target.value); if (Number.isFinite(n)) onChange(n); }} />
        <Btn small icon="plus" onClick={() => onChange(value + step)} title="Mehr" />
      </div>
      <span className="muted small">{fmtMoney(value)}</span>
    </label>
  );
}

export type Col<T> = { k: string; l: string; v: (r: T) => React.ReactNode; s?: (r: T) => number | string; cls?: string; hideSm?: boolean };
export function SortTable<T>({ rows, cols, onRow, rowKey, initial, rowClass, limit }: { rows: T[]; cols: Col<T>[]; onRow?: (r: T) => void; rowKey: (r: T) => string; initial?: [string, 1 | -1]; rowClass?: (r: T) => string; limit?: number }) {
  const [sort, setSort] = useState<[string, 1 | -1] | null>(initial ?? null);
  let data = rows;
  if (sort) {
    const c = cols.find((x) => x.k === sort[0]);
    if (c?.s) data = [...rows].sort((a, b) => { const va = c.s!(a); const vb = c.s!(b); return (va < vb ? -1 : va > vb ? 1 : 0) * sort[1]; });
  }
  if (limit) data = data.slice(0, limit);
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr>{cols.map((c) => (
          <th key={c.k} className={`${c.s ? 'sort' : ''} ${sort?.[0] === c.k ? 'sorted' : ''} ${c.cls ?? ''} ${c.hideSm ? 'hide-sm' : ''}`}
            onClick={() => c.s && setSort(sort?.[0] === c.k ? [c.k, (sort[1] * -1) as 1 | -1] : [c.k, typeof c.s(rows[0]) === 'number' ? -1 : 1])}>
            {c.l}{sort?.[0] === c.k ? (sort[1] > 0 ? ' ▲' : ' ▼') : ''}
          </th>))}</tr></thead>
        <tbody>{data.map((r) => (
          <tr key={rowKey(r)} className={`${onRow ? 'click' : ''} ${rowClass?.(r) ?? ''}`} onClick={onRow ? () => onRow(r) : undefined}>
            {cols.map((c) => <td key={c.k} className={`${c.cls ?? ''} ${c.hideSm ? 'hide-sm' : ''}`}>{c.v(r)}</td>)}
          </tr>))}</tbody>
      </table>
    </div>
  );
}

/** Spielstärke mit Wissen des eigenen Vereins (fremde Spieler nur geschätzt). */
export function KnownStrength({ g, p, club }: { g: Game; p: Player; club: string }) {
  const k = knowledge(g, g.clubs[club] ?? null, p);
  return <Strength v={k.ovr} lo={k.exact ? undefined : k.lo} hi={k.exact ? undefined : k.hi} />;
}

export function Talent({ g, p, club }: { g: Game; p: Player; club: string }) {
  const k = knowledge(g, g.clubs[club] ?? null, p);
  const stars = Math.max(1, Math.min(5, Math.round((k.pot - 45) / 9)));
  return <span title={k.exact ? `Potenzial etwa ${k.pot}` : `Potenzial geschätzt ${k.potLo} bis ${k.potHi}`} aria-label={`Talent ${stars} von 5`} className="row nowrap" style={{ gap: 0, display: 'inline-flex' }}>{[1, 2, 3, 4, 5].map((i) => <Icon key={i} name={i <= stars ? 'starFill' : 'star'} size={13} />)}{!k.exact && <span className="muted small">?</span>}</span>;
}

export function Spinner() { return <div className="spin" aria-label="Lädt" />; }

export function ageOf(g: Game, p: Player) { return age(p, g.season); }
export function ovr(p: Player) { return overall(p); }

export function Empty({ children }: { children: React.ReactNode }) { return <div className="empty">{children}</div>; }

export function BackBtn() { return <Btn icon="back" kind="ghost" onClick={() => go('office')} title="Zurück" />; }

export function useGame(): Game {
  useApp();
  return S.game!;
}

export function srcLabel(s: string): string {
  return s === 'daten' ? 'aus Daten' : s === 'abgeleitet' ? 'abgeleitet' : s === 'generiert' ? 'fiktiv' : 'Modell';
}
