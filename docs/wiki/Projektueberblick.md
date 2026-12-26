# Projektüberblick

> Stand: Version 3.1.4 vom 28. November 2026. F02, F08 und F04 V3 sind umgesetzt. Externe Lecksensoren werden unterstützt (F04-FSR-H01 ist seit 2.0.0 behoben, siehe [F04 V3](F04-V3)). Ältere Versions- und Korrekturrunden sind als historisch gekennzeichnet.

## Identität

| Eigenschaft | Wert |
|---|---|
| Deutscher Name | Wasserwächter |
| Englischer Name | Water Leak Guard |
| Technische Domain | `water_leak_detection` |
| Plattform | Home Assistant (ab 2026.9.0) |
| Integrationstyp | Service-Integration |
| Aktueller Release | 3.1.4 (stabil) |
| Mitgelieferte Karte | Dashboard-Karte, gleiche Versionsnummer wie die Integration |
| Repository | `BeGiBue/home-assistant-water-leak-guard` |
| Verteilung | offizieller Katalog des Marketplace (bis Home Assistant 2026.10 HACS) |
| Fokus | Backend-Integration |
| Sprache | folgt der Sprache von Home Assistant. Deutsch und Englisch sind enthalten |

## Problemstellung

Ein einzelner Grenzwert reicht für eine brauchbare Lecksuche nicht aus.

7 l/h sind in einem Haushalt wenig. Über Stunden deuten sie aber eindeutig auf einen dauerhaften Verlust hin. 600 l/h können beim Duschen oder beim Befüllen einer Badewanne normal sein und werden erst über lange Zeit auffällig. Ein plötzlicher Sprung auf mehrere tausend Liter pro Stunde ist eine ganz andere Gefahrenklasse.

Der Wasserwächter behandelt diese Fälle deshalb als vier unabhängige Zustandsautomaten mit eigenen Regeln. Ein einzelner Alarm mit vier Schwellen wäre zu grob.

## Messquellen

### Erforderlich: Durchfluss

Die Integration braucht einen Durchflusssensor. Intern rechnet sie jeden unterstützten Wert in Liter pro Stunde (l/h) um. Typische unterstützte Einheiten sind l/h, l/min, l/s, m³/h, m³/min und m³/s.

### Optional: kumulierter Gesamtverbrauch

Ein Sensor für den Gesamtverbrauch ist optional, aber empfohlen. Intern rechnet die Integration ihn in Liter um. Er verbessert vor allem das Ereignisvolumen, die Mengenbewertung bei High Flow und die Ereignisstatistik.

Ohne Gesamtverbrauch schätzt die Integration das Volumen aus Durchfluss und Zeit.

## Referenzinstallation

Ausgelegt wurde die Integration unter anderem für ein typisches Haus mit diesen Werten:

- Hausanschluss etwa DN25 (1")
- statischer Druck etwa 3,5 bar
- Durchflusssensor mit einer effektiven Auflösung von etwa 1 l/h

Diese Werte sind keine Voraussetzung. Rohrdurchmesser und Druck lassen sich in den Experteneinstellungen anpassen.

## Funktionsblöcke

Der Wasserwächter besteht aus sechs Schichten:

1. Messwerterfassung und Normalisierung
2. Zustandsautomaten für die Leckageklassen
3. Adaptives Lernmodell
4. Hydraulische Plausibilisierung
5. Alarmierung und Quittierung
6. Anforderung zum Absperren (Water Shut Off)

## Leitprinzipien

### Erkennung ist nicht Quittierung

Hat jemand einen Alarm gesehen, ist das Wasserproblem damit nicht verschwunden. Eine Quittierung wirkt deshalb nicht auf den Detektor.

### Water Shut Off ist nicht Alarmstatus

Die Anforderung zum Absperren ist eine eigene Sicherheitsentscheidung. Sie kann aktiv bleiben, obwohl eine Benachrichtigung quittiert wurde.

### Burst hat Vorrang

Der High-Flow-Bypass darf einen Burst Leak nicht unterdrücken.

### Lernen darf Gefahren nicht normalisieren

Alarme und Zeiten mit High-Flow-Bypass fließen nicht als normales Verhalten ins Lernmodell ein. Hohe normale Spitzen können die Rohrbruch-Grenze nur nach mehrfacher Bestätigung anheben.

### Unbekannt ist nicht null

Einen nicht verfügbaren Durchflusssensor wertet die Integration nie als 0 l/h. So kann ein Sensorausfall keinen aktiven Alarm zurücksetzen.

## Priorität der Detektoren

Sind mehrere Detektoren gleichzeitig aktiv, bestimmt die höchste Klasse den sichtbaren Gesamtstatus:

`Slow Leak < Low Flow < High Flow < Burst Leak`

Die niedrigeren Detektoren bleiben intern aktiv. Ihre physische Ursache ist nicht zwingend verschwunden, nur weil gerade mehr Wasser fließt.

## Versionsentwicklung

### 0.1: Kern

Messquellen, Slow, Low, High und Burst, Entitäten und Events, High-Flow-Bypass, Anforderung zum Absperren, Persistenz.

### 0.2: Benachrichtigungen

Mehrere Companion-Empfänger, persönliche Stummschaltung, globale Quittierung, Autorisierung über die Home-Zone, stationäre Geräte zuhause, erneute Alarmierung bei der Heimkehr.

### 0.3: Adaptives Modell

Kontinuierliches Lernmodell, Confidence-Stufen, Kurz- und Langzeitreferenzen, hydraulische Plausibilisierung, statische High- und adaptive Burst-Grenzen, Burst-Erkennung über einen schnellen Anstieg des Durchflusses.

### 2.0.0: erster stabiler Stand mit allen Funktionen

Version 2.0.0 vom 15. Oktober 2026 brachte die hydraulische Erkennung (Slow, Low, High, Burst), die Benachrichtigungen, die mitgelieferte [Dashboard-Karte](Dashboard-Karte) mit Gerätekopplung und Wanddisplay und externe Lecksensoren. Die frühere Einschränkung der Betas auf Installationen ohne externe Sensoren entfiel, weil F04-FSR-H01 behoben war.

### 3.x: HACS-Katalog und Pflege

- 3.0.0 (24. Oktober 2026): Aufnahme in den offiziellen HACS-Katalog. Integration, Paket und Karte tragen seitdem dieselbe Versionsnummer. Konfigurationen, Entitäten und Karten blieben kompatibel.
- 3.0.5: Lauffähig unter Home Assistant 2026.11. Ein MQTT-Telegramm ohne das Feld, das das `value_template` liest, gilt nicht mehr als Messung.
- 3.1.0: Diagnosedaten zum Herunterladen, übersetzte Fehlermeldungen der Dienste, Rückfragen direkt in der Karte.
- 3.1.1 und 3.1.2: Die Karte lässt das Dashboard beim Neuzeichnen nicht mehr nach oben springen.
- 3.1.4: Die Reparatur „Lerndaten sicher neu gestartet“ lässt sich über „Beheben“ dauerhaft erledigen.

Alle Einzelheiten stehen im [CHANGELOG](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/CHANGELOG.md).

## Betriebsstand

Die Integration betätigt selbst kein Ventil. Sie wurde nicht auf jeder echten Hardware geprüft.

Die folgenden beiden Abschnitte sind historisch.

### Betriebsstand Beta.3 (historisch)

PR #15 lieferte Logo, Bildmaterial und eine vorbereitete manuelle Lovelace-Karte 0.1.0. PR #16 behob die verzögerte erste MQTT-Messung. PR #17 ergänzte die hydraulische Überwachung mit den Zuständen Aktiv, Warte auf Messung und Gesperrt. Diese Zustände sind unabhängig von Alarmen. Gesperrt bleibt als nutzbarer Sensorzustand sichtbar. Bestehende ACTIVE-Ereignisse und Beiträge zur Absperranforderung bleiben erhalten. Siehe [Entitäten](Home-Assistant-Schnittstellen) und [Diagnose](Troubleshooting).

Die Beta war auf hydraulische Erkennung und Benachrichtigungen beschränkt. Externe Sensoren oder gespeicherte externe Alarmdatensätze waren ausgenommen. F04-FSR-H01 (beschädigte gespeicherte Daten konfigurierter externer Melder) ist seit 2.0.0 behoben. Die Softwaretests und der erfolgreiche Hydrus-Neustart mit Beta.3, den der Benutzer am 14. Oktober 2026 bestätigt hat, sind getrennte Nachweise. Der Einzeltest belegt nicht alle Ausfall- und Neustartszenarien. Siehe auch die [Kartendokumentation](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/docs/CARD.md).

### Betriebsstand 2.0.0-beta.1 (historisch)

Seit 2.0.0-beta.1 lädt die Integration die [Dashboard-Karte](Dashboard-Karte) mit. Die Karte zeigt Alarm und hydraulische Überwachung getrennt. Gekoppelten Geräten bietet sie Stummschalten, globale Quittierung und den Reset externer Melder an, jeweils nur, wenn das Backend es erlaubt. Erkennung, Alarm- und Absperrlogik blieben unverändert. Externe Lecksensoren gehörten damals noch nicht zum Umfang der Beta.
