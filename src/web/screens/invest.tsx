// Börse, Immobilien und Toto.
import React, { useMemo, useState } from 'react';
import { useApp, act, myClub } from '../store';
import { Card, Btn, Notice, ClubName } from '../ui';
import { fmtMoney, depotValue, propsValue, STOCK_FEE, totoEvent, eventFixtures, TOTO_MIN, TOTO_MAX, TOTO_ODDS, type Stock } from '../../engine';

const eur = (v: number) => `${v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const pct = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`;

function Spark({ data, w = 120, h = 34, big }: { data: number[]; w?: number; h?: number; big?: boolean }) {
  if (data.length < 2) return null;
  const mn = Math.min(...data), mx = Math.max(...data);
  const X = (i: number) => (i / (data.length - 1)) * (w - 4) + 2;
  const Y = (v: number) => h - 3 - ((v - mn) / Math.max(0.01, mx - mn)) * (h - 6);
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  const up = data[data.length - 1] >= data[0];
  const col = up ? '#18a548' : '#e0262b';
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={big ? '100%' : w} height={big ? undefined : h} className={big ? 'spark big' : 'spark'} aria-label="Kursverlauf">
      <path d={`${d}L${X(data.length - 1)},${h}L${X(0)},${h}Z`} fill={col} opacity={0.12} />
      <path d={d} fill="none" stroke={col} strokeWidth={big ? 1.2 : 1.6} />
    </svg>
  );
}

export function StockPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const m = g.market ?? [];
  const [sel, setSel] = useState<string>(m[0]?.id ?? '');
  const [n, setN] = useState(1000);
  const s = m.find((x) => x.id === sel) ?? m[0];
  const depot = club.depot ?? {};
  const value = depotValue(g, club);
  const cost = Object.values(depot).reduce((x, p) => x + p.cost, 0);
  if (!s) return <Notice>Die Börse öffnet mit der nächsten Spielwoche.</Notice>;
  const ch = (st: Stock) => (st.hist.length > 1 ? st.price / st.hist[st.hist.length - 2] - 1 : 0);
  const pos = depot[s.id];
  return (
    <div className="stack" data-testid="stock-panel">
      <div className="bank-hero">
        <div className="bh-item"><span>Depotwert</span><b>{fmtMoney(value)}</b><em>{Object.keys(depot).length} {Object.keys(depot).length === 1 ? 'Position' : 'Positionen'}</em></div>
        <div className="bh-item"><span>Gewinn oder Verlust</span><b className={value - cost < 0 ? 'neg' : ''}>{fmtMoney(value - cost)}</b><em>gegenüber dem Einstand</em></div>
        <div className="bh-item"><span>Ergebnis Geldanlagen</span><b className={(club.fin.season.anlagen ?? 0) < 0 ? 'neg' : ''}>{fmtMoney(club.fin.season.anlagen ?? 0)}</b><em>diese Saison inkl. Toto und Mieten</em></div>
      </div>
      <div className="grid2">
        <Card title="Kurse" icon="stats" flush>
          <div className="list">
            {m.map((st) => (
              <button key={st.id} className={`item stock-row${st.id === s.id ? ' on' : ''}`} onClick={() => setSel(st.id)} data-testid={`stock-${st.id}`}>
                <div className="grow" style={{ minWidth: 0, textAlign: 'left' }}><b>{st.name}</b><div className="muted small">{st.sector}{st.div ? `, Dividende ${pct(st.div).replace('+', '')}` : ''}</div></div>
                <Spark data={st.hist.slice(-20)} w={80} h={26} />
                <div style={{ textAlign: 'right', minWidth: 76 }}><b className="num">{eur(st.price)}</b><div className={`small ${ch(st) >= 0 ? 'ok' : 'bad'}`}>{pct(ch(st))}</div></div>
              </button>
            ))}
          </div>
        </Card>
        <Card title={s.name} icon="finance">
          <div className="stack">
            <Spark data={s.hist} w={320} h={110} big />
            <div className="muted small">Kurs {eur(s.price)}, Verlauf der letzten {s.hist.length} Wochen. Sie besitzen {pos ? `${pos.n.toLocaleString('de-DE')} Stück im Wert von ${fmtMoney(Math.round(pos.n * s.price))}` : 'keine Aktien dieser Firma'}.</div>
            <label className="field"><span>Stückzahl</span><input type="number" min={1} step={100} value={n} onChange={(e) => setN(Math.max(1, Math.floor(Number(e.target.value) || 1)))} data-testid="stock-n" /></label>
            <div className="muted small">Gegenwert etwa {fmtMoney(Math.round(n * s.price))}, Gebühr {pct(STOCK_FEE).replace('+', '')}.</div>
            <div className="row">
              <Btn kind="primary" onClick={() => void act({ t: 'stock', id: s.id, n })} testid="stock-buy">Kaufen</Btn>
              <Btn onClick={() => void act({ t: 'stock', id: s.id, n: -n })} disabled={!pos} testid="stock-sell">Verkaufen</Btn>
              {pos && <Btn kind="ghost" onClick={() => void act({ t: 'stock', id: s.id, n: -pos.n })}>Alle verkaufen</Btn>}
            </div>
          </div>
        </Card>
      </div>
      <p className="muted small">Alle Firmen sind erfunden. Kurse schwanken jede Woche, gelegentlich gibt es Kurssprünge und Kursstürze. Dividenden werden zum Saisonende gezahlt.</p>
    </div>
  );
}

export function RealtyPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const own = club.props ?? [];
  const offers = g.realty ?? [];
  return (
    <div className="stack" data-testid="realty-panel">
      <div className="bank-hero">
        <div className="bh-item"><span>Immobilienwert</span><b>{fmtMoney(propsValue(club))}</b><em>{own.length} {own.length === 1 ? 'Objekt' : 'Objekte'}</em></div>
        <div className="bh-item"><span>Mieten pro Saison</span><b>{fmtMoney(own.reduce((s, p) => s + p.rent - p.upkeep, 0))}</b><em>nach Unterhalt</em></div>
      </div>
      {own.length > 0 && (
        <Card title="Ihre Immobilien" icon="stadium" flush>
          <div className="list">
            {own.map((p) => (
              <div key={p.id} className="item" data-testid="own-prop">
                <div className="grow" style={{ minWidth: 0 }}><b>{p.name}</b><div className="muted small">Gekauft für {fmtMoney(p.bought)}, heute wert {fmtMoney(p.value)}, Miete {fmtMoney(p.rent)} pro Saison</div></div>
                <span className={`small ${p.value >= p.bought ? 'ok' : 'bad'}`}>{pct(p.value / p.bought - 1)}</span>
                <Btn small onClick={() => void act({ t: 'realtySell', id: p.id })}>Verkaufen</Btn>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card title="Angebote" icon="stadium">
        {!offers.length ? <p className="muted small" style={{ margin: 0 }}>Gerade gibt es keine Angebote. Neue Objekte kommen im Lauf der Saison.</p> : (
          <div className="realty-grid">
            {offers.map((p) => (
              <div key={p.id} className={`realty-card k-${p.kind.replace(/[^a-zA-Z]/g, '')}`} data-testid="realty-offer">
                <div className="realty-pic" aria-hidden="true"><House kind={p.kind} /></div>
                <b>{p.name}</b>
                <div className="muted small">Kaufpreis {fmtMoney(p.price)} plus 6 % Nebenkosten</div>
                <div className="small">Miete {fmtMoney(p.rent)} pro Saison, Rendite {pct((p.rent - p.upkeep) / p.price).replace('+', '')}</div>
                <Btn small kind="primary" onClick={() => void act({ t: 'realtyBuy', id: p.id })} testid="realty-buy">Kaufen</Btn>
              </div>
            ))}
          </div>
        )}
      </Card>
      <p className="muted small">Alle Objekte sind erfunden. Der Wert schwankt mit dem Immobilienmarkt und wird zum Saisonende neu geschätzt. Beim Verkauf fallen 3 % Kosten an.</p>
    </div>
  );
}

/** Kleine isometrische Skizze je Objektart. */
function House({ kind }: { kind: string }) {
  const tall = kind === 'Bürogebäude' ? 46 : kind === 'Ferienanlage' ? 22 : kind === 'Parkhaus' ? 20 : kind === 'Gewerbehalle' ? 16 : 28;
  const wide = kind === 'Gewerbehalle' || kind === 'Ladenzeile' || kind === 'Ferienanlage' ? 44 : 30;
  const col = kind === 'Bürogebäude' ? '#9fc3dc' : kind === 'Ferienanlage' ? '#f2d6a8' : kind === 'Parkhaus' ? '#b8bec5' : kind === 'Gewerbehalle' ? '#c9b79a' : kind === 'Ladenzeile' ? '#f0c9b0' : '#e8d9c4';
  const x0 = 60 - wide / 2, base = 66;
  return (
    <svg viewBox={`${60 - wide - 6} ${base - tall - 14} ${wide * 2 + 12} ${tall + 28}`}>
      <ellipse cx={60} cy={base + 2} rx={wide * 0.9} ry={6} fill="rgba(0,0,0,.12)" />
      <polygon points={`${x0},${base} ${60},${base + 8} ${60},${base + 8 - tall} ${x0},${base - tall}`} fill={col} />
      <polygon points={`${60},${base + 8} ${x0 + wide},${base} ${x0 + wide},${base - tall} ${60},${base + 8 - tall}`} fill={col} style={{ filter: 'brightness(.82)' }} />
      <polygon points={`${x0},${base - tall} ${60},${base + 8 - tall} ${x0 + wide},${base - tall} ${60},${base - 8 - tall}`} fill={kind === 'Wohnhaus' ? '#a4452f' : '#6b7480'} />
      {Array.from({ length: Math.floor(tall / 9) }, (_, r) => Array.from({ length: 3 }, (_, c) => <rect key={`${r}-${c}`} x={x0 + 4 + c * (wide / 2 - 4) / 3} y={base - tall + 6 + r * 9 + c * 1.6} width={3.5} height={4.5} fill="#5b8db8" opacity={0.75} />))}
    </svg>
  );
}

export function TotoPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const idx = totoEvent(g, club);
  const fx = useMemo(() => (idx === null ? [] : eventFixtures(g, idx).filter((f) => f.comp === club.league && !f.played)), [g, a.v, idx]);
  const [tips, setTips] = useState<Record<string, '1' | '0' | '2'>>({});
  const [stake, setStake] = useState(50_000);
  const ticket = g.toto?.[club.id];
  const done = ticket && ticket.ev === idx && ticket.season === g.season;
  const last = ticket && ticket.result ? ticket : null;
  return (
    <div className="stack" data-testid="toto-panel">
      {last && <Notice kind={last.result!.win ? 'ok' : 'info'}>Letzter Schein {last.result!.right} von {last.result!.of} richtig{last.result!.win ? `, Gewinn ${fmtMoney(last.result!.win)}` : ', kein Gewinn'}.</Notice>}
      {idx === null ? <Card><p className="muted" style={{ margin: 0 }}>Toto gibt es, sobald die Saison läuft. Getippt wird immer der nächste Spieltag Ihrer Liga.</p></Card> : (
        <Card title={`Toto · ${g.cal[idx].label}`} icon="ball" flush>
          <div className="toto-head muted small">Tippen Sie jedes Spiel. 1 Heimsieg, 0 Unentschieden, 2 Auswärtssieg. Alle richtig bringt das {TOTO_ODDS[0]}-fache, ein Fehler das {TOTO_ODDS[1]}-fache, zwei Fehler das {TOTO_ODDS[2]}-fache des Einsatzes.</div>
          <div className="list">
            {fx.map((f) => {
              const v = done ? ticket!.tips[f.id] : tips[f.id];
              return (
                <div key={f.id} className="item toto-row">
                  <span className="grow" style={{ minWidth: 0 }}><ClubName g={g} id={f.h} short /> <span className="muted">gegen</span> <ClubName g={g} id={f.a} short /></span>
                  <div className="seg toto-seg" role="radiogroup">
                    {(['1', '0', '2'] as const).map((k) => <button key={k} role="radio" aria-checked={v === k} className={v === k ? 'on' : ''} disabled={!!done} onClick={() => setTips({ ...tips, [f.id]: k })}>{k}</button>)}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="row" style={{ padding: 12 }}>
            {done ? <span className="muted small grow">Ihr Schein über {fmtMoney(ticket!.stake)} ist abgegeben und wird nach dem Spieltag ausgewertet.</span> : <>
              <label className="field grow" style={{ margin: 0 }}><span>Einsatz</span><select value={stake} onChange={(e) => setStake(Number(e.target.value))} data-testid="toto-stake">{[TOTO_MIN, 25_000, 50_000, 100_000, 250_000, 500_000, TOTO_MAX].map((v) => <option key={v} value={v}>{fmtMoney(v)}</option>)}</select></label>
              <Btn kind="ghost" onClick={() => { const r: Record<string, '1' | '0' | '2'> = {}; for (const f of fx) r[f.id] = (['1', '0', '2'] as const)[Math.floor(Math.random() * 3)]; setTips(r); }}>Zufallstipp</Btn>
              <Btn kind="primary" disabled={fx.some((f) => !tips[f.id])} onClick={() => void act({ t: 'toto', tips, stake })} testid="toto-submit">Schein abgeben</Btn>
            </>}
          </div>
        </Card>
      )}
    </div>
  );
}
