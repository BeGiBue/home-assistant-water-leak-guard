# Sicherheitsregeln der Erkennung

Ergänzt die [Projektregeln](../../AGENTS.md). Die Begründungen stehen im [Entscheidungsprotokoll](../../DECISIONS.md). Jede Abweichung braucht die ausdrückliche Zustimmung des Projektinhabers.

## Nicht verhandelbar

1. Burst ist unabhängig von High.
2. Der High-Bypass unterdrückt Burst nie.
3. Erkennung, Benachrichtigung, Quittierung und Shut Off bleiben getrennt.
4. Quittierung heißt nicht „Leck beendet“.
5. Shut Off ist unabhängig von der Quittierung.
6. Slow und Low können optional Shut Off anfordern.
7. Das Backend autorisiert die globale Quittierung.
8. Ein Gerät unterwegs kann nur sich selbst stummschalten.
9. Ein Gerät zuhause kann mit Berechtigung global quittieren.
10. Die Heimkehr kann erneut alarmieren.
11. Lernen läuft kontinuierlich.
12. Verdächtige Ereignisse werden nicht automatisch normal.
13. Die Integration funktioniert vollständig ohne die Karte.
14. Unknown gilt nie als null.

## Rückschritte, die nicht passieren dürfen

Diese Punkte bleiben als automatische Tests erhalten. Änderungen dürfen nicht dazu führen, dass

- der High-Flow-Bypass Burst ausschaltet,
- eine Quittierung einen Detektor beendet,
- eine Quittierung Shut Off löscht,
- `unknown` als 0 gilt,
- verdächtige Episoden das Lernmodell anheben,
- ein Gerät unterwegs global quittieren kann,
- sich Slow und Low nur noch gemeinsam abschalten lassen,
- die Integration im Manifest wieder als `helper` statt als `service` eingestuft wird.

## Genaue Verträge

Das genaue Verhalten beschreibt das Wiki. Bei Änderungen an diesen Stellen vorher lesen und im selben Pull Request anpassen:

- [F04 V3](../wiki/F04-V3.md): Burst, Langzeitlernen, externe Sensoren und Reset
- [Persistenz und Neustartverhalten](../wiki/Persistenz-und-Betrieb.md): was einen Neustart oder Ausfall übersteht
- [Water Shut Off](../wiki/Water-Shut-Off.md): Absperranforderung
