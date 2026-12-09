# Testbericht

Ausgeführt am 15.10.2026 (zuletzt am Abend) in einer Linux-Umgebung mit Node.js 22.22, Chromium (Playwright 1.56). Alle Tests lassen sich wiederholen (Befehle am Ende).

## Ergebnis auf einen Blick

| Testgruppe | Anzahl | Ergebnis |
|---|---|---|
| Engine (Simulation, Saison, Transfers, Aufstellung, Import, Datenanschluss, Positionstausch, Schummelmodus, Torszenen, Ausbau, Bandenwerbung, Jugend, Positionen, Ziehen, Rote Karte, Transferliste, Wikidata, Namensrechte, Werbeangebote, Eintrittspreise, Kalender, Trainingslager, Bank, Siegprämie, Mindestalter, Merkliste, Derbys, Fans, Zeitung, Presse, Rekorde, Erfolge, Börse, Immobilien, Toto, Einzeltraining, zweite Mannschaft, Europapokale, Herausforderungen, Außenseiter, zweite Mannschaft, Werbeangebote, Spielplan, Leihspieler kaufen, Angebote für gelistete Spieler, Kadergröße, Saisonprognose) | 47 | alle bestanden |
| Spielstände (Rundlauf, Beschädigung, Manipulation, Version, Migration auf Format 1 und 2, Inhalt) | 7 | alle bestanden |
| Server mit mehreren getrennten Clients | 9 | alle bestanden |
| Browser Ende zu Ende (Rechner, Smartphone, offline, Cloud, Online-Liga, Stadion mit Detailkarten, Namensrechte, LED-Banden, Eintrittspreise, Bank, Siegprämie, Trainingslager, Zeitung, Pressekonferenz, Tagesbericht, Rekorde, Merkliste, Torszenen, Vereinsansicht, Aufstellung per Ziehen aus der Liste, alle weiteren Spieler in die Zweite, Fitnesszahl, rote Zahlen an den Bereichen) | 7 Szenarien | alle bestanden |
| Langzeitsimulation über 10 Saisons | 1 Lauf | plausibel, Werte unten |

## Geprüfte Anforderungen

| Anforderung | Wie geprüft | Ergebnis |
|---|---|---|
| Vollständige Saison mit Saisonwechsel | Engine-Test „Komplette Saison“, prüft für alle 7 Ligen Spielzahl, Punktesumme und Torbilanz, Pokalsieger, Relegation, Auf- und Abstieg, Alterung, neue Qualifikation. Zusätzlich eine komplette Saison und der Wechsel in die nächste über die Oberfläche im Browser | bestanden |
| Dauerhafte Speicherung nach Neustart | Browser: Spieltag spielen, Seite schließen, neu öffnen, „Fortsetzen“, gleicher Spieltag. Ebenfalls nach Neustart am Saisonende und offline | bestanden |
| Mehrere Karrieren speichern und laden | Browser: zwei Karrieren anlegen, Liste zeigt beide, gezielt die erste laden | bestanden |
| Export und Import, beschädigte Spielstände | Browser: Export herunterladen und wieder importieren (dritter Spielstand), halbe Datei wird als beschädigt abgelehnt, veränderter Kontostand wird über die Prüfsumme abgelehnt. Engine-Tests zusätzlich für neuere Version, Migration und inkonsistente Inhalte | bestanden |
| Fortsetzung einer Cloud-Karriere auf anderem Gerät | Browser: am Rechner registrieren, Karriere spielen, hochladen; im Smartphone-Profil anmelden, Cloud-Stand übernehmen, gleicher Spieltag | bestanden |
| Konflikte zwischen Geräten | Browser: beide Geräte spielen weiter, beim zweiten Hochladen erscheint die Auswahl, „beide behalten“ ergibt zwei Spielstände. Servertest: veraltete Version wird mit 409 abgelehnt, bewusstes Überschreiben nur auf Wunsch | bestanden |
| Transfers mit korrekten Kader- und Budgetänderungen | Engine-Test: Käufer minus Ablöse, Verkäufer plus Ablöse auf den Euro genau, Kadergrößen plus und minus eins, Spieler aus der Aufstellung des Verkäufers entfernt, Transferfenster wird beachtet, außerhalb des Fensters kein Abwerben und kein neuer Spieler auf der Transferliste, vereinslose und gelistete Spieler jederzeit. Browser: Verpflichtung eines vereinslosen Spielers erhöht den Kader | bestanden |
| Ungültige Aufstellungen und fehlende Daten | Engine: verletzte, fehlende und fremde Spieler werden erkannt, Reparatur funktioniert, Weiterspielen ist gesperrt. Browser: geleerte Position blockiert den Spieltag mit Hinweis. CSV-Import ohne Attribute leitet Werte ab und kennzeichnet sie | bestanden |
| Nachvollziehbare Tabellen und Wettbewerbsregeln | Punktesummen je Liga stimmen mit Siegen und Unentschieden überein, Tore gleich Gegentore, Pokalrundenberechnung mit Freilosen geprüft | bestanden |
| Kleine Smartphone-Bildschirme und Rechner | Browser im iPhone-13-Format mit Touch: alle zehn Bereiche ohne waagrechtes Verschieben, Touchflächen unten mindestens 44 Pixel, Aufstellung per Tippen, Menü, Live-Ticker. Rechner 1440 Pixel breit mit Seitenleiste und Zusatzspalte. Bildschirmfotos in docs/screenshots | bestanden |
| Offline im Einzelspieler | Browser: nach dem ersten Laden Netz abgeschaltet, neu geladen, Karriere fortgesetzt, Spieltag gespielt und gespeichert | bestanden |
| Online-Liga mit zwei getrennten Clients | Servertest mit drei Konten. Browser mit einem Rechner- und einem Smartphone-Profil in derselben Liga | bestanden |
| Stadion- und Geländeansicht | Browser: Bürofenster zeigt das Gelände, Tipp auf den Fanshop öffnet das Stadion mit ausgewähltem Ausbau, Bauauftrag erzeugt einen sichtbaren Baukran, Tribüne auswählbar, Abendansicht, Fenster schließen und öffnen | bestanden |
| Torszenen | Engine: jedes Tor und jede gezeigte Chance trägt Art und Ausgang, Pfosten und Latte passen zum Tickertext, verschiedene Ausgänge kommen vor, der Zufall bleibt unverändert. Browser: Szene erscheint im Live-Spiel, lässt sich überspringen und abschalten, nach „Sofort zu Ende“ keine Szene mehr. Sichtprüfung für Schuss, Kopfball, Freistoß, Elfmeter und Konter am Rechner und im Hochformat am Smartphone | bestanden |
| Kader fremder Vereine | Browser: Klick auf einen Verein in der Tabelle öffnet Kader mit mindestens 15 Spielern und Stadion, Klick auf einen Spieler öffnet die Spielerkarte darüber, Escape schließt nur das oberste Fenster | bestanden |
| Wirtschaft ohne Insolvenzwelle | Eigene Prüfung `scripts/finanzcheck.ts` über 14 Saisons mit allen fünf Ländern: kein einziger Computerverein insolvent (vorher bis zu neun pro Saison ab Saison neun). Ursache war ein Schlupfloch, das Spitzenvereinen trotz ausgeschöpftem Gehaltsrahmen Verpflichtungen bis zu fünf Prozent der Einnahmen je Spieler erlaubte, und eine zu niedrige Einnahmenprognose. Der Engine-Test „Wirtschaft bleibt über fünf Saisons plausibel“ prüft Kontostände, Kader, Alter und Stärke | bestanden, Spitzenvereine sammeln über viele Saisons hohe Rücklagen an |
| Bestehende Karrieren | Spielstand im alten Format 1 wird beim Laden umgestellt: TV-Geld ×2,4, Sponsoren ×1,65, neue Pokalprämien, Marktwerte neu berechnet, Bandenwerbung vergeben. Online-Ligen werden beim Laden auf dem Server ebenso umgestellt | bestanden |
| Stadionausbau | Engine: 20.000 Sitzplätze in einem Schritt, Trinkgeld halbiert die Bauzeit zweimal, dritter Versuch wird abgelehnt, Obergrenze 150.000. Browser: Menge 10.000 wählen, bauen, Trinkgeld geben | bestanden |
| Bandenwerbung, Weltkonzerne, Jugend | Engine: alle Werbeflächen vergeben, Umbenennen, Weltkonzerne nur für große Vereine und mit höheren Summen, bei bester Ausbildung über 25 Prozent Chance auf ein Ausnahmetalent. Browser: alle Flächen vergeben, Jugendförderung auf maximal | bestanden |
| Spieler ziehen | Engine: Zuordnung von Feldstellen zu Positionen, DM wird nach vorn gezogen zum ZM und dann zum OM, Torwart bleibt im Tor, im laufenden Spiel zurück zum DM mit Tickerzeile, Formationswechsel setzt zurück. Browser: echtes Ziehen mit der Maus in der Aufstellung, DM wird zu ZM und OM. Spieler aus der Liste „Weitere Spieler“ auf einen Platz im Feld gezogen steht danach dort, ein Feldspieler auf einen Ersatzspieler der Bankleiste gezogen tauscht mit ihm. Hinweisfenster am unteren Rand stören das Ablegen nicht | bestanden |
| Angebote für gelistete Spieler | Engine: die vier schwächsten Spieler eines Erstligisten zum 1,2-fachen Marktwert gelistet und vier weitere zur Leihe angeboten, innerhalb von fünf Wochen bekommt jeder ein Angebot. Nie mehr als zwei offene Angebote je Spieler. Ein Angebot für einen gelisteten Spieler wird außerhalb des Fensters angenommen und der Spieler wechselt. Zusätzlich ein Lauf über fünf Vereine aller drei Ligen, in dem jeder gelistete Spieler Angebote erhielt | bestanden |
| Größerer Kader | Engine: menschlicher Manager verpflichtet über 32 Spieler, kein KI-Verein hat mehr als 32 | bestanden |
| Ziehen aus der Liste | Browser am Rechner: Spieler neben dem Kreis auf dem Rasen abgelegt landet auf dem nächsten Platz. Browser im Smartphone-Format mit echten Fingerereignissen: lange drücken, kleines Spielfeld erscheint, Ablage auf Platz 11 setzt den Spieler dort ein, normales Wischen scrollt weiterhin, Feldspieler per Finger auf einen anderen gezogen tauschen die Plätze, Plus und Minus in den Zeilen reagieren auf Tippen. Geprüft in Chromium mit echten Touch-Ereignissen. Safari auf dem iPhone konnte in der Testumgebung nicht ausgeführt werden, die Umsetzung nutzt aber die dort verlässlichen Touch-Ereignisse. Unter jedem Spieler auf dem Feld steht die Kondition. Engine: Mentor mit 22 Jahren erlaubt, mit 21 nicht | bestanden |
| Saisonprognose | Engine: alle wichtigen Einnahmearten in der Prognose, Eintritt je Heimspiel, Kontostand zum Saisonende gleich Konto plus Restprognose, Umbuchung ins Tagesgeld ändert das Vermögen nicht und erhöht das gebundene Kapital, nach einer ganzen Saison liegt der tatsächliche Kontostand nah an der Prognose vom Saisonstart (in einem Lauf 92,9 Mio. € Prognose gegen 94,1 Mio. € tatsächlich), am Saisonende ist alles gebucht. Browser: Übersicht am Rechner und im Smartphone-Format ohne waagrechtes Verschieben | bestanden |
| Cloud im Claude-Konto | Browser mit der Einzeldatei und nachgebildeter Seitendatenbank (tests/e2e/claude-cloud.mjs): Rechner beginnt und speichert, Handy im iPhone-Format bietet „Aus der Cloud fortsetzen“ mit demselben Termin an, spielt weiter und sichert, danach bietet der Rechner den neueren Stand vom Handy an. Kein Dokument über 256 KiB. Die echte Datenbank in Claude konnte aus der Testumgebung nicht aufgerufen werden | bestanden mit nachgebildeter Datenbank |
| Rote Zahlen und Fitnesszahl | Browser: nach Spieltagen tragen Bereiche eine Zahl, nach dem Besuch verschwindet sie. Knopf „Alle in die Zweite“ leert „Weitere Spieler“, im Fitnessbalken steht eine Zahl | bestanden |
| Leihspieler kaufen | Engine: eigener ausgeliehener Spieler lässt sich jederzeit fest verpflichten, auch außerhalb des Transferfensters und bei vollem Kader, Ablöse geht an den Eigentümer, die Leihe endet. Ein an einen anderen Verein verliehener Spieler kann beim Eigentümer gekauft werden und verlässt die Aufstellung des bisherigen Vereins | bestanden |
| Rote Karte und Lücke schließen | Engine: Innenverteidiger sieht Rot, Stürmer rückt auf seinen Platz, Tickerzeile, danach Wechsel des Stürmers gegen einen Verteidiger von der Bank, der die Abwehrposition übernimmt | bestanden |
| Aufstellung mit stehendem Spielfeld, Nebenpositionen im Spiel | Browser: Mannschaft links und Spielfeld rechts, nach Scrollen der Liste um 1.200 Pixel bleibt das Spielfeld sichtbar. Im Live-Spiel zeigt der angetippte Spieler gelernte Position und Nebenpositionen | bestanden |
| Namensrechte | Engine: Angebot annehmen, Stadion trägt den Partnernamen, Zahlung je Saison wird gebucht, nach Vertragsende kehrt der alte Name zurück. Browser: Angebot annehmen, Stadionseite zeigt den neuen Namen | bestanden |
| Laufende Werbeangebote | Engine: solange Flächen frei sind, kommen über die Wochen neue Angebote hinzu, höchstens sechs gleichzeitig. Browser: alle Flächen vergeben, keine freie LED-Fläche mehr | bestanden |
| Eintrittspreise mit Vorschau | Engine: höhere Preise ändern Zuschauer und Einnahmen, Heimspiele speichern ihre Einnahmen. Browser: Sitzplatzpreis ändern, erwartete Einnahme und Summe bei ausverkauftem Haus ändern sich sofort | bestanden |
| Längere Pausen | Engine: vier Wochen Sommervorbereitung und drei Wochen Winterpause, Transferfenster dort offen, sonst geschlossen. Alle Browser-Szenarien laufen durch die Vorbereitungswochen, die Online-Liga gemeinsam auf zwei Geräten | bestanden |
| Vereinsgelände mit Detailkarten | Browser: Tipp im Bürofenster öffnet das Stadion mit Nahansicht und Detailkarte zum Fanshop, Schließen fährt zurück, Tribüne auswählbar. Sichtprüfung bei 7.500, 34.800, 75.000 und 150.000 Plätzen am Tag und am Abend, am Rechner und im Hochformat am Smartphone | bestanden |
| Trainingslager | Engine: drei Trainingslager in Vorbereitung und Pausenwochen, ein zweites in derselben Woche und ein viertes werden abgelehnt. Browser: Buchen erhöht den Zähler auf 1 von 3 | bestanden |
| Bank | Engine: Einzahlen und Abheben beim Tagesgeld, Grenzen für Betrag, Mindestanlage und Laufzeit, Festgeld wird zum Saisonende mit Zinsen ausgezahlt, Zinsertrag höher als auf dem Girokonto, Minus wird aus dem Tagesgeld ausgeglichen, vorzeitige Auflösung. Browser: Tagesgeld einzahlen, Festgeld über drei Saisons anlegen | bestanden |
| Siegprämie | Engine: vor der Saison abgelehnt, im Spiel 5 Prozent Leistungsplus nur für die eigene Mannschaft, Zahlung genau bei Sieg, gilt nur für ein Spiel. Browser: große Prämie im Büro ausloben | bestanden |
| Mindestalter | Engine: importierter Spieler mit Geburtsjahr der laufenden Saison und ein Zehnjähriger werden auf 15 Jahre gesetzt, Hinweis im Datenstand, älterer Spielstand mit zu jungem Spieler wird beim Laden korrigiert | bestanden |
| Merkliste | Engine: Spieler merken, beim Setzen auf die Transferliste kommt eine Nachricht, wieder entfernen. Browser: Stern in der Suche, Merkliste zeigt genau diesen Spieler, Filter „Bezahlbar“ | bestanden |
| Derbys, Fans, Zeitung, Presse, Rekorde | Engine: Rivalen sind gegenseitig, Derby erhöht den Heimvorteil, Fanstimmung steigt nach Derbysieg, Pressekonferenz mit nur einer Antwort und Moralwirkung, Zitat erscheint in der Zeitung, Rekorde und Zuschauerrekord werden geführt, Erfolge „Arena“ und „Schatzmeister“ mit Nachricht. Browser: Zeitung nach dem ersten Spieltag, Pressekonferenz beantworten, Fankarte im Büro, Tagesbericht, Rekorde und Erfolge | bestanden |
| Börse, Immobilien, Toto | Engine: Aktien kaufen und verkaufen, nie mehr als der Bestand, Immobilie kaufen und verkaufen, Kurse bewegen sich, Mieten fließen, Toto verlangt alle Tipps, nur ein Schein je Spieltag, Auswertung nach dem Spieltag. Browser: Aktie kaufen, Immobilienangebote, Toto-Seite | bestanden |
| Einzeltraining und Mentor | Engine: Einzelplan mit Umschulung, Begrenzung der Plätze, Mentor ab 22 Jahren, mit 21 noch nicht, nach der Umschulungszeit beherrscht der Spieler die neue Position. Browser: Einzelplan vergeben, Mentorenliste | bestanden |
| Zweite Mannschaft | Engine: Reservisten nicht im Profiaufgebot, Reserverunde mit Tabelle, Spielpraxis gezählt, Aufstellen holt den Spieler zurück. Browser: Spieler in die zweite Mannschaft schicken | bestanden |
| Europapokale | Engine: zwei Wettbewerbe mit je 16 Vereinen ohne Überschneidung, vier Gruppen mit je 24 Spielen, Rückspiele verweisen auf Hinspiele, Finale, Sieger in beiden Wettbewerben. Browser: Gruppentabellen | bestanden |
| Herausforderungen | Engine: Punktabzug beim Abstiegskampf, acht Abgänge und Startkapital beim Umbruch, Bewertung am Saisonende mit Nachricht | bestanden |
| Außenseiter | Engine: über 200 Pokalspiele kassiert ein klarer Außenseiter mit sehr defensiver Ausrichtung mindestens 25 Prozent weniger Tore als mit sehr offensiver, gewinnt in mehr als 8 Prozent der Fälle, bekommt im Landespokal den Pokalbonus, und eine geänderte Taktik ergibt eine andere Saat für das Spiel. Messung vorher und nachher, Stärke 57 gegen 80 im Pokal: Siegchance mit defensiver Ausrichtung von 5 auf 16 Prozent, Gegentore von 3,9 auf 2,7 | bestanden |
| Zweite Mannschaft, Werbeangebote, Spielplan | Engine: ein Stammspieler in der zweiten Mannschaft bleibt dort, die Lücke wird mit einem Profi gefüllt, Reservespiele werden gezählt. Bei freien Flächen kommt jede Woche ein Angebot, bei vollen Flächen innerhalb von acht Wochen mindestens eines, Nachfragen nur einmal je Woche. Kein Verein hat vier Heim- oder Auswärtsspiele hintereinander | bestanden |
| Stärkefarben | Sichtprüfung in Kader, Aufstellung und Spielfeld, sieben getrennte Farbtöne mit Legende | bestanden |
| Flexible Aufstellung | Engine: Platz 10 als OM, die Simulation übernimmt die Position, Torwartplatz bleibt gesperrt, über 30 Prozent der Feldspieler haben Nebenpositionen. Browser: Position eines Platzes ändern und zurücksetzen | bestanden |
| KI kauft von der Transferliste | Engine: fünf gelistete Spieler zum 1,1-fachen Marktwert bekommen in vier Wochen mindestens drei Angebote | bestanden |
| Stadionkapazitäten aus Wikidata | Engine mit nachgebildeten Antworten: Dortmund, Gladbach und München richtig zugeordnet, ohne Verwechslung zwischen den beiden Borussias, unbekannter Verein bleibt geschätzt, Kapazität landet im Spiel. Ein echter Abruf war aus der Entwicklungsumgebung nicht möglich | bestanden mit Testdaten |
| Smartphone und Rechner gemeinsam | Browser: Rechner gründet Liga, Smartphone tritt per Code bei, vergebener Verein ist gesperrt, beide melden sich bereit, beide sehen denselben Stand | bestanden |
| Wiederverbindung | Servertest: Verbindung trennen, Status „offline“, neu verbinden, aktueller Stand. Browser: Smartphone lädt neu und öffnet die Liga, gleicher Stand | bestanden |
| Gleichzeitige Aktionen | Servertest: zwei Manager wollen gleichzeitig denselben Verein (genau einer gewinnt), zwei bieten gleichzeitig auf denselben Spieler (genau ein Transfer, Ablöse genau einmal gebucht), doppelte Bereitschaftsmeldung (genau ein Schritt). Browser: beide ändern gleichzeitig die Aufstellung | bestanden |
| Positionstausch und Spielszene | Engine: zwei Spieler tauschen Position und Rolle, ungültiger Tausch wird abgelehnt. Browser: zwei Spieler auf dem Live-Spielfeld antippen tauscht sie, der Ticker meldet es, die Spielszene ist sichtbar | bestanden |
| Schummelmodus | Engine: Betrag wird gebucht und in der Abrechnung ausgewiesen, Karriere wird markiert, online abgelehnt. Server: Befehl wird in Online-Ligen mit 403 abgewiesen. Browser: Knopf bucht nach Rückfrage Geld | bestanden |
| Live-Spieltag | Servertest: nur der Gastgeber startet, Bereitschaft während des Spiels gesperrt, Taktikänderung eines Managers erscheint im Ticker aller, danach genau ein Termin weiter | bestanden |
| Frist und Abwesenheit | Servertest: abgelaufene Frist führt ohne Bereitschaft zum nächsten Spieltag | bestanden |
| Verlassen und Rückkehr | Servertest: Verein geht an die KI, Zugriff gesperrt, Rückkehr mit Code | bestanden |
| Reproduzierbarer Zufall | Engine: gleicher Seed ergibt identisches Spiel, auch mit Eingriff in Minute 60. Ganzer Spieltag auf zwei Kopien ergibt bitgleichen Zustand. Laden eines Spielstands und Weiterspielen ergibt dasselbe wie ohne Speichern | bestanden |
| Taktik wirkt | Engine: 600 Spiele offensiv gegen 600 defensiv, offensiv mehr Tore und mehr Gegentore (jeweils über 10 % Unterschied) | bestanden |

## Kennwerte der Simulation

3.000 Einzelspiele in der ersten Liga: im Test zwischen 2,2 und 3,2 Toren pro Spiel gefordert, eingehalten.

Langzeitlauf über 10 Saisons mit 134 Vereinen (vollständige Ausgabe in `docs/langzeitsimulation-10-saisons.txt`)

| Kennwert | Saison 1 | Saison 5 | Saison 10 |
|---|---|---|---|
| Tore pro Ligaspiel | 2,61 | 2,54 | 2,67 |
| Heimsiege, Remis, Auswärtssiege | 48 %, 25 %, 27 % | 48 %, 24 %, 28 % | 49 %, 23 %, 29 % |
| Spieler bei Vereinen | 3.359 | 3.069 | 3.047 |
| Durchschnittsalter | 25,1 | 25,3 | 25,0 |
| Durchschnittsstärke | 64,1 | 65,0 | 65,7 |
| Median Kontostand | 27 Mio. € | 69 Mio. € | 37 Mio. € |
| Kadergrößen | 22 bis 29 | 22 bis 26 | 20 bis 26 |

Eine Saison mit allen Ligen rechnet etwa 3 Sekunden, ein Spieltag etwa 70 Millisekunden. Ein Spielstand ist rund 2,3 MB groß.

Bei der Abstimmung wurden mehrere Fehler gefunden und behoben. Dazu gehören zu reiche Vereine durch zu hohes Fernsehgeld, schrumpfende KI-Kader, falsch zugeordnete Pokalrunden kleinerer Länder, sich hochschaukelnde Gehälter und unbegrenzte Schulden (jetzt Insolvenzverfahren).

## Nicht oder nur eingeschränkt geprüft

| Punkt | Grund |
|---|---|
| Echte iPhones und Android-Geräte, Safari | In der Umgebung steht nur Chromium zur Verfügung. Das Smartphone wurde mit iPhone-Größe, Touch und mobilem Browserkennzeichen nachgebildet. Safari kann sich bei IndexedDB und Installation anders verhalten |
| Installation als App auf dem Startbildschirm | Erfordert ein echtes Gerät und HTTPS |
| Betrieb im Internet mit HTTPS | Kein Zugang zu einem Hosting-Konto. Es wurde nichts veröffentlicht außer der Einzelspieler-Vorschau im Chat |
| Echter Abruf von football-data.org | Aus der Entwicklungsumgebung gesperrt. Ein einzelner Testabruf der Bundesliga über Ihren Browser hat funktioniert und das Datenformat bestätigt. Der Datenanschluss wurde mit nachgebauten Antworten getestet, der echte Abruf muss auf Ihrem Rechner laufen |
| Serverneustart während eines Live-Spieltags | Nur durch den Programmablauf abgesichert (Status wird beim Start zurückgesetzt), nicht als Test ausgeführt |
| Fristen über Stunden | Durch künstlich abgelaufene Frist geprüft, nicht in Echtzeit |
| Sehr alte oder langsame Smartphones | Nicht verfügbar |
| Hunderte gleichzeitige Nutzer | Der Server ist für private Ligen mit wenigen Freunden ausgelegt |

## Tests selbst ausführen

```
npm install
npm test                       Engine-, Spielstand- und Servertests
npm run simulate               Langzeitsimulation über 5 Saisons
npm run build
npx playwright install chromium
npm run test:e2e               Browsertests, Bildschirmfotos in docs/screenshots
```

Hinweis zur Wirtschaftsprüfung. Mit den zusätzlichen Europapokalprämien liegt der Median der Kontostände aller Vereine nach fünf Saisons bei etwa 135 bis 155 Mio. € (drei Startwerte geprüft, keine Insolvenz). Die Obergrenze im Test wurde deshalb von 150 auf 180 Mio. € angehoben.
