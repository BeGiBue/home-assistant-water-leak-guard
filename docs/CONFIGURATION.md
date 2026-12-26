# Configuration reference / Konfigurationsreferenz

**English** | [Deutsch](#deutsch)

## English

Runtime safety recovery never resets an alarm by discarding its Store. An ERROR repair explains damaged stored data or conflicting external event identities. In that case, preserve the file, stop Home Assistant and restore a verified complete backup. The recovery procedure is in the [Wiki](wiki/Persistenz-und-Betrieb.md). Sources with `identity_conflict` keep their alarm and shutoff request and cannot use ambiguous acknowledgement or reset actions. MQTT timeout and restart boundaries also reject buffered values from before an outage.

### Reopening the configuration

After installation, open **Settings → Devices & services → Integrations → Water Leak Guard → Configure**. The configuration stays editable and contains:

- Measurement sources
- Notification recipients
- External leak sensors
- Expert settings

The measurement-source form is also available through Home Assistant's Reconfigure action.

Saving a Configure subsection keeps the options flow open. Measurement sources and expert settings return to the main Configure menu. Adding, editing or removing a recipient returns to the notification-recipient submenu, which has an explicit "Back to configuration" action. Since 3.1.0, your own option changes are applied and saved only once.

Since 3.1.0 you can download diagnostics from the integration page. Tokens and names are redacted.

### Measurement sources

A flow-rate sensor is required. A cumulative consumption sensor is optional but recommended.

You can select individual sensor entities directly, or select a Home Assistant device and choose compatible entities from it.

Internally, flow is normalized to L/h and cumulative consumption to L. A missing or unavailable flow sensor is never treated as zero flow.

### Slow Leak

Defaults: threshold 3 L/h, detection time 60 min, reset after 10 min below the threshold.

Typical causes are a toilet cistern that runs continuously, tiny continuous losses and small fitting leaks. A cistern that only refills briefly every now and then is not detected, because the flow keeps stopping. An unexplained rise in daily consumption on the Energy dashboard points to it. Slow Leak has its own enable/disable switch.

### Low Flow

Defaults: start threshold 150 L/h, detection time 60 min, quiet threshold 20 L/h, quiet/reset time 3 min.

The typical cause is a tap left running.

Low Flow has two activation paths in the band 150 L/h ≤ flow < the static High threshold (default 600 L/h):

- Long-lasting Low Flow: the normal 60-minute path remains the safety net, including variable consumption.
- Particularly steady Low Flow: enabled by default. It activates after 30 minutes of continuous confirmed Low evidence if the trailing 15-minute window is stable.

Steadiness is an extra hint that a tap was left open. Low Flow detection does not require it.

The reference is the time-weighted median M of the window, and the tolerance is `max(20 L/h, 0.10 × M)`. At least 90% of the confirmed window time must lie within `M ± tolerance`. Both the median and the share are weighted by interval duration, not by sample count. The oldest interval is trimmed at the window boundary. As in F05, a credited interval belongs to the current valid report, and the first report in a new chain contributes zero seconds. More frequent reports therefore get no extra weight. Sampling still limits which physical variations you can see.

Any real report below the Low threshold immediately discards the stability series, including 20–149 L/h and even a short quiet pause. So 15 minutes steady, 30 seconds quiet and another 15 minutes steady cannot trigger early activation. Normal Low progress continues under its existing rules until a full quiet reset. A continuous confirmed phase below 20 L/h for 3 minutes resets Low monitoring and active Low events: 179 seconds is not enough, 180 seconds is. Explicitly saved reset durations, such as 7 minutes, stay unchanged.

Reports in the High band discard Low stability and keep the existing Low/High handover. Unknown, unavailable and invalid values interrupt stability, and the first report after recovery contributes zero evidence. Since Round7, normal confirmed Low progress survives an outage of the same source. Internal ticks supply no evidence. Unsteady flow cannot end an already active Low event. Only the physical quiet/reset condition can. The stability history is transient and is rebuilt after a restart. Active events are restored unchanged.

Only the switch is visible in the expert settings. The other values appear only if they differ from the default.

| Expert option | Default |
|---|---|
| `low_stability_enabled` | true |
| `low_stability_early_minutes` | 30 min |
| `low_stability_window_minutes` | 15 min |
| `low_stability_relative_percent` | 10% |
| `low_stability_absolute_lph` | 20 L/h |
| `low_stability_required_percent` | 90% |
| `low_reset_minutes` (only when unset) | 3 min |

With stability enabled, the window must be positive and no longer than early detection, and early detection must be shorter than normal Low detection. With stability disabled, this timing relation does not block saving. Saved times stay intact and are checked again when you re-enable stability. Tolerances must be positive, and the required share must be above 0 and at most 100%. No extra Home Assistant entities are created.

Only missing stability times are derived, the same way for the UI and the runtime: `early = min(30, normal / 2)` minutes and `window = min(15, resolved early / 2)` minutes. Values are rounded down to the 0.1-minute UI grid, with a minimum of 0.1 minutes. An explicit early time is used when a missing window is derived. Explicitly stored times that differ from this are never overwritten. Down to the UI's minimum normal Low time of 1 minute, the derived times stay valid.

| Normal Low detection | Derived early time | Derived window |
|---|---:|---:|
| 10 min | 5 min | 2.5 min |
| 20 min | 10 min | 5 min |
| 30 min | 15 min | 7.5 min |
| 60 min | 30 min | 15 min |

Low Flow has its own enable/disable switch.

### High Flow

High Flow is unusually high but possibly legitimate water use.

The start threshold is static and configurable in the expert settings (default 600 L/h). Low Flow covers 150 L/h up to just below this threshold, and High Flow starts monitoring at the threshold, with no gap. Learned maxima, manual maxima and hydraulics cannot raise it. The rules for duration, volume, quiet and reset confirmation are unchanged, so reaching 600 L/h is not an immediate alarm.

The Burst multiplier still applies but is hidden. Burst remains adaptive, and Rapid Rise qualifies only at or above the effective Burst threshold.

High Flow can be bypassed temporarily, together with Slow Leak and Low Flow. The bypass does not disable Burst Leak.

### Burst Leak

Burst Leak is meant for major failures such as a burst pipe or a failed hose. Detection combines an adaptive absolute flow threshold, rapid rate-of-rise detection, learned household context and hydraulic plausibility.

Burst Leak stays active during a bypass.

### High Flow bypass

The bypass is meant for planned use such as watering the garden or filling a pool. It suppresses Slow Leak, Low Flow and High Flow and ends their running alarms, including their share of the shutoff request. Burst Leak and external leak sensors keep reporting. Another leak below the Burst threshold goes unnoticed during this time.

Backend controls (the action names keep `high_flow`):

- switch "High Flow bypass"
- number "High Flow bypass duration"
- sensor "High Flow bypass remaining"
- `water_leak_detection.start_high_flow_bypass`
- `water_leak_detection.cancel_high_flow_bypass`

The bypass expires automatically, and its expiry survives Home Assistant restarts.

### Companion notification devices

You can select recipients during initial setup and manage them later under **Configure → Notification recipients**. The overview lists only the display names. The technical notify-service and tracker IDs stay in the edit forms.

Each recipient has its own settings:

- display name,
- `notify.mobile_app_*` service,
- matching `device_tracker.*`,
- critical alerts for a pipe burst (Burst Leak),
- critical alerts for an external leak,
- permission for global acknowledgement while home,
- optional pairing for the dashboard card: a Home Assistant user or a single login (login since 2.0.0-beta.1, user since card 0.5.0).

Burst Leak and external leaks are repeated every 15 minutes until the alarm ends, is acknowledged or is muted on the phone. Other alarms are sent once.

#### Wall display recipient (no push, always home)

A step-by-step guide for TouchKio on a Raspberry Pi (kiosk user, form, card YAML, wake-up automation, troubleshooting) is in the German Wiki: [Wanddisplay mit TouchKio](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Wanddisplay-TouchKio).

![Card on the Raspberry Pi 7 inch display: portrait idle and Burst alarm, landscape collapsed](https://raw.githubusercontent.com/BeGiBue/home-assistant-water-leak-guard/main/docs/assets/card-wall-display.png)

**Configure → Notification recipients → Add wall display** creates a recipient of kind `display` for a fixed display, such as TouchKio on a Raspberry Pi or another kiosk browser. It has no notify service, no device tracker and no notification settings:

- It never receives notifications and is never part of notification dispatch. There is nothing to mute: the card hides the button, and the `mute` command answers `mute_not_applicable`.
- It counts as home for every home check: global acknowledgement, external reset and the card's alarm-ending actions.
- It needs a pairing, either:
  - a kiosk user ("👤"): only a dedicated, active user who is neither the owner nor an administrator and is not used by any other recipient's pairing, either as a user or through one of its logins. The form errors are "display user not allowed" and "display user in use". In return, no other recipient can select that user or one of its logins ("reserved for a wall display"). With a user pairing, every login of the kiosk user counts as the display and therefore as home, including a remote login with its password. Use a dedicated non-admin kiosk user with its own strong password that nobody uses elsewhere.
  - a single login ("🔑", stricter): binds the rights to the one kiosk session. After the kiosk device logs in again, you need to renew the pairing. Companion app logins (client ID `https://home-assistant.io/iOS…` or `…/android…`, i.e. a phone or tablet) and logins of a user that a mobile recipient's pairing uses are not offered and are rejected ("display login not allowed"). Otherwise that phone would count as home everywhere. In return, a mobile recipient cannot select the user of a display's login.

  All of these rules count the pairings of every instance of the integration, because users and logins belong to Home Assistant, not to one instance.

  Login precedence, uniqueness and "only normal logins" work as for mobile recipients. The same rules apply at runtime. A hand-edited display never resolves if its user is the owner or an administrator, or also appears in another recipient's pairing (by user or through one of its logins). The log names the recipient. The same goes for any display matched through a Companion app login or a login of a user that a mobile recipient uses. A display never uses notification actions: the "reset external leak" action and the `external_reset` service reject a display, because its token never leaves the server. It can reset only through the dashboard card.
- Its rights are the usual flags "Allow global acknowledgement" and "Allow external reset". Both are off by default, also for a hand-edited entry without the keys.
- The kind cannot be changed after creation. Remove the recipient and add it again. Editing keeps ID, token and pairing.

Trade-off: every session recognised as the display has these rights, not only whoever stands in front of it. Only allow what is fine for everyone in the household and for guests.

A recipient with an unknown or empty `kind` is ignored and logged once. It receives no notifications and authorizes nothing. Stored entries carry `kind: display`. Entries without `kind` are mobile recipients.

#### Pairing for the dashboard card

The field "Pairing for the dashboard card" offers:

- "—": not paired.
- "👤 name" (user, listed first, the default kind of pairing): every normal app or browser login of that active, non-system Home Assistant user. It survives logging out and in, reinstalling the app and a new browser ("one device = always one user"). Stored as `session_user_id`.
- "🔑 user – app/browser · last used · IP" (login): exactly one login. Stored as `session_token_id`.

A recipient stores one of the two, never both. For a dashboard connection, the backend accepts only a normal login (never a long-lived token) of an active, non-system user that belongs to the connection's user. A recipient paired with exactly this login wins. Otherwise the recipient paired with the connection's user applies. Otherwise the session is view-only.

With a user pairing, every login of that user gets this recipient's rights, for example a laptop browser. "Home" still comes from this recipient's device tracker. Use a login pairing when one user has several devices that need different rights, such as an iPad at home and a phone away. A login pairing takes precedence over the user pairing.

The paired device may mute this recipient from anywhere. Global acknowledgement and external reset need the permissions above and the recipient's tracker at `home`. The backend checks this on every action. The card is not an authorization.

A user and a login can each belong to only one recipient (errors "user already paired" and "login already paired"). A deleted or deactivated user, or a deleted login, is rejected. Saving the form without changing the field keeps the existing pairing, shown with "⚠" if it is no longer valid. The symbols are language-neutral because the options form cannot know the viewer's language. Choosing "—" removes the pairing. Pairing never changes any other recipient setting. Details are in the [dashboard card documentation](CARD.md#english).

#### Personal mute

An authorized notification device can mute the current event for itself. This does not clear the detector state, the event, notifications on other devices or the shutoff request.

#### Global acknowledgement

Global acknowledgement is accepted only when the device is configured to allow it and its assigned `device_tracker.*` currently reports `home`. Backend logic checks the authorization. Which notification button is shown does not decide it.

#### Return home

When a configured notification device moves from away to home while an event is still active and not globally acknowledged, it is notified again. Any per-device mute for that event is cleared when the device returns home.

### Adaptive learning

The default learning window is 30 days. The learner admits completed normal-use episodes. It excludes alarms, bypass periods and flow at or above the configured Burst limit.

Confidence states: `insufficient`, `learning` and `reliable`.

The model combines recent and longer-term references, which allows seasonal adaptation.

`water_leak_detection.reset_learning` clears normal samples, pending High candidates, confirmed High history and their rollback context.

#### Learned Burst Leak limit

The factory limit of 3,500 L/h suits any house, but misses smaller pipe bursts. From your normal consumption the integration derives a tighter limit: the usual peak times 1.8, at least 30% above the highest normal peak, never below 1,500 L/h, at least 10% above the High Flow threshold and never above the configured limit.

- It appears after at least 14 days. After updating from an older version, the 14 days start again.
- It then runs on trial. The sensor "Learned Burst Leak limit" and the card show how often it would have raised an alarm. The configured limit stays in use.
- After 14 days without a trial alarm it switches itself on, and all configured phones get a message. A trial alarm restarts the 14 days. Days without any consumption do not count. It also affects the shutoff request. You can switch it on earlier with "Use learned Burst Leak limit". If you do not want it to switch itself on, switch it on and off once during the trial.
- If normal use triggers it, switch it off with the same switch. It then stays off until you switch it on or reset the learning model. An alarm is not learned as normal. Back on trial, the limit adapts to normal peaks and the counter starts again.
- Draws during the High Flow bypass and draws with an alarm are never learned, so the limit does not adapt to them. If you fill a pool through the meter, enter that flow as "Known maximum normal flow" in the expert settings. The limit then stays at least 30% above it. A value above about half of the configured Burst Leak limit (at 3,500 L/h from about 1,950 L/h) also raises that limit.
- While switched on, the limit can rise but not fall by itself. If it falls during the trial, the highest limit on trial is switched on. For the tighter one, switch it off, wait for the next draws and switch it on again.
- It is kept during holidays. Resetting the learning model or changing the meter deletes it and switches it off. The configured limit then applies.

#### Repeatedly confirmed normal High episodes

F04 V3 separates High learning completely from Rolling Learning. High stays static: by default 600 L/h, 45 minutes or 500 L, and five minutes below 100 L/h.

Only clean, fully observed High monitoring episodes whose peak is below the configured Burst base can enter Long-Term learning. Three independent episodes with `max_peak <= min_peak * 1.15` confirm the first maximum. Every later increase needs three new episodes above the previous maximum. High peaks never raise the limit through Rolling Learning. They only count towards the learned Burst Leak limit, which can lower it.

Long-Term pending and confirmed audit history do not expire. Validated identities share a deterministic budget of the newest 4096 entries, while the separately stored confirmed maximum stays monotonic. Original timestamps and exact per-list F15 permissions are preserved. Running episodes are transient. Bypass, alarms, Burst or Rapid Rise and measurement gaps exclude an episode. After every startup, the full configured physical High quiet reset must happen before a new episode can count. Rolling P95, the default 30-day window and Confidence stay unchanged for ordinary samples.

The Wiki (German) covers the threshold formula and learning reset under [Adaptives Lernen](wiki/Adaptives-Lernen-und-Hydraulik.md) and external sensors under [Externe Lecksensoren](wiki/Externe-Lecksensoren.md).

### Hydraulic settings

Reference defaults: nominal diameter 25 mm (DN25) and static pressure 3.5 bar.

These settings only form a plausibility envelope. They are not an exact theoretical maximum-flow calculation.

### Shutoff request

Each detector can be set independently to request shutoff. The Water shutoff request entity is independent of acknowledgement.

Conservative defaults:

- Slow Leak: no shutoff
- Low Flow: no shutoff
- High Flow: no shutoff
- Burst Leak: shutoff request enabled

Physical valve control is intentionally external and opt-in, so you decide which existing `valve.*` or `switch.*` should react.

Never open the valve automatically when the request goes `off`. Once the valve is closed, no water flows, so a pipe burst counts as ended after about 60 seconds. Opening it then would flood the broken spot again. Open it by hand after you have found the cause.

### Expert settings

The settings are grouped in sections: Slow Leak, Low Flow, High Flow, Burst Leak, shutoff, learning model, bypass and measurement. Each one is explained in the form, with its default.

Eleven rarely needed fine-tuning settings are hidden. They keep working and appear in their section as soon as this installation uses a value other than the default. Once set back to the default, they disappear again:

| Hidden setting | Default |
|---|---|
| Low Flow stability early detection and window | 30 min and 15 min |
| Relative stability tolerance, minimum absolute stability tolerance, required stable share | 10%, 20 L/h, 90% |
| Burst rate-of-rise threshold and confirmation time | 1,000 L/h in 10 s, 10 s |
| Burst Leak multiplier on learned maximum | 1.8 |
| Hydraulic Burst plausibility fraction, pipe diameter, static supply pressure | 0.75, 25 mm, 3.5 bar |

While hidden, the two stability times follow the Low Flow detection time.

Change these values only on the basis of measured household data where possible.

### Measurement validity and navigation

`source_max_age_seconds` defaults to 0 (no artificial gap limit), range 0–3600. This is the expert setting "Maximum credited gap between measurement reports".

Only fresh valid flow reports confirm completed intervals. Ticks contribute zero. A positive limit includes equality: 60 s counts at a 60 s limit. Longer intervals add zero without removing confirmed monitoring evidence collected so far. Normal subsequent reports count immediately. Automatic mode never learns the reporting cadence.

An observed invalid, unavailable or unknown flow breaks the chain, and the first report after recovery adds zero. Temporary interruptions of the same source keep confirmed Slow/Low/High monitoring progress, clear quiet windows and unconfirmed Burst candidates, and keep active leaks and shutoff requests. An outage is not zero flow. Values that actually return follow the existing detector and reset rules. Changing the configured source discards unconfirmed monitoring instead of transferring it.

Without a positive limit, legitimately slow reports and a silent communication failure between two valid reports cannot be told apart. After 1 hour without a valid measurement (MQTT sources with `force_update: true` and unavailable sensors) or 24 hours (other sensors), a repair notice appears, the card turns yellow, the status sensor sets `measurement_overdue` and all configured phones get one message per outage. An external leak sensor that is unavailable for 1 hour or unknown for 24 hours is reported the same way. Outages within 5 minutes are combined into one message. Some battery sensors keep reporting "dry" with an empty battery. This cannot be detected, so monitor their battery level as well.

Slightly negative flow down to -20 L/h is sensor noise around standstill and counts as zero. Lower and non-finite samples are invalid, not zero. The flow limits for Low/High quiet and Burst reset stay strictly positive. Other detector thresholds and detection times are unchanged. Since 3.1.0, the log warning about invalid flow values names the raw value and unit and appears at most once per hour.

All source, expert and recipient forms provide "Back without saving". Recipient changes apply live and keep detection timers running. Source changes rebase the meter volume, reset unconfirmed windows and learning, and keep confirmed safety state. The README covers total-meter quantization, parallel dispatch in Home Assistant and interruption semantics.

F02 is closed. The general learning path excludes bypass, and High peaks never raise the limit there. Under F04 V3, a separate repeated-confirmation gate can admit only clean, normally completed High episodes into an independent Long-Term channel. The entity identity and translation key of `effective_high_threshold` are kept, and its displayed value stays static.

### F04 V3 configuration

The default Burst base is 3,500 L/h. Explicitly saved values stay intact.

External binary sensors can be added during setup or under Configure → External leak sensors. Every source has its own shutoff contribution (default true). Recipients have separate permissions for `allow_external_reset` (default false) and global acknowledgement. An external reset always requires the current tracker to be home.

The Wiki (German) has more: [Externe Lecksensoren](wiki/Externe-Lecksensoren.md) on lifecycle and reset, [Persistenz und Neustartverhalten](wiki/Persistenz-und-Betrieb.md) on restarts and failed writes, [Adaptives Lernen](wiki/Adaptives-Lernen-und-Hydraulik.md) on calibration and thresholds.

### Low reset, acknowledgement and duration follow-up

MQTT flow sensors need `force_update: true` so that repeated equal telegrams reach Home Assistant. A short MQTT expiry or an explicit source timeout can repeatedly interrupt reset evidence. Missing reports never mean zero.

The numeric event duration in seconds also has display attributes in German and English.

#### F04 security review: MQTT measurement provenance and acknowledgement

MQTT flow sources need the original, timezone-aware measurement time of the radio or receiver in the JSON field `timestamp`. `force_update` alone does not prove a new measurement. Retained, old or unbound messages provide no evidence. Missing provenance blocks evaluation and raises a repair. Existing active alarms are kept. The integration does not overwrite third-party discovery.

Since 3.0.5, an MQTT telegram without the field that the flow sensor's `value_template` reads no longer counts as a measurement (`measurement_field_missing`). This stops a template that passes on the previous value from reporting an old flow as a fresh measurement. The current wmbusmeters discovery is not affected.

The startup boundary is recorded at the actual start of setup and bound to the provenance check after the Store is restored. A stricter stored boundary is kept. A new telegram is therefore not rejected as a pre-startup measurement just because of normal MQTT delivery latency. The first valid measurement still provides 0 seconds of evidence. Changing the measurement source sets a new boundary. Checks for interruptions, replay, retained messages and age stay in effect.

An acknowledgement is published only after it has been saved successfully. Status and duration refer to the same hydraulic or external event.

#### Hydraulic monitoring

Since 1.2.0-beta.3, the existing integration device has a regular sensor "Hydraulic monitoring" (`hydraulic_monitoring_status`). Its stable unique ID combines the config entry ID and this key.

| State | Meaning |
|---|---|
| Active (`active`) | The manager has admitted the flow source and processes its valid measurements. |
| Waiting for measurement (`waiting_for_measurement`) | After startup or a source change, the first valid measurement is still missing, and no explicit block has been found. |
| Blocked (`blocked`) | A measurement was rejected, the source is invalid or unavailable, or its configured timeout was reached. |

"No alarm" does not automatically mean "monitoring active". The sensor stays available while blocked. A previously confirmed active alarm and its shutoff contribution are kept according to the existing reset rules. Acknowledgement and mute do not change the hydraulic admission.

Useful attributes:

- `reason`: the manager's actual latest decision to admit or block.
- `source_entity_id`: the flow source.
- `source_available`: the manager's existing admission value.
- `mqtt_provenance_status`: the MQTT check.
- `last_valid_measurement`: the timestamp of the last valid report in Home Assistant, not an invented physical timestamp. It is shown live but not stored in the history.
- `observation_age_seconds`: the monotonic age of that observation.

Optional values that do not exist stay empty or null. During a source change, the display waits until the new source is admitted, even if the manager's existing admission value still describes the old source for a moment. The display changes neither this value nor evidence, detection or persistence.

##### State translations and diagnosis

| Internal state | German | English |
|---|---|---|
| `active` | Aktiv | Active |
| `waiting_for_measurement` | Warte auf Messung | Waiting for measurement |
| `blocked` | Gesperrt | Blocked |

The sensor is regular, belongs to the existing integration device and stays available while blocked, as long as the integration itself is loaded. Its entity ID can be renamed, so identify it through the device or its translation key instead of assuming a fixed `sensor.*` ID. During a source rebind, waiting takes precedence over the old `source_available` value that is kept for a moment. An explicit unknown or unavailable report, or a rejected original measurement, means blocked.

`reason` describes the manager's latest decision, for example `source_timeout`, `source_unavailable`, `invalid_flow_measurement`, `pre_startup_measurement` or `clock_changed`.

`mqtt_provenance_status` is the status of the provenance adapter. After a later outage it may still name the earlier successful validation, so read it together with the current sensor state and `reason`. The overall status sensor also exposes these diagnostics in `measurement_diagnostics`, including `mqtt_measurement_provenance.admission_since` and the configured and effective source timeout. Follow the [diagnostic steps](wiki/Troubleshooting.md#hydraulische-überwachung-warten-oder-gesperrt).

Setup records its actual start before Store I/O. After restore, the MQTT boundary is bound once to `max(persisted admission_since, setup start)`. Changes of the source generation bind a new boundary. Neither the first reception nor a validation call moves it forward just because of transport latency. Retained, replayed, out-of-order, future, stale and pre-interruption originals stay rejected. Missing provenance never falls back to the reception time or to JSON attributes of the total. The first accepted report starts with zero seconds of evidence.

If the system clock is corrected while the integration runs, monitoring starts over on the corrected clock as soon as a telegram shows it (`clock_changed`). That telegram does not count, the next one does. If the sender's clock runs late, monitoring starts later by that delay. Beyond 5 minutes, telegrams are rejected. Active alarms stay. An exact repeat of the last telegram is ignored and neither adds evidence nor interrupts it.

If saving fails, detection continues and a repair notice appears. With MQTT sources, a running alarm then ends only after saving works again. While nothing is being detected, the state is saved at most every 15 minutes, otherwise within 10 seconds, and within 1 second when an alarm starts or ends.

## Deutsch

[English](#english) | **Deutsch**

Die Wiederherstellung der Laufzeitsicherheit setzt nie einen Alarm zurück, indem sie den Store verwirft. Eine Reparaturmeldung der Stufe ERROR erklärt beschädigte gespeicherte Daten oder widersprüchliche externe Ereignisidentitäten. Dann bewahrst du die Datei auf, stoppst Home Assistant und stellst eine geprüfte vollständige Sicherung wieder her. Das Vorgehen steht im [Wiki](wiki/Persistenz-und-Betrieb.md). Quellen mit `identity_conflict` behalten Alarm und Absperranforderung und können keine mehrdeutigen Aktionen zum Quittieren oder Zurücksetzen nutzen. Die Grenzen für MQTT-Timeout und Neustart verwerfen außerdem gepufferte Werte von vor einem Ausfall.

### Konfiguration wieder öffnen

Nach der Installation öffnest du **Einstellungen → Geräte & Dienste → Integrationen → Wasserwächter → Konfigurieren**. Die Konfiguration bleibt bearbeitbar und enthält:

- Messquellen
- Benachrichtigungsempfänger
- Externe Lecksensoren
- Experteneinstellungen

Das Formular für die Messquellen erreichst du auch über die Funktion „Neu konfigurieren“ von Home Assistant.

Speichern in einem Bereich von Konfigurieren lässt den Dialog offen. Messquellen und Experteneinstellungen führen zurück ins Hauptmenü. Hinzufügen, Bearbeiten und Entfernen eines Empfängers führen zurück ins Untermenü der Benachrichtigungsempfänger, das einen eigenen Eintrag „Zurück zur Konfiguration“ hat. Seit 3.1.0 werden eigene Änderungen an den Optionen nur einmal angewendet und gespeichert.

Seit 3.1.0 lassen sich Diagnosedaten auf der Seite der Integration herunterladen. Tokens und Namen sind darin geschwärzt.

### Messquellen

Ein Durchflusssensor ist Pflicht. Ein Sensor für den kumulierten Verbrauch ist optional, aber empfohlen.

Du kannst einzelne Sensoren direkt auswählen oder ein Gerät in Home Assistant wählen und daraus passende Entitäten nehmen.

Intern rechnet die Integration den Durchfluss in l/h und den kumulierten Verbrauch in Liter um. Einen fehlenden oder nicht verfügbaren Durchflusssensor wertet sie nie als null Durchfluss.

### Slow Leak

Standard: Schwelle 3 l/h, Erkennungszeit 60 min, Reset nach 10 min unter der Schwelle.

Typische Ursachen sind ein ständig laufender WC-Spülkasten, winzige dauerhafte Verluste und kleine Lecks an Anschlüssen. Ein Spülkasten, der nur immer wieder kurz nachfüllt, wird nicht erkannt, weil der Durchfluss dazwischen aufhört. Ein Hinweis darauf ist ein unerklärlich steigender Tagesverbrauch im Energie-Dashboard. Slow Leak hat einen eigenen Schalter zum Ein- und Ausschalten.

### Low Flow

Standard: Startschwelle 150 l/h, Erkennungszeit 60 min, Ruheschwelle 20 l/h, Ruhe- und Resetzeit 3 min.

Die typische Ursache ist ein vergessener offener Wasserhahn.

Low Flow hat zwei Wege zur Aktivierung, beide im Band 150 l/h ≤ Durchfluss < statische High-Schwelle (Standard 600 l/h):

- Lang anhaltender Low Flow: Der normale Weg über 60 Minuten bleibt das Sicherheitsnetz, auch bei wechselndem Verbrauch.
- Besonders gleichmäßiger Low Flow: Standardmäßig eingeschaltet. Er wird nach 30 Minuten zusammenhängender bestätigter Low-Evidenz aktiv, wenn das letzte 15-Minuten-Fenster stabil ist.

Gleichmäßigkeit ist ein zusätzlicher Hinweis auf einen offenen Wasserhahn. Für die Erkennung von Low Flow ist sie keine Voraussetzung.

Referenz ist der zeitgewichtete Median M des Fensters. Die Toleranz beträgt `max(20 l/h, 0,10 × M)`. Mindestens 90 % der bestätigten Fensterzeit müssen innerhalb von `M ± Toleranz` liegen. Median und Anteil werden nach Intervalldauer gewichtet und nicht nach Anzahl der Meldungen. Das älteste Intervall wird an der Fenstergrenze gekürzt. Wie in F05 gehört ein angerechnetes Intervall zur aktuellen gültigen Meldung, und die erste Meldung einer neuen Kette liefert null Sekunden. Häufigere Meldungen bekommen deshalb kein zusätzliches Gewicht. Die Abtastrate begrenzt aber weiterhin, welche Schwankungen sichtbar werden.

Jede echte Meldung unter der Low-Schwelle löscht die Stabilitätsserie sofort, auch im Bereich 20 bis 149 l/h und bei einer kurzen Pause. 15 Minuten gleichmäßig, 30 Sekunden Pause und weitere 15 Minuten gleichmäßig ergeben also keine Früherkennung. Der normale Low-Fortschritt folgt bis zu einem vollständigen Ruhe-Reset seinen eigenen Regeln. Eine zusammenhängende bestätigte Phase unter 20 l/h für 3 Minuten setzt Monitoring und aktive Low-Ereignisse zurück: 179 Sekunden reichen nicht, 180 Sekunden schon. Ausdrücklich gespeicherte Resetzeiten wie 7 Minuten bleiben unverändert.

Meldungen im High-Band verwerfen die Low-Stabilität. Die bestehende Übernahme von Low zu High bleibt erhalten. Unknown, unavailable und ungültige Werte unterbrechen die Stabilität, und die erste Meldung nach der Rückkehr liefert null Evidenz. Seit Round7 übersteht der normale bestätigte Low-Fortschritt einen Ausfall derselben Quelle. Interne Ticks liefern keine Evidenz. Ungleichmäßiger Durchfluss kann ein bereits aktives Low-Ereignis nicht beenden. Das kann nur die physische Ruhe- und Resetbedingung. Die Stabilitätshistorie ist flüchtig und wird nach einem Neustart neu aufgebaut. Aktive Ereignisse werden unverändert wiederhergestellt.

Sichtbar ist in den Experteneinstellungen nur der Schalter. Die übrigen Werte erscheinen nur, wenn sie vom Standard abweichen.

| Experteneinstellung | Standard |
|---|---|
| `low_stability_enabled` | true |
| `low_stability_early_minutes` | 30 min |
| `low_stability_window_minutes` | 15 min |
| `low_stability_relative_percent` | 10 % |
| `low_stability_absolute_lph` | 20 l/h |
| `low_stability_required_percent` | 90 % |
| `low_reset_minutes` (nur wenn nicht gesetzt) | 3 min |

Bei eingeschalteter Stabilität muss das Fenster positiv und höchstens so lang wie die Früherkennung sein, und die Früherkennung muss kürzer als die normale Low-Erkennung sein. Bei ausgeschalteter Stabilität blockiert diese Zeitregel das Speichern nicht. Gespeicherte Zeiten bleiben erhalten und werden beim Wiedereinschalten erneut geprüft. Toleranzen müssen positiv sein, und der Anteil muss über 0 und höchstens 100 % liegen. Zusätzliche Entitäten entstehen nicht.

Nur fehlende Stabilitätszeiten werden abgeleitet, für Oberfläche und Laufzeit gleich: `Früherkennung = min(30, normale Zeit / 2)` Minuten und `Fenster = min(15, aufgelöste Früherkennung / 2)` Minuten. Abgerundet wird auf das Raster der Oberfläche von 0,1 Minuten, mindestens 0,1 Minuten. Fehlt nur das Fenster, nutzt die Ableitung eine ausdrücklich gesetzte Früherkennung. Ausdrücklich gespeicherte Zeiten, die davon abweichen, werden nie überschrieben. Bis hinunter zur kleinsten normalen Low-Zeit der Oberfläche von 1 Minute bleiben die abgeleiteten Zeiten gültig.

| Normale Low-Erkennung | Abgeleitete Früherkennung | Abgeleitetes Fenster |
|---|---:|---:|
| 10 min | 5 min | 2,5 min |
| 20 min | 10 min | 5 min |
| 30 min | 15 min | 7,5 min |
| 60 min | 30 min | 15 min |

Low Flow hat einen eigenen Schalter zum Ein- und Ausschalten.

### High Flow

High Flow ist ungewöhnlich hoher, aber möglicherweise berechtigter Wasserverbrauch.

Die Startschwelle ist statisch und in den Experteneinstellungen einstellbar (Standard 600 l/h). Low Flow deckt 150 l/h bis knapp unter diese Schwelle ab, und High Flow beginnt das Monitoring an der Schwelle, ohne Lücke. Gelernte Maxima, manuelle Maxima und Hydraulik können sie nicht anheben. Die Regeln für Dauer, Volumen, Ruhe und Bestätigung des Resets bleiben unverändert. 600 l/h zu erreichen ist also kein sofortiger Alarm.

Der Burst-Multiplikator wirkt weiter, ist aber ausgeblendet. Burst bleibt adaptiv, und Rapid Rise greift nur ab der wirksamen Burst-Schwelle.

High Flow lässt sich zeitweise per Bypass unterdrücken, zusammen mit Slow Leak und Low Flow. Der Bypass schaltet Burst Leak nicht ab.

### Burst Leak

Burst Leak ist für große Schäden gedacht, etwa einen Rohrbruch oder einen geplatzten Schlauch. Die Erkennung kombiniert eine adaptive absolute Durchflussschwelle, die Erkennung eines schnellen Anstiegs, den gelernten Kontext des Haushalts und hydraulische Plausibilität.

Burst Leak bleibt während eines Bypass aktiv.

### High-Flow-Bypass

Der Bypass ist für geplanten Verbrauch gedacht, etwa Gartenbewässerung oder Poolfüllung. Er unterdrückt Slow Leak, Low Flow und High Flow und beendet deren laufende Alarme samt Beitrag zur Absperranforderung. Burst Leak und externe Lecksensoren melden weiter. Ein anderes Leck unter der Burst-Grenze bleibt in dieser Zeit unbemerkt.

Steuerungen im Backend (die Aktionen heißen weiter `high_flow`):

- Schalter „High-Flow-Bypass“
- Zahlenfeld „Dauer High-Flow-Bypass“
- Sensor „Restzeit High-Flow-Bypass“
- `water_leak_detection.start_high_flow_bypass`
- `water_leak_detection.cancel_high_flow_bypass`

Der Bypass läuft automatisch ab, und sein Ablauf übersteht Neustarts von Home Assistant.

### Geräte für Benachrichtigungen

Empfänger kannst du bei der Ersteinrichtung auswählen und später unter **Konfigurieren → Benachrichtigungsempfänger** verwalten. Die Übersicht zeigt nur die Anzeigenamen. Die technischen IDs von Notify-Dienst und Tracker stehen in den Formularen zum Bearbeiten.

Jeder Empfänger hat eigene Einstellungen:

- Anzeigename,
- Dienst `notify.mobile_app_*`,
- passender `device_tracker.*`,
- kritische Meldung bei Rohrbruch (Burst Leak),
- kritische Meldung bei externem Leck,
- Berechtigung zur globalen Quittierung zuhause,
- optionale Kopplung für die Dashboard-Karte: ein Benutzer von Home Assistant oder eine einzelne Anmeldung (Anmeldung seit 2.0.0-beta.1, Benutzer seit Karte 0.5.0).

Rohrbruch und externe Lecks werden alle 15 Minuten erneut gemeldet, bis der Alarm endet, quittiert oder auf dem Handy stummgeschaltet wird. Andere Alarme kommen einmal.

#### Empfänger Wanddisplay (ohne Push, immer zuhause)

Eine Anleitung Schritt für Schritt für TouchKio auf einem Raspberry Pi (Kiosk-Benutzer, Formular, YAML der Karte, Automation zum Aufwecken, Fehlerbehebung) steht im Wiki: [Wanddisplay mit TouchKio](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Wanddisplay-TouchKio).

Die Bilder des Raspberry-Pi-Displays stehen im englischen Teil oben.

**Konfigurieren → Benachrichtigungsempfänger → Wanddisplay hinzufügen** legt einen Empfänger der Art `display` für ein fest montiertes Display an, etwa TouchKio auf einem Raspberry Pi oder einen anderen Kiosk-Browser. Er hat keinen Notify-Dienst, keinen Device Tracker und keine Einstellungen für Benachrichtigungen:

- Er bekommt nie Benachrichtigungen und ist nie Teil des Versands. Es gibt nichts stummzuschalten: Die Karte blendet den Button aus, und der Befehl `mute` antwortet mit `mute_not_applicable`.
- Er gilt bei jeder Prüfung auf „zuhause“ als zuhause: globale Quittierung, externer Reset und die Kartenaktionen, die einen Alarm beenden.
- Er braucht eine Kopplung, entweder:
  - einen Kiosk-Benutzer („👤“): nur ein eigener, aktiver Benutzer, der weder Besitzer noch Administrator ist und in keiner Kopplung eines anderen Empfängers vorkommt, weder als Benutzer noch über eine seiner Anmeldungen. Die Formularfehler lauten „Benutzer für Wanddisplay nicht erlaubt“ und „Benutzer bereits verwendet“. Umgekehrt kann kein anderer Empfänger diesen Benutzer oder eine seiner Anmeldungen wählen („für ein Wanddisplay reserviert“). Bei einer Kopplung an den Benutzer gilt jede Anmeldung des Kiosk-Benutzers als das Display und damit als zuhause, auch eine Anmeldung aus der Ferne mit seinem Passwort. Verwende einen eigenen Kiosk-Benutzer ohne Adminrechte mit einem eigenen, starken Passwort, das niemand anderswo nutzt.
  - eine einzelne Anmeldung („🔑“, strenger): bindet die Rechte stattdessen an die eine Sitzung des Kiosks. Meldet sich das Kiosk-Gerät neu an, musst du die Kopplung erneuern. Anmeldungen der Companion App (Client-ID `https://home-assistant.io/iOS…` oder `…/android…`, also Handy oder Tablet) und Anmeldungen eines Benutzers, den die Kopplung eines Handy-Empfängers nutzt, werden nicht angeboten und abgelehnt („Anmeldung für Wanddisplay nicht erlaubt“). Sonst gälte dieses Handy überall als zuhause. Umgekehrt kann ein Handy-Empfänger den Benutzer einer Display-Anmeldung nicht wählen.

  Alle diese Regeln zählen die Kopplungen aller Instanzen der Integration, weil Benutzer und Anmeldungen zu Home Assistant gehören und nicht zu einer Instanz.

  Vorrang der Anmeldung, Eindeutigkeit und „nur normale Anmeldungen“ gelten wie bei Handy-Empfängern. Dieselben Regeln gelten zur Laufzeit. Ein von Hand bearbeitetes Display wird nie aufgelöst, wenn sein Benutzer Besitzer oder Administrator ist oder in der Kopplung eines anderen Empfängers vorkommt (als Benutzer oder über eine seiner Anmeldungen). Das Log nennt den Empfänger. Dasselbe gilt für ein Display, das über eine Anmeldung der Companion App oder eine Anmeldung eines von einem Handy-Empfänger genutzten Benutzers erkannt würde. Ein Display nutzt nie Aktionen in Benachrichtigungen: Die Aktion „Externes Leck zurücksetzen“ und der Dienst `external_reset` lehnen ein Display ab, weil sein Token nie den Server verlässt. Zurücksetzen kann es nur über die Dashboard-Karte.
- Seine Rechte sind die üblichen Häkchen „Globales Quittieren erlauben“ und „Externen Reset erlauben“. Beide sind standardmäßig aus, auch bei einem von Hand bearbeiteten Eintrag ohne diese Schlüssel.
- Die Art lässt sich nach dem Anlegen nicht ändern. Entferne den Empfänger und lege ihn neu an. Bearbeiten erhält ID, Token und Kopplung.

Abwägung: Jede Sitzung, die als das Display erkannt wird, hat diese Rechte, nicht nur wer davor steht. Gib nur frei, was für alle im Haushalt und für Gäste in Ordnung ist.

Ein Empfänger mit unbekannter oder leerer Art (`kind`) wird ignoriert und einmal im Log gemeldet. Er bekommt keine Benachrichtigungen und berechtigt zu nichts. Gespeicherte Einträge tragen `kind: display`. Einträge ohne `kind` sind Handy-Empfänger.

#### Kopplung für die Dashboard-Karte

Das Feld „Kopplung für die Dashboard-Karte“ bietet:

- „—“: nicht gekoppelt.
- „👤 Name“ (Benutzer, steht oben, die Standardart der Kopplung): jede normale App- und Browser-Anmeldung dieses aktiven Benutzers, der nicht vom System stammt. Sie übersteht Ab- und Anmelden, eine Neuinstallation der App und einen neuen Browser („ein Gerät, immer ein Benutzer“). Gespeichert als `session_user_id`.
- „🔑 Benutzer – App/Browser · zuletzt genutzt · IP“ (Anmeldung): genau eine Anmeldung. Gespeichert als `session_token_id`.

Ein Empfänger speichert eines von beiden, nie beides. Für eine Verbindung der Dashboard-Karte akzeptiert das Backend nur eine normale Anmeldung (nie ein Long-Lived-Token) eines aktiven Benutzers, der nicht vom System stammt und zum Benutzer der Verbindung gehört. Ein Empfänger, der mit genau dieser Anmeldung gekoppelt ist, gewinnt. Sonst gilt der Empfänger, der mit dem Benutzer der Verbindung gekoppelt ist. Sonst kann die Sitzung nur anzeigen.

Bei einer Kopplung an den Benutzer bekommt jede Anmeldung dieses Benutzers die Rechte des Empfängers, zum Beispiel auch ein Laptop-Browser. „Zuhause“ kommt weiter vom Device Tracker dieses Empfängers. Nutze eine Kopplung an eine Anmeldung, wenn ein Benutzer mehrere Geräte mit unterschiedlichen Rechten hat, etwa ein iPad zuhause und ein Telefon unterwegs. Eine Kopplung an eine Anmeldung hat Vorrang vor der Kopplung an den Benutzer.

Das gekoppelte Gerät darf diesen Empfänger überall stummschalten. Globale Quittierung und externer Reset brauchen die Berechtigungen oben und den Tracker des Empfängers auf `home`. Das Backend prüft das bei jeder Aktion. Die Karte ist keine Autorisierung.

Ein Benutzer und eine Anmeldung können jeweils nur zu einem Empfänger gehören (Fehler „Benutzer bereits gekoppelt“ und „Anmeldung bereits gekoppelt“). Ein gelöschter oder deaktivierter Benutzer und eine gelöschte Anmeldung werden abgelehnt. Speichern ohne Änderung des Felds behält die bestehende Kopplung, angezeigt mit „⚠“, falls sie nicht mehr gültig ist. Die Symbole sind sprachneutral, weil das Optionsformular die Sprache des Betrachters nicht kennt. „—“ entfernt die Kopplung. Die Kopplung ändert keine andere Einstellung des Empfängers. Einzelheiten stehen in der [Dokumentation der Dashboard-Karte](CARD.md#deutsch).

#### Persönliches Stummschalten

Ein berechtigtes Gerät kann das aktuelle Ereignis für sich selbst stummschalten. Das löscht weder den Zustand des Detektors noch das Ereignis, die Benachrichtigungen auf anderen Geräten oder die Absperranforderung.

#### Globale Quittierung

Eine globale Quittierung wird nur angenommen, wenn das Gerät sie darf und sein zugeordneter `device_tracker.*` gerade `home` meldet. Die Logik im Backend prüft die Berechtigung. Welche Schaltfläche in der Benachrichtigung erscheint, entscheidet das nicht.

#### Heimkehr

Wechselt ein eingerichtetes Gerät von unterwegs zu zuhause, während ein Ereignis noch aktiv und nicht global quittiert ist, bekommt es eine neue Benachrichtigung. Eine Stummschaltung dieses Geräts für das Ereignis entfällt bei der Heimkehr.

### Adaptives Lernen

Das Lernfenster beträgt standardmäßig 30 Tage. Das Modell übernimmt abgeschlossene Episoden normaler Nutzung. Alarme, Zeiten mit Bypass und Durchfluss ab der eingestellten Burst-Grenze schließt es aus.

Zuverlässigkeitsstufen: `insufficient`, `learning` und `reliable`.

Das Modell kombiniert jüngere und längerfristige Referenzen und passt sich so an die Jahreszeiten an.

`water_leak_detection.reset_learning` löscht normale Samples, offene High-Kandidaten, die bestätigte High-Historie und ihren Kontext für Rücksprünge.

#### Gelernte Rohrbruch-Grenze

Die Werksgrenze von 3.500 l/h passt für jedes Haus, übersieht aber kleinere Rohrbrüche. Aus eurem normalen Verbrauch leitet die Integration eine engere Grenze ab: die übliche Spitze mal 1,8, mindestens 30 % über der höchsten normalen Spitze, nie unter 1.500 l/h, mindestens 10 % über der High-Flow-Schwelle und nie über der eingestellten Grenze.

- Sie erscheint nach frühestens 14 Tagen. Nach dem Update von einer älteren Version beginnen die 14 Tage neu.
- Danach läuft sie im Probebetrieb. Der Sensor „Gelernte Rohrbruch-Grenze“ und die Karte zeigen, wie oft sie ausgelöst hätte. Weiter gilt die eingestellte Grenze.
- Nach 14 Tagen ohne Probealarm schaltet sie sich selbst ein, und alle eingerichteten Handys bekommen eine Nachricht. Nach einem Probealarm beginnen die 14 Tage neu. Tage ohne Verbrauch zählen nicht. Sie wirkt auch auf die Absperranforderung. Früher einschalten kannst du sie mit „Gelernte Rohrbruch-Grenze verwenden“. Soll sie sich nicht selbst einschalten, schalte sie im Probebetrieb einmal ein und wieder aus.
- Löst normaler Verbrauch sie aus, schalte sie mit demselben Schalter aus. Sie bleibt dann aus, bis du sie einschaltest oder das Lernmodell zurücksetzt. Ein Alarm wird nicht als normal gelernt. Zurück im Probebetrieb passt sich die Grenze an normale Spitzen an, und der Zähler beginnt neu.
- Verbrauch während des High-Flow-Bypass und Verbrauch mit Alarm wird nie gelernt. Daran passt sich die Grenze nicht an. Füllst du einen Pool über den Zähler, trage diesen Durchfluss in den Experteneinstellungen unter „Manuell bekannter maximaler Normaldurchfluss“ ein. Die Grenze bleibt dann mindestens 30 % darüber. Mehr als gut die Hälfte der eingestellten Rohrbruch-Grenze (bei 3.500 l/h ab etwa 1.950 l/h) hebt auch diese an.
- Eingeschaltet kann die Grenze steigen, aber nicht von selbst sinken. Sinkt sie während des Probebetriebs, schaltet sich die höchste geprobte Grenze ein. Willst du die engere, schalte sie aus, warte die nächsten Entnahmen ab und schalte sie wieder ein.
- Im Urlaub bleibt sie erhalten. Beim Zurücksetzen des Lernmodells und beim Wechsel des Zählers wird sie gelöscht und ausgeschaltet. Dann gilt die eingestellte Grenze.

#### Wiederholt bestätigte normale High-Episoden

F04 V3 trennt das High-Lernen vollständig vom Rolling Learning. High bleibt statisch: standardmäßig 600 l/h, 45 Minuten oder 500 l und fünf Minuten unter 100 l/h.

Nur saubere, vollständig beobachtete High-Episoden im Monitoring, deren Spitze unter der eingestellten Burst-Basis liegt, können ins Long-Term-Lernen. Drei unabhängige Episoden mit `max_peak <= min_peak * 1.15` bestätigen das erste Maximum. Jede spätere Erhöhung braucht drei neue Episoden über dem bisherigen Maximum. High-Spitzen heben die Grenze nie über das Rolling Learning an. Sie zählen nur für die gelernte Rohrbruch-Grenze, die die Grenze senken kann.

Offene und bestätigte Audit-Historie des Long-Term-Lernens verfallen nicht. Validierte Identitäten teilen sich ein festes Budget der neuesten 4096 Einträge, während das getrennt gespeicherte bestätigte Maximum monoton bleibt. Originalzeitstempel und genaue F15-Berechtigungen pro Liste bleiben erhalten. Laufende Episoden sind flüchtig. Bypass, Alarme, Burst oder Rapid Rise und Messlücken schließen eine Episode aus. Nach jedem Start muss der vollständige eingestellte physische High-Ruhe-Reset erfolgen, bevor eine neue Episode zählen kann. Rolling P95, das Standardfenster von 30 Tagen und die Confidence bleiben für gewöhnliche Samples unverändert.

Die Formel für die Schwelle und den Reset des Lernens beschreibt [Adaptives Lernen](wiki/Adaptives-Lernen-und-Hydraulik.md), externe Sensoren beschreibt [Externe Lecksensoren](wiki/Externe-Lecksensoren.md).

### Hydraulische Einstellungen

Referenzwerte: Nennweite 25 mm (DN25) und statischer Druck 3,5 bar.

Diese Einstellungen bilden nur einen Plausibilitätsrahmen. Eine exakte theoretische Berechnung des maximalen Durchflusses sind sie nicht.

### Absperranforderung

Jeder Detektor lässt sich einzeln so einstellen, dass er eine Absperrung anfordert. Die Entität „Absperranforderung“ ist unabhängig von der Quittierung.

Vorsichtige Standardwerte:

- Slow Leak: keine Absperrung
- Low Flow: keine Absperrung
- High Flow: keine Absperrung
- Burst Leak: Absperranforderung eingeschaltet

Die Steuerung des Ventils liegt bewusst außerhalb und muss ausdrücklich eingerichtet werden. So entscheidest du, welches vorhandene `valve.*` oder `switch.*` reagieren soll.

Öffne das Ventil nie automatisch, wenn die Anforderung auf `off` geht. Nach dem Schließen fließt kein Wasser mehr, deshalb gilt ein Rohrbruch nach etwa 60 Sekunden als beendet. Beim Öffnen liefe das Wasser wieder in die Bruchstelle. Öffne es von Hand, nachdem du die Ursache gefunden hast.

### Experteneinstellungen

Die Einstellungen sind in Abschnitte gegliedert: Slow Leak, Low Flow, High Flow, Rohrbruch, Absperrung, Lernmodell, Bypass und Messung. Jede ist im Formular mit ihrem Standardwert erklärt.

Elf selten gebrauchte Feineinstellungen sind ausgeblendet. Sie wirken weiter und erscheinen in ihrem Abschnitt, sobald diese Installation einen anderen Wert als den Standard nutzt. Auf den Standard zurückgestellt, verschwinden sie wieder:

| Ausgeblendete Einstellung | Standard |
|---|---|
| Low-Flow-Stabilität: Früherkennung und Fenster | 30 min und 15 min |
| Relative Stabilitätstoleranz, absolute Mindesttoleranz, erforderlicher stabiler Anteil | 10 %, 20 l/h, 90 % |
| Burst-Anstiegsgrenze und Bestätigungszeit | 1.000 l/h in 10 s, 10 s |
| Burst-Leak-Faktor auf gelerntes Maximum | 1,8 |
| Hydraulischer Burst-Plausibilitätsfaktor, Rohrdurchmesser, statischer Druck | 0,75, 25 mm, 3,5 bar |

Solange sie ausgeblendet sind, richten sich die beiden Stabilitätszeiten nach der Low-Flow-Erkennungszeit.

Ändere diese Werte möglichst nur auf Grundlage gemessener Daten aus dem Haushalt.

### Gültigkeit der Messungen und Navigation

`source_max_age_seconds` steht standardmäßig auf 0 (keine künstliche Grenze für Lücken), Bereich 0 bis 3600. Das ist die Experteneinstellung „Maximal anrechenbarer Abstand zwischen zwei Messwertmeldungen“.

Nur frische, gültige Durchflussmeldungen bestätigen abgeschlossene Intervalle. Ticks liefern null. Eine positive Grenze schließt Gleichheit ein: 60 s zählen bei einer Grenze von 60 s. Längere Intervalle fügen null hinzu, ohne bisher gesammelte bestätigte Monitoring-Evidenz zu entfernen. Normale folgende Meldungen zählen sofort. Der Automatikbetrieb lernt nie die Meldekadenz.

Ein beobachteter ungültiger, nicht verfügbarer oder unbekannter Durchfluss unterbricht die Kette, und die erste Meldung nach der Rückkehr fügt null hinzu. Kurze Unterbrechungen derselben Quelle erhalten bestätigten Monitoring-Fortschritt von Slow, Low und High, löschen Ruhefenster und unbestätigte Burst-Kandidaten und erhalten aktive Lecks und Absperranforderungen. Ein Ausfall ist kein Durchfluss von null. Werte, die tatsächlich zurückkommen, folgen den bestehenden Regeln für Erkennung und Reset. Ein Wechsel der eingestellten Quelle verwirft unbestätigtes Monitoring, statt es zu übertragen.

Ohne positive Grenze lassen sich berechtigt langsame Meldungen und ein stiller Ausfall der Kommunikation zwischen zwei gültigen Meldungen nicht unterscheiden. Nach 1 Stunde ohne gültige Messung (MQTT-Quellen mit `force_update: true` und nicht verfügbare Sensoren) oder 24 Stunden (andere Sensoren) erscheint ein Reparaturhinweis, die Karte wird gelb, die Status-Entität setzt `measurement_overdue`, und alle eingerichteten Handys bekommen eine Nachricht je Ausfall. Ein externer Lecksensor, der 1 Stunde nicht verfügbar oder 24 Stunden unbekannt ist, wird genauso gemeldet. Ausfälle innerhalb von 5 Minuten kommen in einer Nachricht. Manche Batteriesensoren melden auch mit leerer Batterie weiter „trocken“. Das lässt sich nicht erkennen, überwache deshalb zusätzlich ihren Batteriestand.

Leicht negativer Durchfluss bis -20 l/h ist Rauschen des Zählers im Stillstand und zählt als 0. Kleinere und nicht endliche Samples sind ungültig und nicht null. Die Durchflussgrenzen für Low- und High-Ruhe und für den Burst-Reset bleiben strikt positiv. Andere Schwellen und Erkennungszeiten bleiben unverändert. Seit 3.1.0 nennt die Warnung im Log zu ungültigen Durchflusswerten Rohwert und Einheit und erscheint höchstens einmal pro Stunde.

Alle Formulare für Quellen, Experteneinstellungen und Empfänger bieten „Zurück ohne Speichern“. Änderungen an Empfängern wirken sofort und lassen die Erkennungstimer weiterlaufen. Änderungen an Quellen setzen den Zählerbezug neu, setzen unbestätigte Fenster und das Lernen zurück und erhalten bestätigte Sicherheitszustände. Die README behandelt die Stufung des Gesamtzählers, den parallelen Versand in Home Assistant und die Bedeutung von Unterbrechungen.

F02 ist abgeschlossen. Der allgemeine Lernpfad schließt Zeiten mit Bypass aus, und High-Spitzen heben die Grenze dort nie an. Unter F04 V3 kann ein getrenntes Tor mit wiederholter Bestätigung nur saubere, normal beendete High-Episoden in einen unabhängigen Long-Term-Kanal aufnehmen. Identität und Übersetzungsschlüssel der Entität `effective_high_threshold` bleiben erhalten, und ihr angezeigter Wert bleibt statisch.

### Konfiguration für F04 V3

Die Standard-Basis für Burst beträgt 3.500 l/h. Ausdrücklich gespeicherte Werte bleiben erhalten.

Externe Binärsensoren lassen sich bei der Einrichtung oder unter Konfigurieren → Externe Lecksensoren hinzufügen. Jede Quelle hat ihren eigenen Beitrag zur Absperranforderung (Standard true). Empfänger haben getrennte Berechtigungen für `allow_external_reset` (Standard false) und die globale Quittierung. Ein externer Reset verlangt immer, dass der aktuelle Tracker „zuhause“ meldet.

Mehr steht im Wiki: [Externe Lecksensoren](wiki/Externe-Lecksensoren.md) zu Ablauf und Reset, [Persistenz und Neustartverhalten](wiki/Persistenz-und-Betrieb.md) zu Neustart und fehlgeschlagenem Speichern, [Adaptives Lernen](wiki/Adaptives-Lernen-und-Hydraulik.md) zu Kalibrierung und Schwellen.

### Low-Reset, Quittierung und Dauer: Nachtrag

MQTT-Durchflusssensoren brauchen `force_update: true`, damit wiederholte gleiche Telegramme Home Assistant erreichen. Ein kurzes MQTT-Ablaufintervall oder ein ausdrücklich gesetzter Timeout der Quelle kann die Reset-Evidenz immer wieder unterbrechen. Fehlende Meldungen bedeuten nie null.

Die Dauer eines Ereignisses in Sekunden hat zusätzlich Anzeigeattribute auf Deutsch und Englisch.

#### F04-Sicherheitsreview: MQTT-Messherkunft und Quittierung

MQTT-Durchflussquellen brauchen die originale Messzeit von Funk oder Empfänger mit Zeitzone im JSON-Feld `timestamp`. `force_update` allein beweist keine neue Messung. Retained, alte oder nicht gebundene Nachrichten liefern keine Evidenz. Fehlt die Messherkunft, sperrt die Integration die Auswertung und legt einen Reparaturhinweis an. Bestehende aktive Alarme bleiben erhalten. Fremde Discovery überschreibt die Integration nicht.

Seit 3.0.5 gilt ein MQTT-Telegramm ohne das Feld, das das `value_template` des Durchflusssensors liest, nicht mehr als Messung (`measurement_field_missing`). So kann ein Template, das den vorigen Wert weitergibt, keinen alten Durchfluss als frische Messung ausgeben. Die aktuelle Discovery von wmbusmeters ist davon nicht betroffen.

Die Startgrenze wird zum tatsächlichen Beginn des Setups erfasst und nach dem Wiederherstellen des Stores an die Prüfung der Messherkunft gebunden. Eine strengere gespeicherte Grenze bleibt erhalten. Ein neues Telegramm wird deshalb nicht nur wegen normaler Zustellverzögerung von MQTT als Messung von vor dem Start abgelehnt. Die erste gültige Messung liefert weiterhin 0 Sekunden Evidenz. Ein Wechsel der Messquelle setzt eine neue Grenze. Die Prüfungen auf Unterbrechung, Wiederholung, retained Nachrichten und Alter bleiben wirksam.

Eine Quittierung wird erst nach erfolgreichem Speichern veröffentlicht. Status und Dauer beziehen sich auf dasselbe hydraulische oder externe Ereignis.

#### Hydraulische Überwachung

Seit 1.2.0-beta.3 hat das vorhandene Gerät der Integration einen regulären Sensor „Hydraulische Überwachung“ (`hydraulic_monitoring_status`). Seine stabile Unique-ID setzt sich aus der ID des Config Entry und diesem Schlüssel zusammen.

| Zustand | Bedeutung |
|---|---|
| Aktiv (`active`) | Der Manager hat die Durchflussquelle zugelassen und verarbeitet ihre gültigen Messungen. |
| Warte auf Messung (`waiting_for_measurement`) | Nach dem Start oder einem Quellenwechsel fehlt noch die erste gültige Messung, und eine ausdrückliche Sperre wurde nicht festgestellt. |
| Gesperrt (`blocked`) | Eine Messung wurde abgelehnt, die Quelle ist ungültig oder nicht verfügbar, oder ihr eingestellter Timeout wurde erreicht. |

„Kein Alarm“ heißt nicht automatisch „Überwachung aktiv“. Der Sensor bleibt auch bei einer Sperre verfügbar. Ein zuvor bestätigter aktiver Alarm und sein Beitrag zur Absperrung bleiben nach den bestehenden Resetregeln erhalten. Quittierung und Stummschaltung ändern die hydraulische Zulassung nicht.

Hilfreiche Attribute:

- `reason`: die tatsächliche letzte Entscheidung des Managers über Zulassung oder Sperre.
- `source_entity_id`: die Durchflussquelle.
- `source_available`: der vorhandene Freigabewert des Managers.
- `mqtt_provenance_status`: die Prüfung von MQTT.
- `last_valid_measurement`: der Zeitstempel der letzten gültigen Meldung in Home Assistant und kein erfundener physischer Zeitstempel. Er wird live angezeigt, aber nicht im Verlauf gespeichert.
- `observation_age_seconds`: das monotone Alter dieser Beobachtung.

Nicht vorhandene optionale Werte bleiben leer oder null. Während eines Quellenwechsels wartet die Anzeige, bis die neue Quelle zugelassen ist, auch wenn der Freigabewert des Managers kurz noch die alte Quelle beschreibt. Die Anzeige ändert weder diesen Wert noch Evidenz, Erkennung oder Persistenz.

##### Übersetzung der Zustände und Diagnose

| Interner Zustand | Deutsch | Englisch |
|---|---|---|
| `active` | Aktiv | Active |
| `waiting_for_measurement` | Warte auf Messung | Waiting for measurement |
| `blocked` | Gesperrt | Blocked |

Der Sensor ist regulär, gehört zum vorhandenen Gerät der Integration und bleibt bei einer Sperre verfügbar, solange die Integration selbst geladen ist. Seine Entitäts-ID lässt sich umbenennen. Finde ihn deshalb über das Gerät oder seinen Übersetzungsschlüssel, statt eine feste ID `sensor.*` anzunehmen. Bei einer Neubindung der Quelle hat Warten Vorrang vor dem alten Wert `source_available`, der kurz erhalten bleibt. Eine ausdrücklich unbekannte oder nicht verfügbare Meldung oder eine abgelehnte Originalmessung bedeutet Gesperrt.

`reason` beschreibt die letzte Entscheidung des Managers, zum Beispiel `source_timeout`, `source_unavailable`, `invalid_flow_measurement`, `pre_startup_measurement` oder `clock_changed`.

`mqtt_provenance_status` ist der Status des Adapters für die Messherkunft. Nach einem späteren Ausfall kann er noch die frühere erfolgreiche Prüfung nennen. Lies ihn deshalb zusammen mit dem aktuellen Zustand des Sensors und `reason`. Der Gesamtstatus zeigt diese Diagnosen auch unter `measurement_diagnostics`, darunter `mqtt_measurement_provenance.admission_since` und den eingestellten und wirksamen Timeout der Quelle. Folge den [Schritten zur Diagnose](wiki/Troubleshooting.md#hydraulische-überwachung-warten-oder-gesperrt).

Das Setup erfasst seinen tatsächlichen Beginn vor dem Zugriff auf den Store. Nach dem Wiederherstellen wird die MQTT-Grenze einmal an `max(gespeichertes admission_since, Beginn des Setups)` gebunden. Ein Wechsel der Generation der Quelle bindet eine neue Grenze. Weder der erste Empfang noch ein Aufruf der Prüfung verschiebt sie nur wegen der Übertragungsdauer nach vorn. Retained, wiederholte, außer der Reihe eintreffende, zukünftige, veraltete und vor einer Unterbrechung entstandene Originale bleiben abgelehnt. Fehlt die Messherkunft, weicht die Integration nie auf die Empfangszeit oder auf JSON-Attribute des Gesamtwerts aus. Die erste angenommene Meldung beginnt mit null Sekunden Evidenz.

Wird die Systemuhr im Betrieb korrigiert, beginnt die Überwachung mit der korrigierten Uhr neu, sobald ein Telegramm das zeigt (`clock_changed`). Dieses Telegramm zählt nicht, das nächste schon. Geht die Uhr des Senders nach, startet die Überwachung um diesen Rückstand später. Ab 5 Minuten Rückstand werden Telegramme abgelehnt. Aktive Alarme bleiben erhalten. Eine exakte Wiederholung des letzten Telegramms wird ignoriert. Sie liefert keine Evidenz und unterbricht sie nicht.

Schlägt das Speichern fehl, läuft die Erkennung weiter, und ein Reparaturhinweis erscheint. Bei MQTT-Quellen endet ein laufender Alarm dann erst, wenn das Speichern wieder gelingt. Ohne laufende Erkennung wird höchstens alle 15 Minuten gespeichert, sonst innerhalb von 10 Sekunden und bei Beginn oder Ende eines Alarms innerhalb von 1 Sekunde.
