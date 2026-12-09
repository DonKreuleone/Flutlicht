// Tagesbericht: das Wichtigste seit dem letzten Besuch.
import React from 'react';
import { useApp, S, bump, myClub, go, me } from '../store';
import * as storage from '../storage';
import { Modal, Btn, ClubLink } from '../ui';
import { Icon } from '../icons';
import { NextMatchCard } from './office';
import { table, eventFixtures, fmtMoney, squad, type Game, type LeagueComp } from '../../engine';

export interface VisitSnap { serial: number; season: number; ev: number; bal: number; pos: number; fans: number; newsId: number; at: number }

function visitKey(): string | null {
  if (S.online) return `visit:L:${S.online.league.id}:${myClub()}`;
  return S.slot ? `visit:S:${S.slot}` : null;
}
function posOf(g: Game, club: string): number {
  const c = g.clubs[club];
  if (!c) return 0;
  return table(g, c.league).findIndex((r) => r.club === club) + 1;
}
function snapOf(g: Game): VisitSnap | null {
  const club = myClub();
  const c = g.clubs[club];
  if (!c) return null;
  return { serial: g.serial, season: g.season, ev: g.ev, bal: c.fin.bal, pos: posOf(g, club), fans: c.fans, newsId: g.newsId ?? 0, at: Date.now() };
}

/** Merkt sich den aktuellen Stand als „zuletzt gesehen“. */
export function rememberVisit(): void {
  const k = visitKey();
  const g = S.game;
  if (!k || !g) return;
  const s = snapOf(g);
  if (s) storage.lsSet(k, s);
}

/** Nach dem Laden: Bericht zeigen, wenn seit dem letzten Besuch etwas passiert ist. */
export function checkVisit(): void {
  const k = visitKey();
  const g = S.game;
  if (!k || !g) return;
  const snap = storage.lsGet<VisitSnap | null>(k, null);
  if (!snap) { rememberVisit(); return; }
  const club = myClub();
  const fresh = g.news.some((n) => n.id > snap.newsId && (n.club === club || n.club === null));
  const moved = g.serial !== snap.serial || g.season !== snap.season;
  if ((moved || fresh) && Date.now() - snap.at > 5 * 60_000) { S.report = snap; bump(); }
  else rememberVisit();
}
export function openReport(): void {
  const k = visitKey();
  const snap = k ? storage.lsGet<VisitSnap | null>(k, null) : null;
  S.report = snap ?? (S.game ? snapOf(S.game) : null);
  bump();
}
function closeReport(): void {
  S.report = null;
  rememberVisit();
  bump();
}

function since(ms: number): string {
  const m = Math.round(ms / 60_000);
  if (m < 60) return `vor ${Math.max(1, m)} Minuten`;
  const h = Math.round(m / 60);
  if (h < 36) return `vor ${h} ${h === 1 ? 'Stunde' : 'Stunden'}`;
  const d = Math.round(h / 24);
  return `vor ${d} Tagen`;
}

function Delta({ v, money, invert }: { v: number; money?: boolean; invert?: boolean }) {
  if (!v) return <span className="muted">unverändert</span>;
  const good = invert ? v < 0 : v > 0;
  return <span className={good ? 'ok' : 'bad'}>{v > 0 ? '+' : '−'}{money ? fmtMoney(Math.abs(v)) : Math.abs(v).toLocaleString('de-DE')}</span>;
}

export function ReportModal() {
  const a = useApp();
  const g = a.game;
  const snap = a.report;
  if (!g || !snap) return null;
  const club = myClub();
  const c = g.clubs[club];
  if (!c) return null;
  const human = me();
  const newSeason = g.season !== snap.season;
  const results: { label: string; opp: string; home: boolean; my: number; their: number }[] = [];
  if (!newSeason) for (let i = Math.max(0, snap.ev); i < g.ev && i < g.cal.length; i++) {
    for (const f of eventFixtures(g, i)) {
      if (!f.played || (f.h !== club && f.a !== club)) continue;
      const home = f.h === club;
      results.push({ label: g.cal[i]?.label ?? '', opp: home ? f.a : f.h, home, my: home ? f.hg : f.ag, their: home ? f.ag : f.hg });
    }
  }
  const pos = posOf(g, club);
  const news = g.news.filter((n) => n.id > snap.newsId && (n.club === club || n.club === null)).slice(-8).reverse();
  const offers = g.offers.filter((o) => o.seller === club && o.status === 'offen').length;
  const injured = squad(g, club).filter((p) => p.inj);
  const last = c.history[c.history.length - 1];
  const l = g.comps[c.league] as LeagueComp | undefined;
  return (
    <Modal title={`Willkommen zurück${human?.name ? `, ${human.name}` : ''}`} onClose={closeReport} testid="day-report">
      <div className="muted small" style={{ marginTop: -6, marginBottom: 12 }}>Ihr letzter Besuch war {since(Date.now() - snap.at)}. Das ist seitdem passiert.</div>
      <div className="report-kpis">
        <div><span>Tabellenplatz</span><b>{pos || '-'}</b>{!newSeason && snap.pos > 0 && pos > 0 && <Delta v={snap.pos - pos} />}</div>
        <div><span>Kontostand</span><b>{fmtMoney(c.fin.bal)}</b><Delta v={c.fin.bal - snap.bal} money /></div>
        <div><span>Fans</span><b>{c.fans.toLocaleString('de-DE')}</b><Delta v={c.fans - snap.fans} /></div>
      </div>
      {newSeason && (
        <div className="report-block">
          <h4><Icon name="cup" size={16} /> Neue Saison {g.season}/{String(g.season + 1).slice(2)}</h4>
          <p className="small" style={{ margin: 0 }}>{last ? `Die letzte Saison endete auf Platz ${last.pos}. ` : ''}{l ? `Jetzt geht es in der ${l.name} weiter.` : ''}</p>
        </div>
      )}
      {results.length > 0 && (
        <div className="report-block">
          <h4><Icon name="ball" size={16} /> Ihre Spiele</h4>
          {results.map((r, i) => (
            <div key={i} className="row nowrap small" style={{ gap: 8 }}>
              <span className={`tag res-${r.my > r.their ? 'S' : r.my < r.their ? 'N' : 'U'}`} style={{ width: 22, textAlign: 'center' }}>{r.my > r.their ? 'S' : r.my < r.their ? 'N' : 'U'}</span>
              <span className="num">{r.my}:{r.their}</span>
              <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.home ? 'gegen' : 'bei'} <ClubLink g={g} id={r.opp} /></span>
              <span className="muted">{r.label}</span>
            </div>
          ))}
        </div>
      )}
      {(offers > 0 || injured.length > 0) && (
        <div className="report-block">
          <h4><Icon name="info" size={16} /> Zu erledigen</h4>
          {offers > 0 && <div className="row small"><span className="grow">{offers} offene {offers === 1 ? 'Angebot' : 'Angebote'} für Ihre Spieler</span><Btn small kind="ghost" onClick={() => { closeReport(); go('transfers', { tab: 'angebote' }); }}>Ansehen</Btn></div>}
          {injured.length > 0 && <div className="small">{injured.length} verletzt: {injured.slice(0, 4).map((p) => `${p.last} (${p.inj!.w} W.)`).join(', ')}{injured.length > 4 ? ' …' : ''}</div>}
        </div>
      )}
      {news.length > 0 && (
        <div className="report-block">
          <h4><Icon name="news" size={16} /> Neuigkeiten</h4>
          {news.map((n) => <div key={n.id} className="small report-news"><b>{n.title}</b> <span className="muted">{n.text.length > 140 ? n.text.slice(0, 140) + ' …' : n.text}</span></div>)}
        </div>
      )}
      {!results.length && !news.length && !newSeason && <p className="muted small">Seit Ihrem letzten Besuch ist nichts Wichtiges passiert.</p>}
      <NextMatchCard compact />
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
        <Btn kind="ghost" onClick={() => { closeReport(); go('news'); }}>Alle Nachrichten</Btn>
        <Btn kind="primary" onClick={closeReport} testid="report-close">Weiter</Btn>
      </div>
    </Modal>
  );
}
