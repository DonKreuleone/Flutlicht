# Architektur und Spielmodell

## Technikwahl in Kürze

| Teil | Wahl | Begründung |
|---|---|---|
| Sprache | TypeScript | Ein Code für Browser und Server, Fehler fallen früh auf |
| Oberfläche | React als installierbare Web-App (PWA) | Läuft auf iPhone, Android, Windows und Mac ohne App-Store, später mit Capacitor als App verpackbar |
| Bündeln | esbuild | Schnell, keine Konfiguration |
| Lokale Spielstände | IndexedDB | Große Datenmengen (rund 2 bis 3 MB pro Karriere), dauerhaft, offline |
| Server | Node.js ohne Zusatzpakete | Einfach zu starten, keine Fremdsoftware |
| Datenbank | SQLite, in Node.js eingebaut | Eine Datei, keine Installation |
| Live-Verbindung | Server-Sent Events | In jedem Browser eingebaut, automatische Wiederverbindung |

## Aufbau

```
src/engine   Spielregeln und Simulation (ohne Bildschirm, läuft im Browser und auf dem Server)
src/web      Oberfläche, lokale Speicherung, Verbindung zum Server
src/server   Konten, Cloud-Spielstände, Online-Ligen, Datenanschluss
tests        Engine-, Spielstand- und Servertests, Browsertests (tests/e2e)
scripts      Bauen, Icons, Langzeitsimulation
docs         Dokumentation, Bildschirmfotos
```

Die Oberfläche verändert den Spielzustand ausschließlich über Befehle (`execute` in `src/engine/commands.ts`). Im Einzelspieler werden sie direkt im Browser ausgeführt, in Online-Ligen schickt die Oberfläche denselben Befehl an den Server. Der Server führt ihn mit derselben Engine aus und prüft dabei, dass der Absender den betroffenen Verein führt. So gelten überall dieselben Regeln.

## Spielzustand und Zufall

Der gesamte Zustand einer Karriere ist ein einziges JSON-Objekt (`Game` in `src/engine/types.ts`) mit Vereinen, Spielern, Verträgen, Finanzen, Spielplan, Ergebnissen, Tabellen (aus den Ergebnissen berechnet), Einstellungen und Simulationszustand.

Zufall entsteht nie über `Math.random`. Jeder Vorgang bekommt einen eigenen Zufallsgenerator, dessen Startwert aus dem Karriere-Seed, einem Schrittzähler und dem Vorgang abgeleitet wird (`rngFor`). Ein Spiel bekommt seinen Startwert aus Seed, Saison und Spiel-ID. Daher gilt: gleicher Spielstand plus gleiche Eingriffe ergeben dasselbe Ergebnis. Der Test „Ganzer Spieltag ist reproduzierbar“ prüft das.

## Saisonablauf

Eine Saison besteht aus der Vorbereitung, einem Kalender aus Ligaspieltagen, Pokalrunden, Kontinentalpokal und Relegation (etwa 50 Termine) und dem Saisonende mit Rückblick. Pro Termin passiert in dieser Reihenfolge

1. Pokalauslosung falls nötig, Aufstellungen der KI, Zuschauerberechnung,
2. Spiele (aktive Länder minutengenau mit Ticker, Hintergrundländer schnell über Torerwartungswerte),
3. Ergebnisse, Noten, Statistiken, Karten, Sperren, Verletzungen, Fitness, Form, Moral,
4. Einnahmen aus Zuschauern, Fernsehgeld, Prämien, Sponsor,
5. Wochenabrechnung (Gehälter, Mitarbeiter, Unterhalt, Jugend, Zinsen, Fanartikel), Bauarbeiten, Training,
6. KI-Transfers im Transferfenster, Angebote an menschliche Manager, Vertragsverlängerungen der KI, Marktwertanpassung,
7. Vorstandsbewertung.

Beim Saisonwechsel folgen Auf- und Abstieg (mit Relegation), Qualifikation für den Kontinentalpokal, Lizenzverfahren, Vertragsende, Leihrückkehr, Karriereenden, Jugend, neue Sponsoren, neue Ziele und der neue Spielplan.

## Spielermodell

Jeder Spieler hat acht Fähigkeiten von 1 bis 99: Torwartspiel, Zweikampf, Passspiel, Technik, Tempo, Abschluss, Kopfball und Ausdauer. Die **Stärke auf einer Position** ist ein gewichteter Mittelwert dieser Fähigkeiten (Gewichte in `src/engine/model.ts`). Auf fremden Positionen gibt es einen Abschlag (zum Beispiel 92 % für einen Linksverteidiger rechts, 45 % für einen Feldspieler im Tor).

Der **Marktwert** ist ein wirtschaftlicher Richtwert. Er wird aus Stärke, Talent, Alter und Restlaufzeit berechnet und nie direkt als Spielstärke verwendet. Werte aus einer Datenquelle werden übernommen und gleichen sich danach langsam dem Modell an.

Fehlen in einem Datensatz die Fähigkeiten, leitet Flutlicht sie ab. Aus dem Marktwert und dem Alter wird eine Stärke zurückgerechnet (Umkehrung des Marktwertmodells), dann werden die Fähigkeiten passend zur Position erzeugt. Fehlt auch der Marktwert, dient die Liga und beim Datenanschluss football-data.org die Tabellenposition des Vereins als Grundlage. Solche Werte tragen in der Oberfläche den Hinweis „abgeleitet“.

## Spielsimulation

Pro Minute werden aus den Spielern auf dem Platz Abwehr-, Mittelfeld- und Angriffsstärke berechnet. In die Spielerstärke gehen Positionseignung, aktuelle Kondition, Form und Moral ein, dazu Heimvorteil (5 %), Ausrichtung, Pressing, Härte und Rollen. Das Mittelfeldverhältnis bestimmt den Ballbesitz, das Verhältnis Angriff zu Abwehr die Chancenrate. Chancen werden nach Art (Spielzug, Kopfball, Freistoß, Konter, Elfmeter) und Schütze ausgewürfelt, die Torwahrscheinlichkeit hängt von Chancenqualität, Schützen und Torwart ab. Fouls, Karten und Verletzungen hängen von der Härte ab, die Kondition sinkt je nach Ausdauer und Pressing. Spielweisen verändern Chancenart und Chancenrate (zum Beispiel profitieren Konter von schnellen Spielern gegen offensive Gegner).

Geprüfte Kennwerte über 3.000 Spiele und zehn Saisons liegen bei etwa 2,6 Toren pro Spiel, 48 % Heimsiegen und 24 % Unentschieden (siehe TESTBERICHT.md).

## Speichern

Ein Spielstand ist eine Textdatei mit Kopf (Format, Version, Zusammenfassung, Prüfsumme) und dem Spielzustand. Beim Laden wird geprüft, ob die Datei lesbar ist, zum Spiel gehört, aus keiner neueren Version stammt, die Prüfsumme stimmt und der Inhalt in sich stimmig ist. Ältere Formate werden über Migrationsfunktionen umgestellt (`MIGRATIONS` in `src/engine/save.ts`).

Lokal speichert eine einzige Datenbanktransaktion den neuen Stand und verschiebt den vorherigen in die Sicherung. Ist der Hauptstand beim Laden beschädigt, wird automatisch die Sicherung geladen und darauf hingewiesen. Vor jedem Schreiben wird der neue Stand testweise wieder eingelesen.

Die Cloud speichert pro Benutzer und Karriere eine Version mit Zähler. Ein Gerät darf nur hochladen, wenn es die aktuelle Version kennt. Sonst erscheint eine Auswahl (diesen Stand behalten, Cloud-Stand übernehmen, beide behalten). Es wird nie still überschrieben.

## Online-Ligen

Der Ligazustand liegt nur auf dem Server. Clients holen ihn ab und senden Befehle. Jede Änderung erhöht eine Versionsnummer, die in der Datenbank mit einer Bedingung geschrieben wird. Der Server verarbeitet Anfragen nacheinander, dadurch können zwei Spieltage oder zwei gegensätzliche Transfers nicht gleichzeitig entstehen. Ein Spieler gehört nach einem Transfer genau einem Verein, ein zweites Gebot wird zum Angebot an den neuen Besitzer oder abgelehnt.

**Asynchroner Modus (Standard).** Jeder Manager trifft Entscheidungen und meldet sich bereit. Sobald alle bereit sind oder die Frist abläuft, berechnet der Server den nächsten Termin. Für Abwesende gilt ihr Spielplan, eine ungültige Aufstellung wird ergänzt. Während der Berechnung greift niemand ein. Alle sehen danach den Ticker als Wiedergabe. Damit bringt eine bestimmte Anwesenheitszeit keinen Vorteil.

**Synchroner Live-Spieltag (optional).** Der Gastgeber startet ihn, wenn alle Manager verbunden sind. Der Server spielt Minute für Minute und schickt den Ticker an alle. Eingriffe werden gesammelt und zu Beginn der nächsten Minute angewendet. Wer die Verbindung verliert, spielt mit seinem Spielplan weiter. Startet der Server während eines Live-Spieltags neu, gilt der Stand vor dem Spieltag und der Termin wird erneut gespielt.

**Verlassen und Rückkehr.** Wer eine Liga verlässt, übergibt den Verein an die KI. Mit dem Code kann man zurückkehren und einen freien Verein übernehmen, auch den alten, wenn er noch frei ist. Entlassene Manager bekommen Jobangebote, bei Fristablauf übernimmt der Server automatisch das erste Angebot.

## Sicherheit

Passwörter werden mit scrypt und Salz gespeichert, Sitzungsschlüssel nur als Hash. Der Client enthält keine geheimen Zugangsdaten. Der Schlüssel für football-data.org liegt nur in der Datei `.env` auf dem Server. Es gibt eine einfache Begrenzung für Anmeldeversuche. Für den Betrieb im Internet sollte der Server hinter HTTPS laufen (siehe README).
