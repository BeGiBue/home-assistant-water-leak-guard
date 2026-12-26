# Water Shut Off

## Ziel

Der Wasserwächter beantwortet eine eigene Frage: Soll wegen der gerade aktiven Leckagen eine Absperrung des Wassers angefordert werden?

Die Antwort gibt er als Binärsensor „Absperranforderung“ (englisch „Water shutoff request“) in Home Assistant aus.

---

# 1. Bewusste Trennung

Water Shut Off ist unabhängig von Pushbenachrichtigung, persönlicher Stummschaltung, globaler Quittierung und sichtbarer Bedienoberfläche. Das ist eine zentrale Sicherheitsentscheidung.

## Warum?

Bestätigt jemand „Ich habe den Alarm gesehen“, heißt das noch nicht „Das Wasser darf weiterlaufen“. Würde die Quittierung die Absperranforderung löschen, könnte ein einziger Tipp auf eine Benachrichtigung eine sicherheitsrelevante Absperrung aufheben.

---

# 2. Zuordnung je Detektor

Jeder Detektor lässt sich einzeln so einstellen, dass er eine Absperranforderung erzeugt. Standardmäßig gilt:

| Detektor | Water Shut Off standardmäßig |
|---|---|
| Slow Leak | aus |
| Low Flow | aus |
| High Flow | aus |
| Burst Leak | ein |

## Warum diese Standardwerte?

- Slow Leak: Ein kleiner Dauerverlust ist ärgerlich und teuer. Eine automatische Unterbrechung der Wasserversorgung rechtfertigt er aber nicht in jedem Haushalt.
- Low Flow: Ein vergessener Wasserhahn ist kritisch, ähnelt aber vielen berechtigten längeren Nutzungen. Deshalb gibt es standardmäßig keine automatische Anforderung.
- High Flow: High Flow deckt ausdrücklich auch berechtigte Nutzung ab. Die Anforderung ist deshalb standardmäßig aus.
- Burst Leak: Burst steht für eine schwere, akute Lage. Hier ist die Anforderung standardmäßig ein. Die Rohrbruch-Grenze kann sich nach einem Probebetrieb selbst an euren Verbrauch anpassen und dann schon bei weniger Durchfluss die Absperrung anfordern, siehe [Gelernte Rohrbruch-Grenze](Adaptives-Lernen-und-Hydraulik).

---

# 3. Berechnung

Die Anforderung ist aktiv, wenn mindestens ein Detektor im Zustand `active` ist und für ihn Water Shut Off eingeschaltet ist. Sinngemäß:

```text
shutoff_request =
    (Slow aktiv  AND Slow->Shutoff)
 OR (Low aktiv   AND Low->Shutoff)
 OR (High aktiv  AND High->Shutoff)
 OR (Burst aktiv AND Burst->Shutoff)
```

Für diese Oder-Verknüpfung spielt die Priorität des sichtbaren Gesamtstatus keine Rolle.

---

# 4. Wann verschwindet die Anforderung?

Bei jeder Zustandsänderung wird die Anforderung neu aus den aktiven Detektoren berechnet. Sie verschwindet erst, wenn kein aktiver Detektor mit eingeschalteter Zuordnung mehr übrig ist.

Ein Beispiel: Slow Leak ist aktiv und hat Shut Off an. Zusätzlich ist Burst Leak aktiv, ebenfalls mit Shut Off an. Burst endet, Slow Leak bleibt aktiv. Die Anforderung bleibt also bestehen.

---

# 5. Quittierung ändert die Anforderung nicht

Weder persönliche Stummschaltung noch globale Quittierung ändern den Laufzeitzustand der Detektoren oder die Zuordnung zum Absperren. Die Anforderung bleibt deshalb bestehen, solange die physische Erkennung sie verlangt.

---

# 6. Ventilsteuerung

Auch in der aktuellen Version steuert die Integration kein Ventil direkt. Sie stellt einen stabilen Ausgang bereit, und die physische Aktion automatisierst du bewusst in Home Assistant. Ein Beispiel:

```yaml
triggers:
  - trigger: state
    entity_id: binary_sensor.water_leak_detection_water_shutoff_request
    to: "on"

actions:
  - action: valve.close_valve
    target:
      entity_id: valve.main_water
```

Die genaue Entitäts-ID kann in jeder Installation anders sein.

> Achtung: Öffne das Ventil nie automatisch, wenn die Anforderung auf `off` geht. Nach dem Schließen fließt kein Wasser mehr, deshalb gilt ein Rohrbruch nach etwa 60 Sekunden als beendet. Eine Automation, die dann öffnet, lässt das Wasser wieder in die Bruchstelle laufen. Öffne das Ventil von Hand, nachdem du die Ursache gefunden hast.

---

# 7. Warum eine eigene Automation statt fester Ventilkopplung?

Installationen haben unterschiedliche Aktoren: `valve.*`, `switch.*`, Relais oder herstellerspezifische Integrationen. Außerdem soll eine automatische Absperrung ausdrücklich eingerichtet und getestet werden.

Der Wasserwächter entscheidet nur, ob eine Absperrung angefordert ist. Welche Hardware wie reagiert, entscheidet Home Assistant über eine selbst angelegte Automation. Das hält die Kopplung gering und verhindert eine versteckte, gefährliche Steuerung von Aktoren.

---

# 8. Events

Ändert sich die Absperranforderung, entstehen diese Events:

- `water_leak_detection_shutoff_requested`
- `water_leak_detection_shutoff_cleared`

Die Payload enthält je nach Situation unter anderem die ID des Config Entry, den Status, den Detektortyp, die Event-ID, den aktuellen Durchfluss, das Ereignisvolumen und den Grund der Burst-Erkennung, falls vorhanden.

Automationen können damit zusätzlich zum Binärsensor auf Übergänge reagieren.

---

# 9. Empfohlenes Vorgehen

Bevor ein Ventil automatisch schließt:

1. zuerst nur die Benachrichtigungen beobachten,
2. die Grenzwerte mit echten Daten aus dem Haushalt prüfen,
3. die Absperranforderung in Dashboards und Automationen beobachten,
4. das Ventil getrennt von Hand testen,
5. erst dann die Automation zum Schließen einschalten.

Eine automatische Absperrung sollte nie ungeprüft nur mit theoretischen Standardwerten in Betrieb gehen.

## Unabhängige Beiträge und fehlgeschlagenes Speichern

Hydraulische und externe aktive Alarme tragen unabhängig voneinander zur Absperranforderung bei. Für jeden externen Sensor ist `contributes_to_shutoff` einstellbar, standardmäßig an. Die Alarmanzeige stellt gegebenenfalls einen Hauptalarm nach vorn, verliert dabei aber keinen anderen Beitrag.

Ein berechtigter Reset externer Melder entfernt seinen Beitrag erst nach erfolgreichem atomarem Speichern, und zwar nur genau diesen Beitrag. Während oder nach einem fehlgeschlagenen Speichern bleibt der Alarm sichtbar aktiv, mit Absperranforderung. Quittierung und Stummschaltung entfernen keine Beiträge. Der High-Flow-Bypass unterdrückt externe Sensoren nicht.

Die Integration öffnet oder schließt nie selbst ein physisches Ventil. Mehr zu Wassermeldern steht unter [Externe Lecksensoren](Externe-Lecksensoren).

## Diagnose-Entität ohne Steuerwirkung

`hydraulic_monitoring_status` erzeugt und löscht keine Absperranforderung. Gesperrt ist ein Diagnosezustand und keine Freigabe für Wasser. Bereits bestätigte aktive Alarme behalten ihre eingestellten Beiträge zur Absperrung. Quittierung und Stummschaltung ändern weder die Freigabe der Überwachung noch die Beiträge. Die Integration öffnet nie selbst ein Ventil. Siehe [Betriebszustände](Home-Assistant-Schnittstellen).
