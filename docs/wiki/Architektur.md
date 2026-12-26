# Architektur und Datenfluss

## Überblick

Der Wasserwächter ist bewusst als Backend-Integration gebaut. Die Sicherheitslogik liegt vollständig in Home Assistant und nicht in einer Lovelace-Karte.

Vereinfachter Datenfluss:

```text
Durchflusssensor ─┐
                  ├─> Normalisierung ─> Manager ─> Detection Engine
Gesamtverbrauch ──┘                       │              │
                                         │              ├─> Leck-Events
                                         │              ├─> Alarmstatus
                                         │              └─> Shut-Off-Request
                                         │
                                         ├─> Adaptive Learner
                                         ├─> Hydraulikmodell
                                         ├─> Notification Controller
                                         ├─> HA-Entitäten
                                         └─> Persistenter Store
```

## 1. Manager

Der `WaterLeakManager` koordiniert eine eingerichtete Instanz zur Laufzeit. Er übernimmt diese Aufgaben:

- Zustände der Quellsensoren in Home Assistant lesen
- Messwerte normalisieren
- Detektoren ausführen
- statische High-Grenzen und adaptive Burst-Grenzen berechnen
- sichere Episoden an das Lernmodell übergeben
- Home-Assistant-Events erzeugen
- den High-Flow-Bypass verwalten
- den Laufzeitzustand speichern und wiederherstellen
- die Entitäten aktualisieren

### Wann ausgewertet wird

Die Auswertung läuft bei jeder Zustandsänderung eines konfigurierten Quellsensors. Zusätzlich läuft sie alle 10 Sekunden.

Diese internen Ticks prüfen Steuerungen und den Status der Quellen. Messevidenz liefern sie nicht. Nur echte, frische und gültige Messungen bestätigen Erkennungs- oder Ruheintervalle.

## 2. Detection Engine

Die Detection Engine ist weitgehend unabhängig von Home Assistant. Sie bildet vier getrennte Zustandsautomaten ab: Slow Leak, Low Flow, High Flow und Burst Leak.

Jeder Automat kennt drei Phasen: `idle`, `monitoring` und `active`.

### Monitoring und Active

`monitoring` heißt: Es gibt verdächtige Messwerte, aber die Bestätigung über Zeit oder Menge steht noch aus.

`active` heißt: Der Detektor hat seine Erkennungsbedingung bestätigt und erzeugt ein Ereignis mit eigener Event-ID.

Diese Trennung verhindert, dass ein kurzer normaler Verbrauch sofort als Leckage gemeldet wird.

## 3. Event-IDs

Beim Übergang auf `active` erzeugt jeder Detektor eine eindeutige Ereignis-ID, sinngemäß `slow_leak_20261006T123456_a1b2c3`.

Quittierungen hängen immer an genau dieser Event-ID. Endet die physische Situation und tritt sie später wieder auf, entsteht eine neue Event-ID und damit ein neuer Alarmzyklus.

## 4. Messwertnormalisierung

Der Kern arbeitet unabhängig von der Einheit des Quellsensors. Intern rechnet er den Durchfluss in l/h und das Volumen in Litern.

Leicht negativer Durchfluss bis -20 l/h ist Rauschen im Stillstand und zählt als 0. Kleinere und nicht endliche Durchflusswerte sind ungültige Messungen. Sie zählen nie als Durchfluss 0 oder als Beleg für Ruhe. Bestätigte Leckagen bleiben erhalten.

## 5. Verhalten bei Sensorausfall

Meldet der Durchflusssensor `unknown` oder `unavailable` oder lässt sich sein Wert nicht sinnvoll umrechnen, passiert Folgendes:

- Die Quelle gilt als nicht verfügbar.
- Bestätigter Fortschritt im Monitoring von Slow, Low und High derselben Quelle bleibt erhalten (seit Round7). Unbestätigte Burst-Kandidaten und die Low-Stabilität werden unterbrochen.
- Laufende Ruhe- und Resetfenster werden verworfen.
- Bereits bestätigte `active`-Ereignisse bleiben aus Sicherheitsgründen aktiv.
- Die aktuelle unvollständige Lern-Episode wird verworfen.

Der Grund: Fehlende Messwerte beweisen keinen Durchfluss von 0 l/h.

## 6. Volumenberechnung

Mit einem Sensor für den kumulierten Gesamtverbrauch berechnet die Engine das Ereignisvolumen bevorzugt aus dessen Differenz. Ohne ihn integriert sie den Durchfluss über die Zeit.

Nach längeren Ausfällen von Home Assistant integriert sie nicht beliebig viel Volumen rückwirkend. Große Zeitlücken werden begrenzt.

## 7. Adaptive Grenzwerte

Slow und Low verwenden bewusst statische Bänder. High verwendet eine statische Grenze, Burst kann adaptive Grenzwerte verwenden.

So kann ein gelerntes hohes Maximum des Haushalts den Low-Flow-Bereich nicht ungewollt nach oben verschieben.

## 8. Notification Controller

Der Notification Controller ist von der Detection Engine getrennt. Er verwaltet:

- konfigurierbare Companion-Empfänger
- persönliche Stummschaltungen pro Ereignis
- die globale Quittierung
- die Prüfung der Home-Zone
- die erneute Benachrichtigung bei der Heimkehr
- die Erinnerungen bei Rohrbruch und externen Lecks
- kritische Meldungen bei Rohrbruch und externen Lecks

Einen Detektor zurücksetzen kann er nicht.

## 9. Water-Shut-Off-Schicht

Die Engine berechnet aus allen aktiven Detektoren und ihrer konfigurierten Zuordnung eine unabhängige Anforderung zum Absperren (wahr oder falsch). Diese stellt sie als Binärsensor in Home Assistant bereit.

Das Ventil steuert in der aktuellen Version bewusst eine Home-Assistant-Automation außerhalb der Integration.

## 10. Persistenz

Gespeichert werden unter anderem:

- der Laufzeitzustand der Detektoren
- Event-ID und Startzeit
- Quittierungszustände
- das Ende des High-Flow-Bypass
- zugelassene Lernwerte

Eine unvollständige Lern-Episode wird nicht gespeichert. Eine vor einem Neustart nur teilweise beobachtete Episode ist keine vertrauenswürdige Grundlage für „normales Verhalten“.

## Betriebszustand ohne zweiten Detektor

`WaterLeakManager.hydraulic_monitoring_status` spiegelt die vorhandenen Entscheidungen zu Annahme, Ausschluss und Neubindung (Rebind). Der flüchtige Diagnosegrund beginnt mit `waiting_for_measurement`. Nach einer akzeptierten Messung lautet er `verified_measurement`, bei `_suspend_source()` der konkrete Ausschlussgrund. Aktiv setzt zusätzlich `source_available` voraus.

Die Anzeige steuert weder Evidenz noch Detektor und wird nicht als eigener Sicherheitszustand gespeichert. Sensorupdates nutzen dieselben Listener des Managers. Eine neue Polling-Schleife oder ein eigenes MQTT-Abonnement gibt es dafür nicht.

Nach dem Wiederherstellen aus dem Store bindet die Integration MQTT einmal an den Setupbeginn, der vor dem Store-Zugriff erfasst wurde. `max(gespeicherte Grenze, Setupbeginn)` erhält strengere Grenzen. Die erste gültige Messung liefert null Sekunden. Siehe [Betrieb](Persistenz-und-Betrieb) und [Sensorattribute](Home-Assistant-Schnittstellen).
