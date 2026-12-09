// Grundgerüst: Kopfleiste, Navigation (Seitenleiste am Rechner, Leiste unten am Smartphone), Tastaturkürzel.
import React, { useEffect } from 'react';
import { useApp, S, go, next, saveNow, myClub, openPlayer, openClub, type Screen, bump, me, closeDialog } from './store';
import { Icon, Crest, type IconName } from './icons';
import { Btn, Modal } from './ui';
import { fmtMoney, eventLabel, nextFixture } from '../engine';
import { StartScreen, NewCareerScreen, SlotsScreen } from './screens/start';
import { OfficeScreen, NewsScreen, Aside } from './screens/office';
import { SquadScreen, PlayerModal } from './screens/squad';
import { ClubModal } from './screens/clubview';
import { ReportModal, checkVisit, rememberVisit } from './screens/report';
import { LineupScreen } from './screens/lineup';
import { TransfersScreen } from './screens/transfers';
import { FinanceScreen, StadiumScreen } from './screens/finance';
import { ClubScreen, TrainingScreen } from './screens/club';
import { LeagueScreen } from './screens/league';
import { MatchScreen, ReviewScreen, ReplayScreen } from './screens/match';
import { HelpScreen, SettingsScreen, Tour } from './screens/help';
import { OnlineScreen, ConflictDialog } from './screens/online';
import { DataScreen } from './screens/data';
import { sectionBadges, markSectionRead } from './badges';

export const NAV: { s: Screen; l: string; i: IconName; key?: string }[] = [
  { s: 'office', l: 'Büro', i: 'office', key: '1' },
  { s: 'squad', l: 'Kader', i: 'squad', key: '2' },
  { s: 'lineup', l: 'Aufstellung', i: 'lineup', key: '3' },
  { s: 'training', l: 'Training', i: 'training', key: '4' },
  { s: 'transfers', l: 'Transfers', i: 'transfer', key: '5' },
  { s: 'finance', l: 'Finanzen', i: 'finance', key: '6' },
  { s: 'stadium', l: 'Stadion', i: 'stadium', key: '7' },
  { s: 'club', l: 'Verein', i: 'club', key: '8' },
  { s: 'league', l: 'Wettbewerbe', i: 'table', key: '9' },
  { s: 'news', l: 'Nachrichten', i: 'news', key: '0' },
];
const EXTRA: { s: Screen; l: string; i: IconName }[] = [
  { s: 'slots', l: 'Spielstände', i: 'save' },
  { s: 'online', l: 'Online', i: 'online' },
  { s: 'data', l: 'Datenquellen', i: 'data' },
  { s: 'help', l: 'Hilfe', i: 'help' },
  { s: 'settings', l: 'Einstellungen', i: 'settings' },
];

function nextLabel(): string {
  const g = S.game;
  if (!g) return 'Weiter';
  if (S.online) {
    const m = S.online.league.members.find((x) => x.uid === S.online!.uid);
    return m?.ready ? 'Bereit ✓' : 'Bereit melden';
  }
  if (S.run) return 'Zum Spiel';
  if (g.phase === 'pre') return 'Saison starten';
  if (g.phase === 'end') return 'Neue Saison';
  return 'Weiter';
}

function TopBar() {
  const a = useApp();
  const g = a.game;
  const club = g ? g.clubs[myClub()] : null;
  const ls = a.lastSave;
  return (
    <header className="topbar">
      <div className="topbar-in">
        <button className="brand btn ghost" style={{ color: 'inherit', padding: 0, minHeight: 0 }} onClick={() => go(g ? 'office' : 'start')} title="Zum Büro"><span className="lamp" /> <span className="hide-sm">Flutlicht</span></button>
        {club && g && (
          <div className="topinfo grow">
            <Crest name={club.name} colors={club.col} size={24} src={club.crest} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="club">{club.name}</div>
              <div className="small" style={{ opacity: .8 }}>{eventLabel(g)} · Saison {g.season}/{String(g.season + 1).slice(2)}</div>
            </div>
            <span className={`chip ${club.fin.bal < 0 ? 'bad' : ''}`} title="Kontostand"><Icon name="finance" size={14} /> {fmtMoney(club.fin.bal)}</span>
            {a.online ? (
              <span className={`chip ${a.online.connected ? 'ok' : 'bad'} hide-sm`} title="Verbindung zum Server">{a.online.connected ? 'online' : 'getrennt'}</span>
            ) : ls ? (
              <span className={`chip ${ls.ok ? '' : 'bad'} hide-sm savestate`} title={ls.ok ? 'Letzte erfolgreiche Speicherung' : ls.msg}>
                <Icon name="save" size={14} /> {ls.ok ? new Date(ls.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : 'Fehler'}
              </span>
            ) : null}
          </div>
        )}
        {g && <Btn kind="flood" small icon="next" onClick={() => void next()} testid="next-top" className="hide-sm" title="Weiter (Leertaste)">{nextLabel()}</Btn>}
      </div>
    </header>
  );
}

function SideNav() {
  const a = useApp();
  const b = sectionBadges();
  void a.v;
  return (
    <nav className="side" aria-label="Hauptnavigation">
      {NAV.map((x) => (
        <button key={x.s} className={a.screen === x.s ? 'on' : ''} onClick={() => go(x.s)} data-nav={x.s}>
          <Icon name={x.i} /> {x.l} {b[x.s] ? <span className="badge" data-badge={x.s} title={x.s === 'lineup' ? 'Neuigkeiten oder Probleme in der Aufstellung' : 'Neuigkeiten in diesem Bereich'}>{b[x.s]}</span> : null}<span className="key">{x.key}</span>
        </button>
      ))}
      <div className="sep" />
      {EXTRA.map((x) => <button key={x.s} className={a.screen === x.s ? 'on' : ''} onClick={() => go(x.s)}><Icon name={x.i} /> {x.l}</button>)}
      {!a.online && <button onClick={() => void saveNow(true)}><Icon name="save" /> Speichern<span className="key">S</span></button>}
      <button onClick={() => { S.game = null; S.online = null; S.run = null; go('start'); }}><Icon name="back" /> Hauptmenü</button>
      <div className="muted small" style={{ padding: '12px 12px 0' }} data-testid="build-stamp">Stand {BUILD_STAMP}</div>
    </nav>
  );
}

declare const __BUILD_STAMP__: string;
const BUILD_STAMP = typeof __BUILD_STAMP__ !== 'undefined' ? __BUILD_STAMP__ : 'Entwicklung';

function BottomBar() {
  const a = useApp();
  const b = sectionBadges();
  const more = (['squad', 'training', 'finance', 'stadium', 'club', 'league'] as Screen[]).reduce((t, s) => t + (b[s] ?? 0), 0);
  const item = (s: Screen, l: string, i: IconName, badge = 0) => (
    <button className={a.screen === s ? 'on' : ''} onClick={() => go(s)} data-nav={s}><Icon name={i} />{l}{badge ? <span className="badge nav-badge" data-badge={s}>{badge}</span> : null}</button>
  );
  return (
    <nav className="bottombar" aria-label="Schnellnavigation">
      {item('office', 'Büro', 'office', b.office ?? 0)}
      {item('lineup', 'Aufstellung', 'lineup', b.lineup ?? 0)}
      <button className="go" onClick={() => void next()} data-testid="next-bottom" aria-label={nextLabel()}><span className="ring"><Icon name="next" size={30} /></span>{nextLabel()}</button>
      {item('transfers', 'Transfers', 'transfer', b.transfers ?? 0)}
      <button className={a.menuOpen ? 'on' : ''} onClick={() => { S.menuOpen = true; bump(); }} data-testid="menu"><Icon name="menu" />Mehr{more ? <span className="badge nav-badge" data-badge="more">{more}</span> : null}</button>
    </nav>
  );
}

function MenuSheet() {
  const a = useApp();
  if (!a.menuOpen) return null;
  const b = sectionBadges();
  return (
    <Modal title="Menü" onClose={() => { S.menuOpen = false; bump(); }}>
      <div className="sheetmenu">
        {[...NAV, ...EXTRA].map((x) => <button key={x.s} onClick={() => go(x.s)} data-nav={x.s}><Icon name={x.i} size={26} />{x.l}{b[x.s] ? <span className="badge nav-badge">{b[x.s]}</span> : null}</button>)}
        {!a.online && <button onClick={() => { S.menuOpen = false; void saveNow(true); }}><Icon name="save" size={26} />Speichern</button>}
        <button onClick={() => { S.game = null; S.online = null; S.run = null; go('start'); }}><Icon name="back" size={26} />Hauptmenü</button>
      </div>
      <div className="muted small" style={{ textAlign: 'center', marginTop: 10 }} data-testid="build-stamp-menu">Stand {BUILD_STAMP}</div>
    </Modal>
  );
}

function DialogHost() {
  const a = useApp();
  const [val, setVal] = React.useState('');
  const d = a.dialog;
  React.useEffect(() => { setVal(d?.value ?? ''); }, [d]);
  if (!d) return null;
  return (
    <Modal title={d.kind === 'confirm' ? 'Bitte bestätigen' : 'Eingabe'} onClose={() => closeDialog(d.kind === 'confirm' ? false : null)}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); closeDialog(d.kind === 'confirm' ? true : val.trim() || null); }}>
        <p style={{ margin: 0 }}>{d.text}</p>
        {d.kind === 'text' && <input id="dialog-input" type="text" autoFocus value={val} onChange={(e) => setVal(e.target.value)} data-testid="dialog-input" />}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <Btn onClick={() => closeDialog(d.kind === 'confirm' ? false : null)}>Abbrechen</Btn>
          <Btn kind="primary" type="submit" testid="dialog-ok">{d.kind === 'confirm' ? d.ok ?? 'Ja' : 'Übernehmen'}</Btn>
        </div>
      </form>
    </Modal>
  );
}

function Toasts() {
  const a = useApp();
  return <div className="toasts" aria-live="polite">{a.toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`} role="status"><span className="grow">{t.text}</span></div>)}</div>;
}

function Busy() {
  const a = useApp();
  if (!a.busy) return null;
  return <div className="overlay" style={{ alignItems: 'center' }}><div className="card row"><div className="spin" /> {a.busy} …</div></div>;
}

function useShortcuts() {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (!S.game) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void saveNow(true); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (S.player || S.menuOpen || S.report) return;
      if (S.screen === 'match') return; // eigene Kürzel im Spiel
      if (e.key === ' ' || e.key === 'Enter') { if (t?.tagName === 'BUTTON') return; e.preventDefault(); void next(); return; }
      const nav = NAV.find((n) => n.key === e.key);
      if (nav) { go(nav.s); return; }
      if (e.key === 's' || e.key === 'S') { void saveNow(true); return; }
      if (e.key === '?' || e.key === 'h') go('help');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
}

function Screen() {
  const a = useApp();
  switch (a.screen) {
    case 'office': return <OfficeScreen />;
    case 'squad': return <SquadScreen />;
    case 'lineup': return <LineupScreen />;
    case 'training': return <TrainingScreen />;
    case 'transfers': return <TransfersScreen />;
    case 'finance': return <FinanceScreen />;
    case 'stadium': return <StadiumScreen />;
    case 'club': return <ClubScreen />;
    case 'league': return <LeagueScreen />;
    case 'news': return <NewsScreen />;
    case 'match': return <MatchScreen />;
    case 'replay': return <ReplayScreen />;
    case 'review': return <ReviewScreen />;
    case 'help': return <HelpScreen />;
    case 'settings': return <SettingsScreen />;
    case 'slots': return <SlotsScreen />;
    case 'online': return <OnlineScreen />;
    case 'data': return <DataScreen />;
    default: return <OfficeScreen />;
  }
}

export function App() {
  const a = useApp();
  useShortcuts();
  useEffect(() => {
    if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return;
    fetch('/api/health').then((r) => (r.ok ? r.json() : null)).then((h) => {
      if (h && h.ok && BUILD_STAMP !== 'Entwicklung' && h.build !== BUILD_STAMP) { S.serverOld = h.build ?? 'älter'; bump(); }
    }).catch(() => {});
  }, []);
  const visitId = a.game ? `${a.slot ?? ''}|${a.online?.league.id ?? ''}` : '';
  // Wer einen Bereich öffnet, hat seine Neuigkeiten gesehen, auch die, die dort während des Besuchs eintreffen
  const newsHead = a.game?.news.length ? a.game.news[a.game.news.length - 1].id : 0;
  useEffect(() => { if (a.game && !a.player) markSectionRead(a.screen); }, [a.screen, newsHead, visitId]);
  useEffect(() => {
    if (!visitId) return;
    const t = setTimeout(() => checkVisit(), 300);
    return () => { clearTimeout(t); rememberVisit(); };
  }, [visitId]);
  if (!a.game) {
    return (
      <>
        {a.screen === 'new' ? <NewCareerScreen /> : a.screen === 'slots' ? <div className="main"><SlotsScreen /></div> : a.screen === 'online' ? <div className="main"><OnlineScreen /></div> : a.screen === 'help' ? <div className="main"><HelpScreen /></div> : a.screen === 'data' ? <div className="main"><DataScreen /></div> : a.screen === 'settings' ? <div className="main"><SettingsScreen /></div> : <StartScreen />}
        <ConflictDialog />
        <DialogHost />
        <Toasts />
        <Busy />
      </>
    );
  }
  const h = me();
  const withAside = a.screen !== 'match' && a.screen !== 'replay';
  void nextFixture;
  return (
    <div className="app">
      <TopBar />
      <div className={`body ${withAside ? 'with-aside' : ''}`}>
        <SideNav />
        <main className="main" id="main">{h?.sacked && a.screen !== 'office' ? <OfficeScreen /> : <Screen />}</main>
        {withAside && <aside className="aside"><Aside /></aside>}
      </div>
      <BottomBar />
      <MenuSheet />
      {a.clubView && a.game && <ClubModal id={a.clubView} onClose={() => openClub(null)} />}
      {a.player && <PlayerModal id={a.player} onClose={() => openPlayer(null)} />}
      {a.report && !a.params.tour && <ReportModal />}
      {a.serverOld && <div className="server-old" role="alert">Der Flutlicht-Server auf Ihrem Rechner läuft noch mit dem Stand {a.serverOld}, die App ist neuer ({BUILD_STAMP}). Online-Ligen und Cloud können dadurch Befehle ablehnen. Bitte das Terminalfenster von „Flutlicht starten“ schließen und Flutlicht neu starten. <button className="btn small ghost" onClick={() => { S.serverOld = null; bump(); }}>Ausblenden</button></div>}
      <ConflictDialog />
      <DialogHost />
      {a.params.tour && <Tour />}
      <Toasts />
      <Busy />
    </div>
  );
}
