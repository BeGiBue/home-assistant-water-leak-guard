# Architektur und Datenfluss

Der Wasserwächter läuft vollständig in Home Assistant. Erkennung und Alarme funktionieren auch ohne die Dashboard-Karte.

```text
Durchflusssensor ──┐
                   ├─> Prüfung der Messwerte ─> Erkennung ─┬─> Alarmstatus und Events
Gesamtverbrauch ───┘                                       ├─> Benachrichtigungen
                                                           ├─> Absperranforderung
Externe Lecksensoren ──────────────────────────────────────┘
```

## Die Teile im Überblick

| Teil | Aufgabe |
|---|---|
| Messwerte | rechnet Durchfluss in l/h und Mengen in Liter um und verwirft ungültige Werte |
| Erkennung | prüft Slow Leak, Low Flow, High Flow und Burst Leak unabhängig voneinander |
| Lernmodell | lernt den normalen Verbrauch und beeinflusst nur die Burst-Grenze |
| Benachrichtigungen | informiert die Empfänger, verwaltet Stummschaltung und Quittierung |
| Absperranforderung | meldet, dass abgesperrt werden soll. Das Ventil steuert deine eigene Automation |
| Speicher | erhält Alarme, Quittierungen und Lernwerte über einen Neustart |

## Wann ausgewertet wird

Die Auswertung läuft bei jeder neuen Meldung der Messquellen und zusätzlich alle 10 Sekunden. Der 10-Sekunden-Takt prüft nur Schalter und den Zustand der Quellen. Als Messung zählt er nicht.

## Die drei Phasen

- `idle`: nichts Auffälliges.
- `monitoring`: auffällige Messwerte, aber Zeit oder Menge reichen noch nicht für einen Alarm.
- `active`: bestätigt, ein Alarm mit eigener Event-ID läuft.

So wird ein kurzer normaler Verbrauch nicht sofort als Leck gemeldet. Eine Quittierung gilt immer nur für diese eine Event-ID. Tritt das Problem später wieder auf, beginnt ein neuer Alarm.

## Messwerte

Leicht negativer Durchfluss bis -20 l/h ist Rauschen im Stillstand und zählt als 0. Stärker negative und ungültige Werte zählen nicht als Messung.

Mit einem Sensor für den Gesamtverbrauch kommt die Menge eines Ereignisses aus dessen Differenz. Ohne ihn wird sie aus Durchfluss und Zeit berechnet. Lange Ausfälle rechnet die Integration nicht nach.

## Wenn der Sensor ausfällt

Fehlende Messwerte beweisen keinen Durchfluss von 0 l/h. Ein aktiver Alarm bleibt deshalb bestehen, und die Ruhezeit bis zum Ende des Alarms beginnt neu. Genaueres steht unter [Persistenz und Neustartverhalten](Persistenz-und-Betrieb).

## Weitere Seiten

- [Leckageklassen und Erkennungslogik](Leckageklassen-und-Erkennungslogik)
- [Adaptives Lernen und Hydraulik](Adaptives-Lernen-und-Hydraulik)
- [Alarmstufen und Quittierung](Alarmstufen-und-Quittierung)
- [Water Shut Off](Water-Shut-Off)
- [Externe Lecksensoren](Externe-Lecksensoren)
