// Anmeldung, private Online-Ligen und Auflösung von Cloud-Konflikten.
import React, { useEffect, useState } from 'react';
import { useApp, S, go, enterLeague, toast, bump, pendingConflict, clearConflict, cloudUpload, cloudDownload, loadSlot, leaveOnlineView } from '../store';
import { Card, Btn, Notice, Seg, Modal, Strength } from '../ui';
import { Icon, Crest } from '../icons';
import { api, getSession, login, setSession, serverUrl } from '../api';

interface LeagueRow { id: string; name: string; code: string; club: string; clubName: string; status: string; season: number; label: string; host: boolean; members: number }
interface Preview { id: string; name: string; host: string; clubs: { id: string; name: string; league: string; leagueName: string; rep: number; strength: number; taken: string | null; col: [string, string] }[]; countries: { id: string; name: string }[]; leagues: { id: string; name: string }[] }

export function OnlineScreen() {
  const a = useApp();
  const [session, setS] = useState(getSession());
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [leagues, setLeagues] = useState<LeagueRow[] | null>(null);
  const [err, setErr] = useState('');
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [lname, setLname] = useState('');
  const [hours, setHours] = useState(24);
  const [live, setLive] = useState(true);
  const [pickLeague, setPickLeague] = useState('');
  const [mgr, setMgr] = useState('');
  const refresh = async () => {
    if (!getSession()) return;
    try { setLeagues(await api('/api/leagues')); setErr(''); } catch (e) { setErr((e as Error).message); }
  };
  useEffect(() => { void refresh(); }, [session?.token]);
  const doLogin = async (register: boolean) => {
    try { const s = await login(name.trim(), pw, register); setS(s); toast(register ? 'Konto angelegt.' : 'Angemeldet.', 'ok'); }
    catch (e) { toast((e as Error).message, 'bad'); }
  };
  const loadPreview = async (c: string) => {
    try { const p = await api<Preview>(`/api/leagues/join/${encodeURIComponent(c.trim().toUpperCase())}`); setPreview(p); setPickLeague(p.leagues[0]?.id ?? ''); }
    catch (e) { toast((e as Error).message, 'bad'); }
  };
  const join = async (clubId: string) => {
    if (!preview) return;
    try {
      await api('/api/leagues/join', { body: { code: code.trim().toUpperCase(), club: clubId, managerName: mgr || session?.user.name } });
      toast('Willkommen in der Liga!', 'ok');
      const id = preview.id;
      setPreview(null);
      await enterLeague(id);
    } catch (e) { toast((e as Error).message, 'bad'); void loadPreview(code); }
  };
  const create = async () => {
    try {
      const r = await api<{ id: string; code: string }>('/api/leagues', { body: { name: lname || 'Freundesliga', deadlineHours: hours, allowLive: live } });
      setCode(r.code);
      toast(`Liga erstellt. Einladungscode ${r.code}`, 'ok');
      await loadPreview(r.code);
      void refresh();
    } catch (e) { toast((e as Error).message, 'bad'); }
  };
  if (!serverUrl()) {
    return (
      <div className="stack" style={{ maxWidth: 800 }}>
        <div className="row"><h1 className="grow" style={{ margin: 0 }}>Online</h1><Btn icon="back" onClick={() => go(a.game ? 'office' : 'start')}>Zurück</Btn></div>
        <Notice kind="warn">Für Cloud-Spielstände und Online-Ligen wird der Flutlicht-Server benötigt. Tragen Sie unter Einstellungen die Adresse Ihres Servers ein. Wie Sie den Server starten, steht in der Startanleitung.</Notice>
        <Btn icon="settings" onClick={() => go('settings')}>Zu den Einstellungen</Btn>
      </div>
    );
  }
  return (
    <div className="stack" style={{ maxWidth: 980 }}>
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Online mit Freunden</h1>
        {a.online && <Btn onClick={leaveOnlineView}>Liga verlassen (Ansicht)</Btn>}
        {!a.game && <Btn icon="back" onClick={() => go('start')}>Hauptmenü</Btn>}
      </div>
      {!session ? (
        <Card title="Anmelden oder registrieren" icon="lock">
          <div className="stack">
            <p className="muted small" style={{ margin: 0 }}>Ein Konto brauchen Sie für Cloud-Spielstände und Online-Ligen. Es wird nur ein Benutzername und ein Passwort gespeichert, das Passwort verschlüsselt. Server {serverUrl()}.</p>
            <div className="grid2">
              <label className="field"><span>Benutzername</span><input type="text" autoComplete="username" value={name} onChange={(e) => setName(e.target.value)} data-testid="login-name" /></label>
              <label className="field"><span>Passwort (mindestens 6 Zeichen)</span><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} data-testid="login-pw" /></label>
            </div>
            <div className="row"><Btn kind="primary" onClick={() => void doLogin(false)} testid="login">Anmelden</Btn><Btn onClick={() => void doLogin(true)} testid="register">Neues Konto anlegen</Btn></div>
          </div>
        </Card>
      ) : (
        <>
          <div className="row"><span className="grow">Angemeldet als <b>{session.user.name}</b></span><Btn small icon="logout" onClick={() => { setSession(null); setS(null); leaveOnlineView(); }}>Abmelden</Btn></div>
          {err && <Notice kind="bad">{err}</Notice>}
          <Card title="Meine Ligen" icon="online" flush>
            {!leagues?.length && <div className="empty">Sie sind noch in keiner Online-Liga.</div>}
            <div className="list">{leagues?.map((l) => (
              <div key={l.id} className="item">
                <Icon name="online" />
                <div className="grow"><b>{l.name}</b> {l.host && <span className="tag">Gastgeber</span>}<div className="muted small">{l.clubName} · Saison {l.season}/{String(l.season + 1).slice(2)} · {l.label} · {l.members} Manager · Code {l.code}</div></div>
                <Btn small kind="primary" onClick={() => void enterLeague(l.id)} testid="enter-league">Öffnen</Btn>
              </div>
            ))}</div>
          </Card>
          <div className="grid2">
            <Card title="Liga beitreten" icon="plus">
              <div className="stack">
                <label className="field"><span>Einladungscode</span><input type="text" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="z. B. K7Q2MX" data-testid="join-code" /></label>
                <label className="field"><span>Ihr Managername in dieser Liga</span><input type="text" value={mgr} onChange={(e) => setMgr(e.target.value)} placeholder={session.user.name} /></label>
                <Btn kind="primary" onClick={() => void loadPreview(code)} disabled={code.length < 4} testid="join-preview">Vereine ansehen</Btn>
              </div>
            </Card>
            <Card title="Neue Liga gründen" icon="cup">
              <div className="stack">
                <label className="field"><span>Name der Liga</span><input type="text" value={lname} onChange={(e) => setLname(e.target.value)} placeholder="Freundesliga" data-testid="league-name" /></label>
                <label className="field"><span>Frist pro Spieltag</span><Seg options={[[1, '1 Std.'], [12, '12 Std.'], [24, '24 Std.'], [48, '48 Std.']]} value={hours} onChange={(v) => setHours(v as number)} /></label>
                <label className="row"><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /> Live-Spieltage erlauben, wenn alle online sind</label>
                <Btn kind="primary" onClick={() => void create()} testid="create-league">Liga erstellen</Btn>
                <p className="muted small" style={{ margin: 0 }}>Die Liga nutzt den fiktiven Beispieldatensatz mit deutschen Ligen aktiv und den übrigen Ländern im Hintergrund. Der Spielstand liegt verbindlich auf dem Server.</p>
              </div>
            </Card>
          </div>
          <Card title="Regeln für Online-Ligen" icon="info">
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>Jeder Verein kann nur von einem Manager geführt werden. Die übrigen Vereine steuert die KI nach denselben Regeln.</li>
              <li>Ein Spieltag startet, sobald alle bereit sind oder die Frist abgelaufen ist. Für Abwesende gilt ihr gespeicherter Spielplan, eine ungültige Aufstellung wird automatisch ergänzt.</li>
              <li>Im normalen Modus gibt es keine Eingriffe während des Spiels, alle sehen danach den Ticker als Wiedergabe. So hat niemand durch seine Anwesenheitszeit einen Vorteil.</li>
              <li>Live-Spieltage startet der Gastgeber nur, wenn alle Manager online sind. Dann können alle gleichzeitig eingreifen.</li>
              <li>Wer die Liga verlässt, übergibt den Verein an die KI. Eine Rückkehr ist mit dem Code möglich, solange der Verein frei ist.</li>
              <li>Ergebnisse, Finanzen und Transfers berechnet allein der Server. Ein älterer Spielstand kann die Liga nicht zurücksetzen.</li>
            </ul>
          </Card>
        </>
      )}
      {preview && (
        <Modal title={`Verein wählen in „${preview.name}“`} onClose={() => setPreview(null)} wide>
          <div className="stack">
            <select value={pickLeague} onChange={(e) => setPickLeague(e.target.value)}>{preview.leagues.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
            <div className="list" data-testid="online-clubs">
              {preview.clubs.filter((c) => c.league === pickLeague).map((c) => (
                <div key={c.id} className="item" data-club={c.id}>
                  <Crest name={c.name} colors={c.col} size={28} />
                  <div className="grow"><b>{c.name}</b><div className="muted small">{c.taken ? `vergeben an ${c.taken}` : 'frei'}</div></div>
                  <Strength v={c.strength} />
                  <Btn small kind="primary" disabled={!!c.taken} onClick={() => void join(c.id)} testid="pick-club">{c.taken ? 'vergeben' : 'Übernehmen'}</Btn>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function ConflictDialog() {
  useApp();
  const c = pendingConflict;
  if (!c) return null;
  return (
    <Modal title="Unterschiedliche Spielstände" onClose={clearConflict}>
      <div className="stack">
        <p style={{ margin: 0 }}>Die Karriere „{c.local.career}“ wurde auf einem anderen Gerät weitergespielt. Bitte entscheiden Sie, welcher Stand gelten soll. Nichts wird ohne Ihre Entscheidung überschrieben.</p>
        <div className="grid2">
          <Card title="Dieses Gerät" icon="save"><div className="small">{c.local.clubName}, Saison {c.local.season}, {c.local.label}</div><div className="muted small">gespeichert {new Date(c.local.savedAt).toLocaleString('de-DE')}</div></Card>
          <Card title="Cloud" icon="cloud"><div className="small">{c.server.meta?.clubName}, Saison {c.server.meta?.season}, {c.server.meta?.label}</div><div className="muted small">von {c.server.device} am {new Date(c.server.updatedAt).toLocaleString('de-DE')}</div></Card>
        </div>
        <div className="stack">
          <Btn kind="primary" onClick={async () => { try { await cloudUpload(c.slot, true); toast('Stand dieses Geräts in die Cloud übernommen.', 'ok'); } catch (e) { toast((e as Error).message, 'bad'); } clearConflict(); }} testid="conflict-local">Diesen Stand behalten und in die Cloud laden</Btn>
          <Btn onClick={async () => { try { await cloudDownload(c.slot, false); toast('Cloud-Stand übernommen.', 'ok'); if (S.slot === c.slot) await loadSlot(c.slot); } catch (e) { toast((e as Error).message, 'bad'); } clearConflict(); }} testid="conflict-cloud">Cloud-Stand übernehmen</Btn>
          <Btn onClick={async () => { try { await cloudDownload(c.slot, true); toast('Cloud-Stand als zusätzliche Karriere gespeichert.', 'ok'); } catch (e) { toast((e as Error).message, 'bad'); } clearConflict(); }} testid="conflict-both">Beide behalten (Cloud-Stand als Kopie)</Btn>
        </div>
      </div>
      {void bump}
    </Modal>
  );
}
