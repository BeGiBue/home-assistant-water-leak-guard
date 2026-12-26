# Installation und Konfiguration

## Voraussetzungen

- Home Assistant 2026.9.0 oder neuer
- ab Home Assistant 2026.11 der eingebaute Marketplace, auf 2026.9 und 2026.10 HACS
- mindestens ein kompatibler Durchflusssensor
- optional ein Sensor für den kumulierten Gesamtverbrauch
- für Benachrichtigungen die Companion App von Home Assistant mit einem registrierten Dienst `notify.mobile_app_*`

## Installation über den Marketplace

Die Integration steht im offiziellen Katalog des Marketplace.

1. Im Marketplace öffnen und installieren:

   [![Im Marketplace öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=BeGiBue&repository=home-assistant-water-leak-guard&category=integration)

   Ohne Button: *Einstellungen → Marketplace*, nach „Water Leak Guard“ suchen. Vor Home Assistant 2026.11 führt derselbe Button zu HACS.
2. Home Assistant neu starten, wenn der Marketplace unter *Reparaturen* dazu auffordert.
3. *Einstellungen → Geräte & Dienste → Integration hinzufügen* öffnen.
4. Nach „Wasserwächter“ suchen und die Einrichtung starten.

## Ersteinrichtung

### 1. Messquellen

Es gibt zwei Wege: einzelne Entitäten direkt auswählen oder ein Gerät in Home Assistant auswählen und die passenden Sensoren daraus erkennen lassen.

Erforderlich ist der Durchflusssensor. Der Sensor für den Gesamtverbrauch ist optional.

Kommt der Durchfluss über MQTT, muss jedes Telegramm die Messzeit mit Zeitzone im Feld `timestamp` enthalten. Bei wmbusmeters ist das so. Fehlt das Feld, bleibt die Leckerkennung gesperrt. Die Einrichtung warnt dann einmal. Mit erneutem Absenden lässt sich der Sensor trotzdem übernehmen.

Außerdem bei MQTT-Zählern:

- Setze beim Durchflusssensor `force_update: true`. Sonst kommen gleiche Werte nacheinander nicht an, und ein Alarm endet womöglich nicht.
- Vermeide ein kurzes `expire_after`. Jede Unterbrechung lässt die Ruhezeit bis zum Ende eines Alarms neu beginnen.

Die Integration ändert deine MQTT-Einstellungen nicht selbst.

### 2. Benachrichtigungsempfänger

Schon bei der Einrichtung kannst du ein oder mehrere Companion-Geräte hinzufügen. Pro Gerät legst du fest:

- Anzeigename
- Dienst `notify.mobile_app_*`
- passender `device_tracker.*`
- kritische Meldung bei Rohrbruch (ja oder nein)
- kritische Meldung bei externem Leck (ja oder nein)
- globale Quittierung zuhause erlaubt (ja oder nein)
- externen Reset zuhause erlaubt (ja oder nein, standardmäßig nein)

Die Einrichtung lässt sich auch ohne Empfänger abschließen.

Ein fest montiertes Wanddisplay ohne Companion App (zum Beispiel TouchKio) legst du unter *Konfigurieren → Benachrichtigungsempfänger → Wanddisplay hinzufügen* an. Dazu gehören ein Name, die Kopplung und die Häkchen „Globales Quittieren“ und „Externer Reset“. Die Kopplung ist Pflicht: entweder ein eigener Kiosk-Benutzer ohne Adminrechte, den sonst kein Empfänger nutzt, oder die einzelne Anmeldung des Kiosk-Geräts. Ein Wanddisplay bekommt keine Benachrichtigungen und gilt immer als zuhause. Die Anleitung steht unter [Wanddisplay mit TouchKio](Wanddisplay-TouchKio).

Ein fest montiertes iPad oder Tablet mit Companion App legst du als normalen Empfänger an. Es bekommt dann Benachrichtigungen. Für „Global quittieren“ muss sein Device Tracker `home` melden. Nutzt du es nur im Browser und ohne Benachrichtigungen, passt der Empfänger „Wanddisplay“.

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

Die Einstellungen stehen in Abschnitten zum Aufklappen, jede mit einer Erklärung und ihrem Standardwert:

- Slow Leak, Low Flow, High Flow und Rohrbruch: Grenzen, Erkennungs- und Resetzeiten
- Absperrung: welche Alarme die Absperranforderung einschalten
- Lernmodell: Lernfenster und bekanntes Normalmaximum
- Bypass und Messung

Seltene Feineinstellungen sind ausgeblendet, zum Beispiel Rohrdurchmesser, statischer Druck und die Feinwerte der Low-Flow-Stabilität. Sie wirken weiter. Hast du eine davon geändert, siehst du sie und kannst sie zurückstellen. Danach verschwindet sie wieder.

Die Funktion „Neu konfigurieren“ von Home Assistant für die Messquellen wird ebenfalls unterstützt.

## High-Flow-Bypass

Der High-Flow-Bypass ist für geplanten Verbrauch gedacht, zum Beispiel einen Pool befüllen oder den Garten bewässern, auch mit Tropfbewässerung.

Er unterdrückt Slow Leak, Low Flow und High Flow. Burst Leak und externe Lecksensoren melden weiter. Ein anderes Leck unter der Burst-Grenze bleibt in dieser Zeit unbemerkt. Wähle die Dauer deshalb nicht länger als nötig.

Der Bypass läuft immer nach einer festen Zeit ab. Er kann also nicht versehentlich dauerhaft aktiv bleiben.

## Sprache

Die Integration folgt der Sprache von Home Assistant. Bei `de` erscheinen unter anderem Integrationstitel (Wasserwächter), Gerätename, Entitätsnamen, Zustände, Konfigurationsdialoge, Aktionen und die Pushtexte der Companion App auf Deutsch. Der englische Name ist Water Leak Guard.

## Nach Änderungen

Die Konfigurationsbereiche nutzen die vorhandenen Wege für Update und Neuladen. Reine Änderungen an Empfängern wirken sofort, ohne laufende Erkennungstimer zurückzusetzen.

Nach einem Update startest du Home Assistant vollständig neu. Der Marketplace meldet das unter *Reparaturen* und kann den Neustart dort selbst auslösen.

## Low-Flow-Stabilität in den Experteneinstellungen

Low Flow hat zwei Wege zur Aktivierung, beide im Band 150 l/h ≤ Durchfluss < statische High-Schwelle (Standard 600 l/h):

- Lang anhaltender Low Flow: Der normale Weg über 60 Minuten bleibt das Sicherheitsnetz, auch bei wechselndem Verbrauch.
- Besonders gleichmäßiger Low Flow: Standardmäßig eingeschaltet. Früherkennung nach 30 Minuten zusammenhängender bestätigter Low-Evidenz, wenn das letzte 15-Minuten-Fenster stabil ist.

Gleichmäßigkeit ist ein zusätzlicher Hinweis auf einen offenen Wasserhahn. Für die Erkennung von Low Flow ist sie keine Voraussetzung.

Referenz ist der zeitgewichtete Median M. Die Toleranz beträgt `max(20 l/h, 0,10 × M)`. Mindestens 90 % der bestätigten Fensterzeit müssen innerhalb von `M ± Toleranz` liegen. Median und Anteil werden nach bestätigter Intervalldauer gewichtet und nicht nach Anzahl der Meldungen. Das älteste Intervall wird an der Fenstergrenze anteilig gekürzt. Die erste Meldung einer neuen Kette liefert null Sekunden. Häufigere Meldungen bekommen kein zusätzliches Gewicht. Die Abtastrate begrenzt aber weiterhin, welche Schwankungen sichtbar werden.

Jede echte Messung unter der Low-Schwelle löscht die Stabilitätsserie sofort, auch im Bereich 20 bis 149 l/h und bei kurzen Pausen. 15 Minuten stabil, 30 Sekunden Pause und weitere 15 Minuten stabil ergeben also keinen Frühalarm. Der normale Low-Fortschritt folgt weiter seinen eigenen Regeln. Vollständig zurückgesetzt wird Low erst nach 3 Minuten bestätigter Ruhe unter 20 l/h: bei 179 Sekunden noch nicht, bei 180 Sekunden schon. Ausdrücklich gespeicherte Resetzeiten wie 7 Minuten bleiben erhalten.

High verwirft die Low-Stabilität. Die bestehende Übernahme von Low zu High bleibt erhalten. Unknown, unavailable und ungültige Werte unterbrechen die Stabilität. Die erste Meldung nach der Rückkehr liefert null Sekunden Evidenz. Der normale bestätigte Low-Fortschritt bleibt beim Ausfall derselben Quelle erhalten. Interne Ticks liefern keine Evidenz. Ungleichmäßigkeit beendet kein bereits aktives Low. Dafür gilt weiter die physische Ruhe- und Resetbedingung. Die Stabilitätshistorie ist flüchtig und wird nach einem Neustart neu aufgebaut. Aktive Ereignisse werden unverändert wiederhergestellt.

Sichtbar ist nur der Schalter. Die übrigen Werte erscheinen nur, wenn sie vom Standard abweichen.

| Option | Standard |
|---|---|
| `low_stability_enabled` | eingeschaltet |
| `low_stability_early_minutes` | 30 min |
| `low_stability_window_minutes` | 15 min |
| `low_stability_relative_percent` | 10 % |
| `low_stability_absolute_lph` | 20 l/h |
| `low_stability_required_percent` | 90 % |

Bei eingeschalteter Stabilität muss das Fenster positiv und höchstens so lang wie die Früherkennung sein. Die Früherkennung muss kürzer sein als die normale Low-Erkennungszeit. Bei ausgeschalteter Stabilität blockiert diese Zeitregel das Speichern nicht. Gespeicherte Zeiten bleiben erhalten und werden beim Wiedereinschalten erneut geprüft. Toleranzen müssen positiv sein. Der Anteil muss größer als 0 und höchstens 100 % sein. Zusätzliche Entitäten entstehen nicht.

Nur fehlende Stabilitätszeiten werden abgeleitet, und zwar für Oberfläche und Laufzeit gleich: `Früherkennung = min(30, normale Low-Zeit / 2)` Minuten und `Fenster = min(15, resultierende Früherkennung / 2)` Minuten. Abgerundet wird auf die Auflösung der Oberfläche von 0,1 Minuten, mindestens 0,1 Minuten. Fehlt nur das Fenster, berücksichtigt die Ableitung eine ausdrücklich gesetzte Früherkennungszeit. Ausdrücklich gespeicherte Zeiten, die davon abweichen, werden nie überschrieben. Ab der kleinsten zulässigen normalen Low-Zeit von 1 Minute bleiben die abgeleiteten Zeiten gültig.

| Normale Low-Zeit | Abgeleitete Früherkennung | Abgeleitetes Fenster |
|---|---:|---:|
| 10 min | 5 min | 2,5 min |
| 20 min | 10 min | 5 min |
| 30 min | 15 min | 7,5 min |
| 60 min | 30 min | 15 min |

## Burst-Basis und externe Lecksensoren

Standard für die Burst-Basis sind 3.500 l/h. Ein gespeicherter Wert bleibt erhalten. Prüfe den Wert und den Sicherheitsabstand zum normalen Maximalverbrauch.

Unter Konfigurieren kannst du mehrere externe `binary_sensor` hinzufügen und verwalten. Jede Quelle trägt standardmäßig zur Absperranforderung bei. Das Recht, externe Melder zurückzusetzen, ist je Empfänger standardmäßig aus. Einzelheiten zu Home-Zone und defekten Sensoren stehen unter [Externe Lecksensoren](Externe-Lecksensoren).
