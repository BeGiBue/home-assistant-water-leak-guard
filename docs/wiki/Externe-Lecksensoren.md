# Externe Lecksensoren

Wassermelder am Boden erkennen Lecks, die der Wasserzähler nicht sieht, zum Beispiel eine undichte Waschmaschine oder Wasser im Keller. Der Wasserwächter bindet sie als zusätzliche Alarmquellen ein.

## Einrichten

Unter *Einstellungen → Geräte & Dienste → Wasserwächter → Konfigurieren → Externe Lecksensoren* kannst du mehrere `binary_sensor` hinzufügen, benennen, bearbeiten und entfernen. Das geht auch schon bei der Ersteinrichtung. YAML brauchst du dafür nicht.

Für jeden Sensor legst du fest, ob er die Absperranforderung auslöst. Standardmäßig tut er das.

## Verhalten im Alarm

Jeder Sensor hat einen eigenen Alarm mit eigener Event-ID und eigener Quittierung.

| Anzeige auf der Karte | Bedeutung | Nächster Schritt |
|---|---|---|
| Trocken | bereit | Meldet der Sensor Wasser (`on`), beginnt ein Alarm |
| Leck | Alarm läuft | Endet, wenn der Sensor wieder trocken (`off`) meldet, oder durch einen berechtigten Reset |
| Wartet auf trocken | zurückgesetzt, Sensor meldet noch nicht trocken | Erst nach einem echten `off` ist der Sensor wieder bereit |

- `unknown` und `unavailable` beenden keinen Alarm.
- „Wartet auf trocken“ bleibt auch über einen Neustart erhalten.
- Der High-Flow-Bypass unterdrückt externe Sensoren nicht.
- Während eines externen Alarms lernt das Lernmodell nicht.

Ist ein Sensor längere Zeit nicht erreichbar, erscheint ein Hinweis. Mehr dazu unter [Troubleshooting](Troubleshooting).

> Achtung: Manche Batteriesensoren zeigen auch mit leerer Batterie weiter „trocken“ an. Das kann der Wasserwächter nicht erkennen. Überwache zusätzlich den Batteriestand.

## Externen Alarm zurücksetzen

Bleibt ein defekter Sensor auf „nass“ stehen, kann ein berechtigter Empfänger den Alarm zurücksetzen. Dafür gilt:

- Das Recht „Externen Reset erlauben“ ist für den Empfänger eingeschaltet. Standardmäßig ist es aus.
- Sein Device Tracker meldet gerade `home`. Ein Wanddisplay gilt immer als zuhause.

Zurücksetzen kannst du mit „Externes Leck zurücksetzen“ auf der [Dashboard-Karte](Dashboard-Karte) oder mit „Externen Alarm zurücksetzen“ in der Benachrichtigung. Der Reset betrifft nur diesen einen Sensor und nur den laufenden Alarm. Andere Alarme und ihre Absperranforderungen bleiben.

Nach einem Neustart sind alte Reset-Knöpfe in Benachrichtigungen ungültig. Nimm dann die Karte. Eine frische Benachrichtigung forderst du mit `water_leak_detection.request_external_reset_action` an.

Kann der Reset nicht gespeichert werden, bleibt der Alarm mit seiner Absperranforderung bestehen.

> Achtung: Ein Reset beweist nicht, dass die Stelle trocken ist. Sieh vorher nach.

## Quittieren ist kein Reset

Stummschalten und Quittieren stoppen nur Benachrichtigungen. Alarm und Absperranforderung bleiben. Die Rechte für globales Quittieren und für den Reset sind voneinander unabhängig.

## Sensor umbenennen, tauschen oder entfernen

- Umbenennen in Home Assistant ändert nichts am Zustand.
- Ein ausgetauschter oder neu hinzugefügter Sensor beginnt von vorn und übernimmt keinen alten Alarm.
- Entfernen oder ersetzen kannst du einen Sensor mit laufendem Alarm erst, wenn er trocken meldet oder zurückgesetzt wurde. Bei „Wartet auf trocken“ geht es sofort.
- Wird ein Sensor in Home Assistant während eines Alarms durch einen anderen ersetzt, bleibt der alte Alarm bestehen. Ein `off` des neuen Sensors beendet ihn nicht.
