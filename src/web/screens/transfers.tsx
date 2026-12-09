// Transfermarkt: Suche, Angebote, Transferliste, vereinslose Spieler, Beobachtungen.
import React, { useMemo, useState } from 'react';
import { useApp, act, myClub, openPlayer } from '../store';
import { Card, Btn, Notice, Money, PosTag, SortTable, Tabs, ClubName, KnownStrength, Talent, type Col } from '../ui';
import { Icon } from '../icons';
import { age, knowledge, windowText, windowOpen, fmtMoney, POSITIONS, posGroup, altPositions, type Player, type LeagueComp } from '../../engine';

/** Stern zum Merken eines Spielers. */
export function WatchStar({ id, big }: { id: string; big?: boolean }) {
  const a = useApp();
  const c = a.game?.clubs[myClub()];
  const on = !!c?.watch?.[id];
  return (
    <button className={`watch-star${on ? ' on' : ''}${big ? ' big' : ''}`} aria-pressed={on} title={on ? 'Von der Merkliste nehmen' : 'Auf die Merkliste'} aria-label={on ? 'Von der Merkliste nehmen' : 'Auf die Merkliste'} data-testid={`watch-${id}`}
      onClick={(e) => { e.stopPropagation(); void act({ t: 'watch', player: id, on: !on }, true); }}>
      <Icon name={on ? 'starFill' : 'star'} size={big ? 20 : 16} />{big && <span>{on ? 'Gemerkt' : 'Merken'}</span>}
    </button>
  );
}

export function TransfersScreen() {
  const a = useApp();
  const g = a.game!;
  const club = myClub();
  const me = g.clubs[club];
  const [tab, setTab] = useState<string>(a.params.tab ?? 'suche');
  const [pos, setPos] = useState('');
  const [maxAge, setMaxAge] = useState(40);
  const [minStr, setMinStr] = useState(0);
  const [maxVal, setMaxVal] = useState(0);
  const [comp, setComp] = useState('');
  const [q, setQ] = useState('');
  const [minAge, setMinAge] = useState(15);
  const [minPot, setMinPot] = useState(0);
  const [alt, setAlt] = useState(true);
  const [ending, setEnding] = useState(false);
  const [afford, setAfford] = useState(false);
  const watch = me.watch ?? {};
  const [page, setPage] = useState(0);
  const incoming = g.offers.filter((o) => o.seller === club && o.status === 'offen');
  const outgoing = g.offers.filter((o) => o.buyer === club).slice(-20).reverse();
  const results = useMemo(() => {
    let ps = Object.values(g.players).filter((p) => p.club !== club && !p.youth && !p.retired);
    if (tab === 'liste') ps = ps.filter((p) => p.listed || p.loanList);
    if (tab === 'frei') ps = ps.filter((p) => !p.club);
    if (tab === 'beobachtet') ps = ps.filter((p) => me.scouted[p.id]);
    if (tab === 'merkliste') ps = ps.filter((p) => watch[p.id]);
    if (pos) ps = ps.filter((p) => (pos.length === 3 ? posGroup(p.pos) === pos || (alt && altPositions(p).some((x) => posGroup(x) === pos)) : p.pos === pos || (alt && altPositions(p).includes(pos as any))));
    if (maxAge < 40) ps = ps.filter((p) => age(p, g.season) <= maxAge);
    if (minAge > 15) ps = ps.filter((p) => age(p, g.season) >= minAge);
    if (ending) ps = ps.filter((p) => !p.con || p.con.until <= g.season);
    if (afford) ps = ps.filter((p) => (p.listed ?? p.val) <= Math.max(0, me.fin.bal));
    if (maxVal) ps = ps.filter((p) => p.val <= maxVal);
    if (comp) ps = ps.filter((p) => p.club && (g.clubs[p.club].league === comp || g.clubs[p.club].country === comp));
    if (q.trim()) { const s = q.trim().toLowerCase(); ps = ps.filter((p) => `${p.first} ${p.last}`.toLowerCase().includes(s) || (p.club && g.clubs[p.club].name.toLowerCase().includes(s))); }
    const withK = ps.map((p) => ({ p, k: knowledge(g, me, p) }));
    const f = withK.filter((x) => (!minStr || x.k.ovr >= minStr) && (!minPot || x.k.pot >= minPot));
    return f.sort((x, y) => y.k.ovr - x.k.ovr);
  }, [g, a.v, tab, pos, maxAge, minAge, minStr, minPot, maxVal, comp, q, alt, ending, afford, Object.keys(watch).length]);
  const resetFilters = () => { setPos(''); setMaxAge(40); setMinAge(15); setMinStr(0); setMinPot(0); setMaxVal(0); setComp(''); setQ(''); setEnding(false); setAfford(false); setPage(0); };
  const per = 40;
  const pageRows = results.slice(page * per, page * per + per);
  const cols: Col<{ p: Player }>[] = [
    { k: 'w', l: '', v: (r) => <WatchStar id={r.p.id} /> },
    { k: 'pos', l: 'Pos', v: (r) => <span className="row nowrap" style={{ gap: 4, display: 'inline-flex' }}><PosTag pos={r.p.pos} />{altPositions(r.p).length > 0 && <span className="muted small">{altPositions(r.p).join(' ')}</span>}</span> },
    { k: 'n', l: 'Name', v: (r) => <b>{r.p.first ? r.p.first[0] + '. ' : ''}{r.p.last}</b> },
    { k: 'a', l: 'Alter', v: (r) => age(r.p, g.season), cls: 'r num' },
    { k: 'c', l: 'Verein', v: (r) => (r.p.club ? <ClubName g={g} id={r.p.club} short /> : <span className="tag">vereinslos</span>) },
    { k: 's', l: 'Stärke', v: (r) => <KnownStrength g={g} p={r.p} club={club} />, cls: 'c' },
    { k: 't', l: 'Talent', v: (r) => <Talent g={g} p={r.p} club={club} />, hideSm: true },
    { k: 'v', l: 'Marktwert', v: (r) => <Money v={r.p.val} />, cls: 'r' },
    { k: 'l', l: 'Forderung', v: (r) => (r.p.listed ? <Money v={r.p.listed} /> : r.p.loanList ? 'Leihe' : ''), cls: 'r', hideSm: true },
    { k: 'k', l: 'Vertrag', v: (r) => (r.p.con ? r.p.con.until + 1 : ''), cls: 'r num', hideSm: true },
  ];
  const leagues = Object.values(g.comps).filter((c): c is LeagueComp => c.type === 'league');
  return (
    <div className="stack">
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Transfers</h1><span className={`chip light ${windowOpen(g) ? '' : ''}`}>{windowText(g)}</span></div>
      <Tabs tabs={[['suche', 'Spielersuche'], ['angebote', 'Angebote', incoming.length], ['liste', 'Transferliste'], ['frei', 'Vereinslose'], ['merkliste', 'Merkliste', Object.keys(watch).length], ['beobachtet', 'Beobachtet']]} value={tab} onChange={(v) => { setTab(v); setPage(0); }} />
      {tab === 'angebote' ? (
        <div className="stack">
          <Card title="Angebote für Ihre Spieler" icon="transfer" flush>
            {!incoming.length && <div className="empty">Keine offenen Angebote. Setzen Sie Spieler auf die Transferliste, um Angebote zu erhalten.</div>}
            <div className="list">{incoming.map((o) => {
              const p = g.players[o.player];
              return (
                <div key={o.id} className="item">
                  <div className="grow"><b>{o.loan ? 'Leihanfrage' : 'Angebot'} für {p ? `${p.first} ${p.last}` : 'Spieler'}</b><div className="muted small"><ClubName g={g} id={o.buyer} noCrest /> bietet {fmtMoney(o.fee)}{p ? `, Marktwert ${fmtMoney(p.val)}` : ''}. Gültig bis zum nächsten Spieltag.</div></div>
                  <Btn small kind="primary" onClick={() => void act({ t: 'respond', offer: o.id, accept: true })} testid="accept-offer">Annehmen</Btn>
                  <Btn small onClick={() => void act({ t: 'respond', offer: o.id, accept: false })}>Ablehnen</Btn>
                </div>
              );
            })}</div>
          </Card>
          <Card title="Ihre Angebote" icon="sponsor" flush>
            {!outgoing.length && <div className="empty">Sie haben noch keine Angebote an andere Manager abgegeben.</div>}
            <div className="list">{outgoing.map((o) => {
              const p = g.players[o.player];
              return <div key={o.id} className="item"><div className="grow"><b>{p ? p.last : 'Spieler'}</b><div className="muted small">{fmtMoney(o.fee)} an <ClubName g={g} id={o.seller ?? ''} noCrest /></div></div><span className="tag">{o.status}</span></div>;
            })}</div>
          </Card>
        </div>
      ) : (
        <>
          <Card>
            <div className="grid3">
              <label className="field"><span>Name oder Verein</span><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Suchen" data-testid="search" /></label>
              <label className="field"><span>Position</span><select value={pos} onChange={(e) => { setPos(e.target.value); setPage(0); }}>
                <option value="">alle</option><option value="TOR">Tor</option><option value="ABW">Abwehr</option><option value="MIT">Mittelfeld</option><option value="ANG">Angriff</option>
                {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select></label>
              <label className="field"><span>Liga oder Land</span><select value={comp} onChange={(e) => { setComp(e.target.value); setPage(0); }}>
                <option value="">alle</option>
                {g.countries.map((c) => <optgroup key={c.id} label={c.name}><option value={c.id}>{c.name} gesamt</option>{leagues.filter((l) => l.country === c.id).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
              </select></label>
              <label className="field"><span>Alter {minAge > 15 ? minAge : 15} bis {maxAge < 40 ? maxAge : 'beliebig'}</span>
                <span className="dual-range"><input type="range" aria-label="Mindestalter" min={15} max={40} value={minAge} onChange={(e) => { const v = Number(e.target.value); setMinAge(Math.min(v, maxAge)); setPage(0); }} /><input type="range" aria-label="Höchstalter" min={15} max={40} value={maxAge} onChange={(e) => { const v = Number(e.target.value); setMaxAge(Math.max(v, minAge)); setPage(0); }} /></span></label>
              <label className="field"><span>Mindestpotenzial {minPot || 'beliebig'}</span><input type="range" min={0} max={90} step={5} value={minPot} onChange={(e) => { setMinPot(Number(e.target.value)); setPage(0); }} data-testid="min-pot" /></label>
              <label className="field"><span>Mindeststärke {minStr || 'beliebig'}</span><input type="range" min={0} max={90} step={5} value={minStr} onChange={(e) => { setMinStr(Number(e.target.value)); setPage(0); }} /></label>
              <label className="field"><span>Höchster Marktwert {maxVal ? fmtMoney(maxVal) : 'beliebig'}</span><select value={maxVal} onChange={(e) => { setMaxVal(Number(e.target.value)); setPage(0); }}>
                {[0, 250_000, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000, 20_000_000, 50_000_000].map((v) => <option key={v} value={v}>{v ? fmtMoney(v) : 'beliebig'}</option>)}
              </select></label>
            </div>
            <div className="row filter-chips" style={{ marginTop: 10 }}>
              <button className={`chip${alt ? ' on' : ''}`} aria-pressed={alt} onClick={() => { setAlt(!alt); setPage(0); }}>Nebenpositionen einbeziehen</button>
              <button className={`chip${ending ? ' on' : ''}`} aria-pressed={ending} onClick={() => { setEnding(!ending); setPage(0); }} data-testid="f-ending">Vertrag läuft aus</button>
              <button className={`chip${afford ? ' on' : ''}`} aria-pressed={afford} onClick={() => { setAfford(!afford); setPage(0); }} data-testid="f-afford">Bezahlbar</button>
              <span className="grow" />
              <Btn small kind="ghost" onClick={resetFilters}>Filter zurücksetzen</Btn>
            </div>
          </Card>
          {tab === 'merkliste' && <Notice>Gemerkte Spieler behalten Sie hier im Blick. Sobald einer auf die Transferliste kommt, vereinslos wird oder sein Vertrag ausläuft, erhalten Sie eine Nachricht.</Notice>}
          {tab === 'frei' && <Notice>Vereinslose Spieler können Sie jederzeit ohne Ablöse verpflichten, auch außerhalb des Transferfensters.</Notice>}
          <Card flush title={`${results.length} Spieler`} icon="scout" right={<span className="muted small">Fremde Spieler zeigen eine Schätzung Ihres Scouts</span>}>
            <SortTable rows={pageRows} cols={cols} rowKey={(r) => r.p.id} onRow={(r) => openPlayer(r.p.id)} />
            {results.length > per && (
              <div className="row" style={{ padding: 10, justifyContent: 'center' }}>
                <Btn small icon="back" disabled={page === 0} onClick={() => setPage(page - 1)} title="Vorherige Seite" />
                <span className="muted small">Seite {page + 1} von {Math.ceil(results.length / per)}</span>
                <Btn small disabled={(page + 1) * per >= results.length} onClick={() => setPage(page + 1)}>Weiter</Btn>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
