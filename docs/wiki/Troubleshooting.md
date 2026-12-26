# Fehlerbilder und Troubleshooting

## 1. Integration erscheint nach der Installation über den Marketplace nicht

Prüfen:

1. „Water Leak Guard“ steht unter *Einstellungen → Marketplace → Installiert* (vor Home Assistant 2026.11 in HACS).
2. Home Assistant wurde vollständig neu gestartet.
3. Das Verzeichnis `<config>/custom_components/water_leak_detection` ist vorhanden.
4. In den Logs von Home Assistant nach `water_leak_detection` suchen.

---

# 1. Durchflusssensor wird abgelehnt

Der Sensor braucht eine unterstützte Einheit für Durchfluss, typisch l/h, l/min, l/s, m³/h, m³/min oder m³/s. Bei einem Sensor ohne verständliche Einheit rät die Integration nicht.

Seit 3.1.0 nennt die Warnung zu ungültigen Durchflusswerten im Log den Rohwert und die Einheit. Sie erscheint höchstens einmal pro Stunde.

---

# 2. Kein Sensor für den Gesamtverbrauch vorhanden

Der Gesamtverbrauch ist optional. Die Erkennung funktioniert auch ohne ihn. Das Volumen eines Ereignisses schätzt die Integration dann aus Durchfluss und Zeit.

---

# 3. Keine Benachrichtigungsempfänger auswählbar

Prüfen:

- Die Companion App von Home Assistant ist eingerichtet.
- Ein Dienst `notify.mobile_app_*` existiert.
- Ein passender `device_tracker.*` existiert.

Empfänger lassen sich bei der Ersteinrichtung und später unter *Konfigurieren → Benachrichtigungsempfänger* verwalten.

---

# 4. „Für alle quittieren“ fehlt

Die Schaltfläche erscheint nur, wenn der Empfänger global quittieren darf und sein Tracker gerade `home` meldet. Beim Tippen prüft das Backend das erneut.

---

# 5. Globale Quittierung wird abgelehnt

Prüfen:

- Ist der richtige Tracker ausgewählt?
- Meldet der Tracker genau `home`?
- Darf der Empfänger global quittieren?
- Ist das Ereignis noch aktiv?
- Wurde der Empfänger inzwischen aus der Integration entfernt?

Ein Gerät außerhalb der Home-Zone kann weiterhin nur sich selbst stummschalten.

---

# 6. Alarm ist quittiert, aber weiter rot und aktiv

Das ist so gewollt. Eine Quittierung beendet nur weitere Benachrichtigungen im jeweiligen Umfang. Der Detektor bleibt aktiv, bis seine physische Resetbedingung erfüllt ist. Siehe [Leckageklassen und Erkennungslogik](Leckageklassen-und-Erkennungslogik) und [Alarmstufen und Quittierung](Alarmstufen-und-Quittierung).

---

# 7. Der High-Flow-Bypass unterdrückt einen Alarm nicht

Der Bypass unterdrückt Slow Leak, Low Flow und High Flow. Burst Leak und externe Lecksensoren bleiben immer aktiv. Prüfe sonst, ob der Bypass schon abgelaufen ist.

---

# 8. Burst wird trotz Bypass ausgelöst

Das ist ausdrücklich gewollt. Ein geplatzter Schlauch beim Befüllen eines Pools soll weiterhin erkannt werden.

---

# 9. Gelernter Maximaldurchfluss wirkt unplausibel

Prüfe den gelernten Maximaldurchfluss, die Lernzuverlässigkeit, die Lernabdeckung, die High-Flow-Schwelle, die wirksame Burst-Grenze, das manuell bekannte Maximum sowie Rohrdurchmesser und Druck.

Löst die eingeschaltete gelernte Rohrbruch-Grenze bei normalem Verbrauch aus, schalte „Gelernte Rohrbruch-Grenze verwenden“ wieder aus.

Bei Bedarf setzt `water_leak_detection.reset_learning` das Lernmodell zurück.

---

# 10. Sensor wird unavailable

Unavailable gilt nicht als 0. Die Folgen:

- Monitoring kann verworfen werden.
- Aktive Lecks bleiben bestehen.
- Die Resetzeit läuft nicht auf unbekannter Evidenz weiter.
- Die laufende Lern-Episode wird verworfen.

Dauert der Ausfall länger als 1 Stunde, erscheint unter *Reparaturen* der Hinweis „Seit längerer Zeit keine Messung“, und die Karte wird gelb. Dasselbe gilt, wenn ein MQTT-Zähler mit `force_update: true` 1 Stunde lang nichts sendet. Andere Sensoren dürfen 24 Stunden schweigen, weil manche nur bei Änderungen melden.

Alle eingerichteten Handys bekommen dazu einmal je Ausfall eine Nachricht. Mehrere Ausfälle innerhalb von 5 Minuten kommen zusammen in einer Nachricht. Bei einem nicht verfügbaren Sensor wird sie nach einem Neustart nicht wiederholt. Erst wenn der Sensor wieder da war und erneut ausfällt, kommt die nächste. Meldet dein Zähler nur bei Änderungen, kann sie auch nach einem Tag ohne Wasserverbrauch kommen. Das ist dann normal.

Für externe Lecksensoren gilt dasselbe: Ist einer 1 Stunde lang nicht erreichbar, erscheint „Externer Lecksensor nicht erreichbar“, und die Handys bekommen eine Nachricht. Steht der Sensor auf „unbekannt“, etwa weil er nach einem Neustart noch nichts gemeldet hat, dauert es 24 Stunden.

> Achtung: Manche Batteriesensoren zeigen auch mit leerer Batterie weiter „trocken“ an. Das kann der Wasserwächter nicht erkennen. Überwache bei solchen Sensoren zusätzlich den Batteriestand.

---

## Hinweis „Benachrichtigung nicht möglich“

Der Benachrichtigungsdienst eines Empfängers fehlt in Home Assistant, meist nach einem Handywechsel. Bei einem Leck bekäme dieses Gerät keine Nachricht. Öffne *Konfigurieren → Benachrichtigungsempfänger*, bearbeite den Empfänger und wähle den Dienst und den Device Tracker des neuen Handys.

---

# 11. Water Shut Off bleibt trotz Quittierung aktiv

Das ist richtig. Die Absperranforderung hängt von den aktiven Detektoren und ihrer Zuordnung zum Absperren ab. Die Quittierung gehört zur Alarmierung und ändert diese Entscheidung nicht.

---

# 12. Debug-Logging und Diagnosedaten

Für die Fehlersuche vorübergehend:

```yaml
logger:
  default: info
  logs:
    custom_components.water_leak_detection: debug
```

Nach der Fehlersuche das Debug-Logging wieder entfernen.

Seit 3.1.0 lassen sich Diagnosedaten auf der Seite der Integration herunterladen. Tokens und Namen sind darin geschwärzt.

---

# 13. Fehler melden

Issues bitte unter `https://github.com/BeGiBue/home-assistant-water-leak-guard/issues` melden. Hilfreich sind:

- Version von Home Assistant
- Version des Wasserwächters
- Entitäts-IDs und Einheiten der Quellen
- relevante Einstellungen
- ein Auszug aus dem Log oder die Diagnosedaten
- Schritte, mit denen sich der Fehler wiederholen lässt

Keine Zugangstokens oder Geheimnisse posten.

## Reparatur „MQTT-Nullmeldungen werden möglicherweise unterdrückt“ nach wmbusmeters 3.1.0

Beobachtet mit dem Add-on von wmbusmeters 3.1.0 für Home Assistant. Das Add-on erzeugt die MQTT-Discovery jetzt automatisch aus dem Treiber. Den Durchflusssensor veröffentlicht es ohne `force_update`, und zwar bei jedem Start neu. Eine selbst veröffentlichte Discovery mit `force_update: true` wird dabei überschrieben. Der Wasserwächter zeigt dann die Reparatur „MQTT-Nullmeldungen werden möglicherweise unterdrückt“ und kann einen Low-Flow-Alarm nicht sicher zurücksetzen. Entität, `unique_id`, Einheit und das JSON-Feld `timestamp` bleiben gleich. Die Messherkunft ist davon nicht betroffen.

Lösung, geprüft mit einem Diehl Hydrus (Treiber `hydrus`):

1. In der Konfiguration des Add-ons „Enable mqtt discovery“ ausschalten, speichern und das Add-on neu starten.
2. Die Discovery des Durchflusssensors noch einmal mit `"force_update": true` veröffentlichen (*Einstellungen → Geräte & Dienste → MQTT → Konfigurieren → Ein Paket veröffentlichen*). Verwende das konkrete Topic, zum Beispiel `homeassistant/sensor/wmbusmeters/<Zähler-ID>_flow_m3h/config` (ohne `#`), schalte Retain ein und übernimm die bisherige Payload plus `"force_update": true`. Das Feld für die Payload wertet Templates aus. Schließe den gesamten JSON-Text deshalb in `{% raw %}` und `{% endraw %}` ein, sonst wird das `value_template` ausgewertet.
3. Das Add-on erneut starten und prüfen, dass die retained Nachricht `force_update: true` behält und die Reparatur nicht wiederkommt.

Bei ausgeschalteter Discovery legt das Add-on neue oder geänderte Sensoren nicht mehr automatisch an. Vorhandene retained Discovery-Nachrichten bleiben gültig. Nach jedem Update von wmbusmeters oder des Add-ons die Reparaturen erneut prüfen.

## Hydraulische Überwachung: Warten oder Gesperrt

1. Nach Download und Neustart von Home Assistant die installierte Version prüfen. Ein Release allein installiert nichts. Die Entität am Gerät der Integration auswählen.
2. Bei „Warte auf Messung“ die Durchflussquelle prüfen und eine echte, frische und gültige Meldung abwarten. Eine ausdrückliche Ablehnung oder Nichtverfügbarkeit muss Gesperrt ergeben.
3. Bei „Gesperrt“ Zustand, `reason`, `source_entity_id`, `source_available`, `mqtt_provenance_status`, `last_valid_measurement` und `observation_age_seconds` sichern. Der Zeitstempel ist die letzte gültige Meldung in Home Assistant, das Alter ist monoton. Nullwerte sind keine Ersatzmessung. Der Sensor bleibt bei einer Sperre verfügbar.
4. Im Gesamtstatus `measurement_diagnostics` lesen: tatsächlicher Timeout, `mqtt_measurement_provenance.admission_since`, `force_update` und `expire_after` von MQTT und der Fortschritt beim Low-Reset. Fehlende Telegramme bedeuten nie Nullverbrauch.
5. Die MQTT-Payload des Durchflusses und den originalen `timestamp` mit Zeitzone prüfen. `force_update: true` erlaubt neue gleichbleibende Meldungen, macht alte Wiederholungen aber nicht neu. Attribute des Gesamtverbrauchs ersetzen die Herkunft des Durchflusses nicht. Seit 3.0.5 gilt ein Telegramm ohne das Feld, das das `value_template` liest, nicht als Messung (`measurement_field_missing`).

`original_measurement_missing` kann auch auf Probleme bei der Auflösung von Entität, Topic oder Adapter oder auf ungültiges JSON hinweisen. Die allgemeine Reparaturmeldung beweist keine einzelne Ursache. Bei `pre_startup_measurement` vergleichst du mit der Grenze aus Start oder Ausfall. Bei Gründen zu Wiederholung oder retained Nachrichten prüfst du die originalen Nachrichten. Bei Zeitstempeln aus der Zukunft oder zu alten Messungen prüfst du die Uhr des Senders und die von Home Assistant. Die Uhr des Senders darf höchstens 5 Minuten nachgehen und 2 Sekunden vorgehen. `clock_changed` erscheint kurz, nachdem die Systemuhr korrigiert wurde. Die nächste gültige Messung setzt die Überwachung fort. Meldet Home Assistant „Daten können nicht gespeichert werden“, prüfst du, ob der Speicher voll, schreibgeschützt oder defekt ist. Lecks werden in dieser Zeit weiter erkannt. Auch bei `verified_original_measurement` lohnt der Blick auf die aktuelle Anzeige und `reason`, denn ein späterer Ausfall kann die Quelle sperren.

Ein gesperrter oder quittierter Alarm ist keine physische Entwarnung. Aktiver Alarm und Absperranforderung bleiben nach ihren eigenen Regeln bestehen. Die Event-IDs für Dauer und Benachrichtigungen getrennt prüfen. Bei einer Reparatur wegen beschädigter Daten die Datei aufbewahren und eine geprüfte Sicherung nutzen. Nicht löschen.

## Bestätigter Befund beim Neustart und seine Einordnung

Am 14. Oktober 2026 bestätigte der Benutzer nach einem Neustart von Home Assistant mit installierter Beta.3 und echtem Hydrus-Zähler: kein Fehlalarm, keine Reparaturmeldung, zunächst 11 Sekunden „Gesperrt“, danach automatisch „Aktiv“ und `verified_original_measurement`. Dieser Neustarttest ist bestanden. Den Hardwaretest hat Codex nicht selbst durchgeführt.

Die kurze Sperre passt zur vorsichtigen Freigabe der Quelle und ist für sich kein Fehlalarm. Einen unbekannten technischen Grund liefert sie nicht nach, und zusätzliche Logs oder Messwerte wurden nicht übergeben. 11 Sekunden sind keine garantierte Dauer, kein eingestellter Timeout und kein Maßstab, nach dem jede Installation freigegeben sein muss. Nicht alle Szenarien für MQTT, Neustart oder Ausfall sind damit geprüft. Den vollständigen Befund beschreibt [Persistenz und Betrieb](Persistenz-und-Betrieb#vom-benutzer-bestätigter-hydrus-neustarttest).
