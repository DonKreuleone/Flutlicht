// Wettbewerbe: Tabellen, Spielplan, Pokale, Statistiken.
import React, { useState } from 'react';
import { useApp, myClub, go, openPlayer } from '../store';
import { Card, Tabs, ClubName, ClubLink, Form, Notice, Btn } from '../ui';
import { table, leagues, cups, leagueRoundsCount, lowerLeague, grade, groupTable, type Game, type LeagueComp, type CupComp, type Fixture } from '../../engine';

function zone(g: Game, l: LeagueComp, i: number): string {
  const n = l.clubs.length;
  const lower = lowerLeague(g, l);
  if (l.tier === 1 && l.euro && i < l.euro) return 'zone-euro';
  if (l.promote && i < l.promote) return 'zone-up';
  if (l.promote && l.tier > 1 && i === l.promote && Object.values(g.comps).some((c) => c.type === 'league' && c.country === l.country && c.tier === l.tier - 1 && c.playoff)) return 'zone-rel';
  if (lower && l.relegate && i >= n - l.relegate) return 'zone-down';
  if (lower && l.playoff && l.relegate && i === n - l.relegate - 1) return 'zone-rel';
  return '';
}

export function LeagueTable({ g, l, me }: { g: Game; l: LeagueComp; me: string }) {
  const t = table(g, l.id);
  return (
    <div className="tbl-wrap">
      <table className="tbl" data-testid="league-table">
        <thead><tr><th className="r">#</th><th>Verein</th><th className="r">Sp</th><th className="r hide-sm">S</th><th className="r hide-sm">U</th><th className="r hide-sm">N</th><th className="r">Tore</th><th className="r">Diff</th><th className="r">Pkt</th><th className="hide-sm">Form</th></tr></thead>
        <tbody>{t.map((r, i) => (
          <tr key={r.club} className={`${r.club === me ? 'me' : ''}`}>
            <td className={`r num ${zone(g, l, i)}`}>{i + 1}</td>
            <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}><ClubName g={g} id={r.club} /></td>
            <td className="r num">{r.p}</td><td className="r num hide-sm">{r.w}</td><td className="r num hide-sm">{r.d}</td><td className="r num hide-sm">{r.l}</td>
            <td className="r num">{r.gf}:{r.ga}</td><td className="r num">{r.gd > 0 ? '+' : ''}{r.gd}</td>
            <td className="r num"><b>{r.pts}</b>{g.clubs[r.club].deduct ? <span className="bad small" title="Punktabzug"> (−{g.clubs[r.club].deduct})</span> : null}</td>
            <td className="hide-sm"><Form f={r.form} /></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function FixtureRow({ g, f, me }: { g: Game; f: Fixture; me: string }) {
  const mine = f.h === me || f.a === me;
  const clickable = f.played && f.ticker;
  return (
    <div className={`item ${clickable ? 'click' : ''}`} style={{ fontWeight: mine ? 700 : 400, minHeight: 40, background: mine ? 'rgba(244,196,48,.12)' : undefined }} onClick={clickable ? () => go('replay', { fixture: f.id }) : undefined}>
      <span className="grow r" style={{ textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><ClubLink g={g} id={f.h} short /></span>
      <span className="num" style={{ width: 64, textAlign: 'center' }}>{f.played ? `${f.hg}:${f.ag}` : '-:-'}{f.et ? <span className="small"> n.V.</span> : ''}</span>
      <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><ClubLink g={g} id={f.a} short /></span>
      {f.pen && <span className="small muted">i.E. {f.pen[0]}:{f.pen[1]}</span>}
    </div>
  );
}

export function LeagueScreen() {
  const a = useApp();
  const g = a.game!;
  const me = myClub();
  const [tab, setTab] = useState<string>(a.params.tab ?? 'tabelle');
  const [lid, setLid] = useState<string>(g.clubs[me].league);
  const [round, setRound] = useState<number | null>(null);
  const [cid, setCid] = useState<string>(cups(g).find((c) => c.country === g.clubs[me].country && c.scope === 'national')?.id ?? '');
  const l = g.comps[lid] as LeagueComp;
  const rounds = l ? leagueRoundsCount(l) : 0;
  const played = l ? l.rounds.findIndex((r) => r.some((fid) => !g.fixtures[fid]?.played)) : 0;
  const curRound = round ?? Math.max(0, played < 0 ? rounds - 1 : played);
  const cup = g.comps[cid] as CupComp | undefined;
  const allCups = cups(g).filter((c) => c.rounds.length || c.entrants.length);
  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Wettbewerbe</h1>
      <Tabs tabs={[['tabelle', 'Tabelle'], ['spielplan', 'Spielplan'], ['pokal', 'Pokale'], ['statistik', 'Statistik']]} value={tab} onChange={setTab} />
      {(tab === 'tabelle' || tab === 'spielplan' || tab === 'statistik') && (
        <select value={lid} onChange={(e) => { setLid(e.target.value); setRound(null); }} style={{ maxWidth: 420 }} aria-label="Liga" data-testid="league-pick">
          {g.countries.map((c) => <optgroup key={c.id} label={`${c.name}${c.active ? '' : ' (Hintergrund)'}`}>{leagues(g).filter((x) => x.country === c.id).sort((x, y) => x.tier - y.tier).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
        </select>
      )}
      {tab === 'tabelle' && l && (
        <>
          <Card flush><LeagueTable g={g} l={l} me={me} /></Card>
          <div className="row small muted" style={{ gap: 14 }}>
            {l.tier === 1 && l.euro > 0 && <span><span className="tag" style={{ background: 'var(--info)', color: '#fff' }}> </span> Kontinentalpokal</span>}
            {l.promote > 0 && <span><span className="tag" style={{ background: 'var(--ok)', color: '#fff' }}> </span> Aufstieg</span>}
            <span><span className="tag" style={{ background: 'var(--warn)', color: '#fff' }}> </span> Relegation</span>
            <span><span className="tag" style={{ background: 'var(--bad)', color: '#fff' }}> </span> Abstieg</span>
          </div>
          <Notice>Reihenfolge bei Punktgleichheit: Tordifferenz, dann erzielte Tore, dann alphabetisch. Punktabzüge aus dem Lizenzverfahren werden abgezogen.</Notice>
        </>
      )}
      {tab === 'spielplan' && l && (
        <Card flush title={`${curRound + 1}. Spieltag`} icon="calendar" right={<div className="row nowrap"><Btn small icon="back" disabled={curRound <= 0} onClick={() => setRound(curRound - 1)} title="Vorheriger Spieltag" /><Btn small disabled={curRound >= rounds - 1} onClick={() => setRound(curRound + 1)}>Nächster</Btn></div>}>
          <div className="list">{(l.rounds[curRound] ?? []).map((fid) => <FixtureRow key={fid} g={g} f={g.fixtures[fid]} me={me} />)}</div>
        </Card>
      )}
      {tab === 'pokal' && (
        <div className="stack">
          <select value={cid} onChange={(e) => setCid(e.target.value)} style={{ maxWidth: 420 }} aria-label="Pokal">
            {allCups.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {cup && (
            <>
              {cup.winner && <Notice kind="ok">Sieger <b><ClubName g={g} id={cup.winner} noCrest /></b></Notice>}
              {!cup.rounds.length && <div className="empty">Noch nicht ausgelost. Teilnehmer {cup.entrants.length}.</div>}
              {cup.groups && cup.groups.length > 0 && (
                <div className="group-grid" data-testid="cup-groups">
                  {cup.groups.map((gr, gi) => (
                    <Card key={gi} flush title={gr.name} icon="table">
                      <table className="tbl"><thead><tr><th>#</th><th>Verein</th><th className="r">Sp</th><th className="r">Tore</th><th className="r">Pkt</th></tr></thead>
                        <tbody>{groupTable(g, cup, gi).map((r, i) => (
                          <tr key={r.club} className={`${r.club === me ? 'me' : ''} ${i < 2 ? 'q' : ''}`}><td className="num">{i + 1}</td><td><ClubName g={g} id={r.club} short /></td><td className="r num">{r.p}</td><td className="r num">{r.gf}:{r.ga}</td><td className="r num"><b>{r.pts}</b></td></tr>
                        ))}</tbody></table>
                    </Card>
                  ))}
                </div>
              )}
              {cup.groups && <p className="muted small">Die ersten beiden jeder Gruppe erreichen die K.-o.-Runde mit Hin- und Rückspiel. Das Finale findet an einem neutralen Ort statt.</p>}
              {[...cup.rounds].map((r, i) => ({ r, i })).filter(({ r }) => !cup.groups || !r.group || !cup.entrants.includes(me) || r.fixtures.some((fid) => g.fixtures[fid]?.h === me || g.fixtures[fid]?.a === me)).reverse().map(({ r, i }) => (
                <Card key={i} flush title={r.name} icon="cup" right={r.byes.length ? <span className="muted small">{r.byes.length} Freilose</span> : null}>
                  <div className="list">{r.fixtures.filter((fid) => !r.group || !cup.entrants.includes(me) || g.fixtures[fid]?.h === me || g.fixtures[fid]?.a === me).map((fid) => <FixtureRow key={fid} g={g} f={g.fixtures[fid]} me={me} />)}</div>
                </Card>
              ))}
            </>
          )}
        </div>
      )}
      {tab === 'statistik' && l && <Stats g={g} l={l} />}
    </div>
  );
}

function Stats({ g, l }: { g: Game; l: LeagueComp }) {
  const ps = Object.values(g.players).filter((p) => p.club && l.clubs.includes(p.club));
  const lists: [string, (p: typeof ps[0]) => number, (v: number) => string, boolean][] = [
    ['Torjäger', (p) => p.st.goals, (v) => `${v}`, true],
    ['Vorlagen', (p) => p.st.assists, (v) => `${v}`, true],
    ['Beste Noten (mind. 5 Spiele)', (p) => (p.st.gradeN >= 5 ? grade(p.st.gradeSum, p.st.gradeN)! : 99), (v) => v.toFixed(1), false],
    ['Karten', (p) => p.st.yel + p.st.red * 3, (v) => `${v}`, true],
  ];
  return (
    <div className="grid2">
      {lists.map(([title, f, fmt, desc]) => {
        const top = ps.map((p) => ({ p, v: f(p) })).filter((x) => (desc ? x.v > 0 : x.v < 99)).sort((a, b) => (desc ? b.v - a.v : a.v - b.v)).slice(0, 10);
        return (
          <Card key={title} title={title} icon="stats" flush>
            {!top.length && <div className="empty">Noch keine Daten.</div>}
            <table className="tbl"><tbody>{top.map((x, i) => (
              <tr key={x.p.id} className="click" onClick={() => openPlayer(x.p.id)}><td className="r num" style={{ width: 28 }}>{i + 1}</td><td><b>{x.p.last}</b> <span className="muted small">{g.clubs[x.p.club!].short}</span></td><td className="r num">{fmt(x.v)}</td></tr>
            ))}</tbody></table>
          </Card>
        );
      })}
    </div>
  );
}
