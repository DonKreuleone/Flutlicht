// Spieltag als beschleunigter Live-Ticker mit Eingriffen, Spielbericht und Saisonrückblick.
import React, { useEffect, useRef, useState } from 'react';
import { useApp, S, myClub, matchCmd, finishMatchday, go, setSettings, next, bump, toast } from '../store';
import { Card, Btn, Notice, Seg, Bar, Tabs, ClubName, ClubLink, Strength } from '../ui';
import { Icon } from '../icons';
import { stepRun, FORMATIONS, STYLE_NAMES, table, posRating, formation, tacticFormation, posFromXY, altPositions, hashSeed, type MatchState, type Game, type LeagueComp, type TickerLine } from '../../engine';
import { LeagueTable } from './league';
import { api } from '../api';
import { ShotScene } from './shotscene';
import { useSlotDrag, nearSlot } from '../drag';

const SPEEDS = [900, 450, 200, 80, 25];
const SPEED_NAMES = ['Langsam', 'Normal', 'Schnell', 'Sehr schnell', 'Turbo'];

/** Entscheidet, ob eine Tickerzeile als Torszene eingeblendet wird. */
function wantsScene(l: TickerLine, scenes: 'alle' | 'tore' | 'aus', speed: number): boolean {
  if (!l.x || scenes === 'aus' || speed >= 4) return false;
  return scenes === 'tore' ? l.k === 'tor' : l.x.big;
}

function SceneSelect({ value }: { value: 'alle' | 'tore' | 'aus' }) {
  return (
    <select value={value} onChange={(e) => setSettings({ scenes: e.target.value as any })} style={{ width: 'auto' }} aria-label="Torszenen" data-testid="scene-mode">
      <option value="alle">Torszenen bei Großchancen</option>
      <option value="tore">Torszenen nur bei Toren</option>
      <option value="aus">Keine Torszenen</option>
    </select>
  );
}

function Scoreboard({ name0, name1, g0, g1, minute, extra }: { name0: string; name1: string; g0: number; g1: number; minute: number; extra?: string }) {
  return (
    <div className="score" data-testid="scoreboard">
      <div className="t">{name0}</div>
      <div className="g">{g0}:{g1}</div>
      <div className="t">{name1}</div>
      <div className="m">{minute === 0 ? 'Vor dem Anpfiff' : `${minute}. Minute`}{extra ? ` · ${extra}` : ''}</div>
    </div>
  );
}

export function TickerList({ lines }: { lines: TickerLine[] }) {
  return (
    <div className="ticker" data-testid="ticker">
      {lines.map((l, i) => <div key={i} className={`tk ${l.k}`}><span className="m">{l.m}'</span><span>{l.text}</span></div>)}
    </div>
  );
}

function Conference({ ms, mine, g }: { ms: MatchState[]; mine?: string; g: Game }) {
  const prev = useRef<Record<string, number>>({});
  return (
    <div className="conf">
      {ms.filter((m) => m.fid !== mine).map((m) => {
        const tot = m.s[0].goals + m.s[1].goals;
        const flash = prev.current[m.fid] !== undefined && prev.current[m.fid] !== tot;
        prev.current[m.fid] = tot;
        return (
          <div key={m.fid + ':' + tot} className={`cr ${flash ? 'flash' : ''}`}>
            <span className="h"><ClubLink g={g} id={m.s[0].club} short /></span><span className="s">{m.s[0].goals}:{m.s[1].goals}</span><span className="a"><ClubLink g={g} id={m.s[1].club} short /></span>
          </div>
        );
      })}
    </div>
  );
}

export function MatchScreen() {
  const a = useApp();
  const g = a.game!;
  const run = a.run;
  const club = myClub();
  const [playing, setPlaying] = useState(true);
  const [outSel, setOutSel] = useState('');
  const [inSel, setInSel] = useState('');
  const m = run?.matches.find((x) => x.s[0].club === club || x.s[1].club === club);
  const speed = a.settings.speed;
  const scenes = a.settings.scenes ?? 'alle';
  const [queue, setQueue] = useState<TickerLine[]>([]);
  const seen = useRef<number>(m?.log.length ?? 0);
  const cine = queue.length > 0;
  useEffect(() => {
    if (!run || !playing || cine) return;
    const t = setInterval(() => {
      const done = stepRun(run);
      if (done) { setPlaying(false); S.runDone = true; }
      const mm = run.matches.find((x) => x.s[0].club === club || x.s[1].club === club);
      if (mm) {
        const fresh = mm.log.slice(seen.current).filter((l) => wantsScene(l, scenes, speed));
        seen.current = mm.log.length;
        if (fresh.length) setQueue((q) => [...q, ...fresh]);
      }
      bump();
    }, SPEEDS[speed] ?? 200);
    return () => clearInterval(t);
  }, [run, playing, speed, cine, scenes]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT')) return;
      if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
      if (e.key === 'f' || e.key === '+') setSettings({ speed: Math.min(SPEEDS.length - 1, S.settings.speed + 1) });
      if (e.key === '-') setSettings({ speed: Math.max(0, S.settings.speed - 1) });
      if (e.key === 'Enter' && S.runDone) finishMatchday();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  if (!run) return <div className="stack"><Notice>Gerade läuft kein Spieltag.</Notice><Btn kind="primary" onClick={() => go('office')}>Zum Büro</Btn></div>;
  const allDone = run.matches.every((x) => x.done);
  const toEnd = () => { while (!stepRun(run)) { /* weiter */ } setPlaying(false); S.runDone = true; setQueue([]); if (m) seen.current = m.log.length; bump(); };
  if (!m) {
    return (
      <div className="stack">
        <h1>{run.label}</h1>
        <Notice>Ihr Verein spielt an diesem Termin nicht.</Notice>
        <Btn kind="primary" onClick={() => { toEnd(); finishMatchday(); }}>Ergebnisse berechnen</Btn>
      </div>
    );
  }
  const side: 0 | 1 = m.s[0].club === club ? 0 : 1;
  const mySide = m.s[side];
  const onPitch = mySide.on.filter((o) => !o.out || o.out === 'verletzt');
  const lines = m.log;
  const doSub = () => {
    if (!outSel || !inSel) { toast('Bitte einen Spieler für Aus- und Einwechslung wählen.', 'bad'); return; }
    const err = matchCmd({ t: 'sub', out: outSel, in: inSel });
    if (err) toast(err, 'bad'); else { setOutSel(''); setInSel(''); }
  };
  return (
    <div className="stack">
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>{run.label}</h1><span className="muted small">{g.comps[g.fixtures[m.fid].comp]?.name}</span></div>
      <Scoreboard name0={g.clubs[m.s[0].club].name} name1={g.clubs[m.s[1].club].name} g0={m.s[0].goals} g1={m.s[1].goals} minute={m.minute} extra={m.agg ? `Hinspiel ${m.agg[1]}:${m.agg[0]}` : m.pens ? `Elfmeterschießen ${m.pens[0]}:${m.pens[1]}` : undefined} />
      <MatchScene m={m} g={g} dur={Math.max(140, Math.min(900, (SPEEDS[speed] ?? 200) * 0.9))} />
      {queue[0] && (() => {
        const l = queue[0];
        const si = (l.side === 1 ? 1 : 0) as 0 | 1;
        const at = g.clubs[m.s[si].club], df = g.clubs[m.s[1 - si].club];
        return <ShotScene key={`${l.m}-${l.text}-${queue.length}`} line={l} att={at.col} def={df.col} crowd={g.clubs[m.s[0].club].col} attName={at.short} defName={df.short} speed={speed} onDone={() => setQueue((q) => q.slice(1))} />;
      })()}
      <div className="row">
        {!allDone && <Btn kind="primary" icon={playing ? 'pause' : 'play'} onClick={() => setPlaying(!playing)} testid="play-pause">{playing ? 'Pause' : 'Weiter'}</Btn>}
        {!allDone && <Btn icon="fast" onClick={toEnd} testid="to-end">Sofort zu Ende</Btn>}
        {allDone && <Btn kind="flood" big icon="check" onClick={finishMatchday} testid="finish-matchday">Spieltag abschließen</Btn>}
        <select value={speed} onChange={(e) => setSettings({ speed: Number(e.target.value) })} style={{ width: 'auto' }} aria-label="Geschwindigkeit">
          {SPEED_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}
        </select>
        <SceneSelect value={scenes} />
      </div>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <Card title="Live-Ticker" icon="whistle"><TickerList lines={[...lines].slice(-80)} /></Card>
        <div className="stack">
          {!m.done && (
            <Card title={`Eingreifen · ${mySide.subsLeft} Wechsel übrig`} icon="sub">
              <div className="stack">
                <div className="grid2" style={{ gap: 8 }}>
                  <label className="field"><span>Raus</span><select value={outSel} onChange={(e) => setOutSel(e.target.value)} data-testid="sub-out">
                    <option value="">wählen</option>
                    {onPitch.map((o) => <option key={o.pid} value={o.pid}>{m.info[o.pid].n} ({mySide.slots[o.slot]}{altPositions(m.info[o.pid]).length ? `, auch ${altPositions(m.info[o.pid]).join(', ')}` : ''}, {Math.round(o.cond)} %){o.out === 'verletzt' ? ' verletzt' : ''}</option>)}
                  </select></label>
                  <label className="field"><span>Rein</span><select value={inSel} onChange={(e) => setInSel(e.target.value)} data-testid="sub-in">
                    <option value="">wählen</option>
                    {mySide.bench.map((id) => <option key={id} value={id}>{m.info[id].n} ({m.info[id].pos}{altPositions(m.info[id]).length ? `, auch ${altPositions(m.info[id]).join(', ')}` : ''}, Fitness {Math.round(m.info[id].fit)} %)</option>)}
                  </select></label>
                </div>
                <Btn icon="swap" onClick={doSub} disabled={mySide.subsLeft <= 0} testid="do-sub">Wechseln</Btn>
                <label className="field"><span>Ausrichtung</span>
                  <Seg options={[[-2, 'Mauern'], [-1, 'Defensiv'], [0, 'Normal'], [1, 'Offensiv'], [2, 'Alles nach vorn']]} value={mySide.tactic.mentality} onChange={(v) => matchCmd({ t: 'tactic', tactic: { mentality: v as any } })} />
                </label>
                <div className="grid2" style={{ gap: 8 }}>
                  <label className="field"><span>System</span><select value={mySide.tactic.formation} onChange={(e) => matchCmd({ t: 'tactic', tactic: { formation: e.target.value } })}>{FORMATIONS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
                  <label className="field"><span>Spielweise</span><select value={mySide.tactic.style} onChange={(e) => matchCmd({ t: 'tactic', tactic: { style: e.target.value as any } })}>{Object.entries(STYLE_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                </div>
              </div>
            </Card>
          )}
          <LivePitch m={m} side={side} />
          {run.matches.length > 1 && <Card title="Konferenz" icon="ball"><Conference ms={run.matches} mine={m.fid} g={g} /></Card>}
          {m.done && <MatchStats m={m} g={g} />}
        </div>
      </div>
      <p className="muted small">Tastatur <span className="kbd">Leertaste</span> Pause, <span className="kbd">F</span> schneller, <span className="kbd">-</span> langsamer, <span className="kbd">Enter</span> abschließen. Ihre Eingriffe gelten ab der nächsten Spielminute. Wer nicht eingreift, spielt nach dem gespeicherten Spielplan.</p>
    </div>
  );
}

function MatchStats({ m, g }: { m: MatchState; g: Game }) {
  const tot = m.s[0].poss + m.s[1].poss || 1;
  return (
    <Card title="Statistik" icon="stats">
      <table className="tbl"><tbody>
        <tr><td className="r">{Math.round((m.s[0].poss / tot) * 100)} %</td><td className="c muted">Ballbesitz</td><td>{Math.round((m.s[1].poss / tot) * 100)} %</td></tr>
        <tr><td className="r">{m.s[0].shots}</td><td className="c muted">Torschüsse</td><td>{m.s[1].shots}</td></tr>
        <tr><td className="r">{m.s[0].onT}</td><td className="c muted">aufs Tor</td><td>{m.s[1].onT}</td></tr>
        <tr><td className="r">{m.s[0].fouls}</td><td className="c muted">Fouls</td><td>{m.s[1].fouls}</td></tr>
      </tbody></table>
      <div className="muted small">{g.clubs[m.s[0].club].short} gegen {g.clubs[m.s[1].club].short}</div>
    </Card>
  );
}

export function ReplayScreen() {
  const a = useApp();
  const g = a.game!;
  const f = g.fixtures[a.params.fixture];
  const [minute, setMinute] = useState(a.params.instant ? 200 : 0);
  const [queue, setQueue] = useState<TickerLine[]>([]);
  const scenes = a.settings.scenes ?? 'alle';
  useEffect(() => {
    if (!f || minute >= 130 || queue.length) return;
    const t = setTimeout(() => {
      const nm = minute + 1;
      const q = (f.ticker ?? []).filter((l) => l.m === nm && wantsScene(l, scenes, a.settings.speed));
      if (q.length) setQueue(q);
      setMinute(nm);
    }, SPEEDS[a.settings.speed] ?? 200);
    return () => clearTimeout(t);
  }, [minute, f, a.settings.speed, queue.length, scenes]);
  if (!f || !f.ticker) return <div className="stack"><Notice>Für dieses Spiel liegt kein Spielbericht vor.</Notice><Btn onClick={() => go('league')}>Zurück</Btn></div>;
  const shown = f.ticker.filter((l) => l.m <= minute);
  const last = [...shown].reverse().find((l) => l.score);
  const sc = last?.score ?? [0, 0];
  const end = minute >= Math.max(...f.ticker.map((l) => l.m));
  const club = myClub();
  const grades = Object.entries(f.grades ?? {}).filter(([pid]) => g.players[pid] && g.players[pid].club === club).sort((x, y) => x[1] - y[1]);
  return (
    <div className="stack">
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Spielbericht</h1><Btn icon="back" onClick={() => go('office')}>Zum Büro</Btn></div>
      {a.online && <Notice>In der Online-Liga werden alle Spiele gleichzeitig auf dem Server berechnet. Hier sehen Sie den Ticker Ihres Spiels als Wiedergabe. Eingriffe erfolgen über Ihren gespeicherten Spielplan, damit niemand durch seine Anwesenheitszeit bevorzugt wird. Für gemeinsame Live-Spieltage gibt es den synchronen Modus.</Notice>}
      <Scoreboard name0={g.clubs[f.h].name} name1={g.clubs[f.a].name} g0={end ? f.hg : sc[0]} g1={end ? f.ag : sc[1]} minute={Math.min(minute, f.et ? 120 : 90)} extra={end ? (f.pen ? `i. E. ${f.pen[0]}:${f.pen[1]}` : 'Endstand') : undefined} />
      {queue[0] && (() => {
        const l = queue[0];
        const at = g.clubs[l.side === 1 ? f.a : f.h], df = g.clubs[l.side === 1 ? f.h : f.a];
        return <ShotScene key={`${l.m}-${l.text}-${queue.length}`} line={l} att={at.col} def={df.col} crowd={g.clubs[f.h].col} attName={at.short} defName={df.short} speed={a.settings.speed} onDone={() => setQueue((q) => q.slice(1))} />;
      })()}
      <div className="row"><Btn icon="fast" onClick={() => { setQueue([]); setMinute(200); }} testid="replay-end">Alles anzeigen</Btn><SceneSelect value={scenes} /></div>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <Card title="Ticker" icon="whistle"><TickerList lines={shown} /></Card>
        <div className="stack">
          {end && f.stats && (
            <Card title="Statistik" icon="stats">
              <table className="tbl"><tbody>
                <tr><td className="r">{f.stats.poss[0]} %</td><td className="c muted">Ballbesitz</td><td>{f.stats.poss[1]} %</td></tr>
                <tr><td className="r">{f.stats.shots[0]}</td><td className="c muted">Torschüsse</td><td>{f.stats.shots[1]}</td></tr>
                <tr><td className="r">{f.stats.onT[0]}</td><td className="c muted">aufs Tor</td><td>{f.stats.onT[1]}</td></tr>
                <tr><td className="r">{f.att?.toLocaleString('de-DE') ?? ''}</td><td className="c muted">Zuschauer</td><td></td></tr>
              </tbody></table>
            </Card>
          )}
          {end && grades.length > 0 && (
            <Card title="Noten Ihrer Spieler" icon="star" flush>
              <table className="tbl"><tbody>{grades.map(([pid, v]) => <tr key={pid}><td>{g.players[pid].last}</td><td className="r num"><b>{v.toFixed(1)}</b></td></tr>)}</tbody></table>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReviewScreen() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const r = g.review;
  const [tab, setTab] = useState('rueckblick');
  if (g.phase !== 'end' || !r) return <div className="stack"><Notice>Der Saisonrückblick erscheint nach dem letzten Spieltag.</Notice><Btn onClick={() => go('office')}>Zum Büro</Btn></div>;
  const last = g.history[g.history.length - 1];
  const l = g.comps[club.league] as LeagueComp;
  return (
    <div className="stack">
      <div className="card hero"><h1 style={{ margin: 0 }}>Saisonrückblick {r.season}/{String(r.season + 1).slice(2)}</h1><div className="muted">{r.verdict}</div></div>
      <Tabs tabs={[['rueckblick', 'Rückblick'], ['tabelle', 'Abschlusstabelle'], ['titel', 'Titel und Torjäger']]} value={tab} onChange={setTab} />
      {tab === 'rueckblick' && <Card title="Ihre Saison" icon="cup"><ul style={{ margin: 0, paddingLeft: 18 }}>{r.lines.map((x, i) => <li key={i}>{x}</li>)}</ul></Card>}
      {tab === 'tabelle' && <Card flush title={l.name}><LeagueTable g={g} l={l} me={club.id} /></Card>}
      {tab === 'titel' && last && (
        <div className="grid2">
          <Card title="Auf- und Abstieg" icon="table" flush>
            <table className="tbl"><tbody>{last.leagues.map((x) => (
              <tr key={x.id}><td>{x.name}</td><td>Meister <ClubName g={g} id={x.champion} short /></td><td className="small">{x.promoted.length ? `Aufsteiger ${x.promoted.map((c) => g.clubs[c].short).join(', ')}` : ''}{x.relegated.length ? ` Absteiger ${x.relegated.map((c) => g.clubs[c].short).join(', ')}` : ''}</td></tr>
            ))}</tbody></table>
          </Card>
          <Card title="Torjäger" icon="ball" flush>
            <table className="tbl"><tbody>{last.topScorers.filter((s) => g.comps[s.league] && (g.comps[s.league] as LeagueComp).tier === 1).slice(0, 15).map((s, i) => <tr key={i}><td>{s.name}</td><td className="muted small">{(g.comps[s.league] as LeagueComp).short}</td><td className="r num">{s.goals}</td></tr>)}</tbody></table>
          </Card>
        </div>
      )}
      <Btn kind="flood" big icon="next" onClick={() => void next()} testid="new-season">{a.online ? 'Bereit für die neue Saison' : 'Neue Saison starten'}</Btn>
      <p className="muted small">Beim Saisonwechsel werden Auf- und Abstieg vollzogen, auslaufende Verträge beendet, Spieler altern und manche beenden ihre Karriere. Neue Talente kommen aus der Jugend.</p>
    </div>
  );
}

/** Synchroner Live-Spieltag in Online-Ligen. */
export function OnlineLive() {
  const a = useApp();
  const g = a.game!;
  const feed = a.liveFeed;
  const club = myClub();
  const lastTick = feed[feed.length - 1];
  const myFid = lastTick?.scores?.find((s: any) => s.h === club || s.a === club)?.fid;
  const lines = feed.flatMap((t: any) => (t.lines ?? []).filter((l: any) => l.fid === myFid));
  const send = async (cmd: any) => {
    try { await api(`/api/leagues/${a.online!.league.id}/live/cmd`, { body: { cmd } }); toast('Anweisung gilt ab der nächsten Minute.', 'ok'); }
    catch (e) { toast((e as Error).message, 'bad'); }
  };
  const mine = lastTick?.scores?.find((s: any) => s.fid === myFid);
  return (
    <Card title="Live-Spieltag" icon="whistle">
      {!lastTick ? <p className="muted">Warte auf Anpfiff …</p> : (
        <div className="stack">
          {mine && <Scoreboard name0={g.clubs[mine.h]?.name ?? ''} name1={g.clubs[mine.a]?.name ?? ''} g0={mine.hg} g1={mine.ag} minute={lastTick.minute} />}
          <Seg options={[[-1, 'Defensiv'], [0, 'Normal'], [1, 'Offensiv'], [2, 'Alles nach vorn']]} value={0} onChange={(v) => void send({ t: 'tactic', tactic: { mentality: v } })} />
          <TickerList lines={lines} />
        </div>
      )}
    </Card>
  );
}

export { table };

// ---------- Spielfeld mit Positionstausch und Wechsel per Tippen ----------
function LivePitch({ m, side }: { m: MatchState; side: 0 | 1 }) {
  useApp();
  const [sel, setSel] = useState<number | null>(null);
  const s = m.s[side];
  const f = tacticFormation(s.tactic);
  const at = (slot: number) => s.on.find((o) => o.slot === slot && !o.out) ?? [...s.on].reverse().find((o) => o.slot === slot);
  const tapSlot = (i: number) => {
    if (m.done) return;
    const o = at(i);
    if (sel === null) { if (o && !o.out) setSel(i); return; }
    if (sel === i) { setSel(null); return; }
    const err = matchCmd({ t: 'swap', a: sel, b: i });
    if (err) toast(err, 'bad'); else toast('Positionen getauscht.', 'ok');
    setSel(null);
  };
  const tapBench = (id: string) => {
    if (sel === null) { toast('Erst den Spieler auf dem Platz antippen, der raus soll.', 'info'); return; }
    const o = at(sel);
    if (!o) return;
    const err = matchCmd({ t: 'sub', out: o.pid, in: id });
    if (err) toast(err, 'bad');
    setSel(null);
  };
  const condColor = (c: number) => (c >= 75 ? 'var(--ok)' : c >= 55 ? 'var(--warn)' : 'var(--bad)');
  const drag = useSlotDrag(
    (i, x, y) => {
      if (m.done) return;
      const other = nearSlot(f.xy, i, x, y);
      const err = other !== null && other > 0 ? matchCmd({ t: 'swap', a: i, b: other }) : matchCmd({ t: 'move', slot: i, x, y });
      if (err) toast(err, 'bad'); else toast(other !== null && other > 0 ? 'Positionen getauscht.' : `Neue Position ${posFromXY(x, y)} ab der nächsten Minute.`, 'ok');
      setSel(null);
    },
    (i) => tapSlot(i),
    (i) => i > 0 && !m.done && !!at(i) && !at(i)!.out,
  );
  return (
    <Card title={`Spielfeld · ${f.name} · ${s.subsLeft} Wechsel übrig`} icon="lineup">
      <div className="stack">
        <div className="pitch" data-testid="live-pitch" style={{ maxWidth: 420 }} ref={drag.ref}>
          <div className="ln" style={{ left: 0, right: 0, top: '50%', height: 0 }} />
          <div className="ln" style={{ left: '35%', width: '30%', top: '43%', height: '14%', borderRadius: '50%' }} />
          <div className="ln" style={{ left: '22%', width: '56%', bottom: 0, height: '16%', borderBottom: 0 }} />
          <div className="ln" style={{ left: '22%', width: '56%', top: 0, height: '16%', borderTop: 0 }} />
          {f.slots.map((pos, i) => {
            const o = at(i);
            const out = !o || !!o.out;
            const d = drag.drag?.i === i ? drag.drag : null;
            const showPos = d ? posFromXY(d.x, d.y) : pos;
            return (
              <button key={i} className={`slot ${out ? 'empty' : ''} ${sel === i ? 'sel' : ''} ${d ? 'dragging' : ''} ${i > 0 && !out ? 'movable' : ''}`} style={{ left: `${d ? d.x : f.xy[i][0]}%`, bottom: `${d ? d.y : f.xy[i][1]}%`, opacity: out ? 0.55 : 1 }} {...drag.handlers(i)} data-live-slot={i} aria-label={`${pos}${o ? `, ${m.info[o.pid].n}` : ''}`}>
                <span className="dot" style={o && !o.out ? { boxShadow: `0 0 0 3px ${condColor(o.cond)}` } : undefined}>{o ? Math.round(o.cond) : '·'}</span>
                <span className="nm">{o ? m.info[o.pid].n : pos}{o?.out === 'rot' ? ' (Rot)' : o?.out === 'verletzt' ? ' (verletzt)' : ''}</span>
                <span className="ps">{showPos}</span>
              </button>
            );
          })}
        </div>
        {sel !== null && at(sel) && (() => {
          const o = at(sel)!;
          const pi = m.info[o.pid];
          const alt = altPositions(pi);
          return <div className="notice info small" data-testid="live-sel-info"><div className="grow"><b>{pi.n}</b> spielt auf {f.slots[sel]}. Gelernte Position {pi.pos}{alt.length ? `, kann auch ${alt.join(' und ')}` : ', keine Nebenposition'}. Kraft {Math.round(o.cond)} %.</div></div>;
        })()}
        <div className="muted small">Zahl im Kreis ist die aktuelle Kraft in Prozent. Spieler antippen, dann einen zweiten Spieler zum Tauschen der Positionen oder einen Ersatzspieler zum Einwechseln. Einen Spieler an eine andere Stelle ziehen ändert seine Position, zum Beispiel vom DM zum ZM. Nach einer Roten Karte füllt ein Spieler die Lücke, wenn Sie ihn auf den leeren Platz ziehen oder erst ihn und dann den leeren Platz antippen. Danach können Sie ihn wie gewohnt gegen einen Ersatzspieler tauschen.</div>
        {!m.done && s.bench.length > 0 && (
          <div className="row" data-testid="live-bench">
            {s.bench.map((id) => <button key={id} className="btn small" onClick={() => tapBench(id)} data-bench={id}><span className="tag pos">{m.info[id].pos}</span>{m.info[id].n}{altPositions(m.info[id]).length > 0 && <span className="muted small"> auch {altPositions(m.info[id]).join(', ')}</span>}<span className="bench-fit" style={{ ['--fc' as any]: condColor(m.info[id].fit) }} title="Fitness">{Math.round(m.info[id].fit)} %</span></button>)}
          </div>
        )}
      </div>
    </Card>
  );
}

// ---------- Kleine Spielszene mit Animation ----------
function readable(c: string): string {
  const h = c.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 150 ? '#111' : '#fff';
}

function MatchScene({ m, g, dur }: { m: MatchState; g: Game; dur: number }) {
  const last = m.log[m.log.length - 1];
  const ev = last && last.m === m.minute && last.side !== -1 ? last : null;
  const rnd = (k: number) => (hashSeed(m.fid, m.minute, k) % 1000) / 1000;
  const poss = m.ball ?? 0;
  // Trikotfarben, die auf dem Rasen kaum zu sehen wären, durch die Zweitfarbe ersetzen
  const greenish = (c: string) => { const n = parseInt(c.replace('#', '').padEnd(6, '0'), 16); const r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255; return gg > r + 25 && gg > b + 10 && gg < 200; };
  const kit = (col: [string, string]): [string, string] => (greenish(col[0]) ? (greenish(col[1]) ? ['#ffffff', '#111111'] : [col[1], col[0]]) : col);
  const c0 = kit(g.clubs[m.s[0].club].col);
  let c1 = kit(g.clubs[m.s[1].club].col);
  if (c1[0].toLowerCase() === c0[0].toLowerCase()) c1 = [c1[1], c1[0]];
  // Ballposition
  let bx: number; let by: number;
  if (ev?.k === 'tor') { bx = ev.side === 0 ? 104 : 1; by = 31 + rnd(1) * 6; }
  else if (ev && (ev.k === 'chance' || ev.k === 'elfer')) { bx = ev.side === 0 ? 93 : 12; by = 22 + rnd(2) * 24; }
  else if (m.minute === 0 || last?.k === 'halbzeit' || last?.k === 'anpfiff') { bx = 52.5; by = 34; }
  else { const d = 0.15 + rnd(3) * 0.75; bx = poss === 0 ? 30 + d * 60 : 75 - d * 60; by = 8 + rnd(4) * 52; }
  const shift = (si: 0 | 1) => (poss === si ? 7 : -4) * (si === 0 ? 1 : -1);
  const players = (si: 0 | 1) => {
    const side = m.s[si];
    const f = tacticFormation(side.tactic);
    return side.on.filter((o) => !o.out).map((o) => {
      const [x, y] = f.xy[o.slot] ?? [50, 50];
      const depth = 3 + (y / 100) * 47;
      const jx = (rnd(10 + o.slot + si * 11) - 0.5) * 4;
      const px = (si === 0 ? depth : 105 - depth) + shift(si) + jx;
      const py = 4 + (x / 100) * 60;
      return { k: o.pid, px: Math.max(2, Math.min(103, px)), py, gk: side.slots[o.slot] === 'TW' };
    });
  };
  const flash = ev?.k === 'tor' ? 'TOR!' : ev?.k === 'gelb' ? 'Gelbe Karte' : ev?.k === 'rot' ? 'Rote Karte' : ev?.k === 'verletzung' ? 'Verletzung' : ev?.k === 'wechsel' ? 'Wechsel' : ev?.k === 'elfer' ? 'Elfmeter' : null;
  const tr = { transition: `transform ${dur}ms ease-in-out` };
  return (
    <div className="scene" data-testid="match-scene">
      <svg viewBox="0 0 105 68" role="img" aria-label={`Spielszene ${m.minute}. Minute${ev ? `, ${ev.text}` : ''}`}>
        <defs>
          <pattern id="mown" width="21" height="68" patternUnits="userSpaceOnUse"><rect width="10.5" height="68" fill="#2f8a52" /><rect x="10.5" width="10.5" height="68" fill="#2a7f4b" /></pattern>
        </defs>
        <rect width="105" height="68" fill="url(#mown)" />
        <g fill="none" stroke="rgba(255,255,255,.8)" strokeWidth="0.45">
          <rect x="0.5" y="0.5" width="104" height="67" />
          <line x1="52.5" y1="0.5" x2="52.5" y2="67.5" />
          <circle cx="52.5" cy="34" r="9.15" />
          <rect x="0.5" y="13.85" width="16.5" height="40.3" /><rect x="88" y="13.85" width="16.5" height="40.3" />
          <rect x="0.5" y="24.85" width="5.5" height="18.3" /><rect x="99" y="24.85" width="5.5" height="18.3" />
        </g>
        <rect x="-1.5" y="30.3" width="2" height="7.4" fill="#fff" opacity=".85" /><rect x="104.5" y="30.3" width="2" height="7.4" fill="#fff" opacity=".85" />
        {([0, 1] as const).map((si) => players(si).map((p) => (
          <g key={p.k} style={{ ...tr, transform: `translate(${p.px}px, ${p.py}px)` }}>
            <circle r="1.9" fill={p.gk ? '#f4c430' : (si === 0 ? c0 : c1)[0]} stroke={(si === 0 ? c0 : c1)[1]} strokeWidth="0.6" />
          </g>
        )))}
        <g style={{ ...tr, transform: `translate(${bx}px, ${by}px)` }}>
          <circle r="1.25" fill="#fff" stroke="#111" strokeWidth="0.35" />
        </g>
      </svg>
      {flash && <div key={`${m.minute}-${ev?.k}`} className={`scene-flash ${ev?.k}`}>{flash}{ev?.k === 'tor' ? <span>{ev.side === 0 ? g.clubs[m.s[0].club].short : g.clubs[m.s[1].club].short}</span> : null}</div>}
      <div className="scene-legend small"><span style={{ background: c0[0], color: readable(c0[0]) }}>{g.clubs[m.s[0].club].short} spielt nach rechts</span><span style={{ background: c1[0], color: readable(c1[0]) }}>{g.clubs[m.s[1].club].short}</span></div>
    </div>
  );
}
