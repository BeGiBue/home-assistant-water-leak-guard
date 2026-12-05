# Installation und Konfiguration

## Voraussetzungen

- Home Assistant 2026.9.0 oder neuer
- HACS (empfohlen)
- mindestens ein kompatibler Durchflusssensor
- optional ein Sensor für den kumulierten Gesamtverbrauch
- für Benachrichtigungen die Companion App von Home Assistant mit einem registrierten Dienst `notify.mobile_app_*`

## Installation über HACS

Die Integration steht im offiziellen HACS-Katalog.

1. In HACS nach „Water Leak Guard“ suchen und herunterladen.
2. Home Assistant neu starten.
3. *Einstellungen → Geräte & Dienste → Integration hinzufügen* öffnen.
4. Nach „Wasserwächter“ suchen und die Einrichtung starten.

### Umstieg von einem benutzerdefinierten Repository

Vor Version 3.0.0 lief die Installation über ein benutzerdefiniertes Repository. So stellst du auf den Katalog um:

1. Im HACS-Katalog nach „Water Leak Guard“ suchen. Das Repository muss `BeGiBue/home-assistant-water-leak-guard` sein.
2. Unter *HACS → Benutzerdefinierte Repositories* nur den Eintrag entfernen.
3. Die Integration nicht deinstallieren, weder in HACS noch unter Geräte & Dienste.
4. HACS aktualisieren und prüfen, ob die bestehende Installation und angebotene Updates sichtbar sind.
5. Konfiguration, Entitäten, Automationen und Dashboards mit `custom:water-leak-guard-card` bleiben, wie sie sind. Updates installierst du wie gewohnt. Danach Home Assistant neu starten und Browser oder App vollständig neu laden.

Version 3.0.0 markiert die Aufnahme in den Katalog. Eine Umstellung von Konfiguration oder Dashboards ist dafür nicht nötig.

## Ersteinrichtung

### 1. Messquellen

Es gibt zwei Wege: einzelne Entitäten direkt auswählen oder ein Gerät in Home Assistant auswählen und die passenden Sensoren daraus erkennen lassen.

Erforderlich ist der Durchflusssensor. Der Sensor für den Gesamtverbrauch ist optional.

### 2. Benachrichtigungsempfänger

Schon bei der Einrichtung kannst du ein oder mehrere Companion-Geräte hinzufügen. Pro Gerät legst du fest:

- Anzeigename
- Dienst `notify.mobile_app_*`
- passender `device_tracker.*`
- Critical-Alarm bei Burst (ja oder nein)
- globale Quittierung zuhause erlaubt (ja oder nein)
- stationäres, vertrauenswürdiges Gerät zuhause (ja oder nein)

Die Einrichtung lässt sich auch ohne Empfänger abschließen.

## Konfiguration später öffnen

Die Konfiguration ist nicht auf die Einrichtung beschränkt. Unter *Einstellungen → Geräte & Dienste → Integrationen → Wasserwächter → Konfigurieren* gibt es unter anderem diese Bereiche:

### Messquellen

Durchflusssensor oder optionalen Gesamtverbrauch ändern.

### Benachrichtigungsempfänger

Empfänger hinzufügen, bearbeiten oder entfernen. „Zurück zur Konfiguration“ führt ins Hauptmenü.

Beim Speichern bleibt der Dialog offen:

- Hinzufügen, Bearbeiten und Entfernen führen zurück zur Empfängerübersicht.
- Messquellen und Experteneinstellungen führen zurück zur Hauptübersicht.
- Das X oben links beendet den Options-Dialog.

Die Empfängerübersicht zeigt bewusst nur die Anzeigenamen. Die technischen IDs von `notify.*` und `device_tracker.*` stehen dort nicht.

### Experteneinstellungen

Hier liegen unter anderem:

- Grenzen der Detektoren
- Erkennungs- und Resetzeiten
- High-Flow-Bypass
- Lernfenster
- manuell bekanntes Normalmaximum
- Rohrdurchmesser und statischer Druck
- adaptive Multiplikatoren
- Zuordnung der Detektoren zur Absperranforderung

Die Funktion „Neu konfigurieren“ von Home Assistant für die Messquellen wird ebenfalls unterstützt.

## High-Flow-Bypass

Der High-Flow-Bypass ist für geplante hohe Verbräuche gedacht, zum Beispiel einen Pool befüllen, länger den Garten bewässern oder bewusst viel Wasser entnehmen.

Er unterdrückt nur High Flow. Slow Leak, Low Flow und Burst Leak bleiben aktiv.

Der Bypass läuft immer nach einer festen Zeit ab. Er kann also nicht versehentlich dauerhaft aktiv bleiben.

## Sprache

Die Integration folgt der Sprache von Home Assistant. Bei `de` erscheinen unter anderem Integrationstitel (Wasserwächter), Gerätename, Entitätsnamen, Zustände, Konfigurationsdialoge, Aktionen und die Pushtexte der Companion App auf Deutsch. Der englische Name ist Water Leak Guard.

## Nach Änderungen

Die Konfigurationsbereiche nutzen die vorhandenen Wege für Update und Neuladen. Reine Änderungen an Empfängern wirken sofort, ohne laufende Erkennungstimer zurückzusetzen.

Nach einem Update über HACS startest du Home Assistant vollständig neu, wenn HACS das verlangt.

## Low-Flow-Stabilität in den Experteneinstellungen (F08)

Low Flow hat zwei Wege zur Aktivierung, beide im Band 150 l/h ≤ Durchfluss < statische High-Schwelle (Standard 600 l/h):

- Lang anhaltender Low Flow: Der normale Weg über 60 Minuten bleibt das Sicherheitsnetz, auch bei wechselndem Verbrauch.
- Besonders gleichmäßiger Low Flow: Standardmäßig eingeschaltet. Früherkennung nach 30 Minuten zusammenhängender bestätigter Low-Evidenz, wenn das letzte 15-Minuten-Fenster stabil ist.

Gleichmäßigkeit ist ein zusätzlicher Hinweis auf einen offenen Wasserhahn. Für die Erkennung von Low Flow ist sie keine Voraussetzung.

Referenz ist der zeitgewichtete Median M. Die Toleranz beträgt `max(20 l/h, 0,10 × M)`. Mindestens 90 % der bestätigten Fensterzeit müssen innerhalb von `M ± Toleranz` liegen. Median und Anteil werden nach bestätigter Intervalldauer gewichtet und nicht nach Anzahl der Meldungen. Das älteste Intervall wird an der Fenstergrenze anteilig gekürzt. Wie in F05 gehört die bestätigte Intervallzeit zur aktuellen gültigen Meldung. Die erste Meldung einer neuen Kette liefert null Sekunden. Häufigere Meldungen bekommen kein zusätzliches Gewicht. Die Abtastrate begrenzt aber weiterhin, welche Schwankungen sichtbar werden.

Jede echte Messung unter der Low-Schwelle löscht die Stabilitätsserie sofort, auch im Bereich 20 bis 149 l/h und bei kurzen Pausen. 15 Minuten stabil, 30 Sekunden Pause und weitere 15 Minuten stabil ergeben also keinen Frühalarm. Der normale Low-Fortschritt folgt weiter seinen eigenen Regeln. Vollständig zurückgesetzt wird Low erst nach 3 Minuten bestätigter Ruhe unter 20 l/h: bei 179 Sekunden noch nicht, bei 180 Sekunden schon. Ausdrücklich gespeicherte Resetzeiten wie 7 Minuten bleiben erhalten.

High verwirft die Low-Stabilität. Die bestehende Übernahme von Low zu High bleibt erhalten. Unknown, unavailable und ungültige Werte unterbrechen die Stabilität. Die erste Meldung nach der Rückkehr liefert null Sekunden Evidenz. Seit Round7 bleibt der normale bestätigte Low-Fortschritt beim Ausfall derselben Quelle erhalten. Interne Ticks liefern keine Evidenz. Ungleichmäßigkeit beendet kein bereits aktives Low. Dafür gilt weiter die physische Ruhe- und Resetbedingung. Die Stabilitätshistorie ist flüchtig und wird nach einem Neustart neu aufgebaut. Aktive Ereignisse werden unverändert wiederhergestellt.

| Option | Standard |
|---|---|
| `low_stability_enabled` | eingeschaltet |
| `low_stability_early_minutes` | 30 min |
| `low_stability_window_minutes` | 15 min |
| `low_stability_relative_percent` | 10 % |
| `low_stability_absolute_lph` | 20 l/h |
| `low_stability_required_percent` | 90 % |

Bei eingeschalteter Stabilität muss das Fenster positiv und höchstens so lang wie die Früherkennung sein. Die Früherkennung muss kürzer sein als die normale Low-Erkennungszeit. Bei ausgeschalteter Stabilität blockiert diese Zeitregel das Speichern nicht. Gespeicherte Zeiten bleiben erhalten und werden beim Wiedereinschalten erneut geprüft. Toleranzen müssen positiv sein. Der Anteil muss größer als 0 und höchstens 100 % sein. Zusätzliche Entitäten entstehen nicht.

Nur fehlende Stabilitätszeiten werden abgeleitet, und zwar für Oberfläche und Laufzeit gleich: `Früherkennung = min(30, normale Low-Zeit / 2)` Minuten und `Fenster = min(15, resultierende Früherkennung / 2)` Minuten. Abgerundet wird auf die Auflösung der Oberfläche von 0,1 Minuten, mindestens 0,1 Minuten. Fehlt nur das Fenster, berücksichtigt die Ableitung eine ausdrücklich gesetzte Früherkennungszeit. Ausdrücklich gespeicherte Zeiten werden nie überschrieben. Ab der kleinsten zulässigen normalen Low-Zeit von 1 Minute bleiben die abgeleiteten Zeiten gültig.

| Normale Low-Zeit | Abgeleitete Früherkennung | Abgeleitetes Fenster |
|---|---:|---:|
| 10 min | 5 min | 2,5 min |
| 20 min | 10 min | 5 min |
| 30 min | 15 min | 7,5 min |
| 60 min | 30 min | 15 min |

## F04 V3: Upgrade und externe Quellen

Wurden die Experteneinstellungen nie gespeichert, gilt eine Burst-Basis von 3.500 l/h. Ein gespeicherter Wert bleibt erhalten, auch die 2.000 l/h, die 1.1.0 beim Speichern der Optionen abgelegt hat. Prüfe den Wert und den Sicherheitsabstand zum normalen Maximalverbrauch.

Beim Upgrade werden alte gemeinsame Lerndaten unter Quarantäne gestellt. Die wirksame Burst-Schwelle kann dadurch sinken. Ein tatsächliches Upgrade der Lerndaten erzeugt einen Reparaturhinweis in Home Assistant. Aktive Alarme, Quittierungen, Empfänger und Optionen bleiben erhalten.

Unter Konfigurieren kannst du mehrere externe `binary_sensor` hinzufügen und verwalten. Jede Quelle trägt standardmäßig zur Absperranforderung bei. Das Recht, externe Melder zurückzusetzen, ist je Empfänger standardmäßig aus. Einzelheiten zu Migration, Home-Zone und defekten Sensoren stehen unter [F04 V3](F04-V3).

## Upgrade auf die aktuelle Version

Vor dem Update ein vollständiges Backup von Home Assistant erstellen, einschließlich `.storage/` mit dem Laufzeitspeicher `.storage/water_leak_detection.runtime.<entry_id>`. Dann in HACS aktualisieren, Home Assistant neu starten und Browser oder Companion App neu laden.

- Von 2.0.x oder 3.x: Konfiguration, Entitäten, Kopplungen und Karten bleiben unverändert.
- Von 1.1.0: Alte Lerndaten werden unter Quarantäne gestellt. Ein Reparaturhinweis („Lerndaten sicher neu gestartet“) erklärt das. Seit 3.1.4 löscht „Beheben“ → „Absenden“ die Quarantäne-Reste und entfernt den Hinweis dauerhaft. Wurden die Experteneinstellungen nie gespeichert, gilt Burst 3.500 l/h (siehe oben). Die Karte fügst du über *Karte hinzufügen → Water Leak Guard* ein. Eine alte manuelle Ressource `/local/water-leak-guard-card.js` entfernst du.
- Von einer 2.0.0-Beta: Kopplungen, Empfänger und Wanddisplays bleiben erhalten. Externe Lecksensoren sind nicht mehr ausgeschlossen (F04-FSR-H01 behoben). Unter *Ressourcen* erscheint der Eintrag „water-leak-guard-card loader“. Diesen nicht löschen.

Danach `storage_recovery_required` prüfen (soll `false` sein) und die hydraulische Überwachung ansehen.

Die folgenden Abschnitte zu den Betas sind historisch.

## Upgrade auf Beta.3 und optionale Karte (historisch)

Die Veröffentlichung von 1.2.0-beta.3 installierte nichts in einem laufenden Home Assistant. Vorgehen: Konfiguration und Store sichern, in HACS Beta-Versionen aktivieren, Beta.3 herunterladen und Home Assistant neu starten. Danach die installierte Version und die neue Entität „Hydraulische Überwachung“ am Gerät der Integration prüfen. Config Entry und Laufzeitdatei nicht löschen, um eine Sperre zu umgehen.

## Upgrade auf 2.0.0-beta.1 und Dashboard-Karte (historisch, Kopplung und Wanddisplay gelten weiter)

Vorgehen damals: Konfiguration und Store sichern, in HACS Beta-Versionen aktivieren, 2.0.0-beta.1 herunterladen und Home Assistant neu starten. Die Karte wird danach automatisch geladen (*Karte hinzufügen → Water Leak Guard*). Eine früher manuell eingetragene Ressource `/local/water-leak-guard-card.js` und die Datei in `<config>/www/` entfernen.

Für Alarmaktionen in der Karte wählst du beim Empfänger des jeweiligen Geräts die Kopplung: *Konfigurieren → Benachrichtigungsempfänger → Empfänger bearbeiten → Kopplung für die Dashboard-Karte*.

- Standard ist „👤 Name“ (Benutzer). Das gilt für jede App- und Browser-Anmeldung dieses Benutzers und übersteht eine Neuanmeldung. Auch ein Laptop-Browser dieses Benutzers erhält damit die Rechte. „Zuhause“ kommt vom Tracker des Empfängers.
- „🔑 Name – App/Browser“ koppelt genau eine Anmeldung und hat Vorrang. Das passt zum Beispiel für ein iPad mit anderen Rechten als das Telefon desselben Benutzers.

Das Feld ändert keine andere Einstellung des Empfängers. Bestehende Kopplungen an eine Anmeldung gelten weiter.

Ein fest montiertes Wanddisplay ohne Companion App (zum Beispiel TouchKio) legst du unter *Konfigurieren → Benachrichtigungsempfänger → Wanddisplay hinzufügen* an. Dazu gehören ein Name, die Kopplung und die Häkchen „Globales Quittieren“ und „Externer Reset“. Die Kopplung ist Pflicht: entweder ein eigener Kiosk-Benutzer ohne Adminrechte, den sonst kein Empfänger nutzt, oder die einzelne Anmeldung des Kiosk-Geräts. Ein Wanddisplay bekommt keine Benachrichtigungen und gilt immer als zuhause. Details stehen unter [Dashboard-Karte – Wanddisplay](Dashboard-Karte#wanddisplay--touchkio), die vollständige Anleitung unter [Wanddisplay mit TouchKio](Wanddisplay-TouchKio).

Externe Lecksensoren werden seit 2.0.0 unterstützt. In den Betas waren sie ausgeschlossen.
