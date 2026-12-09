// Büro (Startseite im Spiel), Nachrichten und Seitenspalte.
import React, { useState } from 'react';
import { useApp, S, go, next, act, myClub, me, bump, toast, askConfirm, setSettings } from '../store';
import { api } from '../api';
import { OnlineLive } from './match';
import { Card, Btn, Notice, Bar, Money, ClubName, ClubLink, KPI, Form, Tabs, Strength, Seg } from '../ui';
import { Icon, Crest } from '../icons';
import { StadiumView } from './stadiumview';
import { openReport } from './report';
import { PAPER_NAME, MATCH_BONUS, matchBonusCost, isDerby, moodOf, moodLabel, rivalsOf, nextFixture, table, OBJ_NAMES, checkLineup, squad, eventLabel, fmtMoney, squadStrength, type Game, type LeagueComp, type Fixture, windowText } from '../../engine';

function compName(g: Game, id: string): string {
  const c = g.comps[id];
  return c ? c.name : '';
}

/** Siegprämie für das nächste Spiel ausloben. Gezahlt wird nur bei einem Sieg. */
export function MatchBonusPicker() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const nf = g.phase === 'season' ? nextFixture(g, club.id) : null;
  if (!nf) return null;
  const cur = club.matchBonus?.fid === nf.f.id ? club.matchBonus.level : 0;
  return (
    <div className="bonus-pick" data-testid="match-bonus">
      <div className="row nowrap" style={{ gap: 8 }}><Icon name="sponsor" size={18} /><b className="grow">Siegprämie für dieses Spiel</b>{cur > 0 && <span className="tag sold">ausgelobt</span>}</div>
      <Seg options={MATCH_BONUS.map((b, i) => [i, b.name] as [number, string])} value={cur} onChange={(v) => void act({ t: 'matchBonus', level: v as number })} />
      <div className="muted small">{cur > 0
        ? <>Bei einem Sieg zahlen Sie {fmtMoney(matchBonusCost(g, club, cur))}. Die Mannschaft spielt dafür mit etwa {(MATCH_BONUS[cur].boost * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Prozent mehr Einsatz. Ohne Sieg kostet sie nichts.</>
        : <>Eine Prämie spornt die Mannschaft für genau dieses Spiel an. Kleine Prämie etwa {fmtMoney(matchBonusCost(g, club, 1))}, Rekordprämie etwa {fmtMoney(matchBonusCost(g, club, 3))}, fällig nur bei einem Sieg.</>}</div>
    </div>
  );
}

/** Fanstimmung mit Wirkung und Rivalen. */
export function FanCard() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  if (!club) return null;
  const m = moodOf(club);
  const riv = rivalsOf(g, club);
  return (
    <Card title="Fans" icon="club">
      <div className="stack" style={{ gap: 8 }} data-testid="fan-card">
        <div className="row nowrap"><span className="small muted" style={{ width: 90 }}>Stimmung</span><div className="grow"><div className={`mood-bar m${Math.min(5, Math.floor(m / 20))}`}><i style={{ width: `${m}%` }} /></div></div><b className="small">{moodLabel(m)}</b></div>
        <div className="muted small">{club.fans.toLocaleString('de-DE')} Fans. Gute Stimmung bringt mehr Zuschauer, mehr Fanartikel und etwas mehr Heimvorteil. Siege, besonders im Derby, heben sie, überhöhte Preise und der Verkauf von Leistungsträgern drücken sie.</div>
        {riv.length > 0 && <div className="small">Rivale {riv.map((r, i) => <React.Fragment key={r}>{i ? ', ' : ''}<ClubLink g={g} id={r} /></React.Fragment>)}</div>}
      </div>
    </Card>
  );
}

export function NextMatchCard({ compact }: { compact?: boolean }) {
  const a = useApp();
  const g = a.game!;
  const club = myClub();
  if (g.phase === 'pre') return <Card title="Vorbereitung" icon="training"><p style={{ margin: 0 }}>Die Saison hat noch nicht begonnen. Nutzen Sie die Vorbereitung für Transfers, Sponsor, Jugend und Trainingslager.</p></Card>;
  if (g.phase === 'end') return <Card title="Saison beendet" icon="cup"><Btn kind="primary" icon="cup" onClick={() => go('review')}>Saisonrückblick</Btn></Card>;
  const nf = nextFixture(g, club);
  if (!nf) return <Card title="Nächstes Spiel" icon="ball"><p className="muted" style={{ margin: 0 }}>Kein weiteres Spiel in dieser Saison.</p></Card>;
  const f = nf.f;
  const home = f.h === club;
  const opp = g.clubs[home ? f.a : f.h];
  const oppComp = g.comps[opp.league] as LeagueComp;
  const t = g.comps[f.comp].type === 'league' ? table(g, f.comp) : null;
  const oppPos = t ? t.findIndex((r) => r.club === opp.id) + 1 : 0;
  return (
    <Card title={compact ? 'Nächstes Spiel' : undefined} icon={compact ? 'ball' : undefined} className={compact ? '' : 'hero'}>
      {!compact && <div className="muted small" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>Nächstes Spiel · {g.cal[nf.idx]?.label}{nf.idx > g.ev ? ` (in ${nf.idx - g.ev} Terminen)` : ''}</div>}
      <div className="row nowrap" style={{ margin: compact ? 0 : '10px 0', gap: 12 }}>
        <Crest name={opp.name} colors={opp.col} size={compact ? 34 : 54} src={opp.crest} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-head)', fontSize: compact ? '1.05rem' : '1.5rem', fontWeight: 800 }}>{home ? 'Heim' : 'Auswärts'} gegen <ClubLink g={g} id={opp.id} />{isDerby(g, f) && <span className="derby-badge" data-testid="derby-badge">Derby</span>}</div>
          <div className="muted small">{compName(g, f.comp)}{oppPos ? `, Tabellenplatz ${oppPos}` : `, ${oppComp?.name ?? ''}`} · Stärke etwa {Math.round(squadStrength(g, opp.id))}</div>
        </div>
      </div>
      {!compact && <MatchBonusPicker />}
      {compact && club && g.clubs[club].matchBonus?.fid === f.id && <div className="small" style={{ marginTop: 6 }}><span className="tag sold">Siegprämie ausgelobt</span></div>}
      {!compact && (
        <div className="row">
          <Btn kind="flood" big icon="next" onClick={() => void next()} testid="office-next">{a.online ? 'Bereit melden' : 'Zum Spieltag'}</Btn>
          <Btn icon="lineup" onClick={() => go('lineup')}>Aufstellung</Btn>
        </div>
      )}
    </Card>
  );
}

function MiniTable({ g, club }: { g: Game; club: string }) {
  const c = g.clubs[club];
  const t = table(g, c.league);
  const i = t.findIndex((r) => r.club === club);
  const from = Math.max(0, Math.min(t.length - 7, i - 3));
  return (
    <Card title={(g.comps[c.league] as LeagueComp).short} icon="table" flush right={<Btn small kind="ghost" onClick={() => go('league')}>Alle</Btn>}>
      <table className="tbl">
        <tbody>
          {t.slice(from, from + 7).map((r, k) => (
            <tr key={r.club} className={r.club === club ? 'me' : ''}>
              <td className="num r" style={{ width: 28 }}>{from + k + 1}</td>
              <td style={{ maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis' }}><ClubName g={g} id={r.club} short /></td>
              <td className="num r">{r.gd > 0 ? '+' : ''}{r.gd}</td>
              <td className="num r"><b>{r.pts}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Todo() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const items: { t: string; s: Parameters<typeof go>[0]; p?: any; k: 'bad' | 'warn' | 'info' }[] = [];
  if (g.phase === 'season') {
    const chk = checkLineup(g, club);
    if (chk.errors.length) items.push({ t: `Aufstellung ungültig. ${chk.errors[0]}`, s: 'lineup', k: 'bad' });
    else if (chk.warnings.length) items.push({ t: chk.warnings[0], s: 'lineup', k: 'warn' });
  }
  if (!club.sponsor) items.push({ t: 'Noch kein Hauptsponsor gewählt.', s: 'finance', p: { tab: 'sponsor' }, k: 'warn' });
  if (club.youthIntake.length) items.push({ t: `${club.youthIntake.length} Jugendspieler warten auf Ihre Entscheidung.`, s: 'club', p: { tab: 'jugend' }, k: 'warn' });
  const offers = g.offers.filter((o) => o.seller === club.id && o.status === 'offen');
  if (offers.length) items.push({ t: `${offers.length} offene Transferangebote für Ihre Spieler.`, s: 'transfers', p: { tab: 'angebote' }, k: 'info' });
  const exp = squad(g, club.id).filter((p) => p.con && p.con.until <= g.season && !p.loan);
  if (exp.length && g.phase !== 'end') items.push({ t: `${exp.length} Verträge laufen am Saisonende aus.`, s: 'squad', p: { filter: 'vertrag' }, k: 'info' });
  if (club.fin.bal < 0) items.push({ t: `Ihr Konto ist im Minus (${fmtMoney(club.fin.bal)}). Es fallen Überziehungszinsen an.`, s: 'finance', k: 'bad' });
  if (!items.length) return null;
  return (
    <Card title="Zu erledigen" icon="check" flush>
      <div className="list">{items.map((it, i) => (
        <button key={i} className="item click btn ghost" style={{ borderRadius: 0, justifyContent: 'flex-start', textAlign: 'left', fontWeight: 500 }} onClick={() => go(it.s, it.p ?? {})}>
          <Icon name={it.k === 'bad' ? 'warn' : it.k === 'warn' ? 'info' : 'next'} size={18} /> <span className="grow">{it.t}</span>
        </button>
      ))}</div>
    </Card>
  );
}

function Sacked() {
  const a = useApp();
  const g = a.game!;
  const h = me()!;
  return (
    <div className="stack">
      <Notice kind="bad"><b>Sie wurden entlassen.</b> Der Vorstand hat sich von Ihnen getrennt. Wählen Sie ein neues Angebot oder beenden Sie Ihre Karriere.</Notice>
      <Card title="Jobangebote" icon="board" flush>
        {!h.sacked!.offers.length && <div className="empty">Derzeit liegen keine Angebote vor.</div>}
        <div className="list">{h.sacked!.offers.map((id) => {
          const c = g.clubs[id];
          return (
            <div key={id} className="item">
              <Crest name={c.name} colors={c.col} size={30} />
              <div className="grow"><b>{c.name}</b><div className="muted small">{(g.comps[c.league] as LeagueComp).name}, Ziel {OBJ_NAMES[c.board.obj]}</div></div>
              <Btn kind="primary" small onClick={() => void act({ t: 'job', club: id })}>Annehmen</Btn>
            </div>
          );
        })}</div>
      </Card>
      <Btn kind="danger" onClick={async () => { if (await askConfirm('Karriere wirklich beenden?', 'Beenden')) { void act({ t: 'job', club: null }); S.game = null; go('start'); } }}>Karriere beenden</Btn>
    </div>
  );
}

function OnlineStatus() {
  const a = useApp();
  if (!a.online) return null;
  const L = a.online.league;
  if (L.live || L.status === 'live') return <OnlineLive />;
  const isHost = L.host === a.online.uid;
  const startLive = async () => { try { const r = await api<{ msg: string }>(`/api/leagues/${L.id}/live/start`, { body: {} }); toast(r.msg, 'ok'); } catch (e) { toast((e as Error).message, 'bad'); } };
  const left = L.deadline ? Math.max(0, L.deadline - Date.now()) : null;
  const hrs = left !== null ? Math.floor(left / 3600000) : 0;
  const mins = left !== null ? Math.floor((left % 3600000) / 60000) : 0;
  return (
    <Card title={`Online-Liga „${L.name}“`} icon="online" flush right={<span className="tag">Code {L.code}</span>}>
      <div style={{ padding: '10px 14px' }} className="muted small">
        {L.live ? 'Live-Spieltag läuft gerade.' : `Der nächste Schritt startet, sobald alle bereit sind${left !== null ? ` oder spätestens in ${hrs} Std. ${mins} Min.` : ''}. Wer nicht bereit ist, spielt mit seinem gespeicherten Spielplan und automatischer Aufstellung.`}
      </div>
      {isHost && L.allowLive && a.game!.phase === 'season' && (
        <div style={{ padding: '0 14px 10px' }} className="row"><Btn small kind="primary" icon="whistle" onClick={() => void startLive()} disabled={L.members.some((m) => !m.online)} testid="start-live">Live-Spieltag starten</Btn><span className="muted small">{L.members.every((m) => m.online) ? 'Alle sind online.' : 'Erst möglich, wenn alle online sind.'}</span></div>
      )}
      <div className="list">{L.members.map((m) => (
        <div key={m.uid} className="item">
          <Icon name={m.ready ? 'check' : 'info'} />
          <div className="grow"><b>{m.name}</b>{m.uid === a.online!.uid ? ' (Sie)' : ''}<div className="muted small"><ClubName g={a.game!} id={m.club} noCrest /> · {m.online ? 'online' : 'offline'}{m.away ? ' · abwesend' : ''}</div></div>
          <span className={`chip ${m.ready ? 'ok' : 'light'}`}>{m.ready ? 'bereit' : 'wartet'}</span>
        </div>
      ))}</div>
    </Card>
  );
}

export function OfficeScreen() {
  const a = useApp();
  const g = a.game!;
  const h = me();
  if (!h) return <Notice kind="bad">Kein Manager gefunden.</Notice>;
  if (h.sacked) return <Sacked />;
  const club = g.clubs[h.club];
  const lastIdx: number | undefined = a.params.results;
  const myLast = Object.values(g.fixtures).filter((f) => f.played && (f.h === club.id || f.a === club.id) && f.ticker).slice(-1)[0];
  return (
    <div className="stack">
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Büro</h1><span className="muted small">{windowText(g)}</span><Btn small kind="ghost" icon="news" onClick={openReport} testid="open-report">Tagesbericht</Btn></div>
      <OnlineStatus />
      <ChallengeCard />
      <NextMatchCard />
      <PressCard />
      <OfficeWindow />
      {lastIdx !== undefined && g.lastResults.length > 0 && (
        <Notice kind="ok">Ergebnis {g.lastResults.join(', ')}. {myLast && <button className="btn small ghost" onClick={() => go('replay', { fixture: myLast.id })}>Spielbericht</button>}</Notice>
      )}
      <div className="grid2">
        <FanCard />
        <Todo />
        <Card title="Vorstand" icon="board">
          <div className="stack" style={{ gap: 8 }}>
            <div>Saisonziel <b>{OBJ_NAMES[club.board.obj]}</b> (mindestens Platz {club.board.target})</div>
            <div className="row nowrap"><span className="small muted" style={{ width: 90 }}>Vertrauen</span><div className="grow"><Bar v={club.board.conf} /></div><span className="num">{Math.round(club.board.conf)}</span></div>
            {club.board.conf < 25 && <Notice kind="bad">Der Vorstand ist sehr unzufrieden. Ohne Erfolge droht die Entlassung.</Notice>}
          </div>
        </Card>
        <Card title="Finanzen" icon="finance" right={<Btn small kind="ghost" onClick={() => go('finance')}>Details</Btn>}>
          <div className="grid3" style={{ gridTemplateColumns: 'repeat(2,1fr)' }}>
            <KPI v={<Money v={club.fin.bal} />} l="Kontostand" />
            <KPI v={<Money v={-club.fin.loan} />} l="Kredit" />
            <KPI v={club.fin.weeks.length ? <Money v={club.fin.weeks[club.fin.weeks.length - 1].inc - club.fin.weeks[club.fin.weeks.length - 1].exp} signed /> : 'noch keine'} l="Letzte Woche" />
            <KPI v={club.sponsor ? club.sponsor.name : 'keiner'} l="Hauptsponsor" />
          </div>
        </Card>
        <MiniTable g={g} club={club.id} />
      </div>
      <Card title="Neueste Nachrichten" icon="news" flush right={<Btn small kind="ghost" onClick={() => go('news')}>Alle</Btn>}>
        <NewsList limit={5} />
      </Card>
    </div>
  );
}

function isRead(id: number, n: { read?: boolean }): boolean {
  if (S.online) return S.online.read.includes(id);
  return !!n.read;
}

function NewsList({ limit, cat }: { limit?: number; cat?: string }) {
  const a = useApp();
  const g = a.game!;
  const club = myClub();
  const [open, setOpen] = useState<number | null>(null);
  let list = g.news.filter((n) => n.club === club || n.club === null).slice().reverse();
  if (cat && cat !== 'alle') list = list.filter((n) => n.cat === cat);
  if (limit) list = list.slice(0, limit);
  if (!list.length) return <div className="empty">Keine Nachrichten.</div>;
  const markRead = (id: number) => {
    if (S.online) { if (!S.online.read.includes(id)) { S.online.read = [...S.online.read, id].slice(-500); localStorage.setItem(`fl:read:${S.online.league.id}`, JSON.stringify(S.online.read)); bump(); } }
    else void act({ t: 'read', ids: [id] }, true);
  };
  return (
    <div className="list">{list.map((n) => (
      <div key={n.id} className={`item click ${isRead(n.id, n) ? '' : 'unread'}`} onClick={() => { setOpen(open === n.id ? null : n.id); markRead(n.id); }} style={{ alignItems: 'flex-start' }}>
        <Icon name={n.cat === 'transfer' ? 'transfer' : n.cat === 'finanzen' ? 'finance' : n.cat === 'verletzung' ? 'medical' : n.cat === 'vorstand' ? 'board' : n.cat === 'jugend' ? 'youth' : n.cat === 'vertrag' ? 'edit' : n.cat === 'liga' ? 'cup' : 'ball'} />
        <div className="grow">
          <div className="t">{n.title}</div>
          <div className="muted small">{n.label}</div>
          {open === n.id && <p style={{ margin: '6px 0 0' }}>{n.text}</p>}
        </div>
      </div>
    ))}</div>
  );
}

const NEWS_TABS: [string, string][] = [['zeitung', 'Zeitung'], ['alle', 'Alle'], ['spiel', 'Spiele'], ['transfer', 'Transfers'], ['finanzen', 'Finanzen'], ['vorstand', 'Vorstand'], ['verletzung', 'Verletzungen'], ['vertrag', 'Verträge'], ['liga', 'Liga']];

/** Vereinszeitung mit den Schlagzeilen der letzten Termine. */
export function Newspaper() {
  const a = useApp();
  const g = a.game!;
  const issues = [...(g.paper ?? [])].reverse();
  const [i, setI] = useState(0);
  const iss = issues[Math.min(i, issues.length - 1)];
  if (!iss) return <Card><p className="muted" style={{ margin: 0 }}>Die erste Ausgabe des {PAPER_NAME} erscheint nach dem ersten Spieltag.</p></Card>;
  const [top, ...rest] = iss.items;
  return (
    <div className="paper" data-testid="newspaper">
      <div className="paper-mast">
        <button className="paper-nav" onClick={() => setI(Math.min(issues.length - 1, i + 1))} disabled={i >= issues.length - 1} aria-label="Ältere Ausgabe">‹</button>
        <div className="grow"><div className="paper-name">{PAPER_NAME}</div><div className="paper-date">{iss.label} · Saison {iss.season}/{String(iss.season + 1).slice(2)}</div></div>
        <button className="paper-nav" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} aria-label="Neuere Ausgabe">›</button>
      </div>
      {top && <article className="paper-top"><h2>{top.h}</h2><p>{top.t}</p></article>}
      <div className="paper-cols">
        {rest.map((it, k) => <article key={k} className={`paper-item ${it.kind}`}><span className="paper-kicker">{({ top: 'Spielbericht', liga: 'Tabelle', sensation: 'Sensation', tore: 'Torjäger', transfer: 'Transfer', presse: 'Pressekonferenz' } as Record<string, string>)[it.kind]}</span><h3>{it.h}</h3><p>{it.t}</p></article>)}
      </div>
    </div>
  );
}

/** Laufende oder abgeschlossene Herausforderung. */
function ChallengeCard() {
  const h = me();
  const ch = h?.challenge;
  if (!ch) return null;
  return (
    <div className={`challenge-banner${ch.result ? (ch.result.ok ? ' ok' : ' bad') : ''}`} data-testid="challenge-card">
      <div className="grow"><span className="cb-kicker">Herausforderung</span><b>{ch.name}</b><div className="small">Ziel {ch.goal}{ch.result ? `. ${ch.result.text}` : ''}</div></div>
      {ch.result && <div className="cb-stars" aria-label={`${ch.result.stars} von 3 Sternen`}>{ch.result.ok ? '★'.repeat(ch.result.stars) + '☆'.repeat(3 - ch.result.stars) : 'verfehlt'}</div>}
    </div>
  );
}

/** Pressekonferenz vor dem nächsten Spiel. */
export function PressCard() {
  const a = useApp();
  const g = a.game!;
  const club = myClub();
  const pc = g.press?.[club];
  if (!pc || pc.settled) return null;
  const opp = g.clubs[pc.opp];
  return (
    <Card title="Pressekonferenz" icon="news" className="press-card">
      <div className="stack" style={{ gap: 10 }} data-testid="press">
        <div className="press-q">„{pc.q}“</div>
        {pc.answered === undefined ? (
          <div className="stack" style={{ gap: 6 }}>
            {pc.opts.map((o, k) => (
              <button key={k} className="press-opt" onClick={() => void act({ t: 'press', choice: k })} data-testid={`press-${k}`}>
                <b>{o.text}</b><span>{o.effect}</span>
              </button>
            ))}
            <div className="muted small">Ohne Antwort geht es ohne Wirkung ins Spiel gegen {opp?.short ?? 'den Gegner'}.</div>
          </div>
        ) : <div className="press-a">Ihre Antwort „{pc.quote}“ erscheint nach dem Spiel im {PAPER_NAME}.</div>}
      </div>
    </Card>
  );
}

export function NewsScreen() {
  const a = useApp();
  const [cat, setCat] = useState(a.params.tab ?? 'alle');
  if (cat === 'zeitung') return (
    <div className="stack">
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Nachrichten</h1></div>
      <Tabs tabs={NEWS_TABS} value={cat} onChange={setCat} />
      <Newspaper />
    </div>
  );
  return (
    <div className="stack">
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Nachrichten</h1><Btn small icon="check" onClick={() => {
        if (S.online) { S.online.read = a.game!.news.map((n) => n.id).slice(-500); localStorage.setItem(`fl:read:${S.online.league.id}`, JSON.stringify(S.online.read)); bump(); }
        else void act({ t: 'read', ids: 'all' }, true);
      }}>Alle gelesen</Btn></div>
      <Tabs tabs={NEWS_TABS} value={cat} onChange={setCat} />
      <Card flush><NewsList cat={cat} /></Card>
    </div>
  );
}

export function Aside() {
  const a = useApp();
  const g = a.game!;
  const club = myClub();
  if (!g.clubs[club]) return null;
  return (
    <>
      <NextMatchCard compact />
      <MiniTable g={g} club={club} />
      <Card title="Nachrichten" icon="news" flush><NewsList limit={4} /></Card>
      <div className="muted small" style={{ textAlign: 'center' }}>Tastatur <span className="kbd">Leertaste</span> weiter, <span className="kbd">1</span> bis <span className="kbd">0</span> Bereiche, <span className="kbd">S</span> speichern, <span className="kbd">?</span> Hilfe</div>
    </>
  );
}

export { Form, Strength, eventLabel };
export type { Fixture };

/** Blick aus dem Bürofenster auf Stadion und Gelände. */
function OfficeWindow() {
  const a = useApp();
  const club = a.game!.clubs[myClub()];
  const open = a.settings.officeWindow !== false;
  if (!open) return <div><Btn icon="stadium" onClick={() => setSettings({ officeWindow: true })} testid="window-open">Aus dem Fenster sehen</Btn></div>;
  return (
    <div className="office-window" data-testid="office-window">
      <div className="ow-frame">
        <StadiumView club={club} compact onSelect={(k) => go('stadium', { sel: k })} />
        <div className="ow-glare" />
        <div className="ow-sill" />
      </div>
      <div className="row ow-bar">
        <span className="muted small grow">Blick aus dem Büro. Tippen Sie auf ein Gebäude, um es auszubauen.</span>
        <Btn small kind="ghost" onClick={() => setSettings({ officeWindow: false })} testid="window-close">Fenster schließen</Btn>
      </div>
    </div>
  );
}
