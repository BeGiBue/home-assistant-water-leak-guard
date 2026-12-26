# Persistenz und Neustartverhalten

> Stand: Version 3.1.4 vom 28. November 2026.

## Ziel

Ein Neustart von Home Assistant darf einen aktiven Wasserfehler nicht stillschweigend in einen harmlosen Ausgangszustand verwandeln. Gleichzeitig dürfen unsichere oder unvollständige Beobachtungen nach einem Neustart nicht als sichere Evidenz weitergerechnet werden.

---

# 1. Persistenter Store

Jeder Config Entry hat einen eigenen Store in Home Assistant mit dem Schlüssel `water_leak_detection.runtime.<entry_id>`. Gespeichert werden unter anderem:

- der Laufzeitzustand der Detection Engine,
- das Ende des High-Flow-Bypass,
- die Quittierungszustände,
- die zugelassenen Lernwerte.

Beginn und Ende eines Alarms werden innerhalb von 1 Sekunde gespeichert, eine laufende Erkennung innerhalb von 10 Sekunden. Ist nichts auffällig, wird höchstens alle 15 Minuten geschrieben. Das schont SD-Karten.

Löschst du die Integration, werden auch Alarme, Quittierungen und Lerndaten endgültig gelöscht. Beim Deaktivieren oder Neuladen bleiben sie erhalten.

Schlägt das Speichern fehl, erscheint ein Reparaturhinweis. Lecks werden weiter erkannt. Ein laufender Alarm endet bei MQTT-Zählern erst, wenn das Speichern wieder gelingt.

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

Beim Neuladen bleibt der gespeicherte Zustand erhalten. Danach wertet die Integration die Messquellen sofort neu aus.

---

# 10. Folgen für die Sicherheit

Die Persistenz soll zwei gegensätzliche Fehler vermeiden:

- Falsche Entwarnung: Ein aktiver Burst darf nach einem Neustart nicht einfach verschwinden.
- Falsche Evidenz: Ein unvollständig beobachteter Zeitraum darf nicht als vollständiger Beweis für ein Leck oder für das Lernen gelten.

Aktive Ereignisse sind deshalb langlebig. Unbestätigte Zeitfenster werden bei fehlender Evidenz dagegen vorsichtig behandelt.

---

# 11. Was als Messung zählt

Erst die zweite gültige Meldung bestätigt die Zeit dazwischen. Die erste Meldung nach einem Start oder Ausfall zählt mit null Sekunden. Der interne Takt alle 10 Sekunden zählt weder als Leck- noch als Ruhezeit.

- Durchflusswerte unter -20 l/h und ungültige Werte sind keine Messung.
- Mehrere gleiche Meldungen nacheinander zählen, ein stehengebliebener alter Wert nicht.
- Fällt die Quelle aus, bleibt der bestätigte Fortschritt von Slow, Low und High erhalten. Laufende Ruhezeiten, die Low-Stabilität und unbestätigte Burst-Kandidaten beginnen neu.
- Wechselst du die Messquelle, beginnt die Erkennung neu. Ein aktiver Alarm bleibt trotzdem bestehen.

Mit „Maximal anrechenbarer Abstand zwischen zwei Messwertmeldungen“ begrenzt du, wie lang eine Pause zwischen zwei Meldungen sein darf. Eine längere Pause zählt dann nicht mit. Der Fortschritt von Slow, Low und High bleibt, Ruhezeit und Burst-Erkennung beginnen neu. Bei 0 gibt es keine Grenze. Die Integration kann dann einen langsam meldenden Zähler nicht von einem kurzen Ausfall unterscheiden.

> Achtung: Der Wert muss deutlich größer sein als der Sendeabstand deines Zählers. Sonst wird kein Leck erkannt, und ein laufender Alarm endet nicht. Lass ihn im Zweifel auf 0.

---

# 12. Gesamtzähler

Ein zurückgesetzter Zähler, ein unplausibler Sprung oder ein Wechsel des Sensors beginnt die Mengenmessung neu. Alarm und Absperranforderung bleiben dabei erhalten. Bleibt der Gesamtzähler stehen oder fehlt er, berechnet die Integration die Menge aus dem Durchfluss.

---

# 13. Benachrichtigungen nach einem Neustart

Die Integration merkt sich je Alarm und Empfänger, ob Home Assistant die Nachricht angenommen hat. Eine angenommene Nachricht wird nach einem Neustart nicht wiederholt. Ist ein Dienst nicht erreichbar, versucht sie es erneut. Stürzt Home Assistant genau zwischen Versand und Speichern ab, kann eine Nachricht doppelt kommen.

„Angenommen“ heißt nicht, dass die Nachricht auf dem Handy angekommen ist. Bei Rohrbruch und externen Lecks folgt nach 15 Minuten eine Erinnerung.

---

# 14. Hydraulische Überwachung nach dem Start

Nach einem Start oder Quellenwechsel wartet die Überwachung auf eine neue gültige Messung. Der frühere Zustand „Aktiv“ wird nicht übernommen. Bei MQTT-Zählern zählen nur Messungen, die nach dem Start entstanden sind. Zwischengespeicherte alte Nachrichten lehnt die Integration ab. Deshalb kann kurz „Gesperrt“ erscheinen.

- Aktiv (`active`): Gültige Messwerte werden ausgewertet.
- Warte auf Messung (`waiting_for_measurement`): Die erste gültige Messung fehlt noch.
- Gesperrt (`blocked`): Quelle oder Messung wird gerade nicht ausgewertet. Die Attribute nennen den Grund.

Das ist nicht der Alarmzustand. „Kein Alarm“ beweist keine aktive Überwachung, und „Gesperrt“ beendet keinen laufenden Alarm. Hilfe gibt es unter [Troubleshooting](Troubleshooting#hydraulische-überwachung-warten-oder-gesperrt).

---

# 15. Beschädigte gespeicherte Daten

Sind die gespeicherten Daten beschädigt oder widersprüchlich, überschreibt die Integration sie nicht. Alarm und Absperranforderung bleiben vorsichtshalber bestehen, betroffene Alarme lassen sich nicht quittieren oder zurücksetzen. Ist die Datei nicht lesbar, schaltet die Integration beides ein, auch wenn vorher kein Alarm lief. Eine Ventil-Automation kann dann das Wasser absperren. Unter *Reparaturen* erscheint „Sicherheitszustand muss wiederhergestellt werden“.

Die Dateien liegen im versteckten Ordner `.storage` im Konfigurationsverzeichnis von Home Assistant. So stellst du den Zustand wieder her:

1. Bewahre die beschädigte Datei auf.
2. Stoppe Home Assistant.
3. Stelle eine geprüfte, vollständige Sicherung wieder her.
4. Starte Home Assistant.

Hat Home Assistant die Datei als `water_leak_detection.runtime.<entry_id>.corrupt.<Zeit>` beiseitegelegt und gibt es keine Sicherung, stoppst du Home Assistant und verschiebst diese Kopie aus `.storage` an einen anderen Ort. Alarme, Quittierungen und Lerndaten gehen dabei verloren.
