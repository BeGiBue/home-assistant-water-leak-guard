# Entscheidungen zum Wasserwächter

Die Einträge sind Vorgaben. Ob sie umgesetzt sind, zeigt der Code. Status: **gültig**, **in Prüfung** (vom Agent vorgeschlagen, Freigabe offen), **ersetzt**, **aufgehoben**.

## Arbeitsweise ab 25.12.2026

| Fragestellung | Entscheidung | Auswirkung | Entscheider | Status |
|---|---|---|---|---|
| Entwicklungsregeln | Regeln von SkyRC MC3000 übernehmen | [AGENTS.md](AGENTS.md) | Projektinhaber | gültig |
| Bereits vorhandene Regeln | In die neue Struktur überführen | Wiki-Seiten verweisen hierher | Projektinhaber | gültig |
| Reihenfolge | Integrationen einzeln prüfen, beginnend mit dem Wasserwächter, auf Code-Qualität, Sicherheit und unnötigen Aufwand | Vor jeder weiteren Integration wird gefragt | Projektinhaber | gültig |
| Wo wird entwickelt? | Im öffentlichen Repository, je Aufgabe Branch und Pull Request | Regeln und Berichte sind öffentlich | Vorschlag des Agents nach dem Vorbild von PV Amortisation | in Prüfung |

## Grundsatzentscheidungen

Bis zum 25.12.2026 im Wiki unter „Designentscheidungen“ geführt und unverändert übernommen, Status gültig. Die daraus folgenden festen Regeln stehen unter [Sicherheitsregeln der Erkennung](docs/development/safety.md).

### 1. Vier getrennte Detektoren statt eines gemeinsamen Grenzwerts

Entscheidung: Slow Leak, Low Flow, High Flow und Burst Leak haben getrennte Zustandsautomaten.

Begründung: Die physikalischen Muster sind grundverschieden: klein und dauerhaft, mäßig und ungewöhnlich lange, hoch und möglicherweise berechtigt, extrem oder sehr schnell steigend. Ein einziger Schwellwert mit mehreren Schweregraden würde das nicht ausreichend abbilden.

### 2. Slow und Low haben statische Bänder

Entscheidung: Das adaptive Lernmodell verändert die Grenzen von Slow und Low nicht.

Begründung: Ein gelerntes hohes Maximum des Haushalts darf nicht dazu führen, dass ein sehr hoher Verbrauch plötzlich als Low Flow gilt. Adaptive Normalität ist vor allem für Burst wichtig.

### 3. Höherer Verbrauch löscht keinen bestätigten Slow Leak

Entscheidung: Ein aktiver Slow Leak endet nur, wenn der Durchfluss lange genug unter seiner Resetgrenze liegt.

Begründung: Ein zusätzlicher Verbraucher beseitigt das kleine Leck nicht. Hoher Verbrauch beweist keine Reparatur.

### 4. Low Flow braucht echte Ruhe

Entscheidung: Kurze Einbrüche des Durchflusses setzen Low Flow nicht sofort zurück.

Begründung: Normale Nutzung im Haushalt hat Unterbrechungen. Erst eine zusammenhängende Ruhephase zeigt zuverlässig, dass die Nutzung beendet ist.

### 5. High Flow ist verdächtig, aber nicht automatisch ein Leck

Entscheidung: High Flow verknüpft die Schwelle mit Dauer oder Volumen und hat einen Bypass.

Begründung: Sehr hoher Verbrauch kann geplant und berechtigt sein. Ein sofortiger Alarm allein wegen 600 l/h würde unnötige Fehlalarme auslösen.

### 6. Burst ist unabhängig von High Flow

Entscheidung: Burst hat eine eigene absolute und dynamische Erkennung.

Begründung: Ein Rohrbruch ist eine andere Risikoklasse als „lange viel Wasser“. Er muss auch erkannt werden, wenn High Flow absichtlich unterdrückt ist.

### 7. Der High-Flow-Bypass unterdrückt Burst nie

Entscheidung: Burst kennt den High-Flow-Bypass nicht.

Begründung: Beim Befüllen eines Pools ist hoher Grundverbrauch erlaubt. Ein gleichzeitig platzender Schlauch muss trotzdem erkannt werden. Diese Regel ist eine Sicherheitsinvariante.

### 8. Der Bypass läuft automatisch ab

Entscheidung: Der High-Flow-Bypass hat immer ein zeitliches Ende.

Begründung: Ein vergessener dauerhafter Bypass würde den Schutz dauerhaft schwächen.

### 9. Erkennung, Alarmierung, Quittierung und Shut Off sind getrennt

Entscheidung: Es gibt vier getrennte Konzepte: physische Erkennung, Benachrichtigung, Quittierung und Absperranforderung.

Begründung: „Ich habe die Meldung gesehen“ ist etwas anderes als „Das Wasserproblem ist vorbei“. Die Trennung verhindert, dass Aktionen in der Oberfläche versehentlich physische Sicherheitszustände löschen.

### 10. Quittierung löscht keinen Detektor

Entscheidung: Persönliche Stummschaltung und globale Quittierung ändern keine Phase eines Detektors.

Begründung: Wann ein Ereignis endet, entscheidet der Sensorzustand. Der Benutzer entscheidet nur über die Kommunikation des Alarms.

### 11. Quittierung löscht keinen Water-Shut-Off-Request

Entscheidung: Shut Off wird ausschließlich aus den aktiven Detektoren und ihrer Zuordnung berechnet.

Begründung: Eine Aktion in einer Benachrichtigung darf keine sicherheitskritische Absperrung zurücknehmen.

### 12. Alarme bleiben bis zur physischen Resetbedingung stehen

Entscheidung: Jeder Detektor hat eine eigene Resetbedingung.

| Detektor | Reset |
|---|---|
| Slow | unter 3 l/h für 10 min |
| Low | unter 20 l/h für 3 min |
| High | unter 100 l/h für 5 min |
| Burst | unter 500 l/h für 60 s |

High Flow lässt sich zusätzlich bewusst über den High-Flow-Bypass beenden oder unterdrücken.

Begründung: Ein einzelner kurzer Messwert unter einer Schwelle reicht als Entwarnung nicht. Je gefährlicher die Klasse, desto eindeutiger muss die Entwarnung sein.

### 13. Unknown und unavailable sind nie null

Entscheidung: Fehlende Sensorwerte gelten nicht als 0 l/h.

Begründung: Sonst könnte ein Sensorausfall aktive Alarme zurücksetzen, Ruhezeiten erfüllen und falsche Lernwerte erzeugen. Unbekannte Evidenz bleibt unbekannt.

### 14. Monitoring läuft bei Verlust der Quelle nicht weiter

Entscheidung: Noch unbestätigte Zeit im Monitoring wird verworfen, wenn die Quelle ausfällt.

Begründung: Ohne Messwert darf keine Erkennungszeit gesammelt werden. Aktive Ereignisse bleiben dagegen bestehen.

### 15. Eine Event-ID pro physischem Ereignis

Entscheidung: Jede bestätigte Aktivierung bekommt eine neue, eindeutige Event-ID.

Begründung: Quittierungen müssen an ein bestimmtes Ereignis gebunden sein. Ein neuer Vorfall darf nicht wegen einer alten Quittierung stumm bleiben.

### 16. Quittierung gilt pro Gerät

Entscheidung: Empfänger sind einzelne Companion-Geräte mit eigenem Token und Tracker.

Begründung: Eine Person kann mehrere Geräte haben, und ein gemeinsames Tablet nutzen oft mehrere Personen. Der Gerätekontext ist für die Reaktion verlässlicher als nur `person.*`.

### 17. Globale Quittierung nur zuhause

Entscheidung: Das Backend akzeptiert eine globale Quittierung nur, wenn der zugeordnete Tracker `home` meldet.

Begründung: Globales Quittieren soll mehr aussagen als „Push unterwegs gelesen“. Die Berechtigung prüft das Backend. Die Schaltfläche in der Oberfläche allein reicht nicht.

### 18. Die Heimkehr weckt neue Aufmerksamkeit

Entscheidung: Kehrt ein Empfänger bei einem aktiven, nicht global quittierten Ereignis nach Hause zurück, wird er erneut benachrichtigt. Seine persönliche Stummschaltung entfällt.

Begründung: Ein Wasserproblem wird deutlich wichtiger, sobald der Benutzer wieder vor Ort ist.

### 19. Lernen läuft kontinuierlich

Entscheidung: Statt eines einmaligen Kalibrierungsfensters gibt es ein Rolling Window.

Begründung: Das Verhalten im Haushalt ändert sich mit den Jahreszeiten und auf lange Sicht.

### 20. Verdächtige Ereignisse dürfen sich nicht selbst normalisieren

Entscheidung: Verdacht auf High oder Burst, aktive Alarme und Episoden mit Bypass fließen nicht ins normale Lernen ein.

Begründung: Ein Schutzsystem darf seine Alarmgrenze nicht anheben, weil es wiederholt gefährliche Zustände gesehen hat.

### 21. Geringe Lernzuverlässigkeit darf den Schutz nicht schwächen

Entscheidung: `insufficient` hebt die Burst-Grenze nicht an, `learning` wirkt nur gedämpft. Die High-Grenze ist ohnehin statisch (F02).

Begründung: Wenige Daten dürfen kein großes Vertrauen vortäuschen.

### 22. Hydraulik ist eine Plausibilitätsgrenze, keine Wahrheit

Entscheidung: Rohrdurchmesser und statischer Druck begrenzen adaptive Schwellen. Ein exaktes physikalisches Maximum legen sie nicht fest.

Begründung: Der reale Durchfluss hängt von vielen unbekannten Größen der Installation ab.

### 23. Water Shut Off ist eine Anforderung, keine feste Kopplung an Aktoren

Entscheidung: Die Integration gibt eine Anforderung aus. Die Automation für das reale Ventil liegt außerhalb.

Begründung: Die Hardware ist unterschiedlich, die Absperrung soll ausdrücklich eingeschaltet werden, Erkennung und Aktorik sollen getrennt testbar sein, und es soll keine versteckte physische Aktion geben.

### 24. Mechanismen von Home Assistant bevorzugen

Entscheidung: Config Flow, Options Flow, Entitäten, Events, Aktionen und die Mechanismen der Companion App werden so genutzt, wie Home Assistant sie vorsieht.

Begründung: Die Integration soll auch ohne die Dashboard-Karte voll funktionieren.

### 25. Die deutsche Oberfläche folgt der Sprache von Home Assistant

Entscheidung: Deutsch wird nicht fest für alle erzwungen. Home Assistant entscheidet anhand seiner eingestellten Sprache.

Begründung: Das entspricht dem Übersetzungsmodell von Home Assistant. Gleichzeitig ist eine vollständig deutsche Nutzung möglich, mit Englisch als Ausweichsprache.

### F04 V3: ausdrücklich begrenzte Ergänzungen

Die physischen Resetbedingungen oben bleiben für hydraulische Detektoren verbindlich. Externe Quellen bekommen zusätzlich einen ausdrücklich berechtigten, an „zuhause“ gebundenen Reset (External Reset). Danach bleibt die Quelle gespeichert auf WAITING, bis sie OFF meldet. Die normale Quittierung bleibt eine reine Aktion für Benachrichtigungen. Eine ersetzte Quelle darf keinen fremden Lebenszyklus, keine fremde Event-ID und keine fremde Reset-Nonce übernehmen.

High-Spitzen werden getrennt im Langzeitkanal bestätigt und wirken nur über den Faktor 1,20. Die heuristische hydraulische Obergrenze begrenzt diesen Kanal nicht. Die eingestellte Burst-Basis bleibt immer der feste Anker.

Seit 2.0.0 (erstmals in 1.2.0-beta.1) ersetzt F04 V3 frühere Entwürfe von F04. Bei Abweichungen gilt [der aktuelle V3-Vertrag](docs/wiki/F04-V3.md).

## Fortschreibung

Für jeden neuen wesentlichen Beschluss einen eigenen Eintrag ergänzen: Datum, Issue, Fragestellung, Entscheidung, Begründung, Auswirkung, Entscheider, Status. Bei Änderungen frühere Einträge erhalten und den Status aktualisieren.
