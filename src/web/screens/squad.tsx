// Kader und Spielerdetails mit allen Aktionen (Vertrag, Transferliste, Angebot, Scouting).
import React, { useState } from 'react';
import { useApp, act, myClub, openPlayer, readOnly, askConfirm } from '../store';
import { Card, Btn, Modal, Money, PosTag, Strength, StrengthLegend, Bar, FitBar, SortTable, Tabs, Notice, MoneyInput, Seg, ClubName, Talent, KnownStrength, srcLabel, type Col } from '../ui';
import { Icon } from '../icons';
import { WatchStar } from './transfers';
import {
  squad, overall, age, posGroup, ATTR_KEYS, ATTR_NAMES, POS_NAMES, NAT_NAMES, knowledge, grade, fmtMoney, releaseCost, scoutCost, scoutsLeft,
  windowOpen, type Player, type Game, yearsLeft, altPositions, reserveRows, MAX_RESERVE, maxIndiv, retrainWeeks, FOCUS_NAMES, POSITIONS, askingPrice, wageDemand,
} from '../../engine';

export function statusOf(p: Player): React.ReactNode {
  const out: React.ReactNode[] = [];
  if (p.inj) out.push(<span key="i" className="tag" style={{ background: '#f5c0b7', color: '#6a1408' }} title={p.inj.name}>verletzt {p.inj.w} W.</span>);
  if (p.sus > 0) out.push(<span key="s" className="tag" style={{ background: '#c43c2c', color: '#fff' }}>gesperrt {p.sus}</span>);
  if (p.listed) out.push(<span key="l" className="tag">Transferliste</span>);
  if (p.loanList) out.push(<span key="ll" className="tag">Leihliste</span>);
  if (p.loan) out.push(<span key="lo" className="tag">Leihe</span>);
  if (p.retiring) out.push(<span key="r" className="tag">Karriereende</span>);
  return out.length ? <span className="row nowrap" style={{ gap: 3, display: 'inline-flex' }}>{out}</span> : null;
}

const SQUAD_TABS: [string, string][] = [['alle', 'Alle'], ['TOR', 'Tor'], ['ABW', 'Abwehr'], ['MIT', 'Mittelfeld'], ['ANG', 'Angriff'], ['vertrag', 'Auslaufend'], ['reserve', 'Zweite Mannschaft']];

/** Zweite Mannschaft: Spieler zuordnen, Reservetabelle und letzte Ergebnisse. */
function ReserveScreen({ tabs }: { tabs: React.ReactNode }) {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const ps = squad(g, club.id).sort((x, y) => age(x, g.season) - age(y, g.season) || x.last.localeCompare(y.last));
  const n = ps.filter((p) => p.reserve).length;
  const rows = reserveRows(g, club.league);
  const last = (g.reserve?.[club.league]?.season === g.season ? g.reserve[club.league].last : []).filter((r) => r.h === club.id || r.a === club.id);
  const xi = new Set([...club.lineup.xi, ...club.lineup.bench]);
  return (
    <div className="stack" data-testid="reserve">
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Kader</h1><span className="muted small">{n} von {MAX_RESERVE} Plätzen in der zweiten Mannschaft</span></div>
      {tabs}
      <Notice>Spieler der zweiten Mannschaft bekommen Spielpraxis in der Reserverunde Ihrer Liga und entwickeln sich dadurch besser als auf der Tribüne. Für die Profis stehen sie nicht im Aufgebot, stellen Sie einen in die Aufstellung, rückt er automatisch zurück.</Notice>
      <div className="grid2">
        <Card title="Spieler" icon="squad" flush>
          <div className="list">
            {ps.map((p) => (
              <div key={p.id} className={`item${p.reserve ? ' res-on' : ''}`}>
                <PosTag pos={p.pos} />
                <div className="grow" style={{ minWidth: 0 }}><b>{p.last}</b> <span className="muted small">{age(p, g.season)} J.{p.resApps ? `, ${p.resApps} Reservespiele` : ''}{xi.has(p.id) ? ', Profiaufgebot' : ''}</span>
                  {p.ovrStart !== undefined && Math.abs(overall(p) - p.ovrStart) >= 0.1 && <span className={`small ${overall(p) >= p.ovrStart ? 'ok' : 'bad'}`}> {overall(p) >= p.ovrStart ? '+' : '−'}{Math.abs(overall(p) - p.ovrStart).toLocaleString('de-DE', { maximumFractionDigits: 1 })} seit Saisonbeginn</span>}</div>
                <Strength v={overall(p)} />
                <Btn small kind={p.reserve ? 'primary' : 'ghost'} onClick={() => void act({ t: 'reserve', player: p.id, on: !p.reserve })} testid={`reserve-${p.id}`}>{p.reserve ? 'Zweite' : 'Profis'}</Btn>
              </div>
            ))}
          </div>
        </Card>
        <div className="stack">
          <Card title="Reserverunde" icon="table" flush>
            {!rows.length ? <div className="empty">Die Reserverunde beginnt mit dem ersten Spieltag.</div> : (
              <table className="tbl"><thead><tr><th>#</th><th>Verein</th><th className="r">Sp</th><th className="r">Tore</th><th className="r">Pkt</th></tr></thead>
                <tbody>{rows.map((r, i) => <tr key={r.club} className={r.club === club.id ? 'me' : ''}><td className="num">{i + 1}</td><td><ClubName g={g} id={r.club} short /> <span className="muted small">II</span></td><td className="r num">{r.p}</td><td className="r num">{r.gf}:{r.ga}</td><td className="r num"><b>{r.pts}</b></td></tr>)}</tbody></table>
            )}
          </Card>
          {last.length > 0 && (
            <Card title="Letzte Spiele" icon="ball" flush>
              <div className="list">{last.map((r, i) => {
                const home = r.h === club.id;
                const my = home ? r.hg : r.ag, th = home ? r.ag : r.hg;
                return <div key={i} className="item small"><span className={`tag res-${my > th ? 'S' : my < th ? 'N' : 'U'}`}>{my > th ? 'S' : my < th ? 'N' : 'U'}</span><span className="num">{my}:{th}</span><span className="grow">{home ? 'gegen' : 'bei'} <ClubName g={g} id={home ? r.a : r.h} short /> II</span><span className="muted">{r.label}</span></div>;
              })}</div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export function SquadScreen() {
  const a = useApp();
  const g = a.game!;
  const club = myClub();
  const [f, setF] = useState<string>(a.params.filter ?? 'alle');
  let ps = squad(g, club);
  if (f === 'reserve') return <ReserveScreen tabs={<Tabs tabs={SQUAD_TABS} value={f} onChange={setF} />} />;
  if (f === 'vertrag') ps = ps.filter((p) => p.con && p.con.until <= g.season);
  else if (f !== 'alle') ps = ps.filter((p) => posGroup(p.pos) === f);
  const xi = new Set(g.clubs[club].lineup.xi);
  const cols: Col<Player>[] = [
    { k: 'pos', l: 'Pos', v: (p) => <span className="row nowrap" style={{ gap: 4, display: 'inline-flex' }}><PosTag pos={p.pos} />{altPositions(p).length > 0 && <span className="muted small hide-sm" title="Nebenpositionen">{altPositions(p).join(' ')}</span>}</span>, s: (p) => ['TW', 'IV', 'LV', 'RV', 'DM', 'ZM', 'LM', 'RM', 'OM', 'ST'].indexOf(p.pos) },
    { k: 'name', l: 'Name', v: (p) => <span className="row nowrap" style={{ gap: 6 }}>{xi.has(p.id) && <span title="Startelf" style={{ color: 'var(--ok)' }}>●</span>}<b>{p.first ? p.first[0] + '. ' : ''}{p.last}</b> {p.reserve && <span className="tag res-tag" title="Zweite Mannschaft">II</span>} {statusOf(p)}</span>, s: (p) => p.last },
    { k: 'age', l: 'Alter', v: (p) => age(p, g.season), s: (p) => age(p, g.season), cls: 'r num' },
    { k: 'ovr', l: 'Stärke', v: (p) => <Strength v={overall(p)} />, s: (p) => overall(p), cls: 'c' },
    { k: 'pot', l: 'Talent', v: (p) => <Talent g={g} p={p} club={club} />, s: (p) => p.pot, hideSm: true },
    { k: 'fit', l: 'Fitness', v: (p) => <div style={{ width: 62 }}><FitBar v={p.fit} /></div>, s: (p) => p.fit },
    { k: 'form', l: 'Form', v: (p) => <span className="num">{Math.round(p.form)}</span>, s: (p) => p.form, cls: 'r', hideSm: true },
    { k: 'mor', l: 'Moral', v: (p) => <span className="num">{Math.round(p.mor)}</span>, s: (p) => p.mor, cls: 'r', hideSm: true },
    { k: 'con', l: 'Vertrag', v: (p) => (p.con ? <span className={p.con.until <= g.season ? 'bad' : ''}>{p.con.until + 1}</span> : 'ohne'), s: (p) => p.con?.until ?? 0, cls: 'r num' },
    { k: 'sal', l: 'Gehalt', v: (p) => <Money v={p.con?.sal ?? 0} />, s: (p) => p.con?.sal ?? 0, cls: 'r', hideSm: true },
    { k: 'val', l: 'Marktwert', v: (p) => <Money v={p.val} />, s: (p) => p.val, cls: 'r' },
    { k: 'apps', l: 'Sp.', v: (p) => p.st.apps, s: (p) => p.st.apps, cls: 'r num', hideSm: true },
    { k: 'goals', l: 'Tore', v: (p) => p.st.goals, s: (p) => p.st.goals, cls: 'r num', hideSm: true },
    { k: 'grade', l: 'Note', v: (p) => grade(p.st.gradeSum, p.st.gradeN)?.toFixed(1) ?? '', s: (p) => grade(p.st.gradeSum, p.st.gradeN) ?? 9, cls: 'r num', hideSm: true },
  ];
  const sal = ps.reduce((s, p) => s + (p.con?.sal ?? 0), 0);
  return (
    <div className="stack">
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Kader</h1><span className="muted small">{squad(g, club).length} Spieler · Gehälter {fmtMoney(sal)} pro Jahr</span></div>
      <StrengthLegend />
      <Tabs tabs={SQUAD_TABS} value={f} onChange={setF} />
      <Card flush><SortTable rows={ps} cols={cols} rowKey={(p) => p.id} onRow={(p) => openPlayer(p.id)} initial={['pos', 1]} /></Card>
      <p className="muted small">Tippen oder klicken Sie auf einen Spieler für Details, Vertragsverlängerung oder Transferliste. Ein grüner Punkt markiert die aktuelle Startelf.</p>
    </div>
  );
}

function AttrBlock({ g, p, club }: { g: Game; p: Player; club: string }) {
  const k = knowledge(g, g.clubs[club] ?? null, p);
  if (!k.exact) {
    return (
      <div className="stack" style={{ gap: 6 }}>
        <Notice>Nur eine Einschätzung Ihres Scouts. Stärke etwa {k.lo} bis {k.hi}, Potenzial etwa {k.potLo} bis {k.potHi}. Beobachten Sie den Spieler für genaue Werte.</Notice>
      </div>
    );
  }
  return (
    <div className="stack" style={{ gap: 6 }}>
      {ATTR_KEYS.filter((x) => p.pos === 'TW' || x !== 'gk').map((x) => (
        <div key={x} className="attr"><span>{ATTR_NAMES[x]}</span><Bar v={p.attr[x]} max={99} str /><span className="num r">{Math.round(p.attr[x])}</span></div>
      ))}
      <div className="muted small">Attribute <span className="tag src">{srcLabel(p.src.attr)}</span> · Potenzial etwa {Math.round(p.pot)}</div>
    </div>
  );
}

export function PlayerModal({ id, onClose }: { id: string; onClose: () => void }) {
  const a = useApp();
  const g = a.game!;
  const p = g.players[id];
  const club = myClub();
  const myC = g.clubs[club];
  const [tab, setTab] = useState<'info' | 'aktion'>('info');
  if (!p) return <Modal title="Spieler" onClose={onClose}><p>Dieser Spieler existiert nicht mehr.</p></Modal>;
  const own = p.club === club;
  const ag = age(p, g.season);
  const gr = grade(p.st.gradeSum, p.st.gradeN);
  return (
    <Modal title={`${p.first} ${p.last}`} onClose={onClose} wide>
      <div className="row" style={{ marginBottom: 10 }}>
        <PosTag pos={p.pos} /><span>{POS_NAMES[p.pos]}{altPositions(p).length ? `, auch ${altPositions(p).map((q) => POS_NAMES[q]).join(' und ')}` : ''}</span>
        <span className="muted">· {ag} Jahre · {NAT_NAMES[p.nat] ?? p.nat}</span>
        <span className="grow" />
        <KnownStrength g={g} p={p} club={club} /> <Talent g={g} p={p} club={club} />
      </div>
      <div className="row" style={{ marginBottom: 10 }}>
        {p.club ? <ClubName g={g} id={p.club} /> : <span className="tag">vereinslos</span>}
        {statusOf(p)}
      </div>
      <Tabs tabs={[['info', 'Übersicht'], ['aktion', own ? 'Vertrag und Verkauf' : p.club ? 'Transfer' : 'Verpflichten']]} value={tab} onChange={(v) => setTab(v as any)} />
      {tab === 'info' && (
        <div className="grid2">
          <Card title="Fähigkeiten" icon="stats"><AttrBlock g={g} p={p} club={club} /></Card>
          <div className="stack">
            <Card title="Vertrag und Wert" icon="finance">
              <div className="stack" style={{ gap: 4 }}>
                <div className="row"><span className="grow muted">Marktwert</span><Money v={p.val} /> <span className="tag src">{srcLabel(p.src.val)}</span></div>
                <div className="row"><span className="grow muted">Gehalt pro Jahr</span>{p.con ? <Money v={p.con.sal} /> : 'kein Vertrag'}</div>
                <div className="row"><span className="grow muted">Vertrag bis</span>{p.con ? `Sommer ${p.con.until + 1}` : 'ohne'} <span className="tag src">{srcLabel(p.src.con)}</span></div>
                {p.loan && <div className="row"><span className="grow muted">Ausgeliehen von</span><ClubName g={g} id={p.loan.from} /></div>}
                <div className="muted small">Der Marktwert ist ein wirtschaftlicher Richtwert und nicht gleich der Spielstärke.</div>
              </div>
            </Card>
            <Card title="Zustand und Statistik" icon="ball">
              <div className="stack" style={{ gap: 6 }}>
                <div className="attr"><span>Fitness</span><Bar v={p.fit} /><span className="num r">{Math.round(p.fit)}</span></div>
                <div className="attr"><span>Form</span><Bar v={p.form} /><span className="num r">{Math.round(p.form)}</span></div>
                <div className="attr"><span>Moral</span><Bar v={p.mor} /><span className="num r">{Math.round(p.mor)}</span></div>
                {p.inj && <Notice kind="bad">{p.inj.name}, fällt noch etwa {p.inj.w} {p.inj.w === 1 ? 'Woche' : 'Wochen'} aus.</Notice>}
                <div className="muted small">Saison {p.st.apps} Spiele, {p.st.goals} Tore, {p.st.assists} Vorlagen, {p.st.yel} Gelb, {p.st.red} Rot{gr ? `, Note ${gr.toFixed(1)}` : ''}</div>
                <div className="muted small">Karriere {p.car.apps} Spiele, {p.car.goals} Tore</div>
              </div>
            </Card>
          </div>
        </div>
      )}
      {tab === 'aktion' && (readOnly() && false ? null : own ? <OwnActions p={p} /> : <ForeignActions p={p} />)}
      {myC && !own && tab === 'info' && <div className="row" style={{ marginTop: 12 }}><WatchStar id={p.id} big /></div>}
      {myC && !own && !knowledge(g, myC, p).exact && tab === 'info' && (
        <div className="row" style={{ marginTop: 12 }}>
          <Btn icon="scout" onClick={() => void act({ t: 'scout', player: p.id })} disabled={scoutsLeft(g, myC) <= 0}>Beobachten ({fmtMoney(scoutCost(g, myC, p))})</Btn>
          <span className="muted small">Noch {scoutsLeft(g, myC)} Beobachtungen diese Woche.</span>
        </div>
      )}
    </Modal>
  );
}

function OwnActions({ p }: { p: Player }) {
  const a = useApp();
  const g = a.game!;
  const [sal, setSal] = useState(Math.round((p.con?.sal ?? 50_000) * 1.1));
  const [yrs, setYrs] = useState(age(p, g.season) >= 31 ? 1 : 3);
  const [price, setPrice] = useState(p.listed ?? Math.round(p.val * 1.2));
  const yl = yearsLeft(p, g.season);
  const club = g.clubs[p.club!];
  const used = squad(g, club.id).filter((x) => x.train && x.id !== p.id).length;
  return (
    <div className="grid2">
      {p.loan && <LoanBuy p={p} />}
      <Card title="Training und zweite Mannschaft" icon="training">
        <div className="stack">
          <label className="field"><span>Einzeltraining ({used + (p.train ? 1 : 0)} von {maxIndiv(club)} Plätzen belegt)</span>
            <select value={p.train?.focus ?? ''} disabled={!p.train && used >= maxIndiv(club)} onChange={(e) => void act({ t: 'indivTrain', player: p.id, focus: (e.target.value || null) as any, pos: p.train?.pos ?? null })} data-testid="card-indiv">
              <option value="">mit der Mannschaft</option>
              {Object.entries(FOCUS_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
          {p.pos !== 'TW' && <label className="field"><span>Umschulung</span>
            <select value={p.train?.pos ?? ''} disabled={!p.train} onChange={(e) => void act({ t: 'indivTrain', player: p.id, focus: p.train!.focus, pos: (e.target.value || null) as any })}>
              <option value="">{p.train ? 'keine Umschulung' : 'zuerst Einzeltraining wählen'}</option>
              {POSITIONS.filter((q) => q !== 'TW' && q !== p.pos && !(p.learned ?? []).includes(q)).map((q) => <option key={q} value={q}>auf {q}</option>)}
            </select></label>}
          {p.train?.pos && <div className="small">Umschulung auf {p.train.pos}, Woche {p.train.weeks ?? 0} von {retrainWeeks(club)}</div>}
          <div className="row">
            <span className="grow small">{p.reserve ? `Spielt in der zweiten Mannschaft${p.resApps ? `, ${p.resApps} Spiele` : ''}.` : 'Gehört zum Profikader.'}</span>
            <Btn small kind={p.reserve ? 'primary' : ''} onClick={() => void act({ t: 'reserve', player: p.id, on: !p.reserve })} testid="card-reserve">{p.reserve ? 'Zu den Profis' : 'In die zweite Mannschaft'}</Btn>
          </div>
        </div>
      </Card>
      <Card title="Vertrag verlängern" icon="edit">
        {p.loan ? <p className="muted">Leihspieler können nicht verlängert werden.</p> : (
          <div className="stack">
            <div className="muted small">Aktuell {fmtMoney(p.con?.sal ?? 0)} pro Jahr bis Sommer {(p.con?.until ?? g.season) + 1}. {yl <= 0 ? 'Der Vertrag läuft am Saisonende aus.' : ''}</div>
            <MoneyInput label="Gebotenes Jahresgehalt" value={sal} onChange={setSal} step={10_000} />
            <div><div className="small muted">Laufzeit in Jahren</div><Seg options={[[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]} value={yrs} onChange={setYrs} /></div>
            <Btn kind="primary" icon="check" onClick={() => void act({ t: 'renew', player: p.id, sal, yrs })} testid="renew">Angebot machen</Btn>
            <div className="muted small">Pro Transferfenster sind drei Verhandlungsrunden möglich.</div>
          </div>
        )}
      </Card>
      <Card title="Transferliste" icon="transfer">
        <div className="stack">
          {p.loan ? <p className="muted">Leihspieler können nicht verkauft werden.</p> : (<>
            <MoneyInput label="Geforderte Ablöse" value={price} onChange={setPrice} step={100_000} />
            <div className="row">
              <Btn kind="primary" onClick={() => void act({ t: 'list', player: p.id, price })} testid="list-player">{p.listed ? 'Preis ändern' : 'Auf die Transferliste'}</Btn>
              {p.listed && <Btn onClick={() => void act({ t: 'list', player: p.id, price: null })}>Von der Liste nehmen</Btn>}
            </div>
            <div className="muted small">Interessierte Vereine melden sich mit Angeboten, auch außerhalb des Transferfensters. Je näher die Forderung am Marktwert von {fmtMoney(p.val)} liegt, desto mehr Angebote kommen. Leihanfragen gibt es nur im Transferfenster.</div>
            <label className="row"><input type="checkbox" checked={!!p.loanList} onChange={(e) => void act({ t: 'loanList', player: p.id, on: e.target.checked })} /> Zur Leihe anbieten (bis Saisonende)</label>
          </>)}
        </div>
      </Card>
      {!p.loan && (
        <Card title="Vertrag auflösen" icon="trash">
          <p className="muted small" style={{ marginTop: 0 }}>Der Spieler wird vereinslos. Abfindung {fmtMoney(releaseCost(g, p))} (die Hälfte des Restgehalts).</p>
          <Btn kind="danger" onClick={async () => { if (await askConfirm(`Vertrag mit ${p.last} wirklich auflösen?`, 'Auflösen')) void act({ t: 'release', player: p.id }); }}>Vertrag auflösen</Btn>
        </Card>
      )}
    </div>
  );
}

/** Eigenen Leihspieler fest verpflichten. */
function LoanBuy({ p }: { p: Player }) {
  const a = useApp();
  const g = a.game!;
  const owner = g.clubs[p.loan!.from];
  const ask = askingPrice(g, p);
  const [fee, setFee] = useState(ask);
  const [sal, setSal] = useState(Math.round(Math.max(wageDemand(g, p, g.clubs[myClub()]), 20_000) / 10_000) * 10_000);
  const [yrs, setYrs] = useState(age(p, g.season) >= 31 ? 1 : 3);
  return (
    <Card title="Fest verpflichten" icon="transfer" testid="loan-buy">
      <div className="stack">
        <div className="small">{p.last} ist von {owner?.name ?? 'seinem Verein'} ausgeliehen, bis Saisonende {p.loan!.until}/{String(p.loan!.until + 1).slice(2)}. Sie können ihn jederzeit kaufen, auch außerhalb des Transferfensters. {owner?.name} verlangt etwa {fmtMoney(ask)}.</div>
        <MoneyInput label="Ablöse" value={fee} onChange={setFee} step={100_000} />
        <MoneyInput label="Jahresgehalt" value={sal} onChange={setSal} step={10_000} />
        <div><div className="small muted">Vertragslaufzeit in Jahren</div><Seg options={[[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]} value={yrs} onChange={setYrs} /></div>
        <Btn kind="primary" icon="transfer" testid="loan-buy-btn" onClick={() => void act({ t: 'bid', player: p.id, fee, sal, yrs })}>Kaufangebot abgeben</Btn>
      </div>
    </Card>
  );
}

function ForeignActions({ p }: { p: Player }) {
  const a = useApp();
  const g = a.game!;
  const free = !p.club;
  const [fee, setFee] = useState(free ? 0 : Math.round(p.val));
  const [sal, setSal] = useState(Math.round(Math.max(p.con?.sal ?? 0, 40_000) * 1.15 / 10_000) * 10_000);
  const [yrs, setYrs] = useState(age(p, g.season) >= 31 ? 1 : 3);
  const [loanFee, setLoanFee] = useState(Math.round(p.val * 0.05 / 10_000) * 10_000);
  const [share, setShare] = useState(100);
  const [mode, setMode] = useState<'kauf' | 'leihe'>('kauf');
  const tries = g.talks[`${myClub()}:${p.id}`] ?? 0;
  if (p.youth) return <p className="muted">Dieser Jugendspieler ist nicht verfügbar.</p>;
  return (
    <div className="stack">
      {!free && !windowOpen(g) && <Notice kind="warn">Das Transferfenster ist geschlossen. Vereinslose Spieler können Sie jederzeit verpflichten.</Notice>}
      {p.loan && <Notice>{p.last} ist von {g.clubs[p.loan.from]?.name} an {g.clubs[p.club!]?.name} ausgeliehen. Kaufen können Sie ihn trotzdem, verhandelt wird mit {g.clubs[p.loan.from]?.name}. Die Leihe endet dann sofort.</Notice>}
      {!free && !p.loan && <Seg options={[['kauf', 'Kaufen'], ['leihe', 'Ausleihen']]} value={mode} onChange={(v) => setMode(v as any)} />}
      {mode === 'kauf' || free ? (
        <div className="grid2">
          {!free && <MoneyInput label="Ablöse" value={fee} onChange={setFee} step={100_000} />}
          <MoneyInput label="Jahresgehalt für den Spieler" value={sal} onChange={setSal} step={10_000} />
          <div><div className="small muted">Vertragslaufzeit in Jahren</div><Seg options={[[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]} value={yrs} onChange={setYrs} /></div>
        </div>
      ) : (
        <div className="grid2">
          <MoneyInput label="Leihgebühr" value={loanFee} onChange={setLoanFee} step={10_000} />
          <label className="field"><span>Ihr Anteil am Gehalt</span><input type="range" min={50} max={100} step={5} value={share} onChange={(e) => setShare(Number(e.target.value))} /><span className="muted small">{share} % von {fmtMoney(p.con?.sal ?? 0)}</span></label>
        </div>
      )}
      <div className="row">
        <Btn kind="primary" icon="transfer" testid="bid" onClick={() => void (mode === 'leihe' && !free
          ? act({ t: 'bid', player: p.id, fee: loanFee, sal: share / 100, yrs: 1, loan: true })
          : act({ t: 'bid', player: p.id, fee: free ? 0 : fee, sal, yrs }))}>{free ? 'Vertrag anbieten' : mode === 'leihe' ? 'Leihanfrage senden' : 'Angebot abgeben'}</Btn>
        <span className="muted small">Versuche in diesem Fenster {tries} von 3</span>
      </div>
      <Notice>Ein Transfer gelingt, wenn der abgebende Verein mit der Ablöse und der Spieler mit dem Gehalt einverstanden ist. Ablöse und Gehalt werden sofort in Ihren Finanzen gebucht.</Notice>
    </div>
  );
}

export { Icon };
