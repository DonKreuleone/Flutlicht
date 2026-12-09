// Verein (Mitarbeiter, Jugend, Vorstand, Historie) und Training.
import React, { useState } from 'react';
import { useApp, act, myClub, me, openPlayer } from '../store';
import { Card, Btn, Notice, Money, Tabs, Bar, Seg, PosTag, Strength, ClubName, Talent } from '../ui';
import { STAFF_ROLES, STAFF_NAMES, STAFF_HELP, OBJ_NAMES, campOptions, campBlock, campsUsed, MAX_CAMPS, FOCUS_NAMES, INTENSITY_NAMES, fmtMoney, overall, age, squad, windowOpen, type LeagueComp, type TrainingFocus, youthQuality, prodigyChance, youthFunding, YOUTH_BUDGET_NAMES, YOUTH_BUDGET_F, staffLvl, ACHIEVEMENTS, RECORD_NAMES, type RecordKey, maxIndiv, retrainWeeks, altPositions, POSITIONS, type Pos, MENTOR_MIN_AGE } from '../../engine';

function RecordsPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const h = me();
  const rec = club.records ?? {};
  const keys = Object.keys(RECORD_NAMES) as RecordKey[];
  const got = h?.ach ?? {};
  const n = ACHIEVEMENTS.filter((x) => got[x.id]).length;
  return (
    <div className="stack" data-testid="records">
      <div className="grid2">
        <Card title="Vereinsrekorde" icon="stats" flush>
          <table className="tbl records-tbl"><tbody>
            {keys.map((k) => <tr key={k}><td>{RECORD_NAMES[k]}</td><td className="r">{rec[k] ? <><b>{rec[k]!.text}</b><div className="muted small">Saison {rec[k]!.season}/{String(rec[k]!.season + 1).slice(2)}</div></> : <span className="muted">noch offen</span>}</td></tr>)}
          </tbody></table>
        </Card>
        <Card title="Hall of Fame" icon="cup">
          {(club.fame ?? []).length ? <div className="stack" style={{ gap: 8 }}>{[...(club.fame ?? [])].reverse().map((x, i) => <div key={i} className="fame-row"><span className="fame-year">{x.season}/{String(x.season + 1).slice(2)}</span><div><b>{x.text}</b><div className="muted small">Trainer {x.manager}</div></div></div>)}</div>
            : <p className="muted small" style={{ margin: 0 }}>Hier stehen künftig die Titel Ihres Vereins mit dem Trainer, der sie geholt hat.</p>}
        </Card>
      </div>
      <Card title={`Erfolge · ${n} von ${ACHIEVEMENTS.length}`} icon="starFill">
        <div className="ach-grid">
          {ACHIEVEMENTS.map((x) => (
            <div key={x.id} className={`ach${got[x.id] ? ' on' : ''}`} data-testid={`ach-${x.id}`}>
              <div className="ach-medal" aria-hidden="true">{got[x.id] ? '★' : '?'}</div>
              <div><b>{x.name}</b><div className="small">{x.desc}</div>{got[x.id] && <div className="muted small">Saison {got[x.id].season}/{String(got[x.id].season + 1).slice(2)}</div>}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function ClubScreen() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const h = me()!;
  const [tab, setTab] = useState<string>(a.params.tab ?? 'stab');
  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>{club.name}</h1>
      <Tabs tabs={[['stab', 'Mitarbeiter'], ['jugend', 'Jugend', club.youthIntake.length], ['vorstand', 'Vorstand'], ['historie', 'Historie'], ['rekorde', 'Rekorde und Erfolge']]} value={tab} onChange={setTab} />
      {tab === 'rekorde' && <RecordsPanel />}
      {tab === 'stab' && (
        <div className="grid2">
          {STAFF_ROLES.map((r) => {
            const s = club.staff[r];
            const offers = club.staffOffers?.[r] ?? [];
            return (
              <Card key={r} title={STAFF_NAMES[r]} icon="staff">
                <div className="stack" style={{ gap: 8 }}>
                  <div className="muted small">{STAFF_HELP[r]}</div>
                  {s ? <div className="row"><b className="grow">{s.name}</b><span>Qualität {s.lvl} von 5</span></div> : <div className="muted">nicht besetzt</div>}
                  {s && <div className="row"><span className="grow muted small">Gehalt pro Jahr</span><Money v={s.sal} /></div>}
                  {s && <Bar v={s.lvl} max={5} />}
                  {!offers.length ? <Btn small icon="staff" onClick={() => void act({ t: 'staffOffers', role: r })}>Bewerbungen ansehen</Btn> : (
                    <div className="stack" style={{ gap: 6 }}>
                      {offers.map((o, i) => (
                        <div key={i} className="row"><span className="grow">{o.name}, Qualität {o.lvl}</span><Money v={o.sal} /><Btn small kind="primary" onClick={() => void act({ t: 'hire', role: r, index: i })}>Einstellen</Btn></div>
                      ))}
                      <div className="muted small">Der bisherige Mitarbeiter erhält eine Abfindung von einem halben Jahresgehalt.</div>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {tab === 'jugend' && (
        <div className="stack">
          <Notice>Zu Beginn jeder Saison kommen neue Talente aus der eigenen Jugend. Ein besserer Jugendtrainer, ein ausgebautes Jugendzentrum und eine hohe Jugendförderung bringen bessere Spieler und gelegentlich ein Ausnahmetalent. Nicht übernommene Talente verlassen den Verein zum Saisonstart.</Notice>
          <Card title="Ausbildung" icon="youth" testid="youth-quality">
            <div className="stack" style={{ gap: 8 }}>
              <div className="attr"><span>Qualität</span><Bar v={youthQuality(club) * 100} /><span className="num r">{Math.round(youthQuality(club) * 100)}</span></div>
              <div className="muted small">Jugendzentrum Stufe {club.stadium.youthCenter} von 3, Jugendtrainer Stufe {staffLvl(club, 'jugend')} von 5, Förderung „{YOUTH_BUDGET_NAMES[club.youthBudget ?? 0]}“. Chance auf ein Ausnahmetalent pro Saison etwa {Math.round(prodigyChance(club) * 100)} %.</div>
              <label className="field"><span>Jugendförderung</span>
                <Seg options={YOUTH_BUDGET_NAMES.map((n, i) => [i, n] as [number, string])} value={club.youthBudget ?? 0} onChange={(v) => void act({ t: 'youthBudget', level: v })} />
              </label>
              <div className="muted small">Kosten {fmtMoney(youthFunding(g, club))} pro Saison. Normal kostet das {YOUTH_BUDGET_F[0]}fache, erhöht das {String(YOUTH_BUDGET_F[1]).replace('.', ',')}fache und maximal das {YOUTH_BUDGET_F[2]}fache des Grundbetrags.</div>
            </div>
          </Card>
          <Card flush title="Nachwuchs" icon="youth">
            {!club.youthIntake.length && <div className="empty">Derzeit warten keine Jugendspieler auf eine Entscheidung.</div>}
            <div className="list">{club.youthIntake.map((id) => {
              const p = g.players[id];
              if (!p) return null;
              return (
                <div key={id} className="item">
                  <PosTag pos={p.pos} />
                  <div className="grow click" onClick={() => openPlayer(id)}><b>{p.first} {p.last}</b> {p.prodigy && <span className="tag prodigy">Ausnahmetalent</span>}<div className="muted small">{age(p, g.season)} Jahre</div></div>
                  <Strength v={overall(p)} /> <Talent g={g} p={p} club={club.id} />
                  <Btn small kind="primary" onClick={() => void act({ t: 'youth', player: id, accept: true })} testid="youth-accept">Profivertrag</Btn>
                  <Btn small onClick={() => void act({ t: 'youth', player: id, accept: false })}>Abgeben</Btn>
                </div>
              );
            })}</div>
          </Card>
        </div>
      )}
      {tab === 'vorstand' && (
        <div className="grid2">
          <Card title="Erwartungen" icon="board">
            <div className="stack">
              <div>Saisonziel <b>{OBJ_NAMES[club.board.obj]}</b>, also mindestens Platz {club.board.target} in der {(g.comps[club.league] as LeagueComp).name}.</div>
              <div className="row nowrap"><span className="muted small" style={{ width: 90 }}>Vertrauen</span><div className="grow"><Bar v={club.board.conf} /></div><span className="num">{Math.round(club.board.conf)}</span></div>
              <div className="muted small">Das Vertrauen steigt mit Ergebnissen über den Erwartungen und sinkt bei Niederlagen gegen schwächere Gegner und bei hohen Schulden. Unter 10 droht während der Saison die Entlassung, am Saisonende unter 25.</div>
            </div>
          </Card>
          <Card title="Managerprofil" icon="staff">
            <div className="stack" style={{ gap: 6 }}>
              <div><b>{h.name}</b>, Ansehen {h.rep} von 99</div>
              {h.history.length === 0 && <div className="muted small">Noch keine abgeschlossene Saison.</div>}
              {h.history.slice().reverse().map((x, i) => <div key={i} className="small">{x.season}/{String(x.season + 1).slice(2)} · <ClubName g={g} id={x.club} noCrest /> · {x.pos ? `Platz ${x.pos}` : ''} {x.note}</div>)}
            </div>
          </Card>
        </div>
      )}
      {tab === 'historie' && (
        <div className="stack">
          <Card title="Vereinshistorie" icon="calendar" flush>
            {!club.history.length && <div className="empty">Noch keine abgeschlossene Saison.</div>}
            <table className="tbl"><tbody>{club.history.slice().reverse().map((x, i) => <tr key={i}><td>{x.season}/{String(x.season + 1).slice(2)}</td><td>{(g.comps[x.league] as LeagueComp)?.name ?? x.league}</td><td className="r">Platz {x.pos}</td></tr>)}</tbody></table>
          </Card>
          <Card title="Titel der vergangenen Jahre" icon="cup" flush>
            {!g.history.length && <div className="empty">Noch keine abgeschlossene Saison.</div>}
            <table className="tbl"><tbody>{g.history.slice().reverse().flatMap((s) => [
              ...s.leagues.slice(0, 3).map((l) => <tr key={s.season + l.id}><td>{s.season}/{String(s.season + 1).slice(2)}</td><td>{l.name}</td><td><ClubName g={g} id={l.champion} /></td></tr>),
              ...s.cups.filter((c) => c.winner).map((c) => <tr key={s.season + c.id}><td>{s.season}/{String(s.season + 1).slice(2)}</td><td>{c.name}</td><td><ClubName g={g} id={c.winner!} /></td></tr>),
            ])}</tbody></table>
          </Card>
        </div>
      )}
    </div>
  );
}

export function TrainingScreen() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const ps = squad(g, club.id);
  const avgFit = ps.reduce((s, p) => s + p.fit, 0) / Math.max(1, ps.length);
  const avgMor = ps.reduce((s, p) => s + p.mor, 0) / Math.max(1, ps.length);
  const camps = campOptions(g, club);
  const campBlocked = campBlock(g, club, g.phase === 'pre' || windowOpen(g));
  const campsDone = campsUsed(club);
  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Training</h1>
      <div className="grid2">
        <Card title="Trainingsplan" icon="training">
          <div className="stack">
            <label className="field"><span>Intensität</span><Seg options={[[0, INTENSITY_NAMES[0]], [1, INTENSITY_NAMES[1]], [2, INTENSITY_NAMES[2]]]} value={club.training.intensity} onChange={(v) => void act({ t: 'training', training: { intensity: v as 0 | 1 | 2 } }, true)} /></label>
            <label className="field"><span>Schwerpunkt</span>
              <select value={club.training.focus} onChange={(e) => void act({ t: 'training', training: { focus: e.target.value as TrainingFocus } }, true)} data-testid="focus">
                {Object.entries(FOCUS_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
            <Notice>Hartes Training entwickelt junge Spieler schneller, senkt aber die Erholung und erhöht das Verletzungsrisiko. Lockeres Training schont die Fitness. Der Schwerpunkt verstärkt die Entwicklung der passenden Fähigkeiten. Ein guter Co-Trainer und ein Trainingszentrum verbessern die Wirkung.</Notice>
          </div>
        </Card>
        <Card title="Zustand der Mannschaft" icon="medical">
          <div className="stack" style={{ gap: 8 }}>
            <div className="attr"><span>Fitness</span><Bar v={avgFit} /><span className="num r">{Math.round(avgFit)}</span></div>
            <div className="attr"><span>Moral</span><Bar v={avgMor} /><span className="num r">{Math.round(avgMor)}</span></div>
            <div className="muted small">{ps.filter((p) => p.inj).length} verletzt, {ps.filter((p) => p.sus > 0).length} gesperrt, {ps.filter((p) => p.fit < 70).length} mit niedriger Fitness.</div>
          </div>
        </Card>
      </div>
      <Card title="Trainingslager" icon="training">
        <div className="row" style={{ marginBottom: 8 }}><span className="muted small grow">Höchstens {MAX_CAMPS} Trainingslager pro Saison, eines je Woche, in der Vorbereitung, der Winterpause und im Transferfenster.</span><span className="chip light" data-testid="camps-used">{campsDone} von {MAX_CAMPS} genutzt</span></div>
        {campBlocked ? <p className="muted" style={{ margin: 0 }}>{campBlocked}</p> : (
          <div className="grid3">
            {camps.map((c) => (
              <div key={c.id} className="card" style={{ boxShadow: 'none' }}>
                <b>{c.name}</b>
                <div className="muted small">Fitness +{c.fit}, Moral +{c.mor}, Entwicklung wie {c.dev} {c.dev === 1 ? 'Trainingswoche' : 'Trainingswochen'}</div>
                <div className="row" style={{ marginTop: 8 }}><span className="grow num">{fmtMoney(c.cost)}</span><Btn small kind="primary" onClick={() => void act({ t: 'camp', option: c.id })}>Buchen</Btn></div>
              </div>
            ))}
          </div>
        )}
      </Card>
      <IndivPanel />
      <MentorPanel />
    </div>
  );
}

function IndivPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const ps = squad(g, club.id).sort((x, y) => age(x, g.season) - age(y, g.season));
  const used = ps.filter((p) => p.train).length;
  const max = maxIndiv(club);
  return (
    <Card title={`Einzeltraining · ${used} von ${max} Plätzen`} icon="training" flush testid="indiv-panel">
      <div className="muted small" style={{ padding: '10px 12px 0' }}>Spieler mit Einzelplan entwickeln sich etwa 15 Prozent schneller in ihrem eigenen Schwerpunkt. Mit einer Umschulung lernt ein Spieler in etwa {retrainWeeks(club)} Wochen eine weitere Position. Ein besserer Co-Trainer schafft mehr Einzelpläne und schult schneller um.</div>
      <div className="list">
        {ps.map((p) => {
          const tr = p.train;
          return (
            <div key={p.id} className="item indiv-row" data-testid={`indiv-${p.id}`}>
              <PosTag pos={p.pos} />
              <div className="grow" style={{ minWidth: 0 }}><b>{p.last}</b> <span className="muted small">{age(p, g.season)} J.{altPositions(p).length ? `, auch ${altPositions(p).join(' ')}` : ''}</span>
                {p.ovrStart !== undefined && Math.abs(overall(p) - p.ovrStart) >= 0.1 && <span className={`small ${overall(p) >= p.ovrStart ? 'ok' : 'bad'}`}> {overall(p) >= p.ovrStart ? '+' : '−'}{Math.abs(overall(p) - p.ovrStart).toLocaleString('de-DE', { maximumFractionDigits: 1 })} seit Saisonbeginn</span>}
                {tr?.pos && <div className="small">Umschulung auf {tr.pos}, Woche {tr.weeks ?? 0} von {retrainWeeks(club)}<Bar v={tr.weeks ?? 0} max={retrainWeeks(club)} /></div>}
              </div>
              <select aria-label={`Schwerpunkt ${p.last}`} value={tr?.focus ?? ''} disabled={!tr && used >= max} onChange={(e) => void act({ t: 'indivTrain', player: p.id, focus: (e.target.value || null) as TrainingFocus | null, pos: tr?.pos ?? null })}>
                <option value="">mit der Mannschaft</option>
                {Object.entries(FOCUS_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              {p.pos !== 'TW' && (
                <select aria-label={`Umschulung ${p.last}`} value={tr?.pos ?? ''} disabled={!tr} onChange={(e) => void act({ t: 'indivTrain', player: p.id, focus: tr!.focus, pos: (e.target.value || null) as Pos | null })}>
                  <option value="">keine Umschulung</option>
                  {POSITIONS.filter((q) => q !== 'TW' && q !== p.pos && !(p.learned ?? []).includes(q)).map((q) => <option key={q} value={q}>auf {q}</option>)}
                </select>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function MentorPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const ps = squad(g, club.id);
  const young = ps.filter((p) => age(p, g.season) <= 21).sort((x, y) => y.pot - x.pot);
  const vets = ps.filter((p) => age(p, g.season) >= MENTOR_MIN_AGE).sort((x, y) => overall(y) - overall(x));
  const busy = new Set(ps.filter((p) => p.mentor).map((p) => p.mentor!));
  return (
    <Card title="Mentoren" icon="youth" flush testid="mentor-panel">
      <div className="muted small" style={{ padding: '10px 12px 0' }}>Ein Spieler ab 22 Jahren nimmt ein Talent bis 21 Jahre unter seine Fittiche. Das Talent entwickelt sich etwa 20 Prozent schneller, je stärker der Mentor, desto mehr. Beide gewinnen etwas Moral.</div>
      {!young.length ? <div className="empty">Keine Spieler bis 21 Jahre im Kader.</div> : (
        <div className="list">
          {young.map((p) => (
            <div key={p.id} className="item indiv-row">
              <PosTag pos={p.pos} />
              <div className="grow" style={{ minWidth: 0 }}><b>{p.last}</b> <span className="muted small">{age(p, g.season)} J., Stärke {Math.round(overall(p))}</span></div>
              <select aria-label={`Mentor für ${p.last}`} value={p.mentor ?? ''} onChange={(e) => void act({ t: 'mentor', player: p.id, mentor: e.target.value || null })} data-testid={`mentor-${p.id}`}>
                <option value="">kein Mentor</option>
                {vets.filter((v) => !busy.has(v.id) || v.id === p.mentor).map((v) => <option key={v.id} value={v.id}>{v.last} ({age(v, g.season)} J., {Math.round(overall(v))})</option>)}
              </select>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
