# Persistenz und Neustartverhalten

> Stand: Version 3.1.4 vom 28. November 2026. F02, F08 und F04 V3 sind umgesetzt. Externe Lecksensoren werden unterstützt (F04-FSR-H01 ist seit 2.0.0 behoben, siehe [F04 V3](F04-V3)). Ältere Versions- und Korrekturrunden sind als historisch gekennzeichnet.

## Ziel

Ein Neustart von Home Assistant darf einen aktiven Wasserfehler nicht stillschweigend in einen harmlosen Ausgangszustand verwandeln. Gleichzeitig dürfen unsichere oder unvollständige Beobachtungen nach einem Neustart nicht als sichere Evidenz weitergerechnet werden.

---

# 1. Persistenter Store

Jeder Config Entry hat einen eigenen Store in Home Assistant mit dem Schlüssel `water_leak_detection.runtime.<entry_id>`. Gespeichert werden unter anderem:

- der Laufzeitzustand der Detection Engine,
- das Ende des High-Flow-Bypass,
- die Quittierungszustände,
- die zugelassenen Lernwerte.

Seit 3.0.5 läuft das Speichern auch unter Home Assistant 2026.11. Vorher scheiterte dort jedes Speichern des Laufzeitzustands, weil Home Assistant ein internes Feld von `Store` entfernt hatte. Die hydraulische Überwachung blieb dann mit `provenance_persistence_failed` gesperrt, und auch Quittierungen ließen sich nicht speichern. Seit 3.0.0 läuft die Prüfung des Dateisystems beim Start im Executor, damit langsame Datenträger den Event-Loop nicht blockieren.

---

# 2. Aktive Detektoren

Bestätigte `active`-Zustände werden gespeichert, unter anderem mit Phase, Startzeit, Erkennungszeit, Event-ID, Volumenbezug, Kontext für Ruhe und Reset und dem Grund eines Burst. So bleibt ein ernstes Ereignis über einen Neustart erhalten.

---

# 3. Monitoring-Zustände

Die Engine kann Laufzeitzustände speichern, behandelt fehlende Messwerte aber vorsichtig. Ist die Quelle nicht verfügbar, bleibt der normale bestätigte Fortschritt im Monitoring von Slow, Low und High derselben Quelle erhalten. Unbestätigte Burst-Kandidaten und die Low-Stabilität werden unterbrochen. Laufende Ruhe- und Resetintervalle werden verworfen.

Der Grund: Zeit ohne Messwert darf weder als Beweis für ein Leck noch als Beweis für null Durchfluss zählen.

---

# 4. Aktive Alarme bei Verlust der Quelle

Bereits bestätigte aktive Ereignisse bleiben aktiv. Ein unbekannter Sensorzustand darf kein aktives Ereignis zurücksetzen. Das folgt aus dem Grundsatz: unknown ist nicht 0 l/h.

---

# 5. High-Flow-Bypass

Gespeichert wird der absolute Endzeitpunkt. Liegt er nach einem Neustart noch in der Zukunft, wird der Bypass wiederhergestellt. Ist er abgelaufen, bleibt der Bypass aus. Ein Neustart kann einen Bypass also nicht unbegrenzt verlängern.

---

# 6. Quittierungen

Der Quittierungszustand wird pro Event-ID gespeichert: die globale Quittierung, welches Gerät global quittiert hat, der Zeitpunkt und die persönlichen Stummschaltungen. Endet das Ereignis physisch, wird der Quittierungszustand dieser Event-ID entfernt.

---

# 7. Lernmodell

Gespeichert werden nur bereits zugelassene, abgeschlossene normale Episoden. Eine gerade laufende, noch nicht abgeschlossene Lern-Episode wird nicht gespeichert.

## Warum?

Eine Episode, die direkt vor einem Neustart oder Sensorausfall abbricht, lässt sich nicht zuverlässig als normal bewerten. Sie wird deshalb verworfen und nicht nachträglich zu Ende gedacht.

---

# 8. Volumen nach Ausfallzeiten

Ohne Sensor für den Gesamtverbrauch integriert die Integration das Volumen aus Durchfluss und Zeit. Nach einer großen Zeitlücke wird diese rückwirkende Integration begrenzt. Die Integration nimmt also nicht an, dass der letzte bekannte Durchfluss während eines beliebig langen Ausfalls von Home Assistant unverändert weiterlief.

---

# 9. Ablauf beim Neuladen

Beim Neuladen der Konfiguration passiert Folgendes:

1. Der alte Manager wird sauber entladen.
2. Der aktuelle Store wird gespeichert.
3. Der neue Manager lädt den Zustand.
4. Listener für die Quellen und der 10-Sekunden-Tick werden neu registriert.
5. Die aktuellen Quellen werden sofort neu ausgewertet.

Seit 3.1.0 wendet die Integration eigene Änderungen an den Optionen nur noch einmal an und speichert sie nur einmal.

---

# 10. Folgen für die Sicherheit

Die Persistenz soll zwei gegensätzliche Fehler vermeiden:

- Falsche Entwarnung: Ein aktiver Burst darf nach einem Neustart nicht einfach verschwinden.
- Falsche Evidenz: Ein unvollständig beobachteter Zeitraum darf nicht als vollständiger Beweis für ein Leck oder für das Lernen gelten.

Aktive Ereignisse sind deshalb langlebig. Unbestätigte Zeitfenster werden bei fehlender Evidenz dagegen vorsichtig behandelt.

## Korrekturrunde 1 (veröffentlicht in 1.0.3, historisch)

Sicherheitsübergänge werden mit einer festen Frist von 1 s gespeichert, Updates von Messung und Lernen mit 10 s ab dem ersten vorgemerkten Update. Weitere Samples verschieben die Frist nicht. Blockaden des Event-Loops und Speicherfehler können diese Fristen überschreiten.

Pro Event und Empfänger wird gespeichert, dass der Notify-Dienst die Meldung angenommen hat. Nicht verfügbare oder fehlgeschlagene Dienste werden erneut versucht. Quittierungen bleiben wirksam. Ein Absturz zwischen Versand und Speichern kann eine doppelte Meldung verursachen.

Negative, nicht endliche und veraltete Messungen sind keine Evidenz für Ruhe. `last_reported` unterscheidet neue identische Meldungen von eingefrorenen Zuständen. Die frühere automatische Meldekadenz wurde später entfernt. Die Option 0 setzt heute keine künstliche Grenze für den maximalen Abstand (siehe die aktuellen Regeln unten). Laufzeitintervalle nutzen eine monotone Uhr. Neustarts setzen unbestätigte Intervalle zurück.

Ein zurückgesetzter Zähler, ein unplausibler Sprung und ein Quellenwechsel lösen den alten Volumenbezug. Aktive Leckage und Absperranforderung bleiben dabei erhalten. Eingefrorene oder fehlende Gesamtwerte ersetzt die Integration durch Integration des Durchflusses.

F02 war zur Zeit dieser Runde noch nicht veröffentlicht. Es kam mit Version 1.1.0. F04, F08 und die Definition von Rapid Rise waren damals noch für eine eigene Spezifikation offen.

## Korrekturrunde 2 (veröffentlicht in 1.0.3, historisch)

Interne Ticks bestätigen weder Erkennungs- noch Ruheintervalle. Neue Meldungen erkennt die Integration über die Identität des Zustands und der Meldung, unabhängig von Rücksprüngen der UTC-Zeit. Einzelne eingefrorene Werte können deshalb keinen Timer allein bestätigen. Der historische Anlauf über die Kadenz aus Runde 2 wurde in Runde 6 entfernt. Die aktuelle Regel zur Messevidenz steht unten.

Die Zeitachse der Engine und die laufende Dauer des Bypass sind monoton. Beim Speichern wird die Frist des Bypass in UTC aus der verbleibenden Laufzeit neu berechnet. Gespeicherte aktive Laufzeit zählt Zeit ohne Verbindung nicht als bestätigte Laufzeit.

Der Fortschritt des Zählers nutzt einen gemeinsamen Referenzzeitraum über mehrere Durchflussmeldungen. Eine feste Auflösung von 1 Liter wird nicht angenommen. Noch nicht belegte positive Sprünge bleiben vorgemerkt. Eingefrorene Gesamtwerte blockieren die Integration des Durchflusses nicht.

Aufgaben für Notify sind pro Event und Empfänger getrennt. Eine normale Rückmeldung des Dienstes heißt, dass Home Assistant die Meldung angenommen hat. Die Zustellung auf dem Telefon ist damit nicht bestätigt. Laufende Aufrufe werden nicht nach 5 Sekunden als fehlgeschlagen abgebrochen und erneut gesendet. Beim Entladen unterbrochene, bereits laufende Übergaben sind unklar und werden nicht automatisch wiederholt. Beschädigte Laufzeitfelder löschen kein aktives Ereignis, das sich an verbleibenden Bestätigungsdaten klar erkennen lässt. Unbestätigtes Monitoring bleibt verwerfbar.

## Korrekturrunde 3 (veröffentlicht in 1.0.3, historisch)

Die historische Qualifikation über die Kadenz aus Runde 3 wurde in Runde 6 entfernt. Interne Ticks zählen weiterhin weder als Leck- noch als Ruhezeit.

Änderungen an Steuerungen wirken vor der Prüfung auf Frische. Das Ausschalten von Slow oder Low und das Einschalten des High-Flow-Bypass greifen sofort nach den bestehenden Regeln. Burst bleibt unabhängig. Das Ende des Bypass erzeugt aus einem alten Zustand kein Event.

Ein verworfener Gesamtwert braucht für eine erneute Annahme eine neue Meldung des Gesamtwerts oder echten Fortschritt im Wert. Wenn nur der Durchfluss aufholt, bestätigt das einen eingefrorenen Zählersprung nicht. Gestufte Fortschritte behalten ungenutzte Durchfluss-Evidenz. Der Mengenvergleich enthält keinen pauschalen Faktor 1,5 mehr.

Status und laufende Aufgaben für Notify beziehen sich auf Event, Empfänger-ID und den konkret verwendeten Notify-Dienst. Ein unterbrochener alter Dienst sperrt keinen neu eingerichteten Versandweg. Das Ende eines Events bricht nur dessen lokale Aufgaben ab und wartet nur auf diese. Bereits an Home Assistant übergebene Aufrufe lassen sich weiterhin nicht zurückholen.

Alle vier Klassen stellen bestätigte Sicherheitsereignisse nach derselben Regel wieder her. `reason` ist optional. Neue Stores enthalten zusätzlich `confirmed_active`. Altdaten bleiben lesbar. Event-IDs mit unsicherem Bezug zu Aktionen werden ersetzt, ohne eine alte Quittierung zu übernehmen. Fehlen in Altdaten alle Bestätigungsinformationen, lässt sich daraus kein bestätigtes Ereignis erfinden.

Lern-Episoden messen ihre Laufzeit monoton. Gespeicherte Lern-Samples bekommen dagegen die echte UTC-Zeit ihres Abschlusses. Auch das Rolling Window arbeitet mit echter UTC-Zeit.

## Korrekturrunde 6: feste Regeln für die Messevidenz (veröffentlicht in 1.0.3)

Die Integration bewertet frische, gültige Meldungen von Messwerten. Im Automatikbetrieb versucht sie nicht mehr, die Meldekadenz statistisch zu erraten. Erst die zweite Meldung bestätigt das abgeschlossene Intervall. Während des Wartens erzeugen Ticks immer null Sekunden Evidenz. Bestätigte Zeit im Monitoring wird aufsummiert.

Die Option „Maximal anrechenbarer Abstand zwischen zwei Messwertmeldungen“ ist optional. 0 heißt: keine künstliche Grenze. Bei einer positiven Grenze zählt Gleichheit noch. Eine größere Lücke fügt null Sekunden hinzu und löscht keinen bisherigen Fortschritt. Weitere normale Intervalle zählen sofort wieder. Die fachlichen Resetregeln bleiben erhalten.

Ein beobachtetes unknown oder unavailable oder ein ungültiger Durchfluss unterbricht die Messkette. Er erzeugt weder Leck- noch Ruhe-Evidenz. Unbestätigte Fenster für Monitoring und Ruhe werden nach den bestehenden Ausfallregeln verworfen. Aktive Lecks bleiben aktiv. Die erste gültige Meldung danach beginnt mit null Evidenz eine neue Messkette.

Ohne ausdrücklich gesetzten maximalen Abstand lassen sich eine berechtigte langsame Meldekadenz und ein stiller Ausfall der Kommunikation zwischen zwei gültigen Meldungen nicht unterscheiden. Eine spätere gültige Meldung kann deshalb ein langes Intervall bestätigen. Die Grenze wird nie automatisch aus Mustern der Meldungen abgeleitet.

## Upgrade auf F04 V3

Seit Beta.3 nutzt die Integration Store- und Lernschema 2 mit atomarer Quarantäne der alten Lerndaten. Aktive Alarme, Quittierungen und Absperranforderung bleiben erhalten. Lebenszyklen externer Quellen, an Generationen gebundene Nonces und getrennte Lernkanäle beschreibt [F04 V3](F04-V3). Ein fehlgeschlagenes Speichern eines Resets gibt keinen Sicherheitsbeitrag frei. Die frühere Roadmap von F04 bleibt als historischer Kontext.

Den Reparaturhinweis „Lerndaten sicher neu gestartet“ erledigst du seit 3.1.4 dauerhaft über „Beheben“ → „Absenden“. Das löscht die gespeicherten Quarantäne-Reste. Aktuelle Lerndaten, Schwellen, Quittierungen und aktive Alarme bleiben unverändert.

## Zustand beim Start und der Quelle (seit Beta.3)

Die Anzeige wird nicht aus einem früheren „Aktiv“ wiederhergestellt. Sie ergibt sich neu aus den aktuellen Entscheidungen des Managers. Nach dem Start oder einem Quellenwechsel wartet sie auf eine gültige Messung. Eine ausdrücklich nicht verfügbare Quelle oder eine abgewiesene Messung zeigt Gesperrt. Zwischengespeicherte, retained oder wiederholte Werte können nach einem Neustart gesperrt sein, auch wenn vorher ein Alarm bestätigt war. Dieser aktive Alarm bleibt erhalten.

Vor dem Zugriff auf den Store erfasst die Integration die tatsächliche Setupzeit. Nach dem Wiederherstellen bindet `MqttProvenance.bind_startup()` die Grenze einmal an das Maximum aus gespeicherter Grenze und Setupbeginn. Neue Generationen von Quellen werden ebenfalls ausdrücklich initialisiert. Die Prüfzeit der ersten Meldung verschiebt die Grenze nicht. Schutz besteht weiter gegen retained Nachrichten, Wiederholungen, falsche Reihenfolge, Zeitstempel aus der Zukunft, zu alte Messungen, echte Unterbrechungen und Fehler beim Speichern. Die erste gültige Meldung liefert null Sekunden. Interne Ticks erzeugen weder Verbrauchs- noch Ruhe-Evidenz.

Seit 3.1.0 zählt eine MQTT-Messung nicht mehr als Beobachtungslücke, wenn der 10-Sekunden-Takt in ihr Speichern fällt.

Aktuelle Regel seit Round7: Der normale bestätigte Fortschritt im Monitoring von Slow, Low und High bleibt bei einer Unterbrechung derselben Quelle erhalten. Ruhefenster, Low-Stabilität und unbestätigte Burst-Kandidaten werden unterbrochen. Ein tatsächlicher Quellenwechsel verwirft unbestätigten Fortschritt, gibt aber für bestätigte aktive Alarme keine Entwarnung (siehe [Diagnose](Troubleshooting)). Die historischen Korrekturrunden oben enthalten keine abweichende aktuelle Regel für Kadenz oder Reset.

## Vom Benutzer bestätigter Hydrus-Neustarttest

Am 14. Oktober 2026 wurde Home Assistant mit installierter 1.2.0-beta.3 und einem echten Hydrus-Wasserzähler neu gestartet. Der Benutzer bestätigte:

| Prüfung | Beobachtung |
|---|---|
| Fehlalarm beim Neustart | keiner |
| Reparaturmeldung in Home Assistant | keine |
| Hydraulische Überwachung | zunächst 11 Sekunden „Gesperrt“ |
| Zustand danach | automatisch „Aktiv“ |
| MQTT-Messherkunft | `verified_original_measurement` |

Dieser Neustarttest wurde bestanden. Die kurze Sperre passt zur vorsichtigen Freigabe. Danach gab die Integration die Quelle automatisch für die hydraulische Erkennung frei. Das ist ein Befund des Benutzers und kein Hardwaretest, den Codex selbst ausgeführt hat. Zusätzliche Payloads, Logeinträge oder technische Ablehnungsgründe werden daraus nicht abgeleitet.

Die 11 Sekunden sind ein einzelner beobachteter Wert und keine garantierte Startdauer. Nicht alle Szenarien für Neustart, Funk, Wiederholung, MQTT-Ausfall und Wiederherstellung wurden damit geprüft. Die vorhandenen Regeln für Schutz und Reset gelten unverändert.

Die Anzeige „Hydraulische Überwachung“ beschreibt die Betriebsfreigabe:

- Aktiv (`active`): Gültige hydraulische Messwerte dürfen verarbeitet werden.
- Warte auf Messung (`waiting_for_measurement`): Nach Start oder Quellenwechsel fehlt die erste gültige Messung. Eine Sperre wurde nicht ausdrücklich festgestellt.
- Gesperrt (`blocked`): Quelle oder Auswertung ist ausgeschlossen. Die Attribute nennen den Grund. Die Entität bleibt sichtbar, solange die Integration läuft.

Das ist nicht der Alarmzustand. „Kein Alarm“ beweist keine aktive Überwachung, und Gesperrt ist weder ein Leckalarm noch eine Quittierung oder ein physischer Reset. Ein vor dem Verlust der Quelle bestätigter aktiver Alarm mit Beitrag zur Absperrung bleibt nach seinen bestehenden Regeln bestehen (siehe [Diagnose](Troubleshooting)).
