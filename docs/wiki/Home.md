# Wasserwächter: Projekt-Wiki

Der Wasserwächter (englisch Water Leak Guard) ist eine Custom-Integration für Home Assistant. Sie erkennt auffällige Wasserverbräuche und mögliche Leckagen.

Dieses Wiki beschreibt den stabilen Stand 3.1.4 vom 28. November 2026. Die mitgelieferte Dashboard-Karte trägt dieselbe Versionsnummer. F02, F08 und F04 V3 sind umgesetzt, und externe Lecksensoren werden unterstützt (F04-FSR-H01 ist seit 2.0.0 behoben). Die Release-Geschichte steht unter [Entwicklung und Release](Entwicklung-und-Release).

> Wichtig: Die technische Domain bleibt `water_leak_detection`. Der sichtbare deutsche Name ist Wasserwächter.

## Ziel des Projekts

Der Wasserwächter wertet einen vorhandenen Durchflusssensor aus. Er entscheidet, ob ein Wasserverbrauch noch zu normalem Haushaltsverhalten passt oder ob ein Leck oder ein gefährlicher Wasserverlust vorliegen kann.

Dabei behandelt er vier Situationen getrennt:

1. Slow Leak: sehr kleiner, dauerhafter Verlust
2. Low Flow: mäßiger Durchfluss, der ungewöhnlich lange anhält
3. High Flow: ungewöhnlich hoher, aber möglicherweise berechtigter Verbrauch
4. Burst Leak: massiver oder sehr plötzlich einsetzender Wasserverlust

Außerdem trennt die Integration streng zwischen vier Fragen:

- Erkennung: Was ist physisch noch aktiv?
- Alarmierung: Wer soll informiert werden?
- Quittierung: Wer hat den Alarm gesehen, und für wen soll er verstummen?
- Water Shut Off: Soll eine externe Absperrung angefordert werden?

Diese Trennung ist eine der wichtigsten Sicherheitsentscheidungen des Projekts.

## Navigation

### Einstieg und Architektur

- [Projektüberblick](Projektueberblick)
- [Architektur und Datenfluss](Architektur)
- [Installation und Konfiguration](Installation-und-Konfiguration)

### Erkennung und Sicherheitslogik

- [Leckageklassen und Erkennungslogik](Leckageklassen-und-Erkennungslogik)
- [Alarmstufen und Quittierung](Alarmstufen-und-Quittierung)
- [Water Shut Off](Water-Shut-Off)
- [Adaptives Lernen und Hydraulik](Adaptives-Lernen-und-Hydraulik)
- [Designentscheidungen und Sicherheitsinvarianten](Designentscheidungen)
- [F04 V3: Burst, Langzeitlernen, Migration und externe Sensoren](F04-V3)

### Home Assistant

- [Entitäten, Aktionen und Events mit hydraulischer Überwachung](Home-Assistant-Schnittstellen)
- [Dashboard-Karte: Anzeige, Gerätekopplung und Alarmaktionen](Dashboard-Karte)
- [Wanddisplay mit TouchKio: Anleitung Schritt für Schritt](Wanddisplay-TouchKio)
- [Persistenz und Neustartverhalten](Persistenz-und-Betrieb)
- [Fehlerbilder und Troubleshooting (Warten und Gesperrt)](Troubleshooting)

### Entwicklung

- [Entwicklung, Tests und Release](Entwicklung-und-Release)

## Die fünf zentralen Fragen

### Was bedeutet welche Leckageklasse?

Die Definition der vier Klassen steht unter [Leckageklassen und Erkennungslogik](Leckageklassen-und-Erkennungslogik).

### Wie wird eine Leckage erkannt?

Für jede Klasse sind Messbereich, Zeitbedingungen, Resetbedingungen und die Begründung der Logik dokumentiert.

### Welche Alarmstufen gibt es, und wie funktioniert die Quittierung?

Das erklärt [Alarmstufen und Quittierung](Alarmstufen-und-Quittierung): persönliche Stummschaltung, globale Quittierung, Prüfung der Home-Zone und das Verhalten bei der Rückkehr nach Hause.

### Wie funktioniert Water Shut Off?

Siehe [Water Shut Off](Water-Shut-Off). Die Anforderung zum Absperren ist bewusst nicht an eine Quittierung gekoppelt.

### Warum bleibt ein Alarm stehen?

Jede aktive Erkennung endet nur durch ihre physische Resetbedingung. Eine Quittierung beendet nie die Erkennung. Die Gründe und Resetbedingungen stehen bei den einzelnen Leckageklassen und unter [Designentscheidungen](Designentscheidungen).

## Sicherheitsgrundsatz

Der Wasserwächter ist ein Backend für Erkennung und Entscheidung. Er kann das Risiko eines unbemerkten Wasserverlusts senken. Schäden vermeiden kann er nicht garantieren.

Ein Ventil steuert die Integration nicht selbst. Sie stellt stattdessen eine unabhängige Anforderung zum Absperren bereit. Diese lässt sich in Home Assistant gezielt mit einer vorhandenen Ventil- oder Schaltentität automatisieren.

## Alarm und Überwachung getrennt beurteilen

Die hydraulische Überwachung zeigt Aktiv, Warte auf Messung oder Gesperrt. „Kein Alarm“ beweist nicht, dass die Messfreigabe funktioniert. Umgekehrt beendet Gesperrt keinen bereits bestätigten ACTIVE-Alarm. Einzelheiten stehen unter [Sensor und Attribute](Home-Assistant-Schnittstellen).

Die [Dashboard-Karte](Dashboard-Karte) wird mit der Integration geladen. Sie zeigt Alarm und Überwachung getrennt und bietet gekoppelten Geräten die Alarmaktionen an, die das Backend gerade erlaubt.

Am 14. Oktober 2026 bestätigte der Benutzer einen erfolgreichen Neustart des Hydrus-Zählers mit installierter Beta.3. Es gab keinen Fehlalarm und keine Reparaturmeldung. Die Überwachung war 11 Sekunden gesperrt und danach automatisch aktiv mit `verified_original_measurement`. Das war kein Hardwaretest durch Codex, und eine Startdauer ist nicht garantiert. Siehe [Befund und Grenzen](Persistenz-und-Betrieb#vom-benutzer-bestätigter-hydrus-neustarttest).
