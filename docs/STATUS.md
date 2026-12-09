# Umsetzungsstand

Stand 15.10.2026, Version 0.1.0. Alle als fertig markierten Punkte wurden ausgeführt und geprüft (siehe TESTBERICHT.md).

## Etappen

| Etappe | Inhalt | Stand |
|---|---|---|
| 1 | Erste spielbare Version (Einzelspieler, komplette Saison, Speichern, Smartphone und Rechner) | fertig |
| 2 | Cloud-Spielstände und private Online-Ligen | fertig in Grundform, siehe Einschränkungen |
| 3 | Europäische Spielwelt ausbauen, echte Daten, mehr Spieltiefe | begonnen |
| 4 | Wirtschaftliche Zusatzsysteme aus dem Original (Immobilien, Börse, Toto und mehr) | Börse, Immobilien und Toto fertig |
| 5 | Nationalmannschaften, App-Verpackung, Komfortfunktionen | vorbereitet |

## Anforderungen der ersten Version

| Anforderung | Stand |
|---|---|
| Vollständige Liga mit KI-Vereinen und ausreichenden Kadern | fertig (drei deutsche Ligen mit 56 Vereinen, vier weitere Länder im Hintergrund, rund 25 Spieler je Verein) |
| Vereinswahl, Aufstellung und einfache Taktik | fertig (mehr als einfach: acht Formationen, Rollen, Spielweisen) |
| Transfers und Verträge | fertig |
| Nachvollziehbare Vereinsfinanzen | fertig |
| Spielsimulation, Spielplan und Tabelle | fertig |
| Vollständig durchspielbare Saison mit Saisonwechsel | fertig (zehn Saisons automatisch, eine komplett über die Oberfläche geprüft) |
| Automatisches und manuelles Speichern und Laden | fertig |
| Mehrere getrennte Karrieren | fertig |
| Export und Import von Spielständen | fertig |
| Bedienbar auf Smartphone und Rechner | fertig |

## Übersicht nach Bereichen

### Spielmechanik

| Bereich | Stand | Hinweis |
|---|---|---|
| Vereinswahl, Managerprofil, Karriere über mehrere Saisons | fertig | Entlassung und neue Jobangebote eingeschlossen |
| Kader, Aufstellung, Ersatzbank, Formationen, Rollen | fertig | Rollen offensiv, normal, defensiv je Position, Kapitän, Elfmeter- und Freistoßschütze |
| Taktik mit Wirkung auf die Simulation | fertig | Wirkung im Test nachgewiesen |
| Training, Fitness, Form, Moral, Entwicklung | fertig | Einzeltraining fehlt |
| Verletzungen, Sperren, Ermüdung, Alterung, Karriereende | fertig | |
| Transfers, Leihen, Verhandlungen, Gehälter, Vertragsende | fertig | |
| Scouting, Nachwuchs | fertig | |
| Finanzen mit Abrechnung | fertig | |
| Sponsoren, Bandenwerbung, Weltkonzerne, Zuschauer, Ticketpreise, Stadionausbau bis 150.000 Plätze, Trinkgeld für Bauarbeiter | fertig | TV-Partner nicht einzeln |
| Wirtschaft neu abgestimmt (mehr TV-Geld, Sponsoren und Prämien, niedrigere Ablösen, KI mit Gehaltsrahmen) | fertig | in 14 simulierten Saisons keine Insolvenz eines Computervereins, Spitzenvereine sammeln auf lange Sicht viel Geld an |
| Vereinshotel, Vereinsmuseum, Reha-Zentrum | fertig | |
| Jugendförderung und Ausnahmetalente | fertig | |
| Freie Positionen je Platz, Nebenpositionen der Spieler, 13 Formationen | fertig | |
| Spieler auf dem Feld ziehen, Position ergibt sich aus der Stelle, in Aufstellung und Live-Spiel | fertig | |
| Nach Roter Karte Lücke durch anderen Spieler schließen, danach auswechseln | fertig | |
| Aufstellung mit Mannschaft links und stehendem Spielfeld rechts, Nebenpositionen überall sichtbar | fertig | |
| Stadionkapazitäten echter Vereine aus Wikidata (CC0) | gebaut und mit Testdaten geprüft, Abruf nur auf Ihrem Rechner möglich | |
| Stadion und Gelände als isometrische Ansicht, Blick aus dem Bürofenster | fertig | Ausbau per Tippen auf Tribüne, Dach, Rasen oder Gebäude |
| Vereinsgelände groß und prunkvoll, Zoomen und Verschieben, Detailkarte je Objekt | fertig | Tempel ab 90.000 Plätzen mit Fassadenhaut, Rampentürmen, Videowürfel und Suchscheinwerfern, Hotelhochhaus, Glasmuseum mit Pokal, Leistungszentrum, Parkhäuser, Großansicht für das ganze Display |
| Namensrechte am Stadion nach amerikanischem Vorbild | fertig | Angebote mit mehrjähriger Laufzeit, das Stadion trägt den Partnernamen und erhält nach Vertragsende den alten Namen zurück, KI-Vereine verkaufen ebenfalls |
| Laufend neue Angebote für Werbeflächen | fertig | bei freien Flächen jede Woche mindestens ein Angebot, bei vollen Flächen regelmäßig Angebote, die einen schwächeren Vertrag ablösen, Angebote verfallen nach acht Wochen, einmal je Woche selbst nachfragen |
| Eintrittspreise mit Einnahmenvorschau je Kategorie, Summe bei ausverkauftem Haus und vergangene Heimspiele | fertig | |
| Transferfenster: Abwerben und neue Spieler auf die Transferliste nur im Fenster, Kauf von der Transferliste jederzeit | fertig | |
| Längere Sommer- und Winterpause (vier und drei Wochen) | fertig | Transferfenster in den Pausen offen |
| Stärkefarben in sieben klar getrennten Farbtönen von Gold bis Rot | fertig | Legende mit Bezeichnungen, Fähigkeitsbalken in denselben Farben |
| Höchstens drei Trainingslager pro Saison | fertig | eines je Woche, in Vorbereitung, Winterpause und Transferfenster, Zähler im Training |
| Bank mit Tagesgeld (1,5 %) und Festgeld (2,5 bis 4 % für eine bis drei Saisons) | fertig | Auszahlung zum Saisonende, vorzeitige Auflösung mit Tagesgeldzins, Minus auf dem Girokonto wird aus dem Tagesgeld ausgeglichen |
| Siegprämie für ein bestimmtes Spiel | fertig | drei Stufen, bis zu 5 Prozent mehr Leistung in genau diesem Spiel, Zahlung nur bei Sieg |
| Transfersuche mit Filtern (Alter von bis, Potenzial, Nebenpositionen, Vertrag läuft aus, bezahlbar) und Merkliste | fertig | Nachricht, sobald ein gemerkter Spieler zu haben ist |
| Tagesbericht beim Öffnen | fertig | Spiele, Tabellenplatz, Kontostand, Fans, Neuigkeiten und Aufgaben seit dem letzten Besuch, jederzeit im Büro abrufbar |
| Vereinszeitung „Flutlicht-Kurier“ und Pressekonferenzen | fertig | Schlagzeilen nach jedem Termin, Pressekonferenz mit drei Antworten und Wirkung auf Moral, Fans, Vorstand und Leistung |
| Derbys und Fanstimmung | fertig | Rivalen je Verein, Derbys mit mehr Zuschauern und Heimvorteil, Fanstimmung wirkt auf Zuschauer, Fanartikel und Heimvorteil, Rufe von den Rängen im Live-Ticker |
| Vereinsrekorde, Hall of Fame und 16 Erfolge | fertig | |
| Börse mit acht erfundenen Firmen, Immobilien, Toto | fertig | Kurse wöchentlich mit Kurssprüngen, Dividenden zum Saisonende, Mieten wöchentlich, Immobilienwert schwankt, Toto auf den nächsten Spieltag der eigenen Liga |
| Einzeltraining, Umschulung auf neue Positionen, Mentoren | fertig | Zahl der Einzelpläne und Dauer der Umschulung hängen vom Co-Trainer ab |
| Kontinentalpokal und Kontinentalschild mit Gruppenphase, Hin- und Rückspielen und Finale | fertig | je 16 Vereine in vier Gruppen, Prämien je Sieg und Runde |
| Zweite Mannschaft mit Reserverunde der eigenen Liga | fertig | bis zu 22 Spieler, Spielpraxis fördert die Entwicklung, in der Aufstellung lassen sich alle weiteren Spieler mit einem Knopf in die Zweite geben |
| Herausforderungen (Abstiegskampf, Pleiteverein, Verletzungsmisere, Kader im Umbruch, Titeldruck) | fertig | Bewertung mit bis zu drei Sternen am Saisonende |
| Außenseiter mit echter Chance | fertig | defensive Ausrichtung senkt die Qualität gegnerischer Chancen deutlich, Konter wirken gegen ballbesitzstarke Gegner, im Landespokal ist der Außenseiter zusätzlich motiviert, andere Aufstellung oder Taktik ergibt einen anderen Spielverlauf |
| Spielplan mit abwechselnden Heim- und Auswärtsspielen | fertig | höchstens drei gleiche Spielorte hintereinander, gilt ab der nächsten Saison |
| Alter in der Aufstellung, Fitness der Ersatzspieler im Live-Spiel | fertig | |
| Aufstellung im Stil des Originals | fertig | übersichtliche Liste nach Startelf, Ersatzbank, weiteren Spielern, zweiter Mannschaft und Ausfällen, mit Position, Alter, Stärke, Fitness und Form. Spieler lassen sich aus der Liste aufs Feld oder auf die Bankleiste ziehen, vom Feld zurück auf die Bank oder Tribüne, Tauschen durch Ablegen auf einem anderen Spieler. Auf dem Smartphone über den Griff links an jeder Zeile |
| Angebote für Spieler auf Transfer- und Leihliste | fertig | jede Woche Chancen auf Angebote, bis zu zwei Interessenten gleichzeitig, spätestens nach drei Wochen ohne Angebot meldet sich der passendste Verein, notfalls unter der Forderung, sonst ein Hinweis mit dem Marktwert. Angebote für gelistete Spieler lassen sich auch außerhalb des Fensters annehmen, Leihanfragen kommen im Fenster. Angebote gelten drei Wochen |
| Größerer Kader | fertig | bis zu 45 Spieler für menschliche Manager, KI-Vereine bleiben bei höchstens 32 |
| Rote Zahlen an den Bereichen der Navigation | fertig | ungelesene Neuigkeiten je Bereich (Kader, Training, Transfers, Finanzen, Stadion, Verein, Wettbewerbe, Büro), dazu Fehler in der Aufstellung. Beim Öffnen des Bereichs gelten sie als gelesen. Auf dem Smartphone an Büro, Aufstellung, Transfers und Mehr |
| Fitness als Zahl im Balken | fertig | in Aufstellung und Kaderliste, auf dem Spielfeld der Aufstellung zusätzlich die Kondition unter jedem Spieler neben der Stärke |
| Ziehen aus der Liste aufs Feld überall bedienbar | fertig | Ablegen irgendwo auf dem Rasen setzt den Spieler auf den nächsten Platz. Auf dem Smartphone lange drücken und ziehen, umgesetzt über Touch-Ereignisse, damit es auch in Safari auf dem iPhone läuft. Das gilt auch für das Verschieben von Spielern auf dem Feld. Ist das Spielfeld beim Ziehen nicht zu sehen, erscheint ein kleines Spielfeld mit Ersatzbank als Ablage |
| Mentoren ab 22 Jahren | fertig | |
| Saisonprognose in den Finanzen | fertig | Je Posten Gebucht, Prognose für den Rest der Saison und Saison gesamt. Alle Einnahmen einschließlich Eintrittsgeldern je offenem Heimspiel zu den aktuellen Preisen, Gastronomie, Fernsehgeld je Spiel und nach Platzierung, Sponsor, Banden, Stadionname, Fanartikel, Hotel und Museum, Prämien, Zinsen, Dividenden und Mieten. Dazu Kontostand jetzt und zum Saisonende sowie das in Tagesgeld, Festgeld, Aktien und Immobilien gebundene Kapital und das Vermögen |
| Cloud im Claude-Konto für die Version in Claude | fertig | Läuft Flutlicht als Seite in Claude (Browser oder Claude-App), liegen Spielstände privat im eigenen Bereich der Seitendatenbank, komprimiert in Teilen. Automatische Sicherung nach dem Speichern, beim Verlassen der App und sofort beim manuellen Speichern. Startseite bietet „Aus der Cloud fortsetzen“, wenn dort ein neuerer Stand liegt. Konflikte wie bei der Server-Cloud. Jede Seitenadresse hat ihre eigene Ablage. Export in Claude über die Download-Freigabe |
| Leihspieler kaufen | fertig | eigene Leihspieler jederzeit fest verpflichten, auch außerhalb des Fensters, an andere Vereine verliehene Spieler beim Eigentümer kaufen |
| Einzeltraining und zweite Mannschaft auch direkt auf der Spielerkarte, Entwicklung seit Saisonbeginn sichtbar | fertig | Spieler der zweiten Mannschaft werden beim Auffüllen der Aufstellung nicht mehr zurückgeholt |
| Hinweis, wenn der lokale Server älter ist als die App | fertig | |
| Mindestalter 15 Jahre | fertig | bei Import, Datenabruf und beim Laden älterer Spielstände durchgesetzt, Hinweis im Datenstand |
| Kader und Eckdaten fremder Vereine per Klick auf den Vereinsnamen | fertig | in Tabellen, Spielplänen, Konferenz und beim nächsten Gegner |
| Mitarbeiter und Vorstand | fertig | |
| Schummelmodus „Geld hinzufügen“ (nur Einzelspieler, Karriere wird markiert) | fertig | in Online-Ligen gesperrt |
| Spielplan, Tabellen, Statistiken, Pokale, Auf- und Abstieg, internationale Qualifikation | fertig | Kontinentalpokal vereinfacht |
| Nachrichten, Spielberichte, Saisonrückblick | fertig | |
| KI nach denselben Regeln | fertig | gleiche Funktionen für Transfers, Verträge, Finanzen |

### Simulation

| Bereich | Stand |
|---|---|
| Aufstellung, Positionseignung, Attribute, Taktik, Fitness, Moral, Heimvorteil | fertig |
| Live-Ticker mit Wechseln und Taktikänderungen | fertig |
| Spielfeld der eigenen Formation im Spiel, Positionstausch und Wechsel per Tippen | fertig |
| Animierte Spielszene (Ballbesitz, Chancen, Tore, Karten, Verletzungen, Wechsel) | fertig in einfacher 2D-Form |
| Große Torszenen bei Toren und Großchancen, auch im Spielbericht | fertig (im synchronen Online-Spieltag noch nicht) |
| Reproduzierbarer Zufall mit gespeichertem Zustand | fertig |
| Prüfung über viele Spiele und Saisons | fertig |

### Spielstände

| Bereich | Stand |
|---|---|
| Automatisch nach Spieltag und wichtigen Aktionen, manuell, mehrere Plätze, Namen | fertig |
| Fortsetzung nach Neustart | fertig |
| Export, Import, Prüfung auf Beschädigung, Manipulation, Version | fertig |
| Versionierung und Migration | fertig (Migration von Format 0 auf 1 als Beispiel) |
| Ausfallsicheres Schreiben mit Sicherung | fertig |
| Cloud-Speicherung, Fortsetzen auf anderem Gerät, Konfliktbehandlung | fertig |
| Fortsetzen eines laufenden Live-Spiels nach Abbruch | teilweise (das Spiel wird neu angepfiffen, der Stand davor bleibt erhalten) |

### Online

| Bereich | Stand |
|---|---|
| Liga erstellen, Einladungscode, Vereinswahl mit Schutz gegen doppelte Vergabe | fertig |
| Mehrere Manager, KI für die übrigen Vereine | fertig |
| Asynchroner Ablauf mit Bereitschaft und Frist | fertig |
| Automatische Entscheidungen für Abwesende | fertig |
| Synchroner Live-Spieltag | fertig in Grundform (Ausrichtung live änderbar, Wechsel über Server-Schnittstelle möglich, in der Oberfläche nur Ausrichtung) |
| Server verbindlich, Schutz gegen doppelte Berechnung und widersprüchliche Transfers | fertig |
| Wiederverbindung | fertig |
| Verlassen, KI-Übernahme, Rückkehr | fertig |
| Passwort zurücksetzen, Gastgeber übergeben, Chat | fehlt (Etappe 5) |

### Europäische Spielwelt und Daten

| Bereich | Stand |
|---|---|
| Konfigurierbare Struktur aus Ländern, Ligen, Pokalen | fertig |
| Fiktiver Beispieldatensatz, sofort spielbar | fertig |
| Import von JSON, CSV und eingefügten Tabellen | fertig |
| Kennzeichnung von Quelle, Stand, Abdeckung, fehlenden und abgeleiteten Werten | fertig |
| Eingefrorener Datenstand je Karriere | fertig |
| Aktive Länder wählbar, Hintergrundligen effizient | fertig |
| Anschluss football-data.org | gebaut und mit Testdaten geprüft, echter Abruf nur auf Ihrem Rechner möglich |
| Alle europäischen Ligen und unteren Spielklassen | fehlt (abhängig von verfügbaren Daten, Etappe 3) |
| Mehrere internationale Wettbewerbe mit Hin- und Rückspiel | fertig (zwei Wettbewerbe mit Gruppenphase) |

## Konkreter nächster Umsetzungsschritt

1. Den Datenanschluss football-data.org auf Ihrem Rechner einmal ausführen (`npm run daten`) und mit dem echten Datensatz eine Karriere spielen. Rückmeldungen zur abgeleiteten Spielstärke fließen in die Gewichtung ein.
2. Nationalmannschaften und Hot-Seat für mehrere Manager an einem Gerät, falls gewünscht.
3. Im Live-Spieltag der Online-Liga die Wechsel auch in der Oberfläche anbieten (die Server-Schnittstelle ist vorhanden).
4. Die fehlenden Spielerwerte Eckball und Mannschaftsdienlichkeit ergänzen.
