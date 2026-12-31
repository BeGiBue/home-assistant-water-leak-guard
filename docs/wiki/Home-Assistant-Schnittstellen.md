# Home-Assistant-Schnittstellen

Diese Seite beschreibt, was der Wasserwächter in Home Assistant sichtbar macht und was sich automatisieren lässt.

Die technische Domain lautet `water_leak_detection`. Die sichtbaren deutschen Namen folgen der eingestellten Sprache von Home Assistant.

---

# 1. Gerät

Jeder Config Entry erzeugt ein Gerät „Wasserwächter“ mit dem Hersteller „BeGiBue“. Das Gerät bündelt die Entitäten der jeweiligen Instanz.

---

# 2. Sensoren

## Status

Gesamtstatus der Erkennung. Mögliche Zustände:

- Bereit
- Messquelle nicht verfügbar
- Slow Leak wird geprüft
- Low Flow wird geprüft
- High Flow wird geprüft
- Burst Leak wird geprüft
- Slow Leak
- Low Flow
- High Flow
- Burst Leak
- Externes Leck

Sind mehrere Detektoren gleichzeitig aktiv, zeigt der Status die höchste aktive Klasse.

Die Zusatzattribute enthalten unter anderem die Durchfluss- und die Gesamtverbrauchsquelle, die Verfügbarkeit der Quellen, überfällige Messungen (`measurement_overdue`), die aktive Event-ID, den aktiven Detektor, die globale Quittierung, die stummgeschalteten Empfänger, den High-Flow-Bypass, die Aktivierung von Slow und Low und die internen Zustände der Detektoren. Große Diagnoseattribute zeichnet der Recorder seit 3.1.0 nicht mehr auf.

## Hydraulische Überwachung

Der Sensor `hydraulic_monitoring_status` am Gerät der Integration bleibt auch bei einer Sperre verfügbar. Seine Unique-ID ist `<config-entry-id>_hydraulic_monitoring_status`. Die Entitäts-ID lässt sich umbenennen.

| Intern | Deutsch | Englisch | Bedeutung |
|---|---|---|---|
| `active` | Aktiv | Active | Der Manager hat die Messquelle freigegeben. |
| `waiting_for_measurement` | Warte auf Messung | Waiting for measurement | Die erste Messung nach Start oder Quellenwechsel fehlt noch. Eine Sperre wurde nicht festgestellt. |
| `blocked` | Gesperrt | Blocked | Quelle oder Auswertung ist ausgeschlossen. Der Grund steht in den Attributen. |

„Kein Alarm“ und „Aktiv“ sind verschiedene Aussagen. `blocked` ist keine Quittierung und beendet weder einen aktiven Alarm noch einen Beitrag zur Absperrung. Die Entität selbst bleibt bei einer Sperre verfügbar, solange die Integration funktioniert.

| Attribut | Zeitbasis und Bedeutung |
|---|---|
| `reason` | Letzte konkrete Entscheidung des Managers. |
| `source_entity_id` | Konfigurierte Durchfluss-Entität. |
| `source_available` | Vorhandener Freigabewert des Managers. Bei einer Neubindung kann er kurz noch die alte Quelle beschreiben, während die Anzeige korrekt wartet. |
| `mqtt_provenance_status` | Prüfung der Herkunft. Zusammen mit dem aktuellen Zustand und `reason` lesen. |
| `last_valid_measurement` | Zeitstempel der letzten gültigen Meldung in Home Assistant, nicht der originale Zeitstempel des Funktelegramms. Er wird live angezeigt, aber nicht im Verlauf gespeichert. |
| `observation_age_seconds` | Monotones Alter der Beobachtung. Fehlende Werte bleiben leer. |

Weitere Diagnosen stehen im Gesamtstatus unter `measurement_diagnostics`, darunter `mqtt_measurement_provenance.admission_since` und der Fortschritt beim Low-Reset (siehe [Fehlersuche](Troubleshooting)). Die Anzeige folgt nur der bestehenden Logik des Managers. Persönliche Stummschaltung und globale Quittierung haben keinen Einfluss darauf.

## Aktueller Durchfluss

Normalisierter Durchfluss in l/h. Dieser Sensor dient der Diagnose.

## Dauer des aktiven Ereignisses

Dauer des aktiven Ereignisses mit der höchsten Priorität in Sekunden.

## Volumen des aktiven Ereignisses

Wasserverbrauch seit Beginn des aktiven Ereignisses mit der höchsten Priorität in Litern.

## Restzeit High-Flow-Bypass

Verbleibende Zeit des Bypass in Sekunden. Attribute: aktiv (ja oder nein) und Endzeitpunkt.

## Gelernter Maximaldurchfluss

Robuste aktuelle Normalreferenz des Lernmodells. Attribute: Kurzzeitreferenz, Langzeitreferenz, Anzahl der Lernwerte, abgedeckte Tage, Lernfenster und Confidence.

## Lernzuverlässigkeit

Zustände: Unzureichend gelernt, Lernen aktiv, Zuverlässig gelernt.

## Lernabdeckung

Anzahl der Tage, die durch zugelassene Lernwerte abgedeckt sind.

## Hydraulischer Referenzdurchfluss

Hydraulische Plausibilitätsreferenz zur Diagnose. Sie ist kein exaktes physikalisches Maximum.

## High-Flow-Schwelle

Eingestellter statischer Grenzwert für High.

## Effektive Burst-Leak-Grenze

Die gerade verwendete absolute Burst-Grenze. Ist die gelernte Rohrbruch-Grenze eingeschaltet, steht hier diese. Die Attribute zeigen zusätzlich die Normalreferenz, die hydraulische Referenz und den Hinweis, dass das Hydraulikmodell nur einen Rahmen zur Plausibilität liefert.

## Gelernte Rohrbruch-Grenze

Vorschlag aus eurem normalen Verbrauch, `unknown` bis genug gelernt ist. Attribute: `status` (`learning`, `trial`, `active`, `not_needed`), frühester Zeitpunkt, Beginn des Probebetriebs, frühestes Selbsteinschalten (`switches_on_from`) sowie Anzahl und Zeitpunkt der Alarme, die sie im Probebetrieb ausgelöst hätte.

---

# 3. Binärsensoren

## Leckalarm

`on`, sobald mindestens ein Detektor `active` ist. Eine Quittierung ändert diesen Zustand nicht.

## Absperranforderung

`on`, sobald mindestens ein aktiver Detektor laut Konfiguration Water Shut Off anfordert. Diese Entität ist bewusst von der Quittierung entkoppelt.

---

# 4. Schalter

- Slow-Leak-Erkennung: schaltet nur den Slow-Leak-Detektor ein oder aus.
- Low-Flow-Erkennung: schaltet nur den Low-Flow-Detektor ein oder aus.
- High-Flow-Bypass: startet oder beendet den zeitlich begrenzten Bypass für Slow Leak, Low Flow und High Flow. Burst bleibt immer aktiv.
- Gelernte Rohrbruch-Grenze verwenden: wechselt vom Probebetrieb zur gelernten Grenze und zurück. Einschalten geht nur im Probebetrieb. Nach 14 Tagen ohne Probealarm schaltet er sich selbst ein. Schaltest du ihn aus, bleibt er aus.

---

# 5. Zahlenfeld

## Dauer High-Flow-Bypass

Standarddauer für einen Bypass, der über den Schalter gestartet wird. Bereich: 1 bis 1440 Minuten.

---

# 6. Aktionen

| Aktion | Zweck |
|---|---|
| `water_leak_detection.start_high_flow_bypass` | Bypass starten. Optional `config_entry_id` und `duration_minutes`. Mit nur einer geladenen Instanz kann `config_entry_id` entfallen |
| `water_leak_detection.cancel_high_flow_bypass` | Bypass beenden |
| `water_leak_detection.reset_learning` | Die Lernwerte und die gelernte Rohrbruch-Grenze löschen |
| `water_leak_detection.acknowledge_event` | Ein Ereignis für einen berechtigten Empfänger zuhause quittieren |
| `water_leak_detection.external_reset` | Einen externen Melder berechtigt zurücksetzen (siehe [Externe Lecksensoren](Externe-Lecksensoren)) |
| `water_leak_detection.request_external_reset_action` | Eine frische Aktion zum Zurücksetzen anfordern, ohne eine Quittierung aufzuheben |

Seit 3.1.0 erscheinen Fehlermeldungen der Aktionen übersetzt in der Sprache von Home Assistant.

---

# 7. Events

| Event | Bedeutung |
|---|---|
| `water_leak_detection_event_started` | Leckage gestartet |
| `water_leak_detection_event_ended` | Alarm beendet: durch die Resetbedingung, den Start des Bypass, das Ausschalten der Erkennung oder bei externen Sensoren durch „trocken“ oder einen Reset. Das Event beweist nicht, dass die Ursache behoben ist |
| `water_leak_detection_shutoff_requested` | Absperranforderung gestartet |
| `water_leak_detection_shutoff_cleared` | Absperranforderung beendet |
| `water_leak_detection_acknowledged` | Quittierung angenommen, mit den Scopes `device` und `global` |
| `water_leak_detection_ack_rejected` | Quittierung abgelehnt |

Die typische Payload von `event_started` enthält Config-Entry-ID, Typ, Event-ID, Phase, Durchfluss, Volumen, Startzeit, Erkennungszeit und Grund. Bei Burst kann der Grund zum Beispiel `absolute_flow` oder `rapid_rise` sein.

Gründe für eine abgelehnte Quittierung sind unter anderem ein ungültiger Empfänger oder ein ungültiges Token, ein nicht mehr aktives Ereignis, eine für diesen Empfänger nicht erlaubte globale Quittierung und ein Gerät, das nicht zuhause ist.

---

# 8. Aktions-IDs der Companion App

Aktionen in Benachrichtigungen enthalten intern Config-Entry-ID, Event-ID, Empfänger-ID, ein zufälliges Token und die Art der Aktion. So lässt sich die Antwort einem bestimmten Gerät und einem bestimmten Ereignis zuordnen. Seit 3.1.0 vergleicht die Integration das Token des Empfängers zeitkonstant.

Die interne Aktions-ID ist keine öffentlich zugesagte Schnittstelle und sollte nicht von Hand nachgebaut werden.

---

# 9. Konfiguration und Diagnose

Die Konfiguration ist vollständig über die Oberfläche von Home Assistant erreichbar. Unter Konfigurieren gibt es die Bereiche Messquellen, Benachrichtigungsempfänger, externe Lecksensoren und Experteneinstellungen. Zusätzlich unterstützt die Integration „Neu konfigurieren“ für die Messquellen.

Seit 3.1.0 lassen sich Diagnosedaten über die Seite der Integration herunterladen. Tokens und Namen sind darin geschwärzt.

---

# 10. Sprache

Oberfläche und Benachrichtigungen verwenden die Sprache von Home Assistant: auf Deutsch „Wasserwächter“, auf Englisch „Water Leak Guard“. Technische IDs bleiben unabhängig von der Sprache.

## Externe Lecksensoren

*Konfigurieren → Externe Lecksensoren* verwaltet mehrere `binary_sensor` ohne YAML, einschließlich Bearbeiten, Entfernen und Beitrag zur Absperrung. Empfänger bekommen die getrennte Berechtigung zum Zurücksetzen. Die Dienste `external_reset` und `request_external_reset_action` verwenden die aktuellen Bindungen an das Ereignis und die Autorisierung über „zuhause“. `request_external_reset_action` fordert nur eine frische Aktion an und hebt keine Quittierung auf.

Status, Alarm und Absperranforderung fassen alle Ereignisse zusammen. Die Attribute zeigen externe Quellen mit laufendem Alarm (`ACTIVE`) oder nach einem Reset (`RESET_WAITING_FOR_OFF`), hydraulische Alarme und die Beiträge zur Absperranforderung. Ein Diagnosesensor zeigt das getrennt bestätigte Langzeitmaximum. Alle Regeln stehen unter [Externe Lecksensoren](Externe-Lecksensoren).

## Dashboard-Karte und Kartenbefehle

Die Integration stellt die Karte selbst bereit (`/water_leak_detection/water-leak-guard-card.js`, als Frontend-Modul geladen). Bedienung und Kopplung beschreibt die Seite [Dashboard-Karte](Dashboard-Karte).

Für die Karte registriert die Integration WebSocket-Befehle. Alle nehmen optional `config_entry_id` an, nötig bei mehreren Instanzen. Die Identität ergibt sich ausschließlich aus der Anmeldung der Verbindung und ihrem Benutzer. Ist genau diese Anmeldung bei einem Empfänger hinterlegt, gilt dieser Empfänger. Sonst gilt der Empfänger, der mit dem Benutzer gekoppelt ist („Kopplung für die Dashboard-Karte“). Long-Lived-Tokens zählen nie. Empfänger-Token und Reset-Nonce verlassen nie den Server.

| Befehl | Felder | Wirkung | Prüfung beim Ausführen |
|---|---|---|---|
| `water_leak_detection/session` | – | Auskunft: `paired`, `recipient_id`, `recipient_name`, `home`, `tracker_entity`, `can_global_ack`, `can_external_reset` | nur Anzeige |
| `water_leak_detection/mute` | `event_id` | nur dieses Gerät stummschalten | gekoppelt, Ereignis aktiv, überall möglich |
| `water_leak_detection/acknowledge` | `event_id` | globale Quittierung | Berechtigung, Device Tracker `home`, Ereignis aktiv, vor der Bestätigung gespeichert |
| `water_leak_detection/external_reset` | `event_id`, `source_id`, `source_generation` | externes Leck zurücksetzen | Berechtigung, `home`, genaue Bindung an das Ereignis, gespeichert |

Fehlercodes: `not_paired`, `not_home`, `not_allowed`, `event_not_active`, `not_committed`, `rejected`, `instance_not_found`, `mute_not_applicable`. Die Kopplung prüft der Manager innerhalb seiner Schreibsperre erneut.

Für hydraulische Alarme gibt es keinen Befehl. Sie enden, wenn der Durchfluss die Ruhebedingung erfüllt. Slow und Low enden außerdem beim Ausschalten des Detektors, Slow, Low und High beim Start des Bypass (die Karte fragt dann nach). Burst endet nur physisch.

Die Dienste `water_leak_detection.acknowledge_event` und `water_leak_detection.external_reset` bleiben unverändert. Sie verlangen ihre Bindungen an Token oder Nonce, und die Karte ruft sie nicht auf.
