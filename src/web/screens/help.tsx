// Hilfe, Tutorial und Einstellungen.
import React, { useState } from 'react';
import { useApp, S, go, setSettings, bump, toast, act, askConfirm } from '../store';
import { fmtMoney } from '../../engine';
import { Card, Btn, Notice, Seg } from '../ui';
import { Icon } from '../icons';
import { serverUrl, setServerUrl, defaultServer } from '../api';
import { requestPersistence, lsGet, lsSet } from '../storage';

const STEPS = [
  { t: 'Willkommen im Büro', x: 'Hier sehen Sie das nächste Spiel, offene Aufgaben, das Vertrauen des Vorstands und die wichtigsten Nachrichten. Alles Weitere erreichen Sie über das Menü, am Rechner links, am Smartphone unten.' },
  { t: 'Aufstellung', x: 'Unter Aufstellung tippen Sie eine Position und danach einen Spieler. Mit „Beste Elf“ stellt der Co-Trainer die stärkste verfügbare Mannschaft auf. Verletzte und gesperrte Spieler dürfen nicht spielen.' },
  { t: 'Vorbereitung nutzen', x: 'Vor dem Saisonstart wählen Sie einen Sponsor, übernehmen Talente aus der Jugend, verstärken den Kader und buchen ein Trainingslager. Das Transferfenster ist jetzt geöffnet.' },
  { t: 'Weiter spielen', x: 'Der große gelbe Knopf startet die Saison und danach jeden Spieltag. Ihr Spiel läuft als Live-Ticker, in dem Sie wechseln und die Taktik ändern können. Am Rechner geht das auch mit der Leertaste.' },
  { t: 'Speichern', x: 'Das Spiel speichert automatisch nach jedem Spieltag und nach wichtigen Entscheidungen. Unter Spielstände verwalten Sie mehrere Karrieren, exportieren Dateien und sichern auf Wunsch in der Cloud.' },
];

export function Tour() {
  const a = useApp();
  const [i, setI] = useState(0);
  const close = () => { setSettings({ tutorialDone: true }); S.params = { ...S.params, tour: false }; bump(); };
  const s = STEPS[i];
  return (
    <div className="tour" role="dialog" aria-modal="true" data-testid="tour">
      <div className="card stack">
        <div className="row"><Icon name="help" /><h2 className="grow" style={{ margin: 0 }}>{s.t}</h2><span className="muted small">{i + 1} von {STEPS.length}</span></div>
        <p style={{ margin: 0 }}>{s.x}</p>
        <div className="row">
          <Btn kind="ghost" onClick={close} testid="tour-skip">Überspringen</Btn>
          <span className="grow" />
          {i > 0 && <Btn onClick={() => setI(i - 1)}>Zurück</Btn>}
          {i < STEPS.length - 1 ? <Btn kind="primary" onClick={() => setI(i + 1)} testid="tour-next">Weiter</Btn> : <Btn kind="flood" onClick={close} testid="tour-done">Los geht's</Btn>}
        </div>
      </div>
      {void a}
    </div>
  );
}

export function HelpScreen() {
  const a = useApp();
  return (
    <div className="stack" style={{ maxWidth: 900 }}>
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Anleitung</h1>{!a.game && <Btn icon="back" onClick={() => go('start')}>Hauptmenü</Btn>}{a.game && <Btn onClick={() => { S.params = { tour: true }; bump(); }}>Kurztour starten</Btn>}</div>
      <Card title="Der Ablauf einer Saison" icon="calendar">
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li><b>Vorbereitung.</b> Sponsor wählen, Jugendspieler übernehmen, Transfers tätigen, Trainingslager buchen, Eintrittspreise festlegen.</li>
          <li><b>Saison.</b> Vor jedem Spieltag Aufstellung und Taktik prüfen. Der Spieltag läuft als Live-Ticker, Sie können wechseln und umstellen.</li>
          <li><b>Winterpause.</b> Das Transferfenster öffnet erneut, ein zweites Trainingslager ist möglich.</li>
          <li><b>Saisonende.</b> Rückblick, Auf- und Abstieg, Relegation, Pokalsieger, Bewertung durch den Vorstand.</li>
          <li><b>Saisonwechsel.</b> Verträge laufen aus, Spieler altern, neue Talente kommen.</li>
        </ol>
      </Card>
      <div className="grid2">
        <Card title="Spielstärke und Werte" icon="stats">
          <p className="small">Die Stärke eines Spielers (1 bis 99) ergibt sich aus acht Fähigkeiten, gewichtet nach Position. Auf fremden Positionen spielt er schwächer. Fitness, Form und Moral wirken im Spiel zusätzlich. Fremde Spieler sehen Sie nur als Schätzung, bis Ihr Scout sie beobachtet hat.</p>
          <p className="small">Der Marktwert ist ein wirtschaftlicher Richtwert. Er hängt von Stärke, Talent, Alter und Vertragslaufzeit ab, ist aber nicht die Spielstärke. Werte mit dem Hinweis „abgeleitet“ wurden mangels Daten berechnet.</p>
        </Card>
        <Card title="Transfers und Verträge" icon="transfer">
          <p className="small">Ein Angebot besteht aus Ablöse, Gehalt und Laufzeit. Der Verein prüft die Ablöse, der Spieler das Gehalt. Pro Spieler und Transferfenster sind drei Versuche möglich. Vereinslose Spieler können jederzeit verpflichtet werden. Verträge, die auslaufen, enden am Saisonende, der Spieler geht dann ablösefrei.</p>
        </Card>
        <Card title="Finanzen" icon="finance">
          <p className="small">Einnahmen kommen aus Zuschauern, Fernsehgeld, Sponsor, Fanartikeln, Gastronomie, Prämien und Transfers. Ausgaben sind Gehälter, Mitarbeiter, Stadionunterhalt, Jugend, Zinsen und Baumaßnahmen. Hohe Schulden führen im Lizenzverfahren zu Punktabzug und im Extremfall zur Insolvenz.</p>
        </Card>
        <Card title="Speichern und Weiterspielen" icon="save">
          <p className="small">Gespeichert wird automatisch nach jedem Spieltag und nach wichtigen Aktionen. Die Uhrzeit oben zeigt die letzte erfolgreiche Speicherung. Jede Karriere hat einen eigenen Speicherplatz mit Sicherungskopie. Exportierte Dateien lassen sich auf anderen Geräten importieren. Ein laufendes Spiel wird bei einem Abbruch beim nächsten Start neu angepfiffen, der Stand davor bleibt erhalten.</p>
        </Card>
        <Card title="Online mit Freunden" icon="online">
          <p className="small">Der Gastgeber erstellt eine Liga und teilt den Einladungscode. Jeder wählt einen freien Verein. Spieltage laufen, sobald alle bereit sind oder die Frist abläuft. Wer nicht bereit ist, spielt mit seinem gespeicherten Spielplan. Optional gibt es Live-Spieltage für gemeinsam anwesende Freunde.</p>
        </Card>
        <Card title="Tastaturkürzel am Rechner" icon="keyboard">
          <table className="tbl small"><tbody>
            <tr><td><span className="kbd">Leertaste</span> oder <span className="kbd">Enter</span></td><td>Weiter, Saison starten, bereit melden</td></tr>
            <tr><td><span className="kbd">1</span> bis <span className="kbd">0</span></td><td>Büro, Kader, Aufstellung, Training, Transfers, Finanzen, Stadion, Verein, Wettbewerbe, Nachrichten</td></tr>
            <tr><td><span className="kbd">S</span> oder <span className="kbd">Strg</span>+<span className="kbd">S</span></td><td>Speichern</td></tr>
            <tr><td><span className="kbd">?</span></td><td>Diese Hilfe</td></tr>
            <tr><td><span className="kbd">Esc</span></td><td>Fenster schließen</td></tr>
            <tr><td>Im Spiel <span className="kbd">Leertaste</span>, <span className="kbd">F</span>, <span className="kbd">-</span></td><td>Pause, schneller, langsamer</td></tr>
          </tbody></table>
        </Card>
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const a = useApp();
  const [srv, setSrv] = useState(serverUrl());
  const [cloudAuto, setCloudAuto] = useState(lsGet('cloudAuto', true));
  return (
    <div className="stack" style={{ maxWidth: 800 }}>
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Einstellungen</h1>{!a.game && <Btn icon="back" onClick={() => go('start')}>Hauptmenü</Btn>}</div>
      <Card title="Darstellung" icon="settings">
        <div className="stack">
          <label className="field"><span>Farbschema</span><Seg options={[['auto', 'Wie System'], ['light', 'Hell'], ['dark', 'Dunkel']]} value={a.settings.theme} onChange={(v) => setSettings({ theme: v as any })} /></label>
          <label className="row"><input type="checkbox" checked={a.settings.liveTicker} onChange={(e) => setSettings({ liveTicker: e.target.checked })} /> Eigenes Spiel als Live-Ticker zeigen</label>
          <label className="field"><span>Tickergeschwindigkeit</span><Seg options={[[0, 'Langsam'], [1, 'Normal'], [2, 'Schnell'], [3, 'Sehr schnell'], [4, 'Turbo']]} value={a.settings.speed} onChange={(v) => setSettings({ speed: v as number })} /></label>
        </div>
      </Card>
      <Card title="Speichern" icon="save">
        <div className="stack">
          <label className="row"><input type="checkbox" checked={a.settings.autosave} onChange={(e) => setSettings({ autosave: e.target.checked })} /> Automatisch speichern (empfohlen)</label>
          <label className="row"><input type="checkbox" checked={cloudAuto} onChange={(e) => { setCloudAuto(e.target.checked); lsSet('cloudAuto', e.target.checked); }} /> Bei Anmeldung automatisch in die Cloud sichern (höchstens alle drei Minuten)</label>
          <div><Btn small onClick={async () => { const ok = await requestPersistence(); toast(ok ? 'Der Browser hält die Spielstände dauerhaft vor.' : 'Der Browser hat die dauerhafte Speicherung nicht bestätigt. Exportieren Sie wichtige Spielstände regelmäßig.', ok ? 'ok' : 'bad'); }}>Dauerhafte Speicherung anfordern</Btn></div>
        </div>
      </Card>
      <Card title="Server für Cloud und Online" icon="cloud">
        <div className="stack">
          <label className="field"><span>Serveradresse</span><input type="text" value={srv} placeholder={defaultServer() || 'z. B. http://192.168.178.20:8080'} onChange={(e) => setSrv(e.target.value)} data-testid="server-url" /></label>
          <div className="row"><Btn small kind="primary" onClick={() => { setServerUrl(srv); toast('Serveradresse gespeichert.', 'ok'); }}>Übernehmen</Btn><span className="muted small">Leer lassen, wenn das Spiel direkt vom Flutlicht-Server geladen wurde.</span></div>
          <Notice>Der Einzelspieler funktioniert komplett ohne Server und ohne Internet. Für Cloud-Spielstände und Online-Ligen wird der Flutlicht-Server benötigt (siehe Startanleitung).</Notice>
        </div>
      </Card>
      {a.game && <CheatCard />}
      <Card title="Tutorial" icon="help"><Btn small onClick={() => setSettings({ tutorialDone: false })}>Tutorial beim nächsten Karrierestart wieder zeigen</Btn></Card>
      <p className="muted small">Flutlicht, Version {(globalThis as any).__APP_VERSION__ ?? 'dev'}. Eigene Grafiken und Texte. Originalgrafiken können bei geklärten Rechten über custom/icons.json eingebunden werden.</p>
    </div>
  );
}

/** Schummelmodus für eigene Einzelspieler-Karrieren. In Online-Ligen gesperrt. */
function CheatCard() {
  const a = useApp();
  const g = a.game!;
  if (a.online) {
    return <Card title="Schummelmodus" icon="lock"><p className="muted small" style={{ margin: 0 }}>In Online-Ligen ist der Schummelmodus gesperrt, damit es zwischen allen Managern fair bleibt.</p></Card>;
  }
  const add = async (amount: number) => {
    if (!g.cheats?.count) {
      const ok = await askConfirm('Wenn Sie Geld hinzufügen, wird diese Karriere dauerhaft als „mit Schummelmodus“ markiert. Fortfahren?', 'Geld hinzufügen');
      if (!ok) return;
    }
    await act({ t: 'cheatMoney', amount });
  };
  return (
    <Card title="Schummelmodus" icon="finance">
      <div className="stack">
        <p className="muted small" style={{ margin: 0 }}>Nur für Ihre eigenen Einzelspieler-Karrieren. Das Geld wird sofort auf dem Vereinskonto gutgeschrieben und in der Abrechnung als Schummelmodus ausgewiesen.</p>
        <div className="row">
          {[1_000_000, 10_000_000, 50_000_000].map((v) => <Btn key={v} small kind="primary" icon="plus" onClick={() => void add(v)} testid={`cheat-${v}`}>{fmtMoney(v)}</Btn>)}
        </div>
        {g.cheats?.count ? <span className="tag" style={{ alignSelf: 'flex-start' }}>Mit Schummelmodus, bisher {fmtMoney(g.cheats.total)} hinzugefügt</span> : null}
      </div>
    </Card>
  );
}
