// Vereinsansicht für jeden Verein: Kader, Spiele, Stadion und Eckdaten. Spieler öffnen die Spielerkarte.
import React, { useMemo, useState } from 'react';
import { useApp, myClub, openPlayer, openClub, go } from '../store';
import { Modal, Tabs, SortTable, PosTag, Money, KnownStrength, Notice, Btn, ClubLink, KPI, type Col } from '../ui';
import { Crest } from '../icons';
import { statusOf } from './squad';
import { StadiumView } from './stadiumview';
import { altPositions, moodOf, moodLabel, rivalsOf, squad, age, knowledge, table, eventFixtures, squadStrength, capacity, OBJ_NAMES, fmtMoney, type Player, type Game, type LeagueComp, type Fixture } from '../../engine';

const POS_ORDER = ['TW', 'IV', 'LV', 'RV', 'DM', 'ZM', 'LM', 'RM', 'OM', 'ST'];

function Results({ g, id }: { g: Game; id: string }) {
  const list = useMemo(() => {
    const out: { idx: number; f: Fixture }[] = [];
    for (let i = 0; i < g.cal.length; i++) for (const f of eventFixtures(g, i)) if (f.h === id || f.a === id) out.push({ idx: i, f });
    return out;
  }, [g, id, g.ev]);
  if (!list.length) return <p className="muted">Keine Spiele in dieser Saison.</p>;
  return (
    <div className="list">
      {list.map(({ idx, f }) => {
        const home = f.h === id;
        const opp = home ? f.a : f.h;
        const my = home ? f.hg : f.ag, their = home ? f.ag : f.hg;
        const res = !f.played ? '' : my > their ? 'S' : my < their ? 'N' : f.pen ? ((home ? f.pen[0] > f.pen[1] : f.pen[1] > f.pen[0]) ? 'S' : 'N') : 'U';
        return (
          <div key={f.id} className={`item ${f.played && f.ticker ? 'click' : ''}`} onClick={f.played && f.ticker ? () => { openClub(null); go('replay', { fixture: f.id }); } : undefined} style={{ minHeight: 40 }}>
            <span className="muted small" style={{ width: 92 }}>{g.cal[idx]?.label}</span>
            <span className="small" style={{ width: 22 }}>{home ? 'H' : 'A'}</span>
            <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><ClubLink g={g} id={opp} /></span>
            <span className="num">{f.played ? `${f.hg}:${f.ag}` : '-:-'}{f.et ? ' n.V.' : ''}</span>
            {res && <span className={`tag res-${res}`} style={{ width: 22, textAlign: 'center' }}>{res}</span>}
          </div>
        );
      })}
    </div>
  );
}

export function ClubModal({ id, onClose }: { id: string; onClose: () => void }) {
  const a = useApp();
  const g = a.game!;
  const c = g.clubs[id];
  const me = myClub();
  const [tab, setTab] = useState<'kader' | 'spiele' | 'stadion' | 'verein'>('kader');
  if (!c) return <Modal title="Verein" onClose={onClose}><Notice>Diesen Verein gibt es nicht mehr.</Notice></Modal>;
  const l = g.comps[c.league] as LeagueComp | undefined;
  const t = l ? table(g, l.id) : [];
  const pos = t.findIndex((r) => r.club === id) + 1;
  const manager = g.humans.find((h) => h.club === id && !h.sacked);
  const ps = squad(g, id);
  const myC = g.clubs[me];
  const est = (p: Player) => knowledge(g, myC ?? null, p).ovr;
  const cols: Col<Player>[] = [
    { k: 'pos', l: 'Pos', v: (p) => <span className="row nowrap" style={{ gap: 4, display: 'inline-flex' }}><PosTag pos={p.pos} />{altPositions(p).length > 0 && <span className="muted small">{altPositions(p).join(' ')}</span>}</span>, s: (p) => POS_ORDER.indexOf(p.pos) },
    { k: 'name', l: 'Name', v: (p) => <span className="row nowrap" style={{ gap: 6 }}><b>{p.first ? p.first[0] + '. ' : ''}{p.last}</b> {statusOf(p)}</span>, s: (p) => p.last },
    { k: 'age', l: 'Alter', v: (p) => age(p, g.season), s: (p) => age(p, g.season), cls: 'r num' },
    { k: 'ovr', l: 'Stärke', v: (p) => <KnownStrength g={g} p={p} club={me} />, s: (p) => est(p), cls: 'c' },
    { k: 'val', l: 'Marktwert', v: (p) => <Money v={p.val} />, s: (p) => p.val, cls: 'r' },
    { k: 'con', l: 'Vertrag', v: (p) => (p.con ? p.con.until + 1 : 'ohne'), s: (p) => p.con?.until ?? 0, cls: 'r num', hideSm: true },
    { k: 'apps', l: 'Sp.', v: (p) => p.st.apps, s: (p) => p.st.apps, cls: 'r num', hideSm: true },
    { k: 'goals', l: 'Tore', v: (p) => p.st.goals, s: (p) => p.st.goals, cls: 'r num', hideSm: true },
  ];
  const totalVal = ps.reduce((s, p) => s + p.val, 0);
  return (
    <Modal title={c.name} onClose={onClose} wide testid="club-modal">
      <div className="row nowrap" style={{ gap: 14, marginBottom: 10 }}>
        <Crest name={c.name} colors={c.col} size={56} src={c.crest} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="muted small">{c.city}{l ? ` · ${l.name}` : ''}{pos ? ` · Platz ${pos}` : ''}</div>
          <div className="small">{manager ? <>Manager <b>{manager.name}</b></> : 'Vom Computer geführt'}{id === me ? ' (Ihr Verein)' : ''}</div>
        </div>
      </div>
      <div className="grid3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', marginBottom: 12 }}>
        <KPI v={Math.round(squadStrength(g, id))} l="Teamstärke etwa" />
        <KPI v={fmtMoney(totalVal)} l="Kaderwert" />
        <KPI v={`${capacity(c).toLocaleString('de-DE')}`} l="Stadionplätze" />
        <KPI v={c.fans.toLocaleString('de-DE')} l="Fans" />
      </div>
      <Tabs tabs={[['kader', `Kader (${ps.length})`], ['spiele', 'Spiele'], ['stadion', 'Stadion'], ['verein', 'Verein']]} value={tab} onChange={(v) => setTab(v as any)} />
      {tab === 'kader' && (
        <>
          <SortTable rows={ps} cols={cols} rowKey={(p) => p.id} onRow={(p) => openPlayer(p.id)} initial={['pos', 1]} />
          {id !== me && <p className="muted small">Stärken fremder Spieler sind Schätzungen. Genauer wird es, wenn Sie Spieler beobachten lassen. Tippen Sie auf einen Spieler für Details und ein Angebot.</p>}
        </>
      )}
      {tab === 'spiele' && <Results g={g} id={id} />}
      {tab === 'stadion' && (
        <div className="stack">
          <StadiumView club={c} />
          <div className="muted small">{c.stadium.standing.toLocaleString('de-DE')} Steh-, {c.stadium.seated.toLocaleString('de-DE')} Sitz- und {c.stadium.vip.toLocaleString('de-DE')} VIP-Plätze, Rasen Stufe {c.stadium.pitch} von 5{c.stadium.lights ? ', Flutlicht' : ''}{c.stadium.board ? ', Anzeigetafel' : ''}.</div>
        </div>
      )}
      {tab === 'verein' && (
        <div className="stack" style={{ gap: 6 }}>
          <div className="row"><span className="grow muted">Ansehen</span><b>{c.rep}</b></div>
          <div className="row"><span className="grow muted">Saisonziel des Vorstands</span><b>{OBJ_NAMES[c.board.obj]}</b></div>
          <div className="row"><span className="grow muted">Hauptsponsor</span><b>{c.sponsor?.name ?? 'keiner'}</b></div>
          <div className="row"><span className="grow muted">Fanstimmung</span><b>{moodLabel(moodOf(c))}</b></div>
          {rivalsOf(g, c).length > 0 && <div className="row"><span className="grow muted">Rivalen</span><b>{rivalsOf(g, c).map((r, i) => <React.Fragment key={r}>{i ? ', ' : ''}<ClubLink g={g} id={r} /></React.Fragment>)}</b></div>}
          {c.history.length > 0 && <>
            <div className="muted small" style={{ marginTop: 8 }}>Letzte Spielzeiten</div>
            {c.history.slice(-6).reverse().map((x, i) => <div key={i} className="row small"><span className="grow">{x.season}/{String(x.season + 1).slice(2)} · {(g.comps[x.league] as LeagueComp)?.name ?? x.league}</span><span>Platz {x.pos}</span></div>)}
          </>}
          {id === me && <div className="row" style={{ marginTop: 8 }}><Btn onClick={() => { openClub(null); go('squad'); }}>Zum eigenen Kader</Btn></div>}
        </div>
      )}
    </Modal>
  );
}
