# Flutlicht Fußballmanager

Ein eigenständiger Fußballmanager für Smartphone und Rechner, inspiriert von den klassischen deutschen Managerspielen der Neunziger. Sie führen einen Verein über viele Spielzeiten, stellen auf, handeln mit Spielern, bauen das Stadion aus und behalten die Finanzen im Blick. Allein offline oder mit Freunden in einer privaten Online-Liga.

Der mitgelieferte Datensatz ist vollständig erfunden. Echte Kader lassen sich über die offizielle Schnittstelle football-data.org oder eigene Dateien einlesen (siehe [docs/IMPORTFORMAT.md](docs/IMPORTFORMAT.md)).

## Sofort ausprobieren

Im Chat liegt ein Link zur Einzelspieler-Version. Er funktioniert ohne Installation im Browser am Rechner und auf dem Smartphone. Spielstände bleiben dort im Browser des jeweiligen Geräts. Cloud und Online-Ligen brauchen den Server von Ihrem Rechner (siehe unten). Der Dateiexport ist in dieser Vorschau gesperrt, in der eigenen Installation funktioniert er.

## Auf dem eigenen Rechner starten (Windows oder Mac)

Einmalig vorbereiten

1. **Node.js installieren.** Auf [nodejs.org](https://nodejs.org) die Version „LTS“ herunterladen (mindestens Version 22.13, empfohlen 24) und wie jedes Programm installieren.
2. **Projekt entpacken.** Die ZIP-Datei zum Beispiel nach „Dokumente/flutlicht“ entpacken.
3. **Eingabefenster im Projektordner öffnen.**
   - Windows: den Ordner im Explorer öffnen, oben in die Adresszeile `cmd` tippen und Enter drücken.
   - Mac: das Programm „Terminal“ öffnen, `cd ` tippen (mit Leerzeichen), den Ordner aus dem Finder ins Fenster ziehen und Enter drücken.
4. **Hilfsprogramme laden.** `npm install` eingeben und Enter drücken. Das dauert beim ersten Mal ein bis zwei Minuten und braucht Internet.

Spielen

5. `npm start` eingeben. Das Spiel wird gebaut und der Server startet. Es erscheint die Meldung „Flutlicht-Server läuft auf http://localhost:8080“.
6. Im Browser **http://localhost:8080** öffnen.
7. Beenden mit **Strg+C** im Eingabefenster. Ihre Spielstände bleiben erhalten.

Beim nächsten Mal genügen Schritt 3, 5 und 6.

**Abkürzung ohne `npm install`.** Die Lieferung enthält das fertig gebaute Spiel im Ordner `dist`. Wenn Sie nichts am Code ändern wollen, reicht nach Schritt 1 bis 3 der Befehl `node dist/server.mjs`. Dafür braucht es nur Node.js und kein Internet.

## Auf dem Smartphone spielen

**Im gleichen WLAN wie der Rechner.** Starten Sie den Server wie oben. Suchen Sie die Adresse des Rechners heraus (Windows: im Eingabefenster `ipconfig` eingeben und die „IPv4-Adresse“ ablesen, zum Beispiel 192.168.178.20. Mac: Systemeinstellungen, WLAN, Details, IP-Adresse). Öffnen Sie auf dem Smartphone **http://192.168.178.20:8080** (Ihre Adresse einsetzen). Fragt die Firewall des Rechners nach, erlauben Sie den Zugriff im privaten Netzwerk.

So können Sie spielen und speichern. Für die echte Installation als App mit Offline-Betrieb verlangen iPhone und Android eine verschlüsselte Verbindung (HTTPS). Die bekommen Sie mit einem der Wege im nächsten Abschnitt. Über „Zum Home-Bildschirm“ können Sie das Spiel trotzdem jederzeit als Symbol ablegen.

## Online mit Freunden

Für Freunde außerhalb Ihres WLANs muss der Server aus dem Internet erreichbar sein. Drei Möglichkeiten

| Weg | Kosten | Aufwand | Externes Konto |
|---|---|---|---|
| Schneller Tunnel mit Cloudflare: Programm `cloudflared` installieren und `cloudflared tunnel --url http://localhost:8080` ausführen. Es erscheint eine HTTPS-Adresse, die Sie weitergeben | kostenlos | gering | für die schnelle Variante nicht nötig, die Adresse ändert sich aber bei jedem Start und der Rechner muss laufen |
| Dauerhafter Tunnel mit eigener Adresse | kostenlos bis wenige Euro für eine eigene Domain | mittel | Cloudflare-Konto |
| Hosting-Anbieter für Node.js mit dauerhaftem Speicher (zum Beispiel ein kleiner virtueller Server) | etwa 4 bis 10 Euro pro Monat | mittel | Konto beim Anbieter |

Wichtig für jedes Hosting: Der Ordner `daten` (Datenbank) muss dauerhaft erhalten bleiben. Starten Sie den Server dort mit `npm start` oder `npm run server`. Eine Veröffentlichung im Internet wurde im Rahmen dieser Entwicklung nicht vorgenommen, weil dafür ein Konto bei einem Anbieter nötig ist.

Ablauf im Spiel: Unter „Online“ ein Konto anlegen, Liga gründen, Einladungscode weitergeben. Freunde öffnen dieselbe Serveradresse, legen ein Konto an, geben den Code ein und wählen einen freien Verein.

## Cloud-Spielstände

Wer unter „Online“ angemeldet ist, kann Karrieren in die Cloud laden und auf einem anderen Gerät weiterspielen. Das Spiel sichert automatisch, höchstens alle drei Minuten und beim Verlassen der App. Wurde auf zwei Geräten unabhängig weitergespielt, fragt das Spiel, welcher Stand gelten soll. Ohne Konto bleibt alles lokal auf dem Gerät.

## Echte Kader von football-data.org

1. Auf [football-data.org](https://www.football-data.org) kostenlos registrieren und den persönlichen Schlüssel kopieren.
2. Im Projektordner die Datei `.env.example` kopieren, die Kopie `.env` nennen und hinter `FOOTBALL_DATA_TOKEN=` den Schlüssel eintragen. Die Datei `.env` nie weitergeben.
3. `npm run build` und danach `npm run daten` ausführen. Der Abruf dauert wegen des Anfragelimits einige Minuten.
4. Server starten, in der App unter „Datenquellen“ anmelden und den Datensatz übernehmen. Danach steht er bei „Neue Karriere“ zur Auswahl.

Beim Abruf werden zusätzlich die Stadionkapazitäten aus Wikidata geholt. Wikidata ist eine freie Datenbank, deren Daten unter CC0 stehen und frei verwendet werden dürfen. Nicht gefundene Stadien bekommen weiter einen Schätzwert, im Protokoll steht, wie viele gefunden wurden. Was abgeleitet wird, steht in [docs/IMPORTFORMAT.md](docs/IMPORTFORMAT.md). Ein neuer Datenabruf wirkt nur auf neue Karrieren, laufende Karrieren behalten ihren Datenstand.

## Spielstände

- Automatisches Speichern nach jedem Spieltag und nach wichtigen Entscheidungen, manuell über „Speichern“ oder die Taste S.
- Jede Karriere hat einen eigenen Speicherplatz mit Sicherungskopie des vorherigen Stands.
- Export als Datei und Import auf jedem Gerät, mit Prüfung auf Beschädigung und Manipulation.
- Spielstände späterer Versionen werden beim Laden automatisch umgestellt.

## Schummelmodus

Für eigene Einzelspieler-Karrieren gibt es unter Einstellungen den Bereich Schummelmodus mit Knöpfen, die 1, 10 oder 50 Millionen Euro gutschreiben. Die Karriere wird danach dauerhaft als „mit Schummelmodus“ markiert. In Online-Ligen ist das gesperrt.

## Im Spiel eingreifen

In der Aufstellung und während des Live-Tickers lassen sich Spieler auf dem Feld an eine andere Stelle ziehen. Die Position passt sich dabei automatisch an, ein weiter vorn abgelegter DM wird zum ZM oder OM, ein nach außen gezogener ZM zum LM oder RM. Auf einem anderen Spieler abgelegt tauschen beide die Plätze. Nach einer Roten Karte ziehen Sie einen Spieler auf den leeren Platz, etwa einen Stürmer in die Abwehr, und wechseln ihn danach bei Bedarf gegen einen Verteidiger von der Bank aus. In der Aufstellung steht die Mannschaft links und das Spielfeld rechts, das beim Scrollen der Liste stehen bleibt. Die Liste ist wie im Original nach Startelf, Ersatzbank, weiteren Spielern, zweiter Mannschaft und Ausfällen gegliedert. Ziehen Sie einen Spieler aus der Liste auf einen Platz im Feld oder auf die Bankleiste unter dem Feld. Ein Spieler vom Feld auf einen Ersatzspieler gezogen tauscht mit ihm, auf „Weitere Spieler“ gezogen verlässt er die Aufstellung. Es genügt, den Spieler irgendwo auf dem Rasen loszulassen, er landet auf dem nächsten Platz. Auf dem Smartphone halten Sie den Spieler in der Liste kurz gedrückt und ziehen dann, über den Griff links geht es sofort. Ist das Spielfeld beim Ziehen nicht zu sehen, erscheint ein kleines Spielfeld als Ablage. Unter jedem Spieler auf dem Feld stehen Stärke und Kondition. Mentoren können Spieler ab 22 Jahren sein.

Öffnen Sie Flutlicht direkt in Claude, im Browser oder in der Claude-App auf dem Handy, sichert das Spiel Ihre Karrieren privat in Ihrem Claude-Konto. Auf einem anderen Gerät öffnen Sie dieselbe Seite und tippen auf „Aus der Cloud fortsetzen“. Diese Cloud ist getrennt von der Cloud auf Ihrem eigenen Flutlicht-Server. Einen Stand vom Rechner übernehmen Sie, indem Sie ihn dort exportieren und in der Claude-Version unter Spielstände importieren. Eigene Leihspieler lassen sich auf der Spielerkarte jederzeit fest verpflichten, an andere Vereine verliehene Spieler kaufen Sie beim Eigentümer. Nebenpositionen der Spieler stehen in Kader, Aufstellung, Wechselauswahl, auf der Ersatzbank und beim angetippten Spieler im Live-Spiel. Während des Live-Tickers zeigt das Spielfeld Ihre Formation mit der aktuellen Kraft jedes Spielers. Tippen Sie einen Spieler an und danach einen zweiten, tauschen beide die Positionen. Tippen Sie danach einen Ersatzspieler an, wird gewechselt. Oberhalb des Tickers läuft eine kleine Spielszene mit Ball, Toren, Karten und Wechseln. Bei Toren und Großchancen erscheint eine große Torszene mit Schütze, Torwart und Publikum. Ein Tipp überspringt sie, unter dem Spielstand lässt sich einstellen, ob sie bei allen Großchancen, nur bei Toren oder gar nicht kommt.

## Wirtschaft, Sponsoren und Ausbau

Unter Finanzen, Sponsor wählen Sie den Hauptsponsor. Große Vereine bekommen zusätzlich Angebote von Weltkonzernen, die deutlich mehr zahlen, bei einem Abstieg aber aussteigen. Darunter vergeben Sie die Bandenwerbung, je größer das Stadion, desto mehr Werbeflächen. Jedem Sponsor können Sie einen eigenen Namen geben. Solange Werbeflächen frei sind, melden sich jede Woche neue Interessenten. Die Namensrechte am Stadion lassen sich wie in den amerikanischen Profiligen über mehrere Jahre an einen Partner verkaufen, das Stadion trägt dann dessen Namen. Unter Eintrittspreise sehen Sie für jede Platzart, wie viele Zuschauer und welche Einnahmen der eingestellte Preis bringt, dazu die Summe bei ausverkauftem Haus und die Einnahmen der vergangenen Heimspiele. Im Stadion wählen Sie bei Tribünen, Dach und Logen die Größe des Bauabschnitts, bis zu 20.000 Plätze auf einmal und höchstens 150.000 insgesamt. Mit Trinkgeld für die Bauarbeiter halbiert sich die Restbauzeit, zweimal je Baustelle. Unter Verein, Jugend stellen Sie die Jugendförderung ein. Mit bestem Jugendzentrum, Jugendtrainer und maximaler Förderung kommt gelegentlich ein Ausnahmetalent.

## Stadion und andere Vereine

Im Büro sehen Sie aus dem Fenster auf Ihr Gelände. Im Bereich Stadion zeigt die große Ansicht Tribünen, Dach, Logen, Rasen, Flutlicht, Anzeigetafel, Fanshop, Gastronomie, Parkplätze, Straße sowie Jugend- und Trainingszentrum in ihrer aktuellen Ausbaustufe. Ein Tipp auf ein Bauwerk fährt nah heran und öffnet eine Detailkarte mit Stufe, Kennzahlen, Unterhalt und Wirkung, gestrichelte Flächen sind freie Bauplätze. Mit zwei Fingern oder dem Mausrad zoomen Sie, Ziehen verschiebt den Ausschnitt, die Großansicht nutzt den ganzen Bildschirm. Ein Klick auf einen Vereinsnamen in Tabelle, Spielplan oder Konferenz öffnet den Kader dieses Vereins, ein Klick auf einen Spieler seine Spielerkarte.

## Tastaturkürzel am Rechner

Leertaste oder Enter weiter, 1 bis 0 die Bereiche, S speichern, ? Hilfe, Esc schließen. Im Spiel Leertaste Pause, F schneller, Minus langsamer.

## Dokumentation

| Datei | Inhalt |
|---|---|
| [docs/FUNKTIONSKATALOG.md](docs/FUNKTIONSKATALOG.md) | Funktionen des Originals mit Quellen, unklare Punkte, Ergänzungen, Umsetzungsstand |
| [docs/STATUS.md](docs/STATUS.md) | Was fertig, teilweise fertig und offen ist, Etappen, nächster Schritt |
| [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md) | Technik, Spielmodell, Simulation, Speichern, Online-Regeln |
| [docs/IMPORTFORMAT.md](docs/IMPORTFORMAT.md) | Datenquellen, JSON, CSV, Einfügen, football-data.org |
| [docs/TESTBERICHT.md](docs/TESTBERICHT.md) | Ausgeführte Tests und Ergebnisse, nicht geprüfte Punkte |
| [docs/GRAFIKEN.md](docs/GRAFIKEN.md) | Eigene oder lizenzierte Grafiken einbinden |
| [docs/APP-VERPACKUNG.md](docs/APP-VERPACKUNG.md) | Spätere Verpackung als iOS- und Android-App |
| docs/screenshots | Bildschirmfotos von Rechner und Smartphone |

## Projektaufbau für Entwickler

```
src/engine   Spielregeln und Simulation, läuft im Browser und auf dem Server
src/web      Oberfläche (React), Speicherung, Serververbindung
src/server   Server (Node.js, eingebautes SQLite, Server-Sent Events)
tests        npm test (Engine, Spielstände, Server), npm run test:e2e (Browser)
scripts      build.mjs, icons.mjs, simulate.ts
```

`npm run build` erzeugt `dist/web` (installierbare Web-App), `dist/server.mjs` und `dist/flutlicht-einzeldatei.html` (komplettes Spiel in einer Datei für den Einzelspieler).

## Rechtliches

Flutlicht ist ein eigenständiges Spiel mit eigenem Namen, eigenen Texten und eigenen Grafiken. Es steht in keiner Verbindung zu den Rechteinhabern von „Bundesliga Manager Hattrick“, zu Vereinen, Verbänden oder Datenanbietern. Der Name „Flutlicht“ ist ein Arbeitstitel und wurde nicht markenrechtlich geprüft.

## Transferfenster und Pausen

Die Saison beginnt mit vier Wochen Sommervorbereitung, zur Halbzeit folgt eine dreiwöchige Winterpause. In diesen Pausen und in den ersten Wochen danach ist das Transferfenster offen. Nur dann können Sie Spieler anderer Vereine abwerben und eigene Spieler neu auf die Transferliste setzen. Vereinslose Spieler und Spieler, die auf einer Transferliste stehen, können Sie jederzeit verpflichten. Für Ihre eigenen gelisteten Spieler kommen jede Woche Angebote, bis zu zwei gleichzeitig. Bleibt ein Spieler drei Wochen ohne Angebot, meldet sich der passendste Verein, notfalls mit einem Gebot unter Ihrer Forderung. Findet sich niemand, bekommen Sie einen Hinweis mit dem Marktwert. Angebote für gelistete Spieler können Sie auch außerhalb des Fensters annehmen, Leihanfragen kommen nur im Fenster. Ihr Kader darf bis zu 45 Spieler groß sein, davon bis zu 22 in der zweiten Mannschaft. Rote Zahlen an den Bereichen links zeigen ungelesene Neuigkeiten, in der Aufstellung auch Fehler.

## Bank, Trainingslager und Siegprämie

Unter Finanzen, Bank parken Sie Geld auf dem Tagesgeldkonto (1,5 Prozent, jederzeit verfügbar) oder legen es als Festgeld für eine bis drei Saisons an (2,5 bis 4 Prozent). Festgeld wird zum Saisonende samt Zinsen ausgezahlt. Ins Trainingslager fährt die Mannschaft höchstens dreimal pro Saison. Vor einem wichtigen Spiel loben Sie im Büro oder unter Taktik eine Siegprämie aus. Sie spornt die Mannschaft in genau diesem Spiel an und kostet nur bei einem Sieg. Alle Spieler sind mindestens 15 Jahre alt.

## Zeitung, Fans und Erfolge

Nach jedem Termin erscheint der Flutlicht-Kurier (Nachrichten, Zeitung) mit Spielbericht, Tabelle, Sensation, Torjäger und Transfer der Woche. Vor vielen Spielen gibt es eine Pressekonferenz im Büro, Ihre Antwort wirkt auf Moral, Fans, Vorstand oder Einsatz. Jeder Verein hat einen Rivalen, Derbys bringen mehr Zuschauer und Emotionen. Die Fanstimmung im Büro beeinflusst Zuschauer, Fanartikel und Heimvorteil. Unter Verein, Rekorde und Erfolge stehen Vereinsrekorde, die Hall of Fame und 16 Erfolge. Beim Öffnen fasst ein Tagesbericht zusammen, was seit dem letzten Besuch passiert ist. In der Transfersuche merken Sie Spieler mit dem Stern vor.

## Börse, Immobilien und Toto

Unter Finanzen handeln Sie mit Aktien von acht erfundenen Firmen, kaufen Immobilien zur Vermietung und tippen im Toto den nächsten Spieltag Ihrer Liga. Gewinne und Verluste stehen in der Abrechnung unter „Geldanlagen und Toto“.

## Training, zweite Mannschaft, Europapokale und Herausforderungen

Unter Training vergeben Sie Einzelpläne mit eigenem Schwerpunkt, schulen Spieler auf neue Positionen um und stellen Talenten einen erfahrenen Mentor zur Seite. Im Kader schicken Sie Spieler in die zweite Mannschaft, die in einer Reserverunde Ihrer Liga Spielpraxis sammelt. Die besten Vereine spielen im Kontinentalpokal, die nächsten im Kontinentalschild, jeweils mit Gruppenphase, Hin- und Rückspielen und Finale. Beim Start einer Karriere können Sie eine Herausforderung wählen, etwa Abstiegskampf mit Punktabzug oder einen Pleiteverein.
