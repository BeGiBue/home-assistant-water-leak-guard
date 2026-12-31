/*
 * Water Leak Guard card for Home Assistant dashboards.
 *
 * Frontend view for the `water_leak_detection` integration. The card is a pure
 * view on the existing entities and services and is not a trust boundary: it
 * never holds recipient tokens or reset nonces, and every safety decision
 * (authorization, Home presence, allowed alarm actions) stays in the backend.
 *
 * Alarm actions (stage C): the card asks `water_leak_detection/session` what this
 * device may do and shows only those actions. It asks on connect, when the page
 * becomes visible, when an alarm starts, after each command, when the paired
 * recipient's tracker changes and every 60 s during an alarm – never per render. The device is identified by the
 * backend through the HA login of the connection, paired with one notification
 * recipient; "home" comes only from that recipient's device tracker in the
 * backend. Every action is re-checked by the backend when it is executed.
 *   - Mute: this device only, also away.
 *   - Global acknowledgement: only while that recipient is Home.
 *   - External reset: external leaks only, Home and permission required; asks first.
 *   - Hydraulic alarms have no card command. They end when the flow meets their
 *     quiet/reset condition. Switching the Slow Leak or Low Flow detector off, or
 *     starting the bypass (Slow Leak, Low Flow, High Flow), also ends that detector's ACTIVE alarm at
 *     once (incl. its share of the shutoff request) without fixing the cause; the
 *     card asks for confirmation first. Burst Leak can be neither disabled nor bypassed.
 *   - Since 0.5.0 the card has no detector switches. "Disable detection" exists
 *     only inside the alarm box while that detector's alarm is ACTIVE, and both
 *     alarm-ending actions (disable, bypass start during a Slow, Low or High alarm) are
 *     offered only to a paired device at home – the same rule as every other
 *     action that ends an alarm ("acknowledge from anywhere, clear only from
 *     home"). This is a card rule only: HA entities and services stay unrestricted.
 * Acknowledging and muting never end detection, the alarm or the shutoff request.
 *
 * License: AGPL-3.0-only (same as the integration).
 */

const CARD_VERSION = "3.2.0";
const DOMAIN = "water_leak_detection";
const CARD_TAG = "water-leak-guard-card";
const EDITOR_TAG = "water-leak-guard-card-editor";

/** Backend card commands as registered in websocket.py (`config_entry_id` optional in all). */
const INTERFACE = {
  session: `${DOMAIN}/session`, // { config_entry_id? } -> { paired, recipient_id, home, can_global_ack, can_external_reset, ... }
  mute: `${DOMAIN}/mute`, // { config_entry_id?, event_id }
  acknowledge: `${DOMAIN}/acknowledge`, // { config_entry_id?, event_id }
  externalReset: `${DOMAIN}/external_reset`, // { config_entry_id?, event_id, source_id, source_generation }
};

/** Stable error codes of the backend commands, plus HA's own unknown_command. */
const ERROR_CODES = [
  "not_paired",
  "not_home",
  "not_allowed",
  "event_not_active",
  "not_committed",
  "rejected",
  "instance_not_found",
  "unknown_command",
  "mute_not_applicable",
];
const SESSION_MIN_INTERVAL_MS = 5000;
const SESSION_ALARM_INTERVAL_MS = 60000;
/** While a button is pressed the content is not replaced (else its click is lost). */
const PRESS_HOLD_MS = 700;
/** An unanswered in-card confirmation disappears after this time. */
const CONFIRM_TIMEOUT_MS = 30000;

const MONITORING_STATES = ["active", "waiting_for_measurement", "blocked"];

const DEFAULT_CONFIG = {
  show_flow: true,
  show_detectors: true,
  show_bypass: true,
  show_external: true,
  show_learning: true,
  show_background: true,
  // Sections (bypass, learning) start expanded; true starts them collapsed
  // (e.g. for an 800×480 wall display).
  collapsed: false,
  bypass_presets: [60, 120, 240],
};

const I18N = {
  de: {
    title: "Wasserwächter",
    not_found: "Keine Instanz der Integration gefunden. Bitte im Karteneditor die Status-Entität wählen.",
    loading: "Lädt …",
    fallback_alarm: "⚠ Leckalarm aktiv – Details im Gerät der Integration",
    status: {
      unavailable: "Status nicht verfügbar",
      source_unavailable: "Messquelle nicht verfügbar",
      idle: "Kein Alarm",
      all_quiet: "Alles ruhig",
      impaired: "Überwachung eingeschränkt",
      detectors_off: "Erkennung teilweise aus",
      bypass_active: "Bypass aktiv",
      slow_leak_monitoring: "Slow Leak wird geprüft",
      low_flow_monitoring: "Low Flow wird geprüft",
      high_flow_monitoring: "High Flow wird geprüft",
      burst_leak_monitoring: "Burst Leak wird geprüft",
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Externes Leck",
    },
    detector: {
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Externer Sensor",
    },
    detector_hint: {
      slow_leak: "Sehr kleiner Dauerverlust",
      low_flow: "Mäßiger Durchfluss über lange Zeit",
      high_flow: "Anhaltend hoher Verbrauch",
      burst_leak: "Rohrbruch",
    },
    phase: { idle: "Bereit", monitoring: "Prüft", active: "Alarm", off: "Aus", bypass: "Bypass", paused: "Pausiert" },
    paused_hint: "Ohne gültige Messung wird nicht ausgewertet. Laufender Fortschritt bleibt erhalten.",
    monitoring: {
      label: "Hydraulische Überwachung",
      active: "Aktiv",
      waiting_for_measurement: "Warte auf Messung",
      blocked: "Gesperrt",
      unavailable: "Nicht verfügbar",
      missing: "Unbekannt",
      impaired: "Eingeschränkt",
    },
    monitoring_hint: {
      impaired: "Die Überwachung meldet „aktiv“, aber die Messquelle liefert nichts oder der Speicher ist gestört. Ein Leck wird möglicherweise nicht erkannt; bestehende Alarme bleiben bestehen.",
      active: "Der Durchfluss wird ausgewertet.",
      waiting_for_measurement: "Seit dem Start liegt noch keine gültige Messung vor. Die Leckerkennung wertet noch nichts aus.",
      blocked: "Messwerte werden zurzeit nicht ausgewertet. Bestehende Alarme bleiben bestehen.",
      unavailable: "Die Entität ist nicht verfügbar. Der Überwachungszustand ist unbekannt.",
      missing: "Diese Version der Integration meldet ihren Überwachungszustand nicht (ab 1.2.0-beta.3). Ob ausgewertet wird, ist unbekannt.",
    },
    monitoring_details: "Grund und Messherkunft",
    monitoring_ok: "Hydraulische Überwachung aktiv",
    unit_lph: "l/h",
    unit_l: "l",
    detail: {
      reason: "Grund",
      source: "Messquelle",
      provenance: "MQTT-Messherkunft",
      last_measurement: "Letzte gültige Messung",
      age: "Alter",
    },
    reason: {
      verified_measurement: "Gültige Messung",
      waiting_for_measurement: "Noch keine Messung seit dem Start",
      source_unavailable: "Messquelle meldet keinen gültigen Zustand",
      source_missing: "Messquellen-Entität fehlt",
      source_timeout: "Zu lange keine neue Messung (Expertengrenze überschritten)",
      invalid_flow_measurement: "Ungültiger Messwert",
      clock_changed: "Systemuhr wurde korrigiert, warte auf die nächste Messung",
      awaiting_original_measurement: "Warte auf originale Messzeit des Zählers",
      startup_not_initialized: "Start noch nicht abgeschlossen",
      unsupported_mqtt_adapter: "MQTT-Quelle wird nicht unterstützt",
      original_measurement_missing: "Originale Messzeit fehlt im MQTT-Telegramm (Feld timestamp)",
      retained_or_unbound_message: "Gespeicherte (retained) oder nicht zuordenbare MQTT-Nachricht",
      out_of_order_original_message: "MQTT-Nachricht in falscher Reihenfolge",
      pre_startup_measurement: "Messung stammt von vor dem Start",
      unbound_rendered_state: "Zustand ohne zugehörige MQTT-Messung",
      measurement_field_missing: "Messwert fehlt im MQTT-Telegramm",
      invalid_original_identity: "Ungültige Messkennung",
      replayed_or_out_of_order_measurement: "Wiederholte oder veraltete Messung",
      future_measurement: "Messzeit liegt in der Zukunft",
      stale_measurement: "Messung ist zu alt",
      verified_original_measurement: "Originale Messzeit geprüft",
      not_mqtt: "Keine MQTT-Quelle",
    },
    alarm: "Leckalarm",
    shutoff: "Absperrung angefordert",
    no_shutoff: "Keine Absperrung",
    since: "seit",
    duration: "Dauer",
    volume: "Volumen",
    acknowledged: "Quittiert",
    acknowledged_by: "Quittiert von {who}",
    not_acknowledged: "Nicht quittiert",
    acknowledge: "Global quittieren",
    acknowledge_hint: "Quittieren stoppt nur Benachrichtigungen. Erkennung, Alarm und Absperranforderung bleiben bestehen.",
    mute: "Für dieses Gerät stummschalten",
    mute_hint: "Stoppt Benachrichtigungen nur für dieses Gerät. Erkennung, Alarm und Absperranforderung bleiben bestehen.",
    muted_here: "Auf diesem Gerät stummgeschaltet",
    mute_for: "Für {name} stummschalten",
    mute_hint_for: "Stoppt Benachrichtigungen nur für {name}. Erkennung, Alarm und Absperranforderung bleiben bestehen.",
    muted_for: "Bei {name} stummgeschaltet",
    muted_count: "Auf {n} Gerät(en) stummgeschaltet",
    requires_home: "Nur zuhause möglich",
    external_reset: "Externes Leck zurücksetzen",
    external_reset_confirm: "Externes Leck „{name}“ zurücksetzen?\n\nDer Alarm dieses Sensors und sein Beitrag zur Absperranforderung enden sofort. Das Wasser am Sensor wird dadurch nicht beseitigt. Der Sensor wird erst wieder scharf, wenn er trocken meldet.",
    how_external_reset: "Endet, sobald der Sensor wieder trocken meldet. Vorher geht es nur mit „Externes Leck zurücksetzen“, zuhause und mit Berechtigung, hier oder in der Benachrichtigung.",
    session_unpaired: "Dieses Gerät ist nicht gekoppelt – nur Anzeige.",
    session_pair_hint: "Koppeln: Einstellungen → Geräte & Dienste → Wasserwächter → Konfigurieren → Benachrichtigungsempfänger → Empfänger bearbeiten → Kopplung für die Dashboard-Karte (Benutzer oder einzelne Anmeldung).",
    session_no_backend: "Dieses Backend bietet keine Kartenaktionen an.",
    session_failed: "Kartenaktionen sind gerade nicht verfügbar.",
    success: {
      mute: "Auf diesem Gerät stummgeschaltet. Der Alarm bleibt bestehen.",
      mute_for: "Für {name} stummgeschaltet. Der Alarm bleibt bestehen.",
      acknowledge: "Global quittiert. Alarm und Absperranforderung bleiben bestehen.",
      external_reset: "Externes Leck zurückgesetzt. Der Sensor wird wieder scharf, sobald er trocken meldet.",
    },
    error: {
      not_paired: "Dieses Gerät ist nicht (mehr) gekoppelt.",
      not_home: "Nur zuhause möglich: Dieses Gerät ist laut Device Tracker nicht zuhause.",
      not_allowed: "Diese Aktion ist für dieses Gerät nicht freigegeben.",
      event_not_active: "Das Ereignis ist nicht mehr aktiv.",
      not_committed: "Konnte nicht dauerhaft gespeichert werden. Es wurde nichts geändert.",
      rejected: "Vom Backend abgelehnt.",
      instance_not_found: "Instanz nicht gefunden oder mehrdeutig. Bitte die Status-Entität der Karte prüfen.",
      unknown_command: "Dieses Backend bietet keine Kartenaktionen an.",
      mute_not_applicable: "Ein Wanddisplay bekommt keine Benachrichtigungen – Stummschalten entfällt.",
      unknown: "Aktion fehlgeschlagen: {msg}",
    },
    hydraulic_clears_itself: "Endet, sobald der Durchfluss die Ruhe-/Rücksetzbedingung erfüllt. Slow Leak und Low Flow enden auch beim Ausschalten ihres Detektors. Der Start des Bypass beendet Slow Leak, Low Flow und High Flow – die Ursache wird dadurch nicht behoben. Burst Leak endet nur physisch.",
    ends_slow_low: "Endet, sobald der Durchfluss die Ruhe-/Rücksetzbedingung erfüllt. „Erkennung abschalten“ oder der Start des Bypass beenden den Alarm ebenfalls sofort – die Ursache (z. B. ein offener Hahn oder ein Leck) wird dadurch nicht behoben.",
    ends_high: "Endet, sobald der Durchfluss die Ruhe-/Rücksetzbedingung erfüllt. Der Start des Bypass beendet den Alarm ebenfalls sofort – die Ursache (z. B. ein offener Hahn oder ein Leck) wird dadurch nicht behoben.",
    ends_burst: "Endet nur physisch: sobald der Durchfluss die Ruhe-/Rücksetzbedingung erfüllt. Burst Leak lässt sich weder ausschalten noch per Bypass überbrücken.",
    confirm_disable: "Ein Alarm „{kind}“ läuft. Ausschalten des Detektors beendet diesen Alarm und seinen Beitrag zur Absperranforderung sofort. Die Ursache (z. B. ein offener Hahn oder ein Leck) wird dadurch nicht behoben. Der Burst-Leak-Schutz bleibt aktiv.\n\nDetektor trotzdem ausschalten?",
    confirm_bypass: "Ein Alarm läuft. Der Start des Bypass beendet laufende Alarme von Slow Leak, Low Flow und High Flow und ihren Beitrag zur Absperranforderung sofort. Die Ursache (z. B. ein offener Hahn oder ein Leck) wird dadurch nicht behoben. Der Burst-Leak-Schutz bleibt aktiv.\n\nBypass trotzdem starten?",
    storage_paused_hint: "Laufzeitspeicher beschädigt – der Zustand der Erkennung ist nicht gesichert.",
    overdue_banner: "Seit längerer Zeit keine gültige Messung (letzte: {time}). Ein Leck wird möglicherweise nicht erkannt.",
    detectors_off_banner: "Ausgeschaltet: {kinds}. Solche Lecks werden nicht erkannt. Einschalten auf der Geräteseite der Integration.",
    external_offline_banner: "Ein externer Lecksensor ist nicht erreichbar. Ein Leck an dieser Stelle würde nicht erkannt.",
    action_failed: "Aktion abgelehnt: {msg}",
    confirm_ok: "Bestätigen",
    confirm_cancel: "Abbrechen",
    integration_unavailable: "Die Integration liefert keinen Status. Die Anzeige ist nicht aktuell.",
    sensor_unavailable: "Nicht verfügbar",
    flow: "Durchfluss",
    flow_unavailable: "Kein Messwert",
    high: "High",
    burst: "Burst",
    detectors: "Erkennung",
    disable_detection: "Erkennung abschalten",
    disable_detection_hint: "Schaltet diesen Detektor aus und beendet damit seinen Alarm. Wieder einschalten über die Geräteseite der Integration.",
    bypass_start_alarm: "Bypass starten",
    bypass: "High-Flow-Bypass",
    bypass_off: "Aus – nichts wird unterdrückt",
    bypass_on: "Aktiv – noch {left}",
    bypass_until: "bis {time}",
    bypass_presets: "Dauer wählen",
    bypass_stop: "Beenden",
    bypass_default: "Standard",
    bypass_note: "Unterdrückt Slow Leak, Low Flow und High Flow. Burst Leak und externe Lecksensoren melden weiter.",
    external: "Externe Lecksensoren",
    external_phase: { ARMED: "Trocken", ACTIVE: "Leck", RESET_WAITING_FOR_OFF: "Wartet auf trocken" },
    external_conflict: "Identitätskonflikt",
    contributes_shutoff: "Löst Absperrung aus",
    learning: "Lernmodell",
    confidence: { insufficient: "Unzureichend", learning: "Lernt", reliable: "Zuverlässig", unknown: "Unbekannt" },
    coverage: "Abdeckung",
    coverage_short: "{n}/{w} Tage",
    days: "{n} von {w} Tagen",
    days_unit: "Tage",
    learned_max: "Normalspitze",
    long_term_max: "Langzeit-Max.",
    long_term_max_long: "Langzeitmaximum",
    samples: "Lernwerte",
    learned_burst: {
      learning: "Gelernte Rohrbruch-Grenze: ab {date}, danach zuerst im Probebetrieb.",
      learning_open: "Gelernte Rohrbruch-Grenze: Es fehlen noch Lernwerte.",
      trial: "Gelernte Rohrbruch-Grenze im Probebetrieb: {limit} l/h. Seit {date} hätte sie {n}-mal ausgelöst. Aktiv ist weiter {current} l/h.",
      auto: "Sie schaltet sich frühestens am {date} selbst ein.",
      auto_open: "Sie schaltet sich selbst ein, sobald genug Tage mit Verbrauch ohne Probealarm zusammen sind.",
      manual: "Du hast sie ausgeschaltet. Einschalten auf der Geräteseite der Integration.",
      active: "Gelernte Rohrbruch-Grenze aktiv: {limit} l/h. Ausschalten auf der Geräteseite der Integration.",
      not_needed: "Für eine engere Rohrbruch-Grenze ist euer normaler Verbrauch zu hoch. Aktiv ist weiter {current} l/h.",
    },
    reset_learning: "Lernmodell zurücksetzen",
    reset_learning_confirm: "Alle gelernten Werte löschen? Die gelernte Rohrbruch-Grenze wird ausgeschaltet und schaltet sich nach neuem Lernen und Probebetrieb selbst wieder ein. Übrige Einstellungen und aktive Alarme bleiben unverändert.",
    storage_recovery: "Laufzeitspeicher beschädigt – Alarm und Absperrung bleiben aus Sicherheitsgründen aktiv. Bitte Backup wiederherstellen.",
    source_unavailable_banner: "Die Messquelle liefert keine gültigen Werte. Laufende Alarme bleiben bestehen.",
    editor: {
      entity: "Status-Entität",
      title: "Titel (optional)",
      show_flow: "Durchfluss",
      show_detectors: "Erkennung",
      show_bypass: "Bypass",
      show_external: "Externe Sensoren",
      show_learning: "Lernmodell",
      show_background: "Hintergrundmotiv",
      collapsed: "Abschnitte eingeklappt starten",
      title_hint: "Ohne Titel wird der Gerätename aus Home Assistant verwendet.",
    },
  },
  en: {
    title: "Water Leak Guard",
    not_found: "No Water Leak Guard instance found. Pick the status entity in the card editor.",
    loading: "Loading …",
    fallback_alarm: "⚠ Leak alarm active – see the integration's device for details",
    status: {
      unavailable: "Status unavailable",
      source_unavailable: "Source unavailable",
      idle: "No alarm",
      all_quiet: "All quiet",
      impaired: "Monitoring impaired",
      detectors_off: "Detection partly off",
      bypass_active: "Bypass active",
      slow_leak_monitoring: "Checking Slow Leak",
      low_flow_monitoring: "Checking Low Flow",
      high_flow_monitoring: "Checking High Flow",
      burst_leak_monitoring: "Checking Burst Leak",
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "External leak",
    },
    detector: {
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "External sensor",
    },
    detector_hint: {
      slow_leak: "Very small continuous loss",
      low_flow: "Moderate flow lasting too long",
      high_flow: "Sustained high consumption",
      burst_leak: "Pipe failure",
    },
    phase: { idle: "Ready", monitoring: "Checking", active: "Alarm", off: "Off", bypass: "Bypass", paused: "Paused" },
    paused_hint: "Nothing is evaluated without a valid measurement. Existing progress is kept.",
    monitoring: {
      label: "Hydraulic monitoring",
      active: "Active",
      waiting_for_measurement: "Waiting for measurement",
      blocked: "Blocked",
      unavailable: "Unavailable",
      missing: "Unknown",
      impaired: "Impaired",
    },
    monitoring_hint: {
      impaired: "Monitoring reports “active”, but the source delivers nothing or the storage is impaired. A leak may go undetected; existing alarms stay active.",
      active: "Flow is being evaluated.",
      waiting_for_measurement: "No valid measurement since startup yet. Leak detection is not evaluating anything yet.",
      blocked: "Measurements are currently not evaluated. Existing alarms stay active.",
      unavailable: "The entity is unavailable. The monitoring state is unknown.",
      missing: "This integration version does not report its monitoring state (available from 1.2.0-beta.3). Whether it is evaluating is unknown.",
    },
    monitoring_details: "Reason and measurement provenance",
    monitoring_ok: "Hydraulic monitoring active",
    unit_lph: "L/h",
    unit_l: "L",
    detail: {
      reason: "Reason",
      source: "Source",
      provenance: "MQTT provenance",
      last_measurement: "Last valid measurement",
      age: "Age",
    },
    reason: {
      verified_measurement: "Valid measurement",
      waiting_for_measurement: "No measurement since startup yet",
      source_unavailable: "Source reports no valid state",
      source_missing: "Source entity is missing",
      source_timeout: "No new measurement for too long (expert limit exceeded)",
      invalid_flow_measurement: "Invalid measurement",
      clock_changed: "System clock was corrected, waiting for the next measurement",
      awaiting_original_measurement: "Waiting for the meter's original measurement time",
      startup_not_initialized: "Startup not finished yet",
      unsupported_mqtt_adapter: "Unsupported MQTT source",
      original_measurement_missing: "Original measurement time missing in MQTT message (timestamp field)",
      retained_or_unbound_message: "Retained or unbound MQTT message",
      out_of_order_original_message: "MQTT message out of order",
      pre_startup_measurement: "Measurement predates startup",
      unbound_rendered_state: "State without a matching MQTT measurement",
      measurement_field_missing: "Measurement missing in MQTT message",
      invalid_original_identity: "Invalid measurement identity",
      replayed_or_out_of_order_measurement: "Replayed or outdated measurement",
      future_measurement: "Measurement time lies in the future",
      stale_measurement: "Measurement is too old",
      verified_original_measurement: "Original measurement time verified",
      not_mqtt: "Not an MQTT source",
    },
    alarm: "Leak alarm",
    shutoff: "Shutoff requested",
    no_shutoff: "No shutoff",
    since: "since",
    duration: "Duration",
    volume: "Volume",
    acknowledged: "Acknowledged",
    acknowledged_by: "Acknowledged by {who}",
    not_acknowledged: "Not acknowledged",
    acknowledge: "Acknowledge globally",
    acknowledge_hint: "Acknowledging only stops notifications. Detection, alarm and shutoff request stay active.",
    mute: "Mute on this device",
    mute_hint: "Stops notifications for this device only. Detection, alarm and shutoff request stay active.",
    muted_here: "Muted on this device",
    mute_for: "Mute for {name}",
    mute_hint_for: "Stops notifications for {name} only. Detection, alarm and shutoff request stay active.",
    muted_for: "Muted for {name}",
    muted_count: "Muted on {n} device(s)",
    requires_home: "Only possible at home",
    external_reset: "Reset external leak",
    external_reset_confirm: "Reset external leak “{name}”?\n\nThis sensor's alarm and its contribution to the shutoff request end immediately. The water at the sensor is not removed. The sensor re-arms only after it reports dry.",
    how_external_reset: "Ends as soon as the sensor reports dry again. Before that, only “Reset external leak” ends it, at home and with permission, here or from the notification.",
    session_unpaired: "This device is not paired – view only.",
    session_pair_hint: "To pair: Settings → Devices & services → Water Leak Guard → Configure → Notification recipients → Edit recipient → Pairing for the dashboard card (user or single login).",
    session_no_backend: "This backend does not offer card actions.",
    session_failed: "Card actions are currently unavailable.",
    success: {
      mute: "Muted on this device. The alarm stays active.",
      mute_for: "Muted for {name}. The alarm stays active.",
      acknowledge: "Acknowledged globally. Alarm and shutoff request stay active.",
      external_reset: "External leak reset. The sensor re-arms once it reports dry.",
    },
    error: {
      not_paired: "This device is not (or no longer) paired.",
      not_home: "Only possible at home: this device's tracker is not home.",
      not_allowed: "This action is not permitted for this device.",
      event_not_active: "The event is no longer active.",
      not_committed: "Could not be saved durably. Nothing was changed.",
      rejected: "Rejected by the backend.",
      instance_not_found: "Instance not found or ambiguous. Please check the card's status entity.",
      unknown_command: "This backend does not offer card actions.",
      mute_not_applicable: "A wall display receives no notifications – there is nothing to mute.",
      unknown: "Action failed: {msg}",
    },
    hydraulic_clears_itself: "Ends once the flow meets its quiet/reset condition. Slow Leak and Low Flow also end when their detector is switched off. Starting the bypass ends Slow Leak, Low Flow and High Flow – without fixing the cause. Burst Leak ends only physically.",
    ends_slow_low: "Ends once the flow meets its quiet/reset condition. “Disable detection” or starting the bypass also ends the alarm at once – without fixing the cause (e.g. an open tap or a leak).",
    ends_high: "Ends once the flow meets its quiet/reset condition. Starting the bypass also ends the alarm at once – without fixing the cause (e.g. an open tap or a leak).",
    ends_burst: "Ends only physically: once the flow meets its quiet/reset condition. Burst Leak can be neither switched off nor bypassed.",
    confirm_disable: "A {kind} alarm is running. Switching the detector off ends this alarm and its contribution to the shutoff request immediately. The cause (e.g. an open tap or a leak) is not fixed. Burst Leak protection stays active.\n\nSwitch the detector off anyway?",
    confirm_bypass: "An alarm is running. Starting the bypass ends running Slow Leak, Low Flow and High Flow alarms and their contribution to the shutoff request immediately. The cause (e.g. an open tap or a leak) is not fixed. Burst Leak protection stays active.\n\nStart the bypass anyway?",
    storage_paused_hint: "Runtime store damaged – the detection state is not reliable.",
    overdue_banner: "No valid measurement for a long time (last: {time}). A leak may go undetected.",
    detectors_off_banner: "Switched off: {kinds}. Such leaks are not detected. Switch on via the device page of the integration.",
    external_offline_banner: "An external leak sensor is unreachable. A leak at that spot would not be detected.",
    action_failed: "Action rejected: {msg}",
    confirm_ok: "Confirm",
    confirm_cancel: "Cancel",
    integration_unavailable: "The integration reports no status. The display is not current.",
    sensor_unavailable: "Unavailable",
    flow: "Flow",
    flow_unavailable: "No reading",
    high: "High",
    burst: "Burst",
    detectors: "Detection",
    disable_detection: "Disable detection",
    disable_detection_hint: "Switches this detector off and so ends its alarm. Switch it back on from the integration's device page.",
    bypass_start_alarm: "Start bypass",
    bypass: "High Flow bypass",
    bypass_off: "Off – nothing is suppressed",
    bypass_on: "Active – {left} left",
    bypass_until: "until {time}",
    bypass_presets: "Choose duration",
    bypass_stop: "Stop",
    bypass_default: "Default",
    bypass_note: "Suppresses Slow Leak, Low Flow and High Flow. Burst Leak and external leak sensors keep reporting.",
    external: "External leak sensors",
    external_phase: { ARMED: "Dry", ACTIVE: "Leak", RESET_WAITING_FOR_OFF: "Waiting for dry" },
    external_conflict: "Identity conflict",
    contributes_shutoff: "Triggers shutoff",
    learning: "Learning",
    confidence: { insufficient: "Insufficient", learning: "Learning", reliable: "Reliable", unknown: "Unknown" },
    coverage: "Coverage",
    coverage_short: "{n}/{w} days",
    days: "{n} of {w} days",
    days_unit: "days",
    learned_max: "Normal peak",
    long_term_max: "Long-term max",
    long_term_max_long: "Long-term maximum",
    samples: "Samples",
    learned_burst: {
      learning: "Learned Burst Leak limit: from {date}, on trial first.",
      learning_open: "Learned Burst Leak limit: more samples needed.",
      trial: "Learned Burst Leak limit on trial: {limit} L/h. Alarms it would have raised since {date}: {n}. Still in use: {current} L/h.",
      auto: "It switches itself on from {date} at the earliest.",
      auto_open: "It switches itself on after enough days of use without a trial alarm.",
      manual: "You switched it off. Switch it on via the device page of the integration.",
      active: "Learned Burst Leak limit in use: {limit} L/h. Switch it off via the device page of the integration.",
      not_needed: "Your normal consumption is too high for a tighter Burst Leak limit. Still in use: {current} L/h.",
    },
    reset_learning: "Reset learning",
    reset_learning_confirm: "Delete all learned values? The learned Burst Leak limit is switched off and switches itself on again after learning and a trial. Other settings and active alarms stay unchanged.",
    storage_recovery: "Runtime store damaged – alarm and shutoff stay active for safety. Please restore a backup.",
    source_unavailable_banner: "The measurement source reports no valid values. Running alarms stay active.",
    editor: {
      entity: "Status entity",
      title: "Title (optional)",
      show_flow: "Flow",
      show_detectors: "Detection",
      show_bypass: "Bypass",
      show_external: "External sensors",
      show_learning: "Learning",
      show_background: "Background motif",
      collapsed: "Start with sections collapsed",
      title_hint: "Without a title the Home Assistant device name is used.",
    },
  },
  es: {
    title: "Water Leak Guard",
    not_found: "No se ha encontrado ninguna instancia de Water Leak Guard. Elige la entidad de estado en el editor de la tarjeta.",
    loading: "Cargando …",
    fallback_alarm: "⚠ Alarma de fuga activa – consulta los detalles en el dispositivo de la integración",
    status: {
      unavailable: "Estado no disponible",
      source_unavailable: "Fuente de medición no disponible",
      idle: "Sin alarma",
      all_quiet: "Todo tranquilo",
      impaired: "Supervisión limitada",
      detectors_off: "Detección desactivada en parte",
      bypass_active: "Bypass activo",
      slow_leak_monitoring: "Comprobando Slow Leak",
      low_flow_monitoring: "Comprobando Low Flow",
      high_flow_monitoring: "Comprobando High Flow",
      burst_leak_monitoring: "Comprobando Burst Leak",
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Fuga externa",
    },
    detector: {
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Sensor externo",
    },
    detector_hint: {
      slow_leak: "Pérdida muy pequeña y continua",
      low_flow: "Caudal moderado durante demasiado tiempo",
      high_flow: "Consumo alto prolongado",
      burst_leak: "Rotura de tubería",
    },
    phase: {
      idle: "Preparado",
      monitoring: "Comprobando",
      active: "Alarma",
      off: "Desactivado",
      bypass: "Bypass",
      paused: "En pausa",
    },
    paused_hint: "Sin una medición válida no se evalúa nada. El progreso actual se conserva.",
    monitoring: {
      label: "Supervisión hidráulica",
      active: "Activa",
      waiting_for_measurement: "Esperando medición",
      blocked: "Bloqueada",
      unavailable: "No disponible",
      missing: "Desconocida",
      impaired: "Limitada",
    },
    monitoring_hint: {
      impaired: "La supervisión indica «activa», pero la fuente no envía nada o el almacenamiento falla. Es posible que no se detecte una fuga; las alarmas existentes siguen activas.",
      active: "Se está evaluando el caudal.",
      waiting_for_measurement: "Aún no hay ninguna medición válida desde el arranque. La detección de fugas todavía no evalúa nada.",
      blocked: "Ahora mismo no se evalúan las mediciones. Las alarmas existentes siguen activas.",
      unavailable: "La entidad no está disponible. Se desconoce el estado de la supervisión.",
      missing: "Esta versión de la integración no indica el estado de la supervisión (a partir de 1.2.0-beta.3). Se desconoce si está evaluando.",
    },
    monitoring_details: "Motivo y origen de la medición",
    monitoring_ok: "Supervisión hidráulica activa",
    unit_lph: "L/h",
    unit_l: "L",
    detail: {
      reason: "Motivo",
      source: "Fuente de medición",
      provenance: "Origen de la medición MQTT",
      last_measurement: "Última medición válida",
      age: "Antigüedad",
    },
    reason: {
      verified_measurement: "Medición válida",
      waiting_for_measurement: "Aún no hay mediciones desde el arranque",
      source_unavailable: "La fuente no indica un estado válido",
      source_missing: "Falta la entidad de la fuente",
      source_timeout: "Demasiado tiempo sin una medición nueva (límite avanzado superado)",
      invalid_flow_measurement: "Medición no válida",
      clock_changed: "Se ha corregido el reloj del sistema, esperando la siguiente medición",
      awaiting_original_measurement: "Esperando la hora de medición original del contador",
      startup_not_initialized: "El arranque aún no ha terminado",
      unsupported_mqtt_adapter: "Fuente MQTT no compatible",
      original_measurement_missing: "Falta la hora de medición original en el mensaje MQTT (campo timestamp)",
      retained_or_unbound_message: "Mensaje MQTT retenido (retained) o imposible de asignar",
      out_of_order_original_message: "Mensaje MQTT en orden incorrecto",
      pre_startup_measurement: "La medición es anterior al arranque",
      unbound_rendered_state: "Estado sin una medición MQTT correspondiente",
      measurement_field_missing: "Falta la medición en el mensaje MQTT",
      invalid_original_identity: "Identificador de medición no válido",
      replayed_or_out_of_order_measurement: "Medición repetida u obsoleta",
      future_measurement: "La hora de medición está en el futuro",
      stale_measurement: "La medición es demasiado antigua",
      verified_original_measurement: "Hora de medición original comprobada",
      not_mqtt: "No es una fuente MQTT",
    },
    alarm: "Alarma de fuga",
    shutoff: "Corte solicitado",
    no_shutoff: "Sin corte",
    since: "desde",
    duration: "Duración",
    volume: "Volumen",
    acknowledged: "Confirmada",
    acknowledged_by: "Confirmada por {who}",
    not_acknowledged: "Sin confirmar",
    acknowledge: "Confirmar globalmente",
    acknowledge_hint: "Confirmar solo detiene las notificaciones. La detección, la alarma y la solicitud de corte siguen activas.",
    mute: "Silenciar en este dispositivo",
    mute_hint: "Detiene las notificaciones solo en este dispositivo. La detección, la alarma y la solicitud de corte siguen activas.",
    muted_here: "Silenciada en este dispositivo",
    mute_for: "Silenciar para {name}",
    mute_hint_for: "Detiene las notificaciones solo para {name}. La detección, la alarma y la solicitud de corte siguen activas.",
    muted_for: "Silenciada para {name}",
    muted_count: "Dispositivos silenciados: {n}",
    requires_home: "Solo es posible en casa",
    external_reset: "Restablecer fuga externa",
    external_reset_confirm: "¿Restablecer la fuga externa «{name}»?\n\nLa alarma de este sensor y su contribución a la solicitud de corte terminan de inmediato. Con ello no se elimina el agua que haya junto al sensor. El sensor no se rearma hasta que indique «seco».",
    how_external_reset: "Termina en cuanto el sensor vuelve a indicar «seco». Antes de eso, solo termina con «Restablecer fuga externa», en casa y con permiso, aquí o desde la notificación.",
    session_unpaired: "Este dispositivo no está vinculado – solo visualización.",
    session_pair_hint: "Para vincular: Configuración → Dispositivos y servicios → Water Leak Guard → Configurar → Destinatarios de las notificaciones → Editar destinatario → Vinculación para la tarjeta del panel (usuario o inicio de sesión único).",
    session_no_backend: "Este backend no ofrece acciones para la tarjeta.",
    session_failed: "Las acciones de la tarjeta no están disponibles en este momento.",
    success: {
      mute: "Silenciada en este dispositivo. La alarma sigue activa.",
      mute_for: "Silenciada para {name}. La alarma sigue activa.",
      acknowledge: "Confirmada globalmente. La alarma y la solicitud de corte siguen activas.",
      external_reset: "Fuga externa restablecida. El sensor se rearma en cuanto indique «seco».",
    },
    error: {
      not_paired: "Este dispositivo no está (o ya no está) vinculado.",
      not_home: "Solo es posible en casa: según el rastreador, este dispositivo no está en casa.",
      not_allowed: "Esta acción no está permitida para este dispositivo.",
      event_not_active: "El evento ya no está activo.",
      not_committed: "No se ha podido guardar de forma permanente. No se ha cambiado nada.",
      rejected: "Rechazado por el backend.",
      instance_not_found: "Instancia no encontrada o ambigua. Comprueba la entidad de estado de la tarjeta.",
      unknown_command: "Este backend no ofrece acciones para la tarjeta.",
      mute_not_applicable: "Una pantalla de pared no recibe notificaciones: no hay nada que silenciar.",
      unknown: "Error en la acción: {msg}",
    },
    hydraulic_clears_itself: "Termina en cuanto el caudal cumple la condición de reposo/restablecimiento. Slow Leak y Low Flow también terminan al desactivar su detector. Iniciar el bypass termina Slow Leak, Low Flow y High Flow, sin eliminar la causa. Burst Leak solo termina físicamente.",
    ends_slow_low: "Termina en cuanto el caudal cumple la condición de reposo/restablecimiento. «Desactivar detección» o iniciar el bypass también termina la alarma de inmediato, sin eliminar la causa (p. ej. un grifo abierto o una fuga).",
    ends_high: "Termina en cuanto el caudal cumple la condición de reposo/restablecimiento. Iniciar el bypass también termina la alarma de inmediato, sin eliminar la causa (p. ej. un grifo abierto o una fuga).",
    ends_burst: "Solo termina físicamente: en cuanto el caudal cumple la condición de reposo/restablecimiento. Burst Leak no se puede desactivar ni omitir con el bypass.",
    confirm_disable: "Hay una alarma «{kind}» en curso. Desactivar el detector termina de inmediato esta alarma y su contribución a la solicitud de corte. La causa (p. ej. un grifo abierto o una fuga) no se elimina. La protección Burst Leak sigue activa.\n\n¿Desactivar el detector de todos modos?",
    confirm_bypass: "Hay una alarma en curso. Iniciar el bypass termina de inmediato las alarmas en curso de Slow Leak, Low Flow y High Flow y su contribución a la solicitud de corte. La causa (p. ej. un grifo abierto o una fuga) no se elimina. La protección Burst Leak sigue activa.\n\n¿Iniciar el bypass de todos modos?",
    storage_paused_hint: "Almacenamiento de ejecución dañado – el estado de la detección no es fiable.",
    overdue_banner: "Sin medición válida desde hace mucho tiempo (última: {time}). Es posible que no se detecte una fuga.",
    detectors_off_banner: "Desactivado: {kinds}. Estas fugas no se detectan. Actívalo en la página del dispositivo de la integración.",
    external_offline_banner: "Un sensor de fugas externo no es accesible. No se detectaría una fuga en ese lugar.",
    action_failed: "Acción rechazada: {msg}",
    confirm_ok: "Confirmar",
    confirm_cancel: "Cancelar",
    integration_unavailable: "La integración no indica ningún estado. La información mostrada no está actualizada.",
    sensor_unavailable: "No disponible",
    flow: "Caudal",
    flow_unavailable: "Sin medición",
    high: "High",
    burst: "Burst",
    detectors: "Detección",
    disable_detection: "Desactivar detección",
    disable_detection_hint: "Desactiva este detector y termina así su alarma. Vuelve a activarlo en la página del dispositivo de la integración.",
    bypass_start_alarm: "Iniciar bypass",
    bypass: "Bypass de High Flow",
    bypass_off: "Desactivado – no se suspende nada",
    bypass_on: "Activo – quedan {left}",
    bypass_until: "hasta {time}",
    bypass_presets: "Elegir duración",
    bypass_stop: "Terminar",
    bypass_default: "Por defecto",
    bypass_note: "Suspende Slow Leak, Low Flow y High Flow. Burst Leak y los sensores de fugas externos siguen avisando.",
    external: "Sensores de fugas externos",
    external_phase: {
      ARMED: "Seco",
      ACTIVE: "Fuga",
      RESET_WAITING_FOR_OFF: "Esperando «seco»",
    },
    external_conflict: "Conflicto de identidad",
    contributes_shutoff: "Activa el corte",
    learning: "Aprendizaje",
    confidence: {
      insufficient: "Insuficiente",
      learning: "Aprendiendo",
      reliable: "Fiable",
      unknown: "Desconocida",
    },
    coverage: "Cobertura",
    coverage_short: "{n}/{w} días",
    days: "{n} de {w} días",
    days_unit: "días",
    learned_max: "Pico normal",
    long_term_max: "Máx. a largo plazo",
    long_term_max_long: "Máximo a largo plazo",
    samples: "Valores aprendidos",
    learned_burst: {
      learning: "Límite aprendido de Burst Leak: a partir del {date}, primero a prueba.",
      learning_open: "Límite aprendido de Burst Leak: aún faltan valores.",
      trial: "Límite aprendido de Burst Leak a prueba: {limit} L/h. Alarmas que habría provocado desde el {date}: {n}. Sigue vigente: {current} L/h.",
      auto: "Se activará por sí solo el {date} como pronto.",
      auto_open: "Se activa por sí solo tras suficientes días de consumo sin alarma de prueba.",
      manual: "Lo has desactivado. Actívalo en la página del dispositivo de la integración.",
      active: "Límite aprendido de Burst Leak activo: {limit} L/h. Desactívalo en la página del dispositivo de la integración.",
      not_needed: "Tu consumo normal es demasiado alto para un límite de Burst Leak más estricto. Sigue vigente: {current} L/h.",
    },
    reset_learning: "Restablecer el aprendizaje",
    reset_learning_confirm: "¿Borrar todos los valores aprendidos? El límite aprendido de Burst Leak se desactiva y vuelve a activarse por sí solo tras un nuevo aprendizaje y un periodo de prueba. Los demás ajustes y las alarmas activas no cambian.",
    storage_recovery: "Almacenamiento de ejecución dañado – la alarma y el corte siguen activos por seguridad. Restaura una copia de seguridad.",
    source_unavailable_banner: "La fuente de medición no envía valores válidos. Las alarmas en curso siguen activas.",
    editor: {
      entity: "Entidad de estado",
      title: "Título (opcional)",
      show_flow: "Caudal",
      show_detectors: "Detección",
      show_bypass: "Bypass",
      show_external: "Sensores externos",
      show_learning: "Aprendizaje",
      show_background: "Motivo de fondo",
      collapsed: "Empezar con las secciones contraídas",
      title_hint: "Sin título se usa el nombre del dispositivo en Home Assistant.",
    },
  },
  fr: {
    title: "Water Leak Guard",
    not_found: "Aucune instance de Water Leak Guard trouvée. Choisissez l’entité d’état dans l’éditeur de la carte.",
    loading: "Chargement …",
    fallback_alarm: "⚠ Alarme de fuite active – voir les détails dans l’appareil de l’intégration",
    status: {
      unavailable: "État indisponible",
      source_unavailable: "Source de mesure indisponible",
      idle: "Aucune alarme",
      all_quiet: "Tout est calme",
      impaired: "Surveillance limitée",
      detectors_off: "Détection en partie désactivée",
      bypass_active: "Bypass actif",
      slow_leak_monitoring: "Vérification de Slow Leak",
      low_flow_monitoring: "Vérification de Low Flow",
      high_flow_monitoring: "Vérification de High Flow",
      burst_leak_monitoring: "Vérification de Burst Leak",
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Fuite externe",
    },
    detector: {
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Capteur externe",
    },
    detector_hint: {
      slow_leak: "Très petite perte continue",
      low_flow: "Débit modéré pendant trop longtemps",
      high_flow: "Forte consommation prolongée",
      burst_leak: "Rupture de canalisation",
    },
    phase: {
      idle: "Prêt",
      monitoring: "Vérifie",
      active: "Alarme",
      off: "Désactivé",
      bypass: "Bypass",
      paused: "En pause",
    },
    paused_hint: "Sans mesure valide, rien n’est évalué. La progression en cours est conservée.",
    monitoring: {
      label: "Surveillance hydraulique",
      active: "Active",
      waiting_for_measurement: "En attente d’une mesure",
      blocked: "Bloquée",
      unavailable: "Indisponible",
      missing: "Inconnue",
      impaired: "Limitée",
    },
    monitoring_hint: {
      impaired: "La surveillance indique « active », mais la source ne fournit rien ou le stockage est défaillant. Une fuite peut passer inaperçue ; les alarmes existantes restent actives.",
      active: "Le débit est évalué.",
      waiting_for_measurement: "Aucune mesure valide depuis le démarrage. La détection de fuites n’évalue encore rien.",
      blocked: "Les mesures ne sont pas évaluées actuellement. Les alarmes existantes restent actives.",
      unavailable: "L’entité n’est pas disponible. L’état de la surveillance est inconnu.",
      missing: "Cette version de l’intégration n’indique pas l’état de sa surveillance (à partir de 1.2.0-beta.3). On ne sait pas si elle évalue les mesures.",
    },
    monitoring_details: "Raison et origine de la mesure",
    monitoring_ok: "Surveillance hydraulique active",
    unit_lph: "L/h",
    unit_l: "L",
    detail: {
      reason: "Raison",
      source: "Source de mesure",
      provenance: "Origine de la mesure MQTT",
      last_measurement: "Dernière mesure valide",
      age: "Âge",
    },
    reason: {
      verified_measurement: "Mesure valide",
      waiting_for_measurement: "Aucune mesure depuis le démarrage",
      source_unavailable: "La source ne fournit pas d’état valide",
      source_missing: "L’entité source est absente",
      source_timeout: "Aucune nouvelle mesure depuis trop longtemps (limite experte dépassée)",
      invalid_flow_measurement: "Mesure non valide",
      clock_changed: "L’horloge système a été corrigée, en attente de la prochaine mesure",
      awaiting_original_measurement: "En attente de l’heure de mesure d’origine du compteur",
      startup_not_initialized: "Démarrage pas encore terminé",
      unsupported_mqtt_adapter: "Source MQTT non prise en charge",
      original_measurement_missing: "Heure de mesure d’origine absente du message MQTT (champ timestamp)",
      retained_or_unbound_message: "Message MQTT conservé (retained) ou impossible à rattacher",
      out_of_order_original_message: "Message MQTT dans le mauvais ordre",
      pre_startup_measurement: "La mesure date d’avant le démarrage",
      unbound_rendered_state: "État sans mesure MQTT correspondante",
      measurement_field_missing: "Mesure absente du message MQTT",
      invalid_original_identity: "Identifiant de mesure non valide",
      replayed_or_out_of_order_measurement: "Mesure répétée ou dépassée",
      future_measurement: "L’heure de mesure est dans le futur",
      stale_measurement: "La mesure est trop ancienne",
      verified_original_measurement: "Heure de mesure d’origine vérifiée",
      not_mqtt: "Pas une source MQTT",
    },
    alarm: "Alarme de fuite",
    shutoff: "Coupure demandée",
    no_shutoff: "Pas de coupure",
    since: "depuis",
    duration: "Durée",
    volume: "Volume",
    acknowledged: "Acquittée",
    acknowledged_by: "Acquittée par {who}",
    not_acknowledged: "Non acquittée",
    acknowledge: "Acquitter globalement",
    acknowledge_hint: "L’acquittement arrête uniquement les notifications. La détection, l’alarme et la demande de coupure restent actives.",
    mute: "Mettre en sourdine sur cet appareil",
    mute_hint: "Arrête les notifications uniquement pour cet appareil. La détection, l’alarme et la demande de coupure restent actives.",
    muted_here: "En sourdine sur cet appareil",
    mute_for: "Mettre en sourdine pour {name}",
    mute_hint_for: "Arrête les notifications uniquement pour {name}. La détection, l’alarme et la demande de coupure restent actives.",
    muted_for: "En sourdine pour {name}",
    muted_count: "Appareils en sourdine : {n}",
    requires_home: "Possible uniquement à la maison",
    external_reset: "Réinitialiser la fuite externe",
    external_reset_confirm: "Réinitialiser la fuite externe « {name} » ?\n\nL’alarme de ce capteur et sa contribution à la demande de coupure prennent fin immédiatement. L’eau près du capteur n’est pas éliminée pour autant. Le capteur ne se réarme que lorsqu’il signale « sec ».",
    how_external_reset: "Se termine dès que le capteur signale de nouveau « sec ». Avant cela, seule l’action « Réinitialiser la fuite externe » y met fin, à la maison et avec autorisation, ici ou depuis la notification.",
    session_unpaired: "Cet appareil n’est pas associé – affichage uniquement.",
    session_pair_hint: "Pour associer : Paramètres → Appareils et services → Water Leak Guard → Configurer → Destinataires des notifications → Modifier un destinataire → Association pour la carte du tableau de bord (utilisateur ou connexion unique).",
    session_no_backend: "Ce backend ne propose pas d’actions pour la carte.",
    session_failed: "Les actions de la carte sont actuellement indisponibles.",
    success: {
      mute: "En sourdine sur cet appareil. L’alarme reste active.",
      mute_for: "En sourdine pour {name}. L’alarme reste active.",
      acknowledge: "Acquittée globalement. L’alarme et la demande de coupure restent actives.",
      external_reset: "Fuite externe réinitialisée. Le capteur se réarme dès qu’il signale « sec ».",
    },
    error: {
      not_paired: "Cet appareil n’est pas (ou plus) associé.",
      not_home: "Possible uniquement à la maison : d’après le traqueur, cet appareil n’est pas à la maison.",
      not_allowed: "Cette action n’est pas autorisée pour cet appareil.",
      event_not_active: "L’événement n’est plus actif.",
      not_committed: "Enregistrement durable impossible. Rien n’a été modifié.",
      rejected: "Refusé par le backend.",
      instance_not_found: "Instance introuvable ou ambiguë. Vérifiez l’entité d’état de la carte.",
      unknown_command: "Ce backend ne propose pas d’actions pour la carte.",
      mute_not_applicable: "Un écran mural ne reçoit pas de notifications ; il n’y a rien à mettre en sourdine.",
      unknown: "Échec de l’action : {msg}",
    },
    hydraulic_clears_itself: "Se termine dès que le débit remplit la condition de repos/réinitialisation. Slow Leak et Low Flow se terminent aussi quand leur détecteur est désactivé. Démarrer le bypass met fin à Slow Leak, Low Flow et High Flow, sans corriger la cause. Burst Leak ne se termine que physiquement.",
    ends_slow_low: "Se termine dès que le débit remplit la condition de repos/réinitialisation. « Désactiver la détection » ou le démarrage du bypass met aussi fin à l’alarme immédiatement, sans corriger la cause (par ex. un robinet ouvert ou une fuite).",
    ends_high: "Se termine dès que le débit remplit la condition de repos/réinitialisation. Démarrer le bypass met aussi fin à l’alarme immédiatement, sans corriger la cause (par ex. un robinet ouvert ou une fuite).",
    ends_burst: "Ne se termine que physiquement : dès que le débit remplit la condition de repos/réinitialisation. Burst Leak ne peut être ni désactivé ni contourné par le bypass.",
    confirm_disable: "Une alarme « {kind} » est en cours. Désactiver le détecteur met immédiatement fin à cette alarme et à sa contribution à la demande de coupure. La cause (par ex. un robinet ouvert ou une fuite) n’est pas corrigée. La protection Burst Leak reste active.\n\nDésactiver quand même le détecteur ?",
    confirm_bypass: "Une alarme est en cours. Démarrer le bypass met immédiatement fin aux alarmes Slow Leak, Low Flow et High Flow en cours et à leur contribution à la demande de coupure. La cause (par ex. un robinet ouvert ou une fuite) n’est pas corrigée. La protection Burst Leak reste active.\n\nDémarrer quand même le bypass ?",
    storage_paused_hint: "Stockage d’exécution endommagé – l’état de la détection n’est pas fiable.",
    overdue_banner: "Aucune mesure valide depuis longtemps (dernière : {time}). Une fuite peut passer inaperçue.",
    detectors_off_banner: "Désactivé : {kinds}. Ces fuites ne sont pas détectées. Réactivez-les sur la page de l’appareil de l’intégration.",
    external_offline_banner: "Un capteur de fuite externe est injoignable. Une fuite à cet endroit ne serait pas détectée.",
    action_failed: "Action refusée : {msg}",
    confirm_ok: "Confirmer",
    confirm_cancel: "Annuler",
    integration_unavailable: "L’intégration ne fournit pas d’état. L’affichage n’est pas à jour.",
    sensor_unavailable: "Indisponible",
    flow: "Débit",
    flow_unavailable: "Aucune mesure",
    high: "High",
    burst: "Burst",
    detectors: "Détection",
    disable_detection: "Désactiver la détection",
    disable_detection_hint: "Désactive ce détecteur et met ainsi fin à son alarme. Réactivez-le sur la page de l’appareil de l’intégration.",
    bypass_start_alarm: "Démarrer le bypass",
    bypass: "Bypass High Flow",
    bypass_off: "Désactivé – rien n’est suspendu",
    bypass_on: "Actif – encore {left}",
    bypass_until: "fin : {time}",
    bypass_presets: "Choisir la durée",
    bypass_stop: "Arrêter",
    bypass_default: "Par défaut",
    bypass_note: "Suspend Slow Leak, Low Flow et High Flow. Burst Leak et les capteurs de fuite externes continuent d’alerter.",
    external: "Capteurs de fuite externes",
    external_phase: {
      ARMED: "Sec",
      ACTIVE: "Fuite",
      RESET_WAITING_FOR_OFF: "En attente de « sec »",
    },
    external_conflict: "Conflit d’identité",
    contributes_shutoff: "Déclenche la coupure",
    learning: "Apprentissage",
    confidence: {
      insufficient: "Insuffisant",
      learning: "En cours",
      reliable: "Fiable",
      unknown: "Inconnu",
    },
    coverage: "Couverture",
    coverage_short: "{n}/{w} jours",
    days: "{n} jours sur {w}",
    days_unit: "jours",
    learned_max: "Pointe normale",
    long_term_max: "Max. long terme",
    long_term_max_long: "Maximum à long terme",
    samples: "Valeurs apprises",
    learned_burst: {
      learning: "Limite Burst Leak apprise : à partir du {date}, d’abord à l’essai.",
      learning_open: "Limite Burst Leak apprise : il manque encore des valeurs.",
      trial: "Limite Burst Leak apprise à l’essai : {limit} L/h. Alarmes qu’elle aurait déclenchées depuis le {date} : {n}. Toujours en vigueur : {current} L/h.",
      auto: "Elle s’active d’elle-même au plus tôt le {date}.",
      auto_open: "Elle s’active d’elle-même après assez de jours de consommation sans alarme d’essai.",
      manual: "Vous l’avez désactivée. Réactivez-la sur la page de l’appareil de l’intégration.",
      active: "Limite Burst Leak apprise active : {limit} L/h. Désactivez-la sur la page de l’appareil de l’intégration.",
      not_needed: "Votre consommation normale est trop élevée pour une limite Burst Leak plus stricte. Toujours en vigueur : {current} L/h.",
    },
    reset_learning: "Réinitialiser l’apprentissage",
    reset_learning_confirm: "Supprimer toutes les valeurs apprises ? La limite Burst Leak apprise est désactivée et se réactive d’elle-même après un nouvel apprentissage et une période d’essai. Les autres paramètres et les alarmes actives restent inchangés.",
    storage_recovery: "Stockage d’exécution endommagé – l’alarme et la coupure restent actives par sécurité. Veuillez restaurer une sauvegarde.",
    source_unavailable_banner: "La source de mesure ne fournit pas de valeurs valides. Les alarmes en cours restent actives.",
    editor: {
      entity: "Entité d’état",
      title: "Titre (facultatif)",
      show_flow: "Débit",
      show_detectors: "Détection",
      show_bypass: "Bypass",
      show_external: "Capteurs externes",
      show_learning: "Apprentissage",
      show_background: "Motif d’arrière-plan",
      collapsed: "Démarrer avec les sections repliées",
      title_hint: "Sans titre, le nom de l’appareil dans Home Assistant est utilisé.",
    },
  },
  it: {
    title: "Water Leak Guard",
    not_found: "Nessuna istanza di Water Leak Guard trovata. Scegli l’entità di stato nell’editor della scheda.",
    loading: "Caricamento …",
    fallback_alarm: "⚠ Allarme perdita attivo – vedi i dettagli nel dispositivo dell’integrazione",
    status: {
      unavailable: "Stato non disponibile",
      source_unavailable: "Sorgente di misura non disponibile",
      idle: "Nessun allarme",
      all_quiet: "Tutto tranquillo",
      impaired: "Monitoraggio limitato",
      detectors_off: "Rilevamento in parte disattivato",
      bypass_active: "Bypass attivo",
      slow_leak_monitoring: "Verifica Slow Leak in corso",
      low_flow_monitoring: "Verifica Low Flow in corso",
      high_flow_monitoring: "Verifica High Flow in corso",
      burst_leak_monitoring: "Verifica Burst Leak in corso",
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Perdita esterna",
    },
    detector: {
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Sensore esterno",
    },
    detector_hint: {
      slow_leak: "Perdita continua molto piccola",
      low_flow: "Portata moderata troppo a lungo",
      high_flow: "Consumo elevato prolungato",
      burst_leak: "Rottura di un tubo",
    },
    phase: {
      idle: "Pronto",
      monitoring: "Verifica",
      active: "Allarme",
      off: "Disattivato",
      bypass: "Bypass",
      paused: "In pausa",
    },
    paused_hint: "Senza una misura valida non viene valutato nulla. L’avanzamento in corso resta memorizzato.",
    monitoring: {
      label: "Monitoraggio idraulico",
      active: "Attivo",
      waiting_for_measurement: "In attesa di una misura",
      blocked: "Bloccato",
      unavailable: "Non disponibile",
      missing: "Sconosciuto",
      impaired: "Limitato",
    },
    monitoring_hint: {
      impaired: "Il monitoraggio segnala «attivo», ma la sorgente non fornisce nulla o la memoria è difettosa. Una perdita potrebbe non essere rilevata; gli allarmi esistenti restano attivi.",
      active: "La portata viene valutata.",
      waiting_for_measurement: "Dall’avvio non c’è ancora una misura valida. Il rilevamento delle perdite non valuta ancora nulla.",
      blocked: "Al momento le misure non vengono valutate. Gli allarmi esistenti restano attivi.",
      unavailable: "L’entità non è disponibile. Lo stato del monitoraggio è sconosciuto.",
      missing: "Questa versione dell’integrazione non segnala lo stato del monitoraggio (da 1.2.0-beta.3). Non si sa se stia valutando.",
    },
    monitoring_details: "Motivo e origine della misura",
    monitoring_ok: "Monitoraggio idraulico attivo",
    unit_lph: "L/h",
    unit_l: "L",
    detail: {
      reason: "Motivo",
      source: "Sorgente di misura",
      provenance: "Origine della misura MQTT",
      last_measurement: "Ultima misura valida",
      age: "Età",
    },
    reason: {
      verified_measurement: "Misura valida",
      waiting_for_measurement: "Ancora nessuna misura dall’avvio",
      source_unavailable: "La sorgente non segnala uno stato valido",
      source_missing: "Manca l’entità della sorgente",
      source_timeout: "Da troppo tempo nessuna nuova misura (limite avanzato superato)",
      invalid_flow_measurement: "Misura non valida",
      clock_changed: "L’orologio di sistema è stato corretto, in attesa della prossima misura",
      awaiting_original_measurement: "In attesa dell’ora di misura originale del contatore",
      startup_not_initialized: "Avvio non ancora completato",
      unsupported_mqtt_adapter: "Sorgente MQTT non supportata",
      original_measurement_missing: "Manca l’ora di misura originale nel messaggio MQTT (campo timestamp)",
      retained_or_unbound_message: "Messaggio MQTT conservato (retained) o non attribuibile",
      out_of_order_original_message: "Messaggio MQTT nell’ordine sbagliato",
      pre_startup_measurement: "La misura è precedente all’avvio",
      unbound_rendered_state: "Stato senza misura MQTT corrispondente",
      measurement_field_missing: "Manca la misura nel messaggio MQTT",
      invalid_original_identity: "Identificativo della misura non valido",
      replayed_or_out_of_order_measurement: "Misura ripetuta o superata",
      future_measurement: "L’ora della misura è nel futuro",
      stale_measurement: "La misura è troppo vecchia",
      verified_original_measurement: "Ora di misura originale verificata",
      not_mqtt: "Non è una sorgente MQTT",
    },
    alarm: "Allarme perdita",
    shutoff: "Chiusura richiesta",
    no_shutoff: "Nessuna chiusura",
    since: "da",
    duration: "Durata",
    volume: "Volume",
    acknowledged: "Confermato",
    acknowledged_by: "Confermato da {who}",
    not_acknowledged: "Non confermato",
    acknowledge: "Conferma globalmente",
    acknowledge_hint: "La conferma interrompe solo le notifiche. Rilevamento, allarme e richiesta di chiusura restano attivi.",
    mute: "Silenzia su questo dispositivo",
    mute_hint: "Interrompe le notifiche solo per questo dispositivo. Rilevamento, allarme e richiesta di chiusura restano attivi.",
    muted_here: "Silenziato su questo dispositivo",
    mute_for: "Silenzia per {name}",
    mute_hint_for: "Interrompe le notifiche solo per {name}. Rilevamento, allarme e richiesta di chiusura restano attivi.",
    muted_for: "Silenziato per {name}",
    muted_count: "Dispositivi silenziati: {n}",
    requires_home: "Possibile solo in casa",
    external_reset: "Ripristina perdita esterna",
    external_reset_confirm: "Ripristinare la perdita esterna «{name}»?\n\nL’allarme di questo sensore e il suo contributo alla richiesta di chiusura terminano subito. L’acqua vicino al sensore non viene così eliminata. Il sensore si riarma solo quando segnala «asciutto».",
    how_external_reset: "Termina appena il sensore segnala di nuovo «asciutto». Prima termina solo con «Ripristina perdita esterna», in casa e con il permesso, qui o dalla notifica.",
    session_unpaired: "Questo dispositivo non è associato – sola visualizzazione.",
    session_pair_hint: "Per associare: Impostazioni → Dispositivi e servizi → Water Leak Guard → Configura → Destinatari delle notifiche → Modifica destinatario → Associazione per la scheda della plancia (utente o singolo accesso).",
    session_no_backend: "Questo backend non offre azioni per la scheda.",
    session_failed: "Le azioni della scheda non sono al momento disponibili.",
    success: {
      mute: "Silenziato su questo dispositivo. L’allarme resta attivo.",
      mute_for: "Silenziato per {name}. L’allarme resta attivo.",
      acknowledge: "Confermato globalmente. L’allarme e la richiesta di chiusura restano attivi.",
      external_reset: "Perdita esterna ripristinata. Il sensore si riarma appena segnala «asciutto».",
    },
    error: {
      not_paired: "Questo dispositivo non è (o non è più) associato.",
      not_home: "Possibile solo in casa: secondo il tracker questo dispositivo non è in casa.",
      not_allowed: "Questa azione non è consentita per questo dispositivo.",
      event_not_active: "L’evento non è più attivo.",
      not_committed: "Non è stato possibile salvare in modo permanente. Non è stato modificato nulla.",
      rejected: "Rifiutato dal backend.",
      instance_not_found: "Istanza non trovata o ambigua. Controlla l’entità di stato della scheda.",
      unknown_command: "Questo backend non offre azioni per la scheda.",
      mute_not_applicable: "Un display a parete non riceve notifiche: non c’è nulla da silenziare.",
      unknown: "Azione non riuscita: {msg}",
    },
    hydraulic_clears_itself: "Termina appena la portata soddisfa la condizione di quiete/ripristino. Slow Leak e Low Flow terminano anche disattivando il loro rilevatore. L’avvio del bypass termina Slow Leak, Low Flow e High Flow, senza eliminare la causa. Burst Leak termina solo fisicamente.",
    ends_slow_low: "Termina appena la portata soddisfa la condizione di quiete/ripristino. Anche «Disattiva rilevamento» o l’avvio del bypass termina subito l’allarme, senza eliminare la causa (ad es. un rubinetto aperto o una perdita).",
    ends_high: "Termina appena la portata soddisfa la condizione di quiete/ripristino. Anche l’avvio del bypass termina subito l’allarme, senza eliminare la causa (ad es. un rubinetto aperto o una perdita).",
    ends_burst: "Termina solo fisicamente: appena la portata soddisfa la condizione di quiete/ripristino. Burst Leak non può essere né disattivato né aggirato con il bypass.",
    confirm_disable: "È in corso un allarme «{kind}». Disattivando il rilevatore, questo allarme e il suo contributo alla richiesta di chiusura terminano subito. La causa (ad es. un rubinetto aperto o una perdita) non viene eliminata. La protezione Burst Leak resta attiva.\n\nDisattivare comunque il rilevatore?",
    confirm_bypass: "È in corso un allarme. L’avvio del bypass termina subito gli allarmi in corso di Slow Leak, Low Flow e High Flow e il loro contributo alla richiesta di chiusura. La causa (ad es. un rubinetto aperto o una perdita) non viene eliminata. La protezione Burst Leak resta attiva.\n\nAvviare comunque il bypass?",
    storage_paused_hint: "Archivio di esecuzione danneggiato – lo stato del rilevamento non è affidabile.",
    overdue_banner: "Da molto tempo nessuna misura valida (ultima: {time}). Una perdita potrebbe non essere rilevata.",
    detectors_off_banner: "Disattivato: {kinds}. Queste perdite non vengono rilevate. Attivalo nella pagina del dispositivo dell’integrazione.",
    external_offline_banner: "Un sensore di perdite esterno non è raggiungibile. Una perdita in quel punto non verrebbe rilevata.",
    action_failed: "Azione rifiutata: {msg}",
    confirm_ok: "Conferma",
    confirm_cancel: "Annulla",
    integration_unavailable: "L’integrazione non segnala alcuno stato. I dati mostrati non sono aggiornati.",
    sensor_unavailable: "Non disponibile",
    flow: "Portata",
    flow_unavailable: "Nessuna misura",
    high: "High",
    burst: "Burst",
    detectors: "Rilevamento",
    disable_detection: "Disattiva rilevamento",
    disable_detection_hint: "Disattiva questo rilevatore e termina così il suo allarme. Riattivalo nella pagina del dispositivo dell’integrazione.",
    bypass_start_alarm: "Avvia bypass",
    bypass: "Bypass High Flow",
    bypass_off: "Disattivato – nulla è sospeso",
    bypass_on: "Attivo – ancora {left}",
    bypass_until: "fine: {time}",
    bypass_presets: "Scegli la durata",
    bypass_stop: "Termina",
    bypass_default: "Predefinito",
    bypass_note: "Sospende Slow Leak, Low Flow e High Flow. Burst Leak e i sensori di perdite esterni continuano a segnalare.",
    external: "Sensori di perdite esterni",
    external_phase: {
      ARMED: "Asciutto",
      ACTIVE: "Perdita",
      RESET_WAITING_FOR_OFF: "In attesa di «asciutto»",
    },
    external_conflict: "Conflitto di identità",
    contributes_shutoff: "Attiva la chiusura",
    learning: "Apprendimento",
    confidence: {
      insufficient: "Insufficiente",
      learning: "In corso",
      reliable: "Affidabile",
      unknown: "Sconosciuta",
    },
    coverage: "Copertura",
    coverage_short: "{n}/{w} giorni",
    days: "{n} giorni su {w}",
    days_unit: "giorni",
    learned_max: "Picco normale",
    long_term_max: "Max. lungo termine",
    long_term_max_long: "Massimo a lungo termine",
    samples: "Valori appresi",
    learned_burst: {
      learning: "Limite Burst Leak appreso: dal {date}, prima in prova.",
      learning_open: "Limite Burst Leak appreso: mancano ancora valori.",
      trial: "Limite Burst Leak appreso in prova: {limit} L/h. Allarmi che avrebbe fatto scattare dal {date}: {n}. Resta in vigore: {current} L/h.",
      auto: "Si attiva da solo non prima del {date}.",
      auto_open: "Si attiva da solo dopo abbastanza giorni di consumo senza allarme di prova.",
      manual: "L’hai disattivato. Attivalo nella pagina del dispositivo dell’integrazione.",
      active: "Limite Burst Leak appreso attivo: {limit} L/h. Disattivalo nella pagina del dispositivo dell’integrazione.",
      not_needed: "Il tuo consumo normale è troppo elevato per un limite Burst Leak più stretto. Resta in vigore: {current} L/h.",
    },
    reset_learning: "Ripristina l’apprendimento",
    reset_learning_confirm: "Eliminare tutti i valori appresi? Il limite Burst Leak appreso viene disattivato e si riattiva da solo dopo un nuovo apprendimento e un periodo di prova. Le altre impostazioni e gli allarmi attivi restano invariati.",
    storage_recovery: "Archivio di esecuzione danneggiato – per sicurezza l’allarme e la chiusura restano attivi. Ripristina un backup.",
    source_unavailable_banner: "La sorgente di misura non fornisce valori validi. Gli allarmi in corso restano attivi.",
    editor: {
      entity: "Entità di stato",
      title: "Titolo (facoltativo)",
      show_flow: "Portata",
      show_detectors: "Rilevamento",
      show_bypass: "Bypass",
      show_external: "Sensori esterni",
      show_learning: "Apprendimento",
      show_background: "Motivo di sfondo",
      collapsed: "Avvia con le sezioni compresse",
      title_hint: "Senza titolo viene usato il nome del dispositivo in Home Assistant.",
    },
  },
  pt: {
    title: "Water Leak Guard",
    not_found: "Não foi encontrada nenhuma instância do Water Leak Guard. Escolha a entidade de estado no editor do cartão.",
    loading: "A carregar …",
    fallback_alarm: "⚠ Alarme de fuga ativo – veja os detalhes no dispositivo da integração",
    status: {
      unavailable: "Estado indisponível",
      source_unavailable: "Fonte de medição indisponível",
      idle: "Sem alarme",
      all_quiet: "Tudo calmo",
      impaired: "Monitorização limitada",
      detectors_off: "Deteção parcialmente desativada",
      bypass_active: "Bypass ativo",
      slow_leak_monitoring: "A verificar Slow Leak",
      low_flow_monitoring: "A verificar Low Flow",
      high_flow_monitoring: "A verificar High Flow",
      burst_leak_monitoring: "A verificar Burst Leak",
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Fuga externa",
    },
    detector: {
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Sensor externo",
    },
    detector_hint: {
      slow_leak: "Perda muito pequena e contínua",
      low_flow: "Caudal moderado durante demasiado tempo",
      high_flow: "Consumo elevado prolongado",
      burst_leak: "Rutura de tubagem",
    },
    phase: {
      idle: "Pronto",
      monitoring: "A verificar",
      active: "Alarme",
      off: "Desativado",
      bypass: "Bypass",
      paused: "Em pausa",
    },
    paused_hint: "Sem uma medição válida, nada é avaliado. O progresso atual é mantido.",
    monitoring: {
      label: "Monitorização hidráulica",
      active: "Ativa",
      waiting_for_measurement: "À espera de medição",
      blocked: "Bloqueada",
      unavailable: "Indisponível",
      missing: "Desconhecida",
      impaired: "Limitada",
    },
    monitoring_hint: {
      impaired: "A monitorização indica «ativa», mas a fonte não envia nada ou o armazenamento está com falhas. Uma fuga pode não ser detetada; os alarmes existentes continuam ativos.",
      active: "O caudal está a ser avaliado.",
      waiting_for_measurement: "Ainda não há nenhuma medição válida desde o arranque. A deteção de fugas ainda não avalia nada.",
      blocked: "As medições não estão a ser avaliadas neste momento. Os alarmes existentes continuam ativos.",
      unavailable: "A entidade não está disponível. O estado da monitorização é desconhecido.",
      missing: "Esta versão da integração não indica o estado da monitorização (a partir de 1.2.0-beta.3). Não se sabe se está a avaliar.",
    },
    monitoring_details: "Motivo e origem da medição",
    monitoring_ok: "Monitorização hidráulica ativa",
    unit_lph: "L/h",
    unit_l: "L",
    detail: {
      reason: "Motivo",
      source: "Fonte de medição",
      provenance: "Origem da medição MQTT",
      last_measurement: "Última medição válida",
      age: "Idade",
    },
    reason: {
      verified_measurement: "Medição válida",
      waiting_for_measurement: "Ainda sem medições desde o arranque",
      source_unavailable: "A fonte não indica um estado válido",
      source_missing: "Falta a entidade da fonte",
      source_timeout: "Demasiado tempo sem nova medição (limite avançado excedido)",
      invalid_flow_measurement: "Medição inválida",
      clock_changed: "O relógio do sistema foi corrigido, à espera da próxima medição",
      awaiting_original_measurement: "À espera da hora de medição original do contador",
      startup_not_initialized: "O arranque ainda não terminou",
      unsupported_mqtt_adapter: "Fonte MQTT não suportada",
      original_measurement_missing: "Falta a hora de medição original na mensagem MQTT (campo timestamp)",
      retained_or_unbound_message: "Mensagem MQTT retida (retained) ou impossível de atribuir",
      out_of_order_original_message: "Mensagem MQTT fora de ordem",
      pre_startup_measurement: "A medição é anterior ao arranque",
      unbound_rendered_state: "Estado sem medição MQTT correspondente",
      measurement_field_missing: "Falta a medição na mensagem MQTT",
      invalid_original_identity: "Identificador de medição inválido",
      replayed_or_out_of_order_measurement: "Medição repetida ou desatualizada",
      future_measurement: "A hora de medição está no futuro",
      stale_measurement: "A medição é demasiado antiga",
      verified_original_measurement: "Hora de medição original verificada",
      not_mqtt: "Não é uma fonte MQTT",
    },
    alarm: "Alarme de fuga",
    shutoff: "Corte pedido",
    no_shutoff: "Sem corte",
    since: "desde",
    duration: "Duração",
    volume: "Volume",
    acknowledged: "Confirmado",
    acknowledged_by: "Confirmado por {who}",
    not_acknowledged: "Não confirmado",
    acknowledge: "Confirmar globalmente",
    acknowledge_hint: "A confirmação interrompe apenas as notificações. A deteção, o alarme e o pedido de corte continuam ativos.",
    mute: "Silenciar neste dispositivo",
    mute_hint: "Interrompe as notificações apenas neste dispositivo. A deteção, o alarme e o pedido de corte continuam ativos.",
    muted_here: "Silenciado neste dispositivo",
    mute_for: "Silenciar para {name}",
    mute_hint_for: "Interrompe as notificações apenas para {name}. A deteção, o alarme e o pedido de corte continuam ativos.",
    muted_for: "Silenciado para {name}",
    muted_count: "Dispositivos silenciados: {n}",
    requires_home: "Só é possível em casa",
    external_reset: "Repor fuga externa",
    external_reset_confirm: "Repor a fuga externa «{name}»?\n\nO alarme deste sensor e o seu contributo para o pedido de corte terminam imediatamente. A água junto ao sensor não é eliminada com isso. O sensor só volta a ficar armado quando indicar «seco».",
    how_external_reset: "Termina assim que o sensor voltar a indicar «seco». Antes disso, só termina com «Repor fuga externa», em casa e com permissão, aqui ou na notificação.",
    session_unpaired: "Este dispositivo não está associado – apenas visualização.",
    session_pair_hint: "Para associar: Configuração → Dispositivos & serviços → Water Leak Guard → Configurar → Destinatários das notificações → Editar destinatário → Associação para o cartão do painel (utilizador ou início de sessão único).",
    session_no_backend: "Este backend não oferece ações para o cartão.",
    session_failed: "As ações do cartão estão indisponíveis neste momento.",
    success: {
      mute: "Silenciado neste dispositivo. O alarme continua ativo.",
      mute_for: "Silenciado para {name}. O alarme continua ativo.",
      acknowledge: "Confirmado globalmente. O alarme e o pedido de corte continuam ativos.",
      external_reset: "Fuga externa reposta. O sensor volta a ficar armado assim que indicar «seco».",
    },
    error: {
      not_paired: "Este dispositivo não está (ou já não está) associado.",
      not_home: "Só é possível em casa: segundo o localizador, este dispositivo não está em casa.",
      not_allowed: "Esta ação não é permitida para este dispositivo.",
      event_not_active: "O evento já não está ativo.",
      not_committed: "Não foi possível guardar de forma permanente. Nada foi alterado.",
      rejected: "Rejeitado pelo backend.",
      instance_not_found: "Instância não encontrada ou ambígua. Verifique a entidade de estado do cartão.",
      unknown_command: "Este backend não oferece ações para o cartão.",
      mute_not_applicable: "Um ecrã de parede não recebe notificações: não há nada para silenciar.",
      unknown: "A ação falhou: {msg}",
    },
    hydraulic_clears_itself: "Termina assim que o caudal cumprir a condição de repouso/reposição. Slow Leak e Low Flow também terminam ao desativar o respetivo detetor. Iniciar o bypass termina Slow Leak, Low Flow e High Flow, sem eliminar a causa. Burst Leak só termina fisicamente.",
    ends_slow_low: "Termina assim que o caudal cumprir a condição de repouso/reposição. «Desativar deteção» ou iniciar o bypass também termina o alarme imediatamente, sem eliminar a causa (p. ex. uma torneira aberta ou uma fuga).",
    ends_high: "Termina assim que o caudal cumprir a condição de repouso/reposição. Iniciar o bypass também termina o alarme imediatamente, sem eliminar a causa (p. ex. uma torneira aberta ou uma fuga).",
    ends_burst: "Só termina fisicamente: assim que o caudal cumprir a condição de repouso/reposição. Burst Leak não pode ser desativado nem contornado com o bypass.",
    confirm_disable: "Há um alarme «{kind}» em curso. Desativar o detetor termina imediatamente este alarme e o seu contributo para o pedido de corte. A causa (p. ex. uma torneira aberta ou uma fuga) não é eliminada. A proteção Burst Leak continua ativa.\n\nDesativar o detetor mesmo assim?",
    confirm_bypass: "Há um alarme em curso. Iniciar o bypass termina imediatamente os alarmes em curso de Slow Leak, Low Flow e High Flow e o seu contributo para o pedido de corte. A causa (p. ex. uma torneira aberta ou uma fuga) não é eliminada. A proteção Burst Leak continua ativa.\n\nIniciar o bypass mesmo assim?",
    storage_paused_hint: "Armazenamento de execução danificado – o estado da deteção não é fiável.",
    overdue_banner: "Sem medição válida há muito tempo (última: {time}). Uma fuga pode não ser detetada.",
    detectors_off_banner: "Desativado: {kinds}. Estas fugas não são detetadas. Ative na página do dispositivo da integração.",
    external_offline_banner: "Um sensor de fugas externo está inacessível. Uma fuga nesse local não seria detetada.",
    action_failed: "Ação rejeitada: {msg}",
    confirm_ok: "Confirmar",
    confirm_cancel: "Cancelar",
    integration_unavailable: "A integração não indica nenhum estado. A informação apresentada não está atualizada.",
    sensor_unavailable: "Indisponível",
    flow: "Caudal",
    flow_unavailable: "Sem medição",
    high: "High",
    burst: "Burst",
    detectors: "Deteção",
    disable_detection: "Desativar deteção",
    disable_detection_hint: "Desativa este detetor e termina assim o seu alarme. Volte a ativá-lo na página do dispositivo da integração.",
    bypass_start_alarm: "Iniciar bypass",
    bypass: "Bypass de High Flow",
    bypass_off: "Desativado – nada é suspenso",
    bypass_on: "Ativo – faltam {left}",
    bypass_until: "até {time}",
    bypass_presets: "Escolher duração",
    bypass_stop: "Terminar",
    bypass_default: "Predefinição",
    bypass_note: "Suspende Slow Leak, Low Flow e High Flow. Burst Leak e os sensores de fugas externos continuam a avisar.",
    external: "Sensores de fugas externos",
    external_phase: {
      ARMED: "Seco",
      ACTIVE: "Fuga",
      RESET_WAITING_FOR_OFF: "À espera de «seco»",
    },
    external_conflict: "Conflito de identidade",
    contributes_shutoff: "Aciona o corte",
    learning: "Aprendizagem",
    confidence: {
      insufficient: "Insuficiente",
      learning: "A aprender",
      reliable: "Fiável",
      unknown: "Desconhecida",
    },
    coverage: "Cobertura",
    coverage_short: "{n}/{w} dias",
    days: "{n} de {w} dias",
    days_unit: "dias",
    learned_max: "Pico normal",
    long_term_max: "Máx. longo prazo",
    long_term_max_long: "Máximo de longo prazo",
    samples: "Valores aprendidos",
    learned_burst: {
      learning: "Limite aprendido de Burst Leak: a partir de {date}, primeiro em teste.",
      learning_open: "Limite aprendido de Burst Leak: ainda faltam valores.",
      trial: "Limite aprendido de Burst Leak em teste: {limit} L/h. Alarmes que teria provocado desde {date}: {n}. Continua em vigor: {current} L/h.",
      auto: "Ativa-se sozinho, o mais cedo em {date}.",
      auto_open: "Ativa-se sozinho após dias suficientes de consumo sem alarme de teste.",
      manual: "Foi desativado por si. Ative-o na página do dispositivo da integração.",
      active: "Limite aprendido de Burst Leak ativo: {limit} L/h. Desative-o na página do dispositivo da integração.",
      not_needed: "O seu consumo normal é demasiado elevado para um limite de Burst Leak mais apertado. Continua em vigor: {current} L/h.",
    },
    reset_learning: "Repor a aprendizagem",
    reset_learning_confirm: "Apagar todos os valores aprendidos? O limite aprendido de Burst Leak é desativado e volta a ativar-se sozinho após nova aprendizagem e um período de teste. As restantes definições e os alarmes ativos não se alteram.",
    storage_recovery: "Armazenamento de execução danificado – o alarme e o corte continuam ativos por segurança. Restaure uma cópia de segurança.",
    source_unavailable_banner: "A fonte de medição não envia valores válidos. Os alarmes em curso continuam ativos.",
    editor: {
      entity: "Entidade de estado",
      title: "Título (opcional)",
      show_flow: "Caudal",
      show_detectors: "Deteção",
      show_bypass: "Bypass",
      show_external: "Sensores externos",
      show_learning: "Aprendizagem",
      show_background: "Motivo de fundo",
      collapsed: "Começar com as secções recolhidas",
      title_hint: "Sem título, é usado o nome do dispositivo no Home Assistant.",
    },
  },
  uk: {
    title: "Water Leak Guard",
    not_found: "Екземпляр Water Leak Guard не знайдено. Виберіть сутність стану в редакторі картки.",
    loading: "Завантаження …",
    fallback_alarm: "⚠ Активна тривога протікання – подробиці в пристрої інтеграції",
    status: {
      unavailable: "Стан недоступний",
      source_unavailable: "Джерело вимірювання недоступне",
      idle: "Немає тривоги",
      all_quiet: "Усе спокійно",
      impaired: "Контроль обмежено",
      detectors_off: "Виявлення частково вимкнено",
      bypass_active: "Байпас активний",
      slow_leak_monitoring: "Перевіряється Slow Leak",
      low_flow_monitoring: "Перевіряється Low Flow",
      high_flow_monitoring: "Перевіряється High Flow",
      burst_leak_monitoring: "Перевіряється Burst Leak",
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Зовнішнє протікання",
    },
    detector: {
      slow_leak: "Slow Leak",
      low_flow: "Low Flow",
      high_flow: "High Flow",
      burst_leak: "Burst Leak",
      external_leak: "Зовнішній датчик",
    },
    detector_hint: {
      slow_leak: "Дуже мала постійна втрата",
      low_flow: "Помірна витрата надто довго",
      high_flow: "Тривале високе споживання",
      burst_leak: "Прорив труби",
    },
    phase: {
      idle: "Готово",
      monitoring: "Перевіряє",
      active: "Тривога",
      off: "Вимкнено",
      bypass: "Байпас",
      paused: "Призупинено",
    },
    paused_hint: "Без правильного вимірювання нічого не оцінюється. Поточний перебіг зберігається.",
    monitoring: {
      label: "Гідравлічний контроль",
      active: "Активний",
      waiting_for_measurement: "Очікування вимірювання",
      blocked: "Заблоковано",
      unavailable: "Недоступний",
      missing: "Невідомо",
      impaired: "Обмежено",
    },
    monitoring_hint: {
      impaired: "Контроль повідомляє «активний», але джерело нічого не передає або сховище несправне. Протікання може лишитися непоміченим; наявні тривоги лишаються активними.",
      active: "Витрата оцінюється.",
      waiting_for_measurement: "Від запуску ще не було правильного вимірювання. Виявлення протікань поки нічого не оцінює.",
      blocked: "Зараз вимірювання не оцінюються. Наявні тривоги лишаються активними.",
      unavailable: "Сутність недоступна. Стан контролю невідомий.",
      missing: "Ця версія інтеграції не повідомляє стан контролю (доступно від 1.2.0-beta.3). Невідомо, чи відбувається оцінювання.",
    },
    monitoring_details: "Причина й походження вимірювання",
    monitoring_ok: "Контроль активний",
    unit_lph: "L/h",
    unit_l: "L",
    detail: {
      reason: "Причина",
      source: "Джерело вимірювання",
      provenance: "Походження вимірювання MQTT",
      last_measurement: "Останнє правильне вимірювання",
      age: "Вік",
    },
    reason: {
      verified_measurement: "Правильне вимірювання",
      waiting_for_measurement: "Від запуску ще немає вимірювань",
      source_unavailable: "Джерело не повідомляє правильного стану",
      source_missing: "Немає сутності джерела",
      source_timeout: "Надто довго немає нового вимірювання (експертну межу перевищено)",
      invalid_flow_measurement: "Неправильне вимірювання",
      clock_changed: "Системний годинник виправлено, очікується наступне вимірювання",
      awaiting_original_measurement: "Очікується початковий час вимірювання лічильника",
      startup_not_initialized: "Запуск ще не завершено",
      unsupported_mqtt_adapter: "Джерело MQTT не підтримується",
      original_measurement_missing: "У повідомленні MQTT немає початкового часу вимірювання (поле timestamp)",
      retained_or_unbound_message: "Збережене (retained) повідомлення MQTT або таке, що не вдається зіставити",
      out_of_order_original_message: "Повідомлення MQTT у неправильному порядку",
      pre_startup_measurement: "Вимірювання зроблено до запуску",
      unbound_rendered_state: "Стан без відповідного вимірювання MQTT",
      measurement_field_missing: "У повідомленні MQTT немає вимірювання",
      invalid_original_identity: "Неправильний ідентифікатор вимірювання",
      replayed_or_out_of_order_measurement: "Повторне або застаріле вимірювання",
      future_measurement: "Час вимірювання в майбутньому",
      stale_measurement: "Вимірювання застаре",
      verified_original_measurement: "Початковий час вимірювання перевірено",
      not_mqtt: "Не джерело MQTT",
    },
    alarm: "Тривога протікання",
    shutoff: "Запитано перекриття",
    no_shutoff: "Без перекриття",
    since: "від",
    duration: "Тривалість",
    volume: "Об’єм",
    acknowledged: "Підтверджено",
    acknowledged_by: "Підтвердив: {who}",
    not_acknowledged: "Не підтверджено",
    acknowledge: "Підтвердити для всіх",
    acknowledge_hint: "Підтвердження зупиняє лише сповіщення. Виявлення, тривога й запит на перекриття лишаються активними.",
    mute: "Вимкнути звук на цьому пристрої",
    mute_hint: "Зупиняє сповіщення лише для цього пристрою. Виявлення, тривога й запит на перекриття лишаються активними.",
    muted_here: "Звук на цьому пристрої вимкнено",
    mute_for: "Вимкнути звук для {name}",
    mute_hint_for: "Зупиняє сповіщення лише для {name}. Виявлення, тривога й запит на перекриття лишаються активними.",
    muted_for: "Звук вимкнено для {name}",
    muted_count: "Пристроїв без звуку: {n}",
    requires_home: "Можливо лише вдома",
    external_reset: "Скинути зовнішнє протікання",
    external_reset_confirm: "Скинути зовнішнє протікання «{name}»?\n\nТривога цього датчика та його внесок у запит на перекриття завершаться негайно. Вода біля датчика від цього не зникне. Датчик знову стане на охорону, лише коли повідомить «сухо».",
    how_external_reset: "Завершується, щойно датчик знову повідомить «сухо». До того це можливо лише через «Скинути зовнішнє протікання», удома й із дозволом, тут або зі сповіщення.",
    session_unpaired: "Цей пристрій не прив’язано – лише перегляд.",
    session_pair_hint: "Як прив’язати: Налаштування → Пристрої та сервіси → Water Leak Guard → Налаштувати → Одержувачі сповіщень → Редагувати одержувача → Прив’язка для картки панелі (користувач або окремий вхід).",
    session_no_backend: "Цей бекенд не пропонує дій для картки.",
    session_failed: "Дії картки зараз недоступні.",
    success: {
      mute: "Звук на цьому пристрої вимкнено. Тривога лишається активною.",
      mute_for: "Звук вимкнено для {name}. Тривога лишається активною.",
      acknowledge: "Підтверджено для всіх. Тривога й запит на перекриття лишаються активними.",
      external_reset: "Зовнішнє протікання скинуто. Датчик знову стане на охорону, щойно повідомить «сухо».",
    },
    error: {
      not_paired: "Цей пристрій не прив’язано (або вже не прив’язано).",
      not_home: "Можливо лише вдома: за даними трекера, цей пристрій не вдома.",
      not_allowed: "Цю дію не дозволено для цього пристрою.",
      event_not_active: "Подія більше не активна.",
      not_committed: "Не вдалося надійно зберегти. Нічого не змінено.",
      rejected: "Відхилено бекендом.",
      instance_not_found: "Екземпляр не знайдено або він неоднозначний. Перевірте сутність стану картки.",
      unknown_command: "Цей бекенд не пропонує дій для картки.",
      mute_not_applicable: "Настінний дисплей не отримує сповіщень – вимикати нічого.",
      unknown: "Помилка дії: {msg}",
    },
    hydraulic_clears_itself: "Завершується, щойно витрата відповідатиме умові спокою/скидання. Slow Leak і Low Flow завершуються також після вимкнення їхнього детектора. Запуск байпаса завершує Slow Leak, Low Flow і High Flow, але не усуває причину. Burst Leak завершується лише фізично.",
    ends_slow_low: "Завершується, щойно витрата відповідатиме умові спокою/скидання. «Вимкнути виявлення» або запуск байпаса також негайно завершує тривогу, але не усуває причину (наприклад, відкритий кран або протікання).",
    ends_high: "Завершується, щойно витрата відповідатиме умові спокою/скидання. Запуск байпаса також негайно завершує тривогу, але не усуває причину (наприклад, відкритий кран або протікання).",
    ends_burst: "Завершується лише фізично: щойно витрата відповідатиме умові спокою/скидання. Burst Leak не можна ні вимкнути, ні обійти байпасом.",
    confirm_disable: "Триває тривога «{kind}». Вимкнення детектора негайно завершить цю тривогу та її внесок у запит на перекриття. Причину (наприклад, відкритий кран або протікання) це не усуне. Захист Burst Leak лишається активним.\n\nУсе одно вимкнути детектор?",
    confirm_bypass: "Триває тривога. Запуск байпаса негайно завершить наявні тривоги Slow Leak, Low Flow і High Flow та їхній внесок у запит на перекриття. Причину (наприклад, відкритий кран або протікання) це не усуне. Захист Burst Leak лишається активним.\n\nУсе одно запустити байпас?",
    storage_paused_hint: "Робоче сховище пошкоджено – стан виявлення ненадійний.",
    overdue_banner: "Давно немає правильного вимірювання (останнє: {time}). Протікання може лишитися непоміченим.",
    detectors_off_banner: "Вимкнено: {kinds}. Такі протікання не виявляються. Увімкнути можна на сторінці пристрою інтеграції.",
    external_offline_banner: "Зовнішній датчик протікання недоступний. Протікання в цьому місці не було б виявлено.",
    action_failed: "Дію відхилено: {msg}",
    confirm_ok: "Підтвердити",
    confirm_cancel: "Скасувати",
    integration_unavailable: "Інтеграція не повідомляє стан. Показані дані неактуальні.",
    sensor_unavailable: "Недоступно",
    flow: "Витрата",
    flow_unavailable: "Немає вимірювання",
    high: "High",
    burst: "Burst",
    detectors: "Виявлення",
    disable_detection: "Вимкнути виявлення",
    disable_detection_hint: "Вимикає цей детектор і так завершує його тривогу. Знову ввімкнути можна на сторінці пристрою інтеграції.",
    bypass_start_alarm: "Запустити байпас",
    bypass: "Байпас High Flow",
    bypass_off: "Вимкнено – нічого не призупинено",
    bypass_on: "Активний – ще {left}",
    bypass_until: "до {time}",
    bypass_presets: "Вибрати тривалість",
    bypass_stop: "Завершити",
    bypass_default: "Типово",
    bypass_note: "Призупиняє Slow Leak, Low Flow і High Flow. Burst Leak і зовнішні датчики протікання й далі повідомляють.",
    external: "Зовнішні датчики протікання",
    external_phase: {
      ARMED: "Сухо",
      ACTIVE: "Протікання",
      RESET_WAITING_FOR_OFF: "Очікування «сухо»",
    },
    external_conflict: "Конфлікт ідентифікаторів",
    contributes_shutoff: "Викликає перекриття",
    learning: "Навчання",
    confidence: {
      insufficient: "Недостатньо",
      learning: "Навчається",
      reliable: "Надійно",
      unknown: "Невідомо",
    },
    coverage: "Охоплення",
    coverage_short: "{n}/{w} днів",
    days: "Днів: {n} із {w}",
    days_unit: "днів",
    learned_max: "Звичайний пік",
    long_term_max: "Довгостр. макс.",
    long_term_max_long: "Довгостроковий максимум",
    samples: "Вивчені значення",
    learned_burst: {
      learning: "Вивчена межа Burst Leak: від {date}, спершу в пробному режимі.",
      learning_open: "Вивчена межа Burst Leak: ще бракує значень.",
      trial: "Вивчена межа Burst Leak у пробному режимі: {limit} L/h. Тривог, які вона викликала б від {date}: {n}. Далі діє: {current} L/h.",
      auto: "Вона ввімкнеться сама щонайраніше {date}.",
      auto_open: "Вона ввімкнеться сама, коли набереться досить днів споживання без пробної тривоги.",
      manual: "Ви її вимкнули. Увімкнути можна на сторінці пристрою інтеграції.",
      active: "Вивчена межа Burst Leak діє: {limit} L/h. Вимкнути можна на сторінці пристрою інтеграції.",
      not_needed: "Ваше звичайне споживання зависоке для жорсткішої межі Burst Leak. Далі діє: {current} L/h.",
    },
    reset_learning: "Скинути навчання",
    reset_learning_confirm: "Видалити всі вивчені значення? Вивчену межу Burst Leak буде вимкнено, і вона знову ввімкнеться сама після нового навчання та пробного режиму. Інші налаштування й активні тривоги не змінюються.",
    storage_recovery: "Робоче сховище пошкоджено – з міркувань безпеки тривога й перекриття лишаються активними. Відновіть резервну копію.",
    source_unavailable_banner: "Джерело вимірювання не передає правильних значень. Наявні тривоги лишаються активними.",
    editor: {
      entity: "Сутність стану",
      title: "Назва (необов’язково)",
      show_flow: "Витрата",
      show_detectors: "Виявлення",
      show_bypass: "Байпас",
      show_external: "Зовнішні датчики",
      show_learning: "Навчання",
      show_background: "Фоновий малюнок",
      collapsed: "Починати зі згорнутими розділами",
      title_hint: "Без назви використовується назва пристрою з Home Assistant.",
    },
  },
};

const HYDRAULIC_KINDS = ["slow_leak", "low_flow", "high_flow", "burst_leak"];
/** Values of `active_detector` / status state that name a real alarm kind. */
const ALARM_KINDS = [...HYDRAULIC_KINDS, "external_leak"];

/**
 * External sources as a list of objects. While Home Assistant starts, attributes
 * can be missing, null or of another shape; never throw on them.
 */
function sourceList(attrs) {
  const list = attrs?.external_sources;
  return Array.isArray(list) ? list.filter((s) => s && typeof s === "object") : [];
}

function isOffline(state) {
  return !state || state.state === "unavailable" || state.state === "unknown";
}

/** A configured, non-ACTIVE external source whose own sensor cannot report "dry". */
function externalOffline(hass, attrs) {
  return sourceList(attrs).some(
    (s) => !s.tombstone && s.phase !== "ACTIVE" && isOffline(hass?.states?.[s.source_entity])
  );
}

/* ------------------------------------------------------------------ helpers */

function lang(hass) {
  const code = (hass?.locale?.language || hass?.language || "en").toLowerCase();
  const base = code.split("-")[0];
  return Object.hasOwn(I18N, base) ? base : "en";
}

function translator(hass) {
  const table = I18N[lang(hass)];
  return (path, vars = {}) => {
    let value = path.split(".").reduce((node, key) => (node == null ? node : node[key]), table);
    if (value == null) value = path.split(".").reduce((node, key) => (node == null ? node : node[key]), I18N.en);
    if (typeof value !== "string") return path;
    return value.replace(/\{(\w+)\}/g, (_, key) => (vars[key] ?? ""));
  };
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function formatNumber(hass, value, digits = 0) {
  if (value == null) return "–";
  return new Intl.NumberFormat(hass?.locale?.language || hass?.language || "en", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(value);
}

function formatSeconds(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  if (m > 0) return `${m} min`;
  return `${s} s`;
}

/** Text of a duration sensor, whose unit the user may have changed; "" when unknown. */
function formatDurationState(state) {
  const factor = { s: 1, min: 60, h: 3600, d: 86400 }[state?.attributes?.unit_of_measurement || "s"];
  const value = num(state?.state);
  return factor && value != null ? formatSeconds(value * factor) : "";
}

function formatClock(hass, iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const sameDay = new Date().toDateString() === date.toDateString();
  return new Intl.DateTimeFormat(hass?.locale?.language || hass?.language || "en", {
    ...(sameDay ? {} : { day: "2-digit", month: "2-digit" }),
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** All status sensors of this integration (one per instance). */
function statusEntityIds(hass) {
  return Object.values(hass?.entities || {})
    .filter((e) => e && e.platform === DOMAIN && e.translation_key === "status")
    .map((e) => e.entity_id);
}

/** First status sensor of this integration, for auto-configuration. */
function findStatusEntity(hass) {
  return statusEntityIds(hass)[0];
}

/** Map translation_key -> entity_id for the device that owns the status sensor. */
function resolveEntities(hass, statusEntityId) {
  const registry = hass?.entities || {};
  const map = { status: statusEntityId };
  const own = registry[statusEntityId];
  if (!own || !own.device_id) return map;
  for (const entry of Object.values(registry)) {
    if (entry && entry.platform === DOMAIN && entry.device_id === own.device_id && entry.translation_key) {
      map[entry.translation_key] = entry.entity_id;
    }
  }
  return map;
}

/** Device name as configured in Home Assistant (respects a user rename). */
function deviceName(hass, statusEntityId) {
  const deviceId = hass?.entities?.[statusEntityId]?.device_id;
  const device = deviceId ? hass?.devices?.[deviceId] : undefined;
  return device?.name_by_user || device?.name || undefined;
}

function fire(node, type, detail = {}) {
  node.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
}

/**
 * One stylesheet for all card instances, parsed once. `null` where constructable
 * stylesheets are missing (older WebViews): the card then inlines a <style> tag.
 */
let sharedSheet;
/* ------------------------------------------------------------- DOM patch */

/** Elements that move as a unit when siblings are added or removed. */
function nodeKey(node) {
  if (node.nodeType !== 1) return null;
  return node.getAttribute("data-focus") || node.getAttribute("data-section") || node.getAttribute("id") || null;
}

function sameNode(a, b) {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType !== 1) return true;
  return a.tagName === b.tagName && nodeKey(a) === nodeKey(b);
}

function morphAttributes(dst, src) {
  for (const { name } of [...dst.attributes]) {
    // A <details> the user opened stays open; the markup only ever opens one.
    if (name === "open" && dst.tagName === "DETAILS") continue;
    if (!src.hasAttribute(name)) dst.removeAttribute(name);
  }
  for (const { name, value } of [...src.attributes]) {
    if (dst.getAttribute(name) !== value) dst.setAttribute(name, value);
  }
}

/**
 * Make the children of `dst` match those of `src` (a parsed template), reusing
 * every node that has the same type, tag and key. Nodes from `src` are moved,
 * not copied; `src` is consumed.
 */
function morphChildren(dst, src) {
  let cur = dst.firstChild;
  for (const node of [...src.childNodes]) {
    let match = cur && sameNode(cur, node) ? cur : null;
    if (!match && nodeKey(node)) {
      for (let c = cur; c; c = c.nextSibling) {
        if (sameNode(c, node)) {
          match = c;
          break;
        }
      }
    }
    if (!match) {
      dst.insertBefore(node, cur);
      continue;
    }
    if (match !== cur) dst.insertBefore(match, cur);
    else cur = cur.nextSibling;
    if (match.nodeType === 1) {
      morphAttributes(match, node);
      morphChildren(match, node);
    } else if (match.nodeValue !== node.nodeValue) {
      match.nodeValue = node.nodeValue;
    }
  }
  while (cur) {
    const next = cur.nextSibling;
    dst.removeChild(cur);
    cur = next;
  }
}

function styleSheet() {
  if (sharedSheet === undefined) {
    try {
      sharedSheet = new CSSStyleSheet();
      sharedSheet.replaceSync(STYLES);
    } catch (_) {
      sharedSheet = null;
    }
  }
  return sharedSheet;
}

/** Config entry of the device that owns the status sensor, from the frontend's device registry. */
function deviceEntryId(hass, statusEntityId) {
  const deviceId = hass?.entities?.[statusEntityId]?.device_id;
  const device = deviceId ? hass?.devices?.[deviceId] : undefined;
  if (!device) return undefined;
  if (typeof device.primary_config_entry === "string" && device.primary_config_entry) return device.primary_config_entry;
  const entries = Array.isArray(device.config_entries) ? device.config_entries : [];
  return entries.length === 1 && typeof entries[0] === "string" ? entries[0] : undefined;
}

/* --------------------------------------------------------------------- card */

class WaterLeakGuardCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._busy = new Set();
    this._signature = "";
    this._configEntryId = undefined;
    this._configEntryLookup = undefined;
    // Session: what this device may do. Never a permission, only what to offer.
    this._session = { state: "pending" };
    this._sessionSeq = 0;
    this._sessionLastAt = -Infinity;
    this._sessionTimer = undefined;
    this._sessionInterval = undefined;
    // Session triggers that are independent of the render signature.
    this._lastAlarm = undefined;
    this._trackerSig = undefined;
    // Collapsible sections: per card instance, survives every re-render. The
    // initial state comes from the `collapsed` option (setConfig).
    this._expanded = undefined;
    this._onVisibility = () => {
      // A burst of visibility events needs one answer, not a deferred second one.
      if (document.visibilityState === "visible") this._requestSession({ defer: false });
    };
    // Pending in-card confirmation of an action that ends an alarm or deletes data.
    this._confirm = undefined;
    this._confirmTimer = undefined;
    // Last painted markup, and markup held back while a button is pressed.
    this._painted = undefined;
    this._pendingHtml = undefined;
    this._pressUntil = 0;
    this._pressTimer = undefined;
    this._adoptedStyles = false;
    const sheet = styleSheet();
    if (sheet) {
      try {
        this.shadowRoot.adoptedStyleSheets = [sheet];
        this._adoptedStyles = true;
      } catch (_) {
        /* inline <style> instead */
      }
    }
    this.shadowRoot.addEventListener("pointerdown", () => {
      this._pressUntil = Date.now() + PRESS_HOLD_MS;
    });
    const released = () => setTimeout(() => this._releasePress(), 0); // after the click event
    this.shadowRoot.addEventListener("pointerup", released);
    this.shadowRoot.addEventListener("pointercancel", released);
    this.shadowRoot.addEventListener("click", (ev) => {
      this._pressUntil = 0; // the click arrived: its own render may paint at once
      this._onClick(ev);
    });
  }

  /** Inline styles only where the shared stylesheet could not be adopted. */
  get _styleTag() {
    return this._adoptedStyles ? "" : `<style>${STYLES}</style>`;
  }

  connectedCallback() {
    document.addEventListener("visibilitychange", this._onVisibility);
    if (!this._sessionInterval) {
      // Poll only while an alarm is active; without an alarm no buttons are shown.
      this._sessionInterval = setInterval(() => {
        if (this.isConnected && this._alarmActive()) this._requestSession({ defer: false });
      }, SESSION_ALARM_INTERVAL_MS);
    }
    // hass may have been set while disconnected: render now.
    this._signature = "";
    this._update();
    try {
      this._lastAlarm = this._alarmActive();
      this._requestSession({ defer: false });
    } catch (err) {
      this._reportError(err);
    }
  }

  disconnectedCallback() {
    document.removeEventListener("visibilitychange", this._onVisibility);
    clearInterval(this._sessionInterval);
    clearTimeout(this._sessionTimer);
    clearTimeout(this._pressTimer);
    clearTimeout(this._confirmTimer);
    this._pressTimer = undefined;
    this._confirmTimer = undefined;
    this._confirm = undefined;
    this._pressUntil = 0;
    this._sessionInterval = undefined;
    this._sessionTimer = undefined;
    this._sessionSeq += 1; // answers still in flight are ignored
  }

  static get cardVersion() {
    return CARD_VERSION;
  }

  static getConfigElement() {
    return document.createElement(EDITOR_TAG);
  }

  static getStubConfig(hass) {
    return { type: `custom:${CARD_TAG}`, entity: findStatusEntity(hass) };
  }

  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    if (config.bypass_presets !== undefined && !Array.isArray(config.bypass_presets)) {
      throw new Error("bypass_presets must be a list of minutes");
    }
    if (this._config && this._config.entity !== config.entity) {
      // Another instance may be meant: forget its entry id and session.
      this._configEntryId = undefined;
      this._configEntryLookup = undefined;
      this._session = { state: "pending" };
      this._sessionSeq += 1;
      this._sessionLastAt = -Infinity;
      this._trackerSig = undefined;
      this._cancelConfirm({ render: false }); // it belonged to the other instance
      this._config = { ...DEFAULT_CONFIG, ...config };
      if (this.isConnected) this._requestSession({ defer: false });
    }
    const previousCollapsed = this._config ? Boolean(this._config.collapsed) : undefined;
    this._config = { ...DEFAULT_CONFIG, ...config };
    // Initial section state: expanded unless `collapsed: true`. Toggles in the
    // card stay in memory; changing the option (editor) resets to its default.
    const collapsed = Boolean(this._config.collapsed);
    if (!this._expanded || previousCollapsed !== collapsed) {
      this._expanded = { bypass: !collapsed, learning: !collapsed };
    }
    this._signature = "";
    this._render();
  }

  /**
   * Never throws (precaution): Home Assistant replaces a card whose `hass`
   * setter throws by an empty "configuration error" card for the rest of the
   * page's life (hui-card.ts, update()). A render error shows the fallback,
   * logs "render failed …" and the next update tries again.
   */
  set hass(hass) {
    this._hass = hass;
    // A detached card neither renders nor talks to the backend.
    if (!this.isConnected) return;
    this._update();
    try {
      // Session triggers (not the render signature): alarm start and tracker change.
      const alarm = this._alarmActive();
      if (alarm && this._lastAlarm === false) this._requestSession();
      this._lastAlarm = alarm;
      const trackerSig = this._trackerState()?.state;
      if (this._trackerSig !== undefined && trackerSig !== this._trackerSig) this._requestSession();
      if (this._sessionTrackerId()) this._trackerSig = trackerSig;
    } catch (err) {
      this._reportError(err);
    }
  }

  _update() {
    let signature;
    try {
      signature = this._computeSignature();
    } catch (err) {
      this._renderFallback(err);
      return;
    }
    if (signature !== this._signature) {
      this._signature = signature;
      this._render();
    }
  }

  /** Render guard: a failed render shows the fallback and retries on the next update. */
  _render() {
    try {
      this._renderCard();
      this._renderError = undefined;
    } catch (err) {
      this._renderFallback(err);
    }
  }

  _reportError(err) {
    const message = String(err?.message || err);
    if (message === this._renderError) return; // one log per distinct error, not per update
    this._renderError = message;
    console.error("water-leak-guard-card: render failed, retrying on the next update", err);
  }

  /**
   * Minimal, non-alarming "Loading …" state. Safety: an active alarm is never
   * hidden by a render error – if the status or leak alarm entity can be read
   * at all, an alarm line is shown.
   */
  _renderFallback(err) {
    this._reportError(err);
    this._signature = ""; // retry on the next hass update
    if (!this.shadowRoot) return;
    let alarm = false;
    let t = (key) => key;
    try {
      t = translator(this._hass);
    } catch (_) {
      /* keep the key */
    }
    try {
      const states = this._hass?.states || {};
      const statusId = this._config?.entity || findStatusEntity(this._hass);
      const status = states[statusId];
      const map = resolveEntities(this._hass, statusId);
      alarm =
        status?.attributes?.aggregate_alarm_active === true ||
        ALARM_KINDS.includes(status?.state) ||
        states[map.leak_alarm]?.state === "on";
    } catch (_) {
      /* nothing readable: no alarm line */
    }
    this._setHtml(`${this._styleTag}
      <ha-card><div class="empty">${esc(t("loading"))}</div>${
        alarm ? `<div class="fallback-alarm" role="alert">${esc(t("fallback_alarm"))}</div>` : ""
      }</ha-card>`);
  }

  /** The paired recipient's tracker, named by the session (refresh trigger and UI hint only). */
  _sessionTrackerId() {
    const d = this._session.state === "ok" ? this._session.data : {};
    return d.paired === true && typeof d.tracker_entity === "string" ? d.tracker_entity : undefined;
  }

  _trackerState() {
    const id = this._sessionTrackerId();
    return id ? this._hass?.states?.[id] : undefined;
  }

  get hass() {
    return this._hass;
  }

  /**
   * Masonry height hint in 50 px units. The idle card in one column is about
   * 550 px (11 units) with a section expanded (the default) and about 335 px
   * (7 units) with both sections collapsed; an alarm adds the alarm box (about
   * 700 px). Masonry only uses it to balance columns.
   */
  getCardSize() {
    try {
      const alarm = this._hass && this._config ? this._alarmActive() : false;
      if (alarm) return 14;
      const expanded = this._expanded || {};
      return expanded.bypass || expanded.learning ? 11 : 7;
    } catch (_) {
      return 7; // a size hint must never break the view
    }
  }

  /**
   * Sections view: full section width by default (two columns inside the card
   * once it is about 600 px wide), never narrower than half a section; the
   * height follows the content.
   */
  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  /* ---------------------------------------------------------------- state */

  get _statusEntity() {
    return this._config?.entity || findStatusEntity(this._hass);
  }

  _computeSignature() {
    if (!this._hass || !this._config) return "";
    const ids = Object.values(resolveEntities(this._hass, this._statusEntity));
    // External sensors are other integrations' entities; their live availability
    // decides between "dry" and "unavailable", so they must trigger a re-render too.
    // Precaution: HA renders panels only once states exist (home-assistant.ts),
    // but a hass without states must still never throw from the setter.
    const states = this._hass.states || {};
    const status = states[this._resolvedStatusId];
    for (const src of sourceList(status?.attributes)) {
      if (src.source_entity) ids.push(src.source_entity);
    }
    const parts = ids.map((id) => {
      const s = states[id];
      return s ? `${id}:${s.state}:${s.last_updated}` : `${id}:-`;
    });
    // The tracker only re-renders (home-only buttons); it never grants anything.
    const tracker = this._trackerState();
    parts.push(
      `t:${tracker ? tracker.state : "-"}`,
      `l:${lang(this._hass)}`,
      `a:${this._hass.user?.is_admin}`,
      `d:${deviceName(this._hass, this._statusEntity) || ""}`
    );
    return parts.join("|");
  }

  _state(map, key) {
    const id = map[key];
    return id ? this._hass?.states?.[id] : undefined;
  }

  async _entryId(statusEntity) {
    if (this._configEntryId) return this._configEntryId;
    // The device belongs to exactly this instance: no request needed.
    const known = deviceEntryId(this._hass, statusEntity);
    if (known) return (this._configEntryId = known);
    if (!this._configEntryLookup) {
      // Older frontends without that device data. A failed or empty answer is
      // not remembered: the next command asks again.
      const lookup = this._hass
        .callWS({ type: "config/entity_registry/get", entity_id: statusEntity })
        .then((entry) => entry?.config_entry_id || null)
        .catch(() => null)
        .then((id) => {
          if (this._configEntryLookup === lookup) this._configEntryLookup = undefined;
          if (id) this._configEntryId = id;
          return id;
        });
      this._configEntryLookup = lookup;
    }
    return this._configEntryLookup;
  }

  async _serviceData(extra = {}) {
    const entryId = await this._entryId(this._resolvedStatusId);
    return entryId ? { config_entry_id: entryId, ...extra } : { ...extra };
  }

  /* -------------------------------------------------------------- actions */

  /**
   * The status sensor the card actually renders: resolved via translation_key on
   * the device of the configured entity, so a mis-configured entity (e.g. the
   * flow sensor of the same device) still reaches the real status sensor.
   * Every safety decision must read from this id, never from the raw config.
   */
  get _resolvedStatusId() {
    return resolveEntities(this._hass, this._statusEntity).status;
  }

  /** Current phase of one hydraulic detector, read fresh from the resolved status sensor. */
  _detectorPhase(kind) {
    const status = this._hass?.states?.[this._resolvedStatusId];
    return status?.attributes?.detectors?.[kind];
  }

  /**
   * True if opening this entity's more-info dialog would offer a control the
   * card must not offer: the Slow Leak/Low Flow detector switches never (the
   * card has no switches since 0.5.0; disabling exists only as a confirmed alarm
   * action), the bypass switch/duration during an ACTIVE alarm it would end.
   * Rendering never links these entities; this is defense in depth.
   */
  _guardedEntity(entityId) {
    if (!entityId) return false;
    const map = resolveEntities(this._hass, this._statusEntity);
    if ([map.slow_leak_detection, map.low_flow_detection].includes(entityId)) return true;
    return (
      [map.high_flow_bypass, map.high_flow_bypass_duration].includes(entityId) &&
      this._bypassEndsAlarm()
    );
  }

  /** Whether starting the bypass would end an ACTIVE alarm (never Burst Leak). */
  _bypassEndsAlarm() {
    return ["slow_leak", "low_flow", "high_flow"].some((kind) => this._detectorPhase(kind) === "active");
  }

  async _run(key, job) {
    if (this._busy.has(key)) return;
    this._busy.add(key);
    this._render();
    try {
      await job();
    } catch (err) {
      const t = translator(this._hass);
      fire(this, "hass-notification", { message: t("action_failed", { msg: err?.message || err?.code || err }) });
    } finally {
      this._busy.delete(key);
      this._render();
    }
  }

  _alarmActive() {
    const status = this._hass?.states?.[this._resolvedStatusId];
    return Boolean(status?.attributes?.aggregate_alarm_active);
  }

  /**
   * Ask the backend what this device may do. At most one request per
   * SESSION_MIN_INTERVAL_MS. Inside that window a request is deferred to its end
   * (state changes) or dropped (`defer: false`: connect, periodic poll), because a
   * fresh answer is already on its way. Only the answer to the newest request is
   * used (out-of-order answers are dropped).
   */
  _requestSession({ defer = true } = {}) {
    if (!this.isConnected) return;
    if (!this._hass || !this._config || typeof this._hass.callWS !== "function") return;
    if (!this._resolvedStatusId) return;
    const wait = this._sessionLastAt + SESSION_MIN_INTERVAL_MS - Date.now();
    if (wait > 0) {
      if (defer && !this._sessionTimer) {
        this._sessionTimer = setTimeout(() => {
          this._sessionTimer = undefined;
          this._requestSession();
        }, wait);
      }
      return;
    }
    this._sessionLastAt = Date.now();
    const seq = ++this._sessionSeq;
    (async () => {
      let next;
      try {
        const data = await this._hass.callWS({ type: INTERFACE.session, ...(await this._serviceData()) });
        next = { state: "ok", data: data && typeof data === "object" ? data : {} };
      } catch (err) {
        // Older backend (unknown_command) or any error: view only.
        next = { state: "error", code: err?.code || "unknown", data: {} };
      }
      if (seq !== this._sessionSeq || !this.isConnected) return;
      this._session = next;
      this._trackerSig = this._trackerState()?.state;
      this._signature = "";
      this._update();
    })();
  }

  /** Session view; anything but an explicit `paired: true` means view only. */
  get _perm() {
    const s = this._session;
    const d = s.state === "ok" ? s.data : {};
    const paired = d.paired === true;
    return {
      resolved: s.state !== "pending",
      paired,
      recipientId: paired ? d.recipient_id : undefined,
      // Display only (escaped where rendered): with a user pairing a laptop mutes
      // the paired recipient (e.g. the phone), so the button names it.
      recipientName: paired && typeof d.recipient_name === "string" && d.recipient_name.trim() ? d.recipient_name.trim() : undefined,
      // Home-only buttons need the session's `home` AND, when the tracker state is
      // visible here, a live `home`: a stale session never keeps them enabled.
      home: paired && d.home === true && (!this._trackerState() || this._trackerState().state === "home"),
      canAck: paired && d.can_global_ack === true,
      canReset: paired && d.can_external_reset === true,
      // A stationary display (kind "display") receives no notifications: no mute.
      canMute: paired && d.can_mute !== false && d.kind !== "display",
      // Ending an alarm (disable detection, bypass start) needs
      // the same as the external reset: a paired device at home right now.
      canClear: paired && d.home === true && (!this._trackerState() || this._trackerState().state === "home"),
      error: s.state === "error" ? s.code : undefined,
    };
  }

  _errorText(t, err) {
    const code = err?.code;
    if (ERROR_CODES.includes(code)) return t(`error.${code}`);
    return t("error.unknown", { msg: err?.message || code || String(err) });
  }

  /** Run one backend alarm command; the backend decides, the card reports. */
  async _command(key, command, payload, successKey, successVars = {}) {
    if (this._busy.has(key)) return;
    this._busy.add(key);
    this._render();
    const t = translator(this._hass);
    try {
      await this._hass.callWS({ type: command, ...(await this._serviceData(payload)) });
      fire(this, "hass-notification", { message: t(`success.${successKey}`, successVars) });
    } catch (err) {
      fire(this, "hass-notification", { message: this._errorText(t, err) });
    } finally {
      this._busy.delete(key);
      this._render();
      this._requestSession();
    }
  }

  _onClick(ev) {
    const target = ev.target.closest("[data-action]");
    if (!target || target.hasAttribute("disabled")) return;
    const { action } = target.dataset;
    const t = translator(this._hass);

    switch (action) {
      case "more-info":
        // Defense in depth: rendering already omits these links during an alarm.
        if (this._guardedEntity(target.dataset.entity)) return;
        fire(this, "hass-more-info", { entityId: target.dataset.entity });
        break;
      case "confirm-cancel":
        this._cancelConfirm();
        break;
      case "confirm-ok": {
        const pending = this._confirm;
        this._cancelConfirm({ render: false });
        if (pending) pending.run();
        else this._render();
        break;
      }
      case "toggle-section": {
        const key = target.dataset.section;
        if (!(key in this._expanded)) return;
        this._expanded[key] = !this._expanded[key];
        this._render();
        break;
      }
      case "disable-detection": {
        // Only offered inside the alarm box while this detector's alarm is ACTIVE
        // and this device may end alarms (paired, at home). Re-checked here.
        const kind = target.dataset.kind;
        if (kind !== "slow_leak" && kind !== "low_flow") return;
        const map = resolveEntities(this._hass, this._statusEntity);
        const entityId = map[`${kind}_detection`];
        const allowed = () =>
          this._hass?.states?.[entityId]?.state === "on" &&
          this._detectorPhase(kind) === "active" &&
          this._perm.canClear;
        if (!entityId || !allowed()) return;
        // Switching off ends this detector's ACTIVE alarm at once (backend:
        // apply_controls -> IDLE). Ask first; re-check when confirmed.
        this._ask(t("confirm_disable", { kind: t(`detector.${kind}`) }), () => {
          if (!allowed()) return this._render();
          this._run(`toggle:${entityId}`, () =>
            this._hass.callService("switch", "turn_off", { entity_id: entityId })
          );
        });
        break;
      }
      case "bypass-start": {
        const minutes = num(target.dataset.minutes);
        // Starting the bypass ends an ACTIVE Slow, Low or High alarm at once: only a
        // device that may end alarms, and only after confirmation.
        const start = () =>
          this._run("bypass", async () =>
            this._hass.callService(
              DOMAIN,
              "start_high_flow_bypass",
              await this._serviceData(minutes ? { duration_minutes: minutes } : {})
            )
          );
        if (this._bypassEndsAlarm()) {
          if (!this._perm.canClear) return;
          this._ask(t("confirm_bypass"), () => {
            // Still an alarm: still only for a device that may end alarms.
            if (this._bypassEndsAlarm() && !this._perm.canClear) return this._render();
            start();
          });
          break;
        }
        start();
        break;
      }
      case "bypass-stop":
        this._run("bypass", async () =>
          this._hass.callService(DOMAIN, "cancel_high_flow_bypass", await this._serviceData())
        );
        break;
      case "reset-learning":
        this._ask(t("reset_learning_confirm"), () =>
          this._run("learning", async () =>
            this._hass.callService(DOMAIN, "reset_learning", await this._serviceData())
          )
        );
        break;
      case "mute": {
        const eventId = target.dataset.event;
        if (!eventId) return;
        const name = this._perm.recipientName;
        this._command(`mute:${eventId}`, INTERFACE.mute, { event_id: eventId }, name ? "mute_for" : "mute", { name });
        break;
      }
      case "acknowledge": {
        const eventId = target.dataset.event;
        if (!eventId) return;
        this._command(`ack:${eventId}`, INTERFACE.acknowledge, { event_id: eventId }, "acknowledge");
        break;
      }
      case "external-reset": {
        // Schema of water_leak_detection/external_reset: all three fields required, strings.
        const payload = {
          event_id: target.dataset.event,
          source_id: target.dataset.source,
          source_generation: target.dataset.generation,
        };
        if (!payload.event_id || !payload.source_id || !payload.source_generation) return;
        // Ends the external alarm and its shutoff contribution: ask first.
        this._ask(t("external_reset_confirm", { name: target.dataset.name || payload.source_id }), () =>
          this._command(`reset:${payload.event_id}`, INTERFACE.externalReset, payload, "external_reset")
        );
        break;
      }
      default:
        break;
    }
  }

  /* ------------------------------------------------------------ rendering */

  _renderCard() {
    if (!this.shadowRoot) return;
    if (!this._config || !this._hass) {
      this._setHtml("");
      return;
    }
    const t = translator(this._hass);
    if (!this._hass.states) {
      // Precaution: no states yet (HA normally renders panels only with states).
      this._setHtml(`${this._styleTag}<ha-card><div class="empty">${esc(t("loading"))}</div></ha-card>`);
      return;
    }
    const map = resolveEntities(this._hass, this._statusEntity);
    const status = this._state(map, "status");

    if (!status) {
      this._setHtml(`${this._styleTag}
        <ha-card><div class="empty">${esc(t("not_found"))}</div></ha-card>`);
      return;
    }

    const attrs = status.attributes || {};
    const statusUnavailable = status.state === "unavailable" || status.state === "unknown";
    const alarmEntity = this._state(map, "leak_alarm");
    const shutoffEntity = this._state(map, "shutoff_request");
    const alarm = Boolean(attrs.aggregate_alarm_active ?? alarmEntity?.state === "on");
    const shutoff = Boolean(attrs.aggregate_shutoff_request ?? shutoffEntity?.state === "on");
    const monitoring = this._monitoring(map, status);
    // A configured external sensor that cannot report "dry" makes "all quiet" untrue.
    const extOffline = externalOffline(this._hass, attrs);
    // Alarm state and operating state are independent: "no alarm" never hides a
    // blocked monitoring, and green is reserved for a confirmed active monitoring.
    // Monitoring reports active, but the source or the runtime store is impaired:
    // never green / "All quiet" (the maintainer's rule: show what interrupts monitoring).
    const impaired = !statusUnavailable && this._impaired(status);
    const tone = alarm
      ? "alarm"
      : statusUnavailable
        ? "neutral"
        : extOffline || impaired || monitoring.state === "blocked" || (monitoring.state === "missing" && status.state === "source_unavailable")
          ? "warn"
          : monitoring.state !== "active"
            ? "neutral"
            : String(status.state).endsWith("_monitoring")
              ? "watch"
              : this._detectorsOff(status).length
                ? "warn"
                : status.attributes?.high_flow_bypass === true
                  ? "watch"
                  : "ok";

    const compactMonitoring = this._monitoringOk(monitoring, status, extOffline);
    const headerPill = !this._config.show_flow && compactMonitoring ? this._monitoringPill(t) : "";
    const header = this._renderHeader(t, status, tone, alarm, shutoff, monitoring, statusUnavailable, extOffline, headerPill);
    if (statusUnavailable) {
      this._setHtml(`${this._styleTag}
        <ha-card class="tone-${tone}">${header}
          <div class="banner banner-warn"><ha-icon icon="mdi:alert-circle-outline"></ha-icon><span>${esc(t("integration_unavailable"))}</span></div>
        </ha-card>`);
      return;
    }

    // One column below ~600 px card width; two columns above (container query).
    // The alarm box always comes right after the header, in both layouts.
    // Confirmed active monitoring without any source/store problem needs no own
    // row: a compact "Monitoring active" pill (in the flow row, else in the
    // header). Every other state keeps the full row with its details.
    const main = [
      header,
      alarm ? this._renderAlarm(t, map, status) : "",
      this._renderBanners(t, status, monitoring, extOffline),
      compactMonitoring ? "" : this._renderMonitoring(t, map, monitoring, status),
      this._config.show_flow ? this._renderFlow(t, map, compactMonitoring ? this._monitoringPill(t) : "") : "",
    ];
    const side = [
      this._config.show_detectors ? this._renderDetectors(t, map, status, monitoring) : "",
      this._config.show_bypass ? this._renderBypass(t, map, status) : "",
      this._config.show_external ? this._renderExternal(t, status) : "",
      this._config.show_learning ? this._renderLearning(t, map) : "",
    ].join("");

    this._setHtml(`${this._styleTag}
      <ha-card class="tone-${tone}">${this._renderConfirm(t)}<div class="wlg" lang="${lang(this._hass)}">
        <div class="col col-main">${main.join("")}</div>
        ${side.trim() ? `<div class="col col-side">${side}</div>` : ""}
      </div></ha-card>`);
  }

  /**
   * The only writer of the card content. Unchanged markup is not written again
   * (state updates that change nothing visible keep the DOM, hover and running
   * animations). While a button is pressed the new markup waits, at most
   * PRESS_HOLD_MS: replacing the pressed button would swallow its click.
   * Keyboard focus stays on the same control, without scrolling the page.
   */
  _setHtml(html) {
    if (this._pressUntil > Date.now()) {
      this._pendingHtml = html;
      if (!this._pressTimer) this._pressTimer = setTimeout(() => this._releasePress(), PRESS_HOLD_MS);
      return;
    }
    this._pendingHtml = undefined;
    if (html === this._painted) return;
    this._painted = html;
    const focused = this.shadowRoot.activeElement?.dataset?.focus;
    this._swap(html);
    if (focused) {
      const again = [...this.shadowRoot.querySelectorAll("[data-focus]")].find((el) => el.dataset.focus === focused);
      if (again && again !== this.shadowRoot.activeElement && !again.hasAttribute("disabled")) again.focus({ preventScroll: true });
    }
  }

  /**
   * Bring the card content up to date by changing only what differs: a new
   * flow value changes one text node and one style attribute, a toggled
   * section adds or removes that section's body. Nothing else is removed and
   * inserted again. WebKit (Safari, the iOS and macOS apps) lays out the page
   * while content is briefly missing and has no scroll anchoring: the page got
   * shorter for a moment and the dashboard jumped up, even with the card
   * element itself kept. Unchanged nodes also keep focus, hover and animations.
   */
  _swap(html) {
    const root = this.shadowRoot;
    const template = typeof root.insertBefore === "function" ? document.createElement("template") : null;
    if (!template || !("content" in template)) {
      root.innerHTML = html; // no DOM to patch (test shim)
      return;
    }
    template.innerHTML = html;
    morphChildren(root, template.content);
  }

  /** End of a press (or its time limit): paint what was held back. */
  _releasePress() {
    clearTimeout(this._pressTimer);
    this._pressTimer = undefined;
    this._pressUntil = 0;
    const html = this._pendingHtml;
    this._pendingHtml = undefined;
    if (html !== undefined && this.shadowRoot) this._setHtml(html);
  }

  /* --------------------------------------------------------- confirmation */

  /**
   * Ask inside the card before an action that ends an alarm or deletes data.
   * Native dialogs (window.confirm) are suppressed or unusable in several
   * kiosk browsers and app WebViews, which made these actions impossible there.
   * `run` re-checks its own conditions; the backend decides in any case.
   */
  _ask(text, run) {
    clearTimeout(this._confirmTimer);
    this._confirm = { text, run };
    this._confirmTimer = setTimeout(() => this._cancelConfirm(), CONFIRM_TIMEOUT_MS);
    if (this._confirmTimer && this._confirmTimer.unref) this._confirmTimer.unref();
    this._render();
    // Safe default for keyboard and screen reader users: focus "Cancel".
    const cancel = [...this.shadowRoot.querySelectorAll("[data-focus]")].find((el) => el.dataset.focus === "confirm-cancel");
    if (cancel) cancel.focus();
  }

  _cancelConfirm({ render = true } = {}) {
    clearTimeout(this._confirmTimer);
    this._confirmTimer = undefined;
    if (!this._confirm) return;
    this._confirm = undefined;
    if (render) this._render();
  }

  _renderConfirm(t) {
    if (!this._confirm) return "";
    return `
      <div class="confirm" role="alertdialog" aria-labelledby="wlg-confirm-text">
        <div class="confirm-text" id="wlg-confirm-text">${esc(this._confirm.text)}</div>
        <div class="actions end">
          <button class="btn btn-ghost" data-action="confirm-cancel" data-focus="confirm-cancel">${esc(t("confirm_cancel"))}</button>
          <button class="btn btn-danger" data-action="confirm-ok" data-focus="confirm-ok">${esc(t("confirm_ok"))}</button>
        </div>
      </div>`;
  }

  /**
   * Summary row of a collapsible section: a real button with aria-expanded.
   * `extra` (e.g. the bypass Stop button) sits next to it, never inside it.
   */
  _summary(key, title, status, extra = "") {
    const open = Boolean(this._expanded[key]);
    return `
      <div class="sum">
        <button class="sum-btn" data-action="toggle-section" data-section="${esc(key)}" data-focus="section:${esc(key)}"
          aria-expanded="${open}" aria-controls="wlg-${esc(key)}">
          <span class="sum-text">
            <span class="sum-title">${esc(title)}</span>
            <span class="sum-status">${status}</span>
          </span>
          <ha-icon class="chev" icon="mdi:chevron-down" aria-hidden="true"></ha-icon>
        </button>
        ${extra}
      </div>`;
  }

  /** Operating state of the hydraulic monitoring, independent of any alarm. */
  _monitoring(map, status) {
    const entity = this._state(map, "hydraulic_monitoring_status");
    if (!entity) {
      // Older backend without the entity: never guess "active".
      return { state: "missing", entity: undefined, attrs: {}, fallbackBlocked: status.attributes?.source_available === false };
    }
    const state = MONITORING_STATES.includes(entity.state) ? entity.state : "unavailable";
    return { state, entity, attrs: entity.attributes || {} };
  }

  /**
   * The headline reports the alarm state only. The backend status reads
   * `source_unavailable` during an outage even while an alarm is ACTIVE, so the
   * alarm kind comes from the attributes and is never hidden by a source problem.
   */
  _headline(t, status, monitoring, statusUnavailable, alarm, extOffline = false) {
    const label = (key) => {
      const text = t(`status.${key}`);
      return text === `status.${key}` ? key : text;
    };
    if (statusUnavailable) return t("status.unavailable");
    const a = status.attributes || {};
    if (alarm) {
      // Only a real alarm kind may name the alarm. Otherwise (e.g. damaged runtime
      // store: alarm active, but status idle and no active_detector) never fall
      // back to a calm status label – show the generic alarm headline.
      const kind = [a.active_detector, status.state].find((k) => ALARM_KINDS.includes(k));
      return kind ? label(kind) : t("alarm");
    }
    // Monitoring active but source or runtime store impaired: say so, never "all quiet".
    if (monitoring.state === "active" && this._impaired(status)) return t("status.impaired");
    // A configured external sensor that is unreachable: no alarm, but not "all quiet".
    if (extOffline && status.state === "idle") return t("status.idle");
    if (status.state === "source_unavailable") {
      // With the monitoring entity, its own row explains the source problem.
      return monitoring.state === "missing" ? label("source_unavailable") : t("status.idle");
    }
    if (status.state === "idle" && monitoring.state === "active") {
      if (this._detectorsOff(status).length) return t("status.detectors_off");
      return status.attributes?.high_flow_bypass === true ? t("status.bypass_active") : t("status.all_quiet");
    }
    if (status.state === "idle") return t("status.idle");
    return label(status.state);
  }

  /** Source or runtime store problem reported by the status sensor. */
  _impaired(status) {
    const a = status?.attributes || {};
    return Boolean(a.storage_recovery_required) || status?.state === "source_unavailable" || a.source_available === false || a.measurement_overdue === true;
  }

  /** Detectors the user switched off; "all quiet" would hide that. */
  _detectorsOff(status) {
    const a = status?.attributes || {};
    return [a.slow_leak_enabled === false && "slow_leak", a.low_flow_enabled === false && "low_flow"].filter(Boolean);
  }

  /**
   * True only if the compact "Hydraulic monitoring active" pill may replace the monitoring
   * row: status sensor present and available, monitoring entity present and
   * `active`, no source/store problem and no unreachable external sensor.
   */
  _monitoringOk(monitoring, status, extOffline = false) {
    // isOffline() is also true for a missing entity (status or monitoring).
    return (
      !isOffline(status) &&
      !isOffline(monitoring.entity) &&
      monitoring.state === "active" &&
      !this._impaired(status) &&
      !extOffline
    );
  }

  /** Compact status pill that replaces the monitoring row while all is well (never interactive). */
  _monitoringPill(t) {
    return `<span class="pill pill-ok mon-ok" title="${esc(t("monitoring_hint.active"))}">${esc(t("monitoring_ok"))}</span>`;
  }

  _renderHeader(t, status, tone, alarm, shutoff, monitoring, statusUnavailable, extOffline, monitoringPill = "") {
    const title = this._config.title || deviceName(this._hass, status.entity_id) || t("title");
    const icon = {
      alarm: "mdi:water-alert",
      warn: "mdi:water-off",
      watch: "mdi:water-sync",
      neutral: "mdi:water-outline",
      ok: "mdi:water-check",
    }[tone];
    const flags = [
      alarm ? `<span class="flag flag-alarm"><ha-icon icon="mdi:pipe-leak"></ha-icon>${esc(t("alarm"))}</span>` : "",
      shutoff ? `<span class="flag flag-shutoff"><ha-icon icon="mdi:valve-closed"></ha-icon>${esc(t("shutoff"))}</span>` : "",
      monitoringPill,
    ].filter(Boolean);
    return `
      <header class="head${this._config.show_background ? " has-motif" : ""}">
        ${this._config.show_background ? BACKGROUND_MOTIF : ""}
        <button class="orb" data-action="more-info" data-entity="${esc(status.entity_id)}" data-focus="orb" aria-label="${esc(title)}">
          <ha-icon icon="${icon}"></ha-icon>
        </button>
        <div class="head-text">
          <div class="eyebrow">${esc(title)}</div>
          <div class="headline">${esc(this._headline(t, status, monitoring, statusUnavailable, alarm, extOffline))}</div>
        </div>
        ${flags.length ? `<div class="flags">${flags.join("")}</div>` : ""}
      </header>`;
  }

  _renderBanners(t, status, monitoring, extOffline) {
    const a = status.attributes || {};
    const out = [];
    if (a.storage_recovery_required) {
      out.push(`<div class="banner banner-alarm"><ha-icon icon="mdi:database-alert"></ha-icon><span>${esc(t("storage_recovery"))}</span></div>`);
    }
    if (a.measurement_overdue === true) {
      const last = monitoring.attrs?.last_valid_measurement;
      out.push(`<div class="banner banner-warn"><ha-icon icon="mdi:timer-alert-outline"></ha-icon><span>${esc(t("overdue_banner", { time: last ? formatClock(this._hass, last) : "–" }))}</span></div>`);
    }
    const off = this._detectorsOff(status);
    if (off.length) {
      out.push(`<div class="banner banner-warn"><ha-icon icon="mdi:shield-off-outline"></ha-icon><span>${esc(t("detectors_off_banner", { kinds: off.map((k) => t(`detector.${k}`)).join(", ") }))}</span></div>`);
    }
    // The external section shows which sensor; without it, explain the yellow tone here.
    if (extOffline && !this._config.show_external) {
      out.push(`<div class="banner banner-warn"><ha-icon icon="mdi:leak-off"></ha-icon><span>${esc(t("external_offline_banner"))}</span></div>`);
    }
    // With the monitoring entity, its own row explains source problems in detail.
    if (monitoring.state === "missing" && (status.state === "source_unavailable" || a.source_available === false)) {
      out.push(`<div class="banner banner-warn"><ha-icon icon="mdi:access-point-network-off"></ha-icon><span>${esc(t("source_unavailable_banner"))}</span></div>`);
    }
    return out.join("");
  }

  _renderMonitoring(t, map, monitoring, status) {
    // "Active" with a source or runtime-store problem is not confirmed active:
    // warning pill "Impaired" instead of green.
    const state = monitoring.state === "active" && this._impaired(status) ? "impaired" : monitoring.state;
    const pillClass = { active: "ok", waiting_for_measurement: "monitoring", blocked: "warn", impaired: "warn" }[state] || "unknown";
    const a = monitoring.attrs;
    const reasonText = (code) => {
      if (!code) return "–";
      const text = t(`reason.${code}`);
      return text === `reason.${code}` ? code : text;
    };
    let details = "";
    if (state === "blocked" || state === "waiting_for_measurement") {
      const rows = [
        [t("detail.reason"), `${esc(reasonText(a.reason))}${a.reason ? ` <code>${esc(a.reason)}</code>` : ""}`],
        [t("detail.source"), a.source_entity_id
          ? `<button class="link-plain linkish" data-action="more-info" data-entity="${esc(a.source_entity_id)}">${esc(a.source_entity_id)}</button>`
          : "–"],
      ];
      if (a.mqtt_provenance_status && a.mqtt_provenance_status !== "not_mqtt" && a.mqtt_provenance_status !== a.reason) {
        rows.push([t("detail.provenance"), `${esc(reasonText(a.mqtt_provenance_status))} <code>${esc(a.mqtt_provenance_status)}</code>`]);
      }
      rows.push([t("detail.last_measurement"), a.last_valid_measurement ? esc(formatClock(this._hass, a.last_valid_measurement)) : "–"]);
      if (num(a.observation_age_seconds) != null) rows.push([t("detail.age"), esc(formatSeconds(a.observation_age_seconds))]);
      details = `
        <details class="details" ${state === "blocked" ? "open" : ""}>
          <summary>${esc(t("monitoring_details"))}</summary>
          <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>
        </details>`;
    }
    return `
      <section class="monitor monitor-${pillClass}">
        <div class="row">
          <div class="row-text">
            ${monitoring.entity
              ? `<button class="row-title link-plain" data-action="more-info" data-entity="${esc(monitoring.entity.entity_id)}">${esc(t("monitoring.label"))}</button>`
              : `<div class="row-title">${esc(t("monitoring.label"))}</div>`}
            <div class="row-sub">${esc(t(`monitoring_hint.${state}`))}</div>
          </div>
          <span class="pill pill-${pillClass}">${esc(t(`monitoring.${state}`))}</span>
        </div>
        ${details}
      </section>`;
  }

  /** One row per active physical event: hydraulic detectors and external sources. */
  _activeEvents(status) {
    const a = status.attributes || {};
    const events = [];
    const hydraulic = a.hydraulic_detectors || {};
    for (const kind of HYDRAULIC_KINDS) {
      const d = hydraulic[kind];
      if (d && d.phase === "active" && d.event_id) {
        events.push({
          kind,
          event_id: d.event_id,
          since: d.active_since || d.started_at,
          seconds: d.event_duration_seconds,
          external: false,
        });
      }
    }
    for (const src of sourceList(a)) {
      if (src.phase === "ACTIVE" && src.event_id && !src.identity_conflict) {
        events.push({
          kind: "external_leak",
          name: src.source_name,
          event_id: src.event_id,
          since: src.started_at,
          external: true,
          source_id: src.source_id,
          source_generation: src.source_generation,
        });
      }
    }
    return events;
  }

  /** How this event ends, specific to its kind (mirrors engine.apply_controls). */
  _endHint(t, ev) {
    if (ev.external || ev.kind === "external_leak") return t("how_external_reset");
    if (ev.kind === "slow_leak" || ev.kind === "low_flow") return t("ends_slow_low");
    if (ev.kind === "high_flow") return t("ends_high");
    if (ev.kind === "burst_leak") return t("ends_burst");
    return t("hydraulic_clears_itself");
  }

  _renderAlarm(t, map, status) {
    const a = status.attributes || {};
    const ackStates = a.notification_events || {};
    const perm = this._perm;
    const volumeState = this._state(map, "active_event_volume");
    const volume = num(volumeState?.state);
    // The user may have changed the sensor's unit; litres keep the card's spelling.
    const volumeUnit = volumeState?.attributes?.unit_of_measurement || "L";
    const inLitres = volumeUnit.toLowerCase() === "l";
    const durationState = this._state(map, "active_event_duration");
    const durationAttrs = durationState?.attributes || {};
    const events = this._activeEvents(status);
    if (events.length === 0 && a.active_event_id) {
      events.push({ kind: a.active_detector || "external_leak", event_id: a.active_event_id, external: false });
    }

    const rows = events
      .map((ev) => {
        const ack = ackStates[ev.event_id] || {};
        const acked = Boolean(ack.globally_acknowledged);
        const mutedList = Array.isArray(ack.muted_recipients) ? ack.muted_recipients : [];
        const mutedHere = perm.paired && perm.recipientId != null && mutedList.includes(perm.recipientId);
        const isDisplay = ev.event_id === a.active_event_id;
        const duration = isDisplay
          ? durationAttrs[`duration_human_${lang(this._hass)}`] || formatDurationState(durationState)
          : ev.seconds != null
            ? formatSeconds(ev.seconds)
            : "";
        const label = ev.external ? `${t("detector.external_leak")} · ${ev.name || ev.source_id}` : t(`detector.${ev.kind}`);
        const ackKey = `ack:${ev.event_id}`;
        const muteKey = `mute:${ev.event_id}`;
        const resetKey = `reset:${ev.event_id}`;

        // Only what this device may do now (session); the backend re-checks every action.
        const buttons = [];
        const reasons = [];
        const who = perm.recipientName;
        if (perm.canMute && !acked) {
          if (mutedHere) {
            buttons.push(`<span class="pill pill-off"><ha-icon class="mini" icon="mdi:bell-off"></ha-icon>${esc(who ? t("muted_for", { name: who }) : t("muted_here"))}</span>`);
          } else {
            buttons.push(`
              <button class="btn btn-ghost" data-action="mute" data-event="${esc(ev.event_id)}"
                ${this._busy.has(muteKey) ? "disabled" : ""} title="${esc(who ? t("mute_hint_for", { name: who }) : t("mute_hint"))}">
                <ha-icon icon="mdi:bell-off-outline"></ha-icon>${esc(who ? t("mute_for", { name: who }) : t("mute"))}
              </button>`);
          }
        }
        if (perm.canAck && !acked) {
          const away = !perm.home;
          buttons.push(`
            <button class="btn btn-primary" data-action="acknowledge" data-event="${esc(ev.event_id)}"
              ${away || this._busy.has(ackKey) ? "disabled" : ""} title="${esc(away ? t("requires_home") : t("acknowledge_hint"))}">
              <ha-icon icon="${away ? "mdi:home-lock" : "mdi:bell-check"}"></ha-icon>${esc(t("acknowledge"))}
            </button>`);
          if (away) reasons.push(t("requires_home"));
        }
        // Alarm-ending hydraulic actions: only a paired device, enabled only at home.
        // Unpaired devices get none (the session note below explains why).
        const clearAway = !perm.canClear;
        if ((ev.kind === "slow_leak" || ev.kind === "low_flow") && !ev.external && perm.paired) {
          const switchId = map[`${ev.kind}_detection`];
          if (switchId && this._hass?.states?.[switchId]?.state === "on") {
            const busyKey = `toggle:${switchId}`;
            buttons.push(`
              <button class="btn btn-danger-ghost" data-action="disable-detection" data-kind="${esc(ev.kind)}"
                data-focus="disable:${esc(ev.kind)}"
                ${clearAway || this._busy.has(busyKey) ? "disabled" : ""}
                title="${esc(clearAway ? t("requires_home") : t("disable_detection_hint"))}">
                <ha-icon icon="${clearAway ? "mdi:home-lock" : "mdi:power"}"></ha-icon>${esc(t("disable_detection"))}
              </button>`);
            if (clearAway && !reasons.includes(t("requires_home"))) reasons.push(t("requires_home"));
          }
        }
        if (ev.kind === "high_flow" && !ev.external && perm.paired && this._config.show_bypass !== false && map.high_flow_bypass) {
          buttons.push(`
            <button class="btn btn-danger-ghost" data-action="bypass-start" data-focus="bypass-alarm"
              ${clearAway || this._busy.has("bypass") ? "disabled" : ""}
              title="${esc(clearAway ? t("requires_home") : t("bypass_note"))}">
              <ha-icon icon="${clearAway ? "mdi:home-lock" : "mdi:timer-play-outline"}"></ha-icon>${esc(t("bypass_start_alarm"))}
            </button>`);
          if (clearAway && !reasons.includes(t("requires_home"))) reasons.push(t("requires_home"));
        }
        if (ev.external && ev.source_id && ev.source_generation != null && perm.canReset) {
          const away = !perm.home;
          buttons.push(`
            <button class="btn btn-danger" data-action="external-reset" data-event="${esc(ev.event_id)}"
              data-source="${esc(ev.source_id)}" data-generation="${esc(ev.source_generation)}" data-name="${esc(ev.name || ev.source_id)}"
              ${away || this._busy.has(resetKey) ? "disabled" : ""} title="${esc(away ? t("requires_home") : t("external_reset"))}">
              <ha-icon icon="${away ? "mdi:home-lock" : "mdi:broom"}"></ha-icon>${esc(t("external_reset"))}
            </button>`);
          if (away && !reasons.includes(t("requires_home"))) reasons.push(t("requires_home"));
        }

        return `
          <div class="event" data-event-id="${esc(ev.event_id)}">
            <div class="event-top">
              <div>
                <div class="event-kind">${esc(label)}</div>
                <div class="event-meta">
                  ${ev.since ? `${esc(t("since"))} ${esc(formatClock(this._hass, ev.since))}` : ""}
                  ${duration ? ` · ${esc(t("duration"))} ${esc(duration)}` : ""}
                  ${isDisplay && volume != null && !ev.external ? ` · ${esc(t("volume"))} ${esc(formatNumber(this._hass, volume, inLitres ? 1 : 3))} ${esc(inLitres ? t("unit_l") : volumeUnit)}` : ""}
                </div>
              </div>
              <span class="pill ${acked ? "pill-ok" : "pill-alarm"}"
                ${acked && ack.globally_acknowledged_by ? `title="${esc(t("acknowledged_by", { who: ack.globally_acknowledged_by }))}"` : ""}>
                ${esc(acked ? t("acknowledged") : t("not_acknowledged"))}
              </span>
            </div>
            ${mutedList.length && !acked ? `<div class="note">${esc(t("muted_count", { n: mutedList.length }))}</div>` : ""}
            <ul class="how"><li>${esc(this._endHint(t, ev))}</li></ul>
            ${buttons.length ? `<div class="event-actions">${buttons.join("")}</div>` : ""}
            ${reasons.map((r) => `<div class="note reason">${esc(r)}</div>`).join("")}
          </div>`;
      })
      .join("");

    const notes = [];
    if (perm.resolved && !perm.paired) {
      notes.push(t("session_unpaired"));
      if (perm.error === "unknown_command") notes.push(t("session_no_backend"));
      else if (perm.error === "instance_not_found") notes.push(t("error.instance_not_found"));
      else if (perm.error) notes.push(t("session_failed"));
      else if (this._hass.user?.is_admin) notes.push(t("session_pair_hint"));
    }
    return `<section class="alarm">${rows}
      ${notes.length ? `<div class="session-note">${notes.map((n) => `<div class="note">${esc(n)}</div>`).join("")}</div>` : ""}
      <div class="note subtle">${esc(t("acknowledge_hint"))}</div></section>`;
  }

  _renderFlow(t, map, monitoringPill = "") {
    const flowState = this._state(map, "current_flow");
    const flow = flowState && flowState.state !== "unavailable" ? num(flowState.state) : null;
    const high = num(this._state(map, "effective_high_threshold")?.state);
    const burst = num(this._state(map, "effective_burst_threshold")?.state);
    const max = Math.max((burst || 3500) * 1.15, flow || 0, 1);
    // Log scale: a 3 L/h trickle and a 3,500 L/h burst both stay readable.
    const pos = (v) => Math.min(100, Math.max(0, (Math.log10(1 + v) / Math.log10(1 + max)) * 100));
    const level = flow == null ? "none" : burst && flow >= burst ? "alarm" : high && flow >= high ? "warn" : flow > 0 ? "flow" : "none";

    return `
      <section class="block flow">
        <div class="block-head">
          <span class="flow-label">${esc(t("flow"))}${monitoringPill}</span>
          <button class="link" data-action="more-info" data-entity="${esc(map.current_flow || "")}" data-focus="flow" ${map.current_flow ? "" : "disabled"}>
            ${flow == null ? esc(t("flow_unavailable")) : `<b class="big">${esc(formatNumber(this._hass, flow, flow < 10 ? 1 : 0))}</b> ${esc(t("unit_lph"))}`}
          </button>
        </div>
        <div class="meter" role="img" aria-label="${esc(t("flow"))}">
          <div class="meter-fill level-${level}" style="width:${flow == null ? 0 : pos(flow).toFixed(2)}%"></div>
          ${high ? `<div class="tick" style="left:${pos(high).toFixed(2)}%"></div>` : ""}
          ${burst ? `<div class="tick tick-burst" style="left:${pos(burst).toFixed(2)}%"></div>` : ""}
        </div>
        <div class="legend">
          ${high ? `<span><i class="key"></i>${esc(t("high"))} ${esc(formatNumber(this._hass, high))} ${esc(t("unit_lph"))}</span>` : ""}
          ${burst ? `<span><i class="key key-burst"></i>${esc(t("burst"))} ${esc(formatNumber(this._hass, burst))} ${esc(t("unit_lph"))}</span>` : ""}
        </div>
      </section>`;
  }

  /**
   * Compact 2×2 status grid. Status only: no switches and no links – disabling
   * Slow Leak/Low Flow exists only as a confirmed action in the alarm box.
   */
  _renderDetectors(t, map, status, monitoring) {
    const a = status.attributes || {};
    const phases = a.detectors || {};
    const bypass = this._state(map, "high_flow_bypass")?.state === "on";
    const switches = { slow_leak: map.slow_leak_detection, low_flow: map.low_flow_detection };

    const tiles = HYDRAULIC_KINDS.map((kind) => {
      const switchId = switches[kind];
      const enabled = switchId ? this._hass?.states?.[switchId]?.state === "on" : true;
      let phase = phases[kind] || "idle";
      let pillClass = null;
      if (!enabled) phase = "off";
      else if (kind !== "burst_leak" && bypass && phase !== "active") phase = "bypass";
      // Without an evaluated measurement no detector is "ready"; ACTIVE alarms stay visible.
      // A damaged runtime store makes the detector state unreliable: never reassure.
      let pausedHint = "paused_hint";
      if (phase === "idle" || phase === "monitoring") {
        if (a.storage_recovery_required) {
          phase = "paused";
          pausedHint = "storage_paused_hint";
        } else if (monitoring.state === "missing") {
          if (monitoring.fallbackBlocked) phase = "paused";
          else pillClass = "unknown";
        } else if (monitoring.state !== "active" || this._impaired(status)) {
          // Not evaluating reliably (no confirmed active monitoring, or the
          // source is impaired): "Paused", the existing state for that, never green.
          phase = "paused";
        }
      }
      const tip = [t(`detector_hint.${kind}`), phase === "paused" ? t(pausedHint) : ""].filter(Boolean).join(" – ");
      return `
        <div class="tile tile-${esc(pillClass || phase)}" title="${esc(tip)}">
          <span class="tile-name">${esc(t(`detector.${kind}`))}</span>
          <span class="pill pill-${esc(pillClass || phase)}">${esc(t(`phase.${phase}`))}</span>
        </div>`;
    }).join("");

    return `<section class="block detectors"><div class="block-head"><span>${esc(t("detectors"))}</span></div>
      <div class="tiles">${tiles}</div></section>`;
  }

  _renderBypass(t, map, status) {
    const sw = this._state(map, "high_flow_bypass");
    if (!sw) return "";
    const active = sw.state === "on";
    // Starting the bypass during an ACTIVE Slow, Low or High alarm ends it: only
    // a paired device at home may do that from the card (and only after confirmation).
    const perm = this._perm;
    const startBlocked = this._bypassEndsAlarm() && !perm.canClear;
    const remaining = formatDurationState(this._state(map, "high_flow_bypass_remaining")) || formatSeconds(sw.attributes?.remaining_seconds);
    const finishes = sw.attributes?.finishes_at;
    const defaultMinutes = num(this._state(map, "high_flow_bypass_duration")?.state);
    const busy = this._busy.has("bypass");
    const presets = (this._config.bypass_presets || [])
      .map(num)
      .filter((m) => m && m >= 1 && m <= 1440);

    const statusText = active
      ? `<span class="on">${esc(t("bypass_on", { left: remaining }))}${finishes ? ` (${esc(t("bypass_until", { time: formatClock(this._hass, finishes) }))})` : ""}</span>`
      : esc(t("bypass_off"));
    const stop = active
      ? `<button class="btn btn-primary btn-small" data-action="bypass-stop" data-focus="bypass-stop" ${busy ? "disabled" : ""}>
           <ha-icon icon="mdi:stop-circle-outline"></ha-icon>${esc(t("bypass_stop"))}</button>`
      : "";
    const open = this._expanded.bypass;
    const disabled = busy || startBlocked ? "disabled" : "";
    const reason = startBlocked
      ? `<div class="note reason">${esc(perm.paired ? t("requires_home") : t("session_unpaired"))}</div>`
      : "";
    const body = open
      ? `<div class="sec-body" id="wlg-bypass">
          ${active ? "" : `<div class="actions" role="group" aria-label="${esc(t("bypass_presets"))}">
            ${presets.map((m) => `<button class="btn btn-ghost" data-action="bypass-start" data-minutes="${m}" data-focus="preset:${m}" ${disabled}>${m % 60 === 0 ? `${m / 60} h` : `${m} min`}</button>`).join("")}
            <button class="btn btn-ghost" data-action="bypass-start" data-focus="preset:default" ${disabled}>${esc(t("bypass_default"))}${defaultMinutes ? ` · ${esc(formatSeconds(defaultMinutes * 60))}` : ""}</button>
          </div>${reason}`}
          <div class="note subtle">${esc(t("bypass_note"))}</div>
        </div>`
      : `<div id="wlg-bypass" hidden></div>`;

    return `
      <section class="block coll${active ? " bypass-on" : ""}">
        ${this._summary("bypass", t("bypass"), statusText, stop)}
        ${body}
      </section>`;
  }
  _renderExternal(t, status) {
    const sources = sourceList(status.attributes).filter((s) => !s.tombstone);
    if (sources.length === 0) return "";
    const rows = sources
      .map((s) => {
        const offline = isOffline(this._hass?.states?.[s.source_entity]);
        let phaseClass = s.identity_conflict ? "warn" : s.phase === "ACTIVE" ? "active" : s.phase === "ARMED" ? "idle" : "monitoring";
        let label = s.identity_conflict ? t("external_conflict") : t(`external_phase.${s.phase}`);
        // A dry reading needs a reachable sensor; an ACTIVE leak always stays visible.
        if (offline && s.phase !== "ACTIVE" && !s.identity_conflict) {
          phaseClass = "unknown";
          label = t("sensor_unavailable");
        }
        return `
          <div class="row">
            <div class="row-text">
              <button class="row-title link-plain" data-action="more-info" data-entity="${esc(s.source_entity)}">${esc(s.source_name || s.source_entity)}</button>
              <div class="row-sub">${s.contributes_to_shutoff ? `<ha-icon class="mini" icon="mdi:valve"></ha-icon>${esc(t("contributes_shutoff"))}` : esc(s.source_entity)}</div>
            </div>
            <span class="pill pill-${phaseClass}">${esc(label)}</span>
          </div>`;
      })
      .join("");
    return `<section class="block"><div class="block-head"><span>${esc(t("external"))}</span></div>${rows}</section>`;
  }

  /** One line on the learned Burst limit; the switch is on the device page. */
  _renderLearnedBurst(t, map) {
    const limit = this._state(map, "learned_burst_limit");
    const a = limit?.attributes || {};
    if (!["learning", "trial", "active", "not_needed"].includes(a.status)) return "";
    const day = (iso) => new Date(iso).toLocaleDateString(this._hass.locale?.language || this._hass.language);
    const fmt = (v) => formatNumber(this._hass, num(v) ?? 0);
    const key = a.status === "learning" && !(new Date(a.available_from) > new Date()) ? "learning_open" : a.status;
    const text = t(`learned_burst.${key}`, {
      limit: fmt(limit.state),
      date: day(key === "learning" ? a.available_from : (a.trial_since ?? Date.now())),
      n: fmt(a.trial_alarms),
      current: fmt(this._state(map, "effective_burst_threshold")?.state),
    });
    let next = "";
    if (key === "trial") {
      const from = a.switches_on_from;
      // Until the first measurement of a trial neither moment is known.
      next = !from && a.trial_since ? "manual" : new Date(from) > new Date() ? "auto" : "auto_open";
      next = ` ${t(`learned_burst.${next}`, { date: day(from) })}`;
    }
    return `<div class="note subtle">${esc(text + next)}</div>`;
  }

  _renderLearning(t, map) {
    const conf = this._state(map, "learning_confidence");
    if (!conf) return "";
    const cov = this._state(map, "learning_coverage");
    const learned = this._state(map, "learned_maximum_flow");
    const longTerm = this._state(map, "long_term_normal_maximum");
    const days = num(cov?.state) ?? 0;
    const windowDays = num(cov?.attributes?.window_days) ?? num(conf.attributes?.window_days) ?? 30;
    const pct = Math.min(100, Math.max(0, (days / Math.max(1, windowDays)) * 100));
    const samples = num(conf.attributes?.sample_count);
    const learnedVal = num(learned?.state);
    const longVal = num(longTerm?.state);
    const isAdmin = Boolean(this._hass.user?.is_admin);
    // Only a reliable model may look reassuring (green); everything else is neutral.
    const known = ["insufficient", "learning", "reliable"].includes(conf.state);
    const tone = { reliable: "ok", learning: "monitoring", insufficient: "off" }[conf.state] || "unknown";
    const label = t(`confidence.${known ? conf.state : "unknown"}`);
    const fmt = (v) => (v == null ? "–" : esc(formatNumber(this._hass, v)));
    const stat = (entity, key, value, unit, longKey) => {
      const inner = `<span class="stat-label">${esc(t(key))}</span><b>${value}</b><small>${esc(unit)}</small>`;
      const tip = esc(t(longKey || key));
      return entity
        ? `<button class="stat" data-action="more-info" data-entity="${esc(entity)}" data-focus="stat:${esc(key)}" title="${tip}" aria-label="${tip}: ${value} ${esc(unit)}">${inner}</button>`
        : `<div class="stat" title="${tip}">${inner}</div>`;
    };

    const status = `<span class="pill pill-${tone}">${esc(label)}</span><span class="sum-cov">${esc(t("coverage_short", { n: days, w: windowDays }))}</span>`;
    const open = this._expanded.learning;
    const body = open
      ? `<div class="sec-body" id="wlg-learning">
          <div class="progress"><div style="width:${pct.toFixed(1)}%"></div></div>
          <div class="stats">
            ${stat(cov?.entity_id || conf.entity_id, "coverage", `${esc(days)}/${esc(windowDays)}`, t("days_unit"))}
            ${stat(learned?.entity_id || conf.entity_id, "learned_max", fmt(learnedVal), t("unit_lph"))}
            ${stat(longTerm?.entity_id, "long_term_max", fmt(longVal), t("unit_lph"), "long_term_max_long")}
            ${stat(undefined, "samples", samples == null ? "–" : esc(formatNumber(this._hass, samples)), "")}
          </div>
          ${this._renderLearnedBurst(t, map)}
          ${isAdmin ? `<div class="actions end">
            <button class="btn btn-quiet" data-action="reset-learning" data-focus="reset-learning" ${this._busy.has("learning") ? "disabled" : ""}>
              <ha-icon icon="mdi:restore"></ha-icon>${esc(t("reset_learning"))}
            </button></div>` : ""}
        </div>`
      : `<div id="wlg-learning" hidden></div>`;

    return `
      <section class="block coll learning">
        ${this._summary("learning", t("learning"), status)}
        ${body}
      </section>`;
  }
}

/* --------------------------------------------------------- background motif */

/**
 * Decorative shield filled with moving water, drawn behind the header.
 * Purely visual (aria-hidden, no pointer events); it takes the status tone.
 */
const BACKGROUND_MOTIF = `
  <svg class="motif" viewBox="0 0 200 240" aria-hidden="true" focusable="false">
    <defs>
      <clipPath id="wlg-shield">
        <path d="M100 6 L186 38 V110 C186 168 150 210 100 234 C50 210 14 168 14 110 V38 Z"/>
      </clipPath>
    </defs>
    <path class="shield-fill" d="M100 6 L186 38 V110 C186 168 150 210 100 234 C50 210 14 168 14 110 V38 Z"/>
    <g clip-path="url(#wlg-shield)">
      <g class="slosh">
      <path class="wave wave-back" d="M-200 96 Q-175 85 -150 96 T-100 96 T-50 96 T0 96 T50 96 T100 96 T150 96 T200 96 T250 96 T300 96 T350 96 T400 96 V260 H-200 Z"/>
      <path class="wave wave-front" d="M-200 106 Q-175 117 -150 106 T-100 106 T-50 106 T0 106 T50 106 T100 106 T150 106 T200 106 T250 106 T300 106 T350 106 T400 106 V260 H-200 Z"/>
      </g>
      <circle class="drop" cx="164" cy="62" r="4.5" style="--dx:-14px;--dy:-26px"/>
      <circle class="drop" cx="174" cy="74" r="3.5" style="--dx:-26px;--dy:-14px"/>
      <circle class="drop" cx="156" cy="52" r="3" style="--dx:-6px;--dy:-34px"/>
      <circle class="drop" cx="170" cy="90" r="2.5" style="--dx:-34px;--dy:-6px"/>
      <circle class="drop" cx="178" cy="58" r="2.5" style="--dx:-18px;--dy:-32px"/>
    </g>
    <path class="shield-line" d="M100 6 L186 38 V110 C186 168 150 210 100 234 C50 210 14 168 14 110 V38 Z"/>
    <path class="shield-line inner" d="M100 22 L172 49 V110 C172 160 142 196 100 217 C58 196 28 160 28 110 V49 Z"/>
  </svg>`;

/* ------------------------------------------------------------------- styles */

const STYLES = `
  :host {
    --wlg-alarm: var(--error-color, #db4437);
    --wlg-warn: var(--warning-color, #ffa600);
    --wlg-ok: var(--success-color, #43a047);
    --wlg-watch: var(--info-color, #039be5);
    --wlg-water: var(--state-sensor-volume_flow_rate-color, var(--info-color, #039be5));
    --wlg-muted: var(--secondary-text-color, #727272);
    --wlg-line: var(--divider-color, rgba(127,127,127,.2));
    --wlg-soft: color-mix(in srgb, var(--primary-text-color, #212121) 6%, transparent);
    display: block;
    /* container-type: inline-size makes the card's width independent of its
       content; in a container that sizes to content it would collapse to 0. */
    min-width: 280px;
  }
  /* The card measures itself: two columns once the CARD (not the viewport) is wide enough. */
  ha-card { overflow: hidden; container-type: inline-size; container-name: wlg; }
  .wlg { padding-bottom: 4px; }
  .col { min-width: 0; }
  @container wlg (min-width: 600px) {
    .wlg { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
    .col-side { border-left: 1px solid var(--wlg-line); align-self: stretch; }
    .col-side > .block:first-child { border-top: 0; }
    .col-main > .block:last-child { padding-bottom: 6px; }
  }

  /* Shield + water motif: a small badge at the right edge of the header. Text
     never runs under it (padding-right reserves its width). */
  .head { position: relative; isolation: isolate; overflow: hidden; }
  .head.has-motif { min-height: 76px; box-sizing: border-box; align-content: center; padding-right: 72px; }
  .head > :not(.motif) { position: relative; z-index: 1; }
  .motif {
    position: absolute; z-index: 0; top: 50%; right: 12px; width: 50px; height: 60px; margin-top: -30px;
    pointer-events: none; color: var(--tone);
  }
  .motif .shield-fill { fill: currentColor; opacity: .07; }
  .motif .shield-line { fill: none; stroke: currentColor; stroke-width: 4; opacity: .24; }
  .motif .shield-line.inner { stroke-width: 2; opacity: .14; }
  .motif .wave { fill: var(--wlg-water); }
  .motif .wave-back { opacity: .14; animation: wlg-drift 9s linear infinite; }
  .motif .wave-front { opacity: .24; animation: wlg-drift 6s linear infinite reverse; }
  .motif .drop { fill: var(--wlg-alarm); opacity: 0; transform-box: fill-box; transform-origin: center; }
  .tone-alarm .motif .wave { fill: var(--wlg-alarm); }
  /* No reassuring blue water while monitoring is not confirmed active. */
  .tone-neutral .motif .wave { fill: var(--wlg-muted); }
  .tone-warn .motif .wave { fill: var(--wlg-warn); }
  .tone-alarm .motif .shield-line { opacity: .38; }
  /* Alarm: the water runs to the right wall, hits it with spray, and falls back. */
  .tone-alarm .motif .slosh {
    transform-box: view-box; transform-origin: 100px 150px; animation: wlg-slosh 1.5s infinite;
  }
  .tone-alarm .motif .wave-back { animation-duration: 1.5s; }
  .tone-alarm .motif .wave-front { animation-duration: .75s; animation-direction: normal; }
  .tone-alarm .motif .drop { animation: wlg-splash 1.5s infinite; }
  @keyframes wlg-drift { to { transform: translateX(100px); } }
  @keyframes wlg-slosh {
    0% { transform: rotate(7deg); animation-timing-function: cubic-bezier(.55, 0, .9, .5); }
    42% { transform: rotate(-19deg); animation-timing-function: ease-out; }
    52% { transform: rotate(-13deg); animation-timing-function: ease-in-out; }
    60% { transform: rotate(-16deg); animation-timing-function: cubic-bezier(.3, .1, .4, 1); }
    100% { transform: rotate(7deg); }
  }
  @keyframes wlg-splash {
    0%, 38% { opacity: 0; transform: translate(0, 0) scale(.4); }
    44% { opacity: .45; transform: translate(0, 0) scale(1); }
    70% { opacity: .3; }
    80%, 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(.6); }
  }
  @media (prefers-reduced-motion: reduce) {
    .motif .wave, .tone-alarm .motif .slosh, .tone-alarm .motif .drop { animation: none; }
    .chev, .meter-fill { transition: none; }
  }

  ha-card.tone-alarm { box-shadow: inset 0 3px 0 var(--wlg-alarm), var(--ha-card-box-shadow, none); }
  ha-card.tone-warn { box-shadow: inset 0 3px 0 var(--wlg-warn), var(--ha-card-box-shadow, none); }
  ha-icon { --mdc-icon-size: 18px; display: inline-flex; }
  button { font: inherit; color: inherit; }
  .empty { padding: 16px; color: var(--wlg-muted); }
  .fallback-alarm { margin: 0 16px 16px; padding: 10px 12px; border-radius: 10px; font-weight: 600; color: var(--wlg-alarm); background: color-mix(in srgb, var(--wlg-alarm) 16%, transparent); }

  .head { display: flex; align-items: center; gap: 6px 12px; padding: 10px 16px 8px; flex-wrap: wrap; }
  .orb {
    width: 44px; height: 44px; border-radius: 50%; border: 0; cursor: pointer; flex: none;
    display: grid; place-items: center; --mdc-icon-size: 22px;
    background: color-mix(in srgb, var(--tone) 18%, transparent); color: var(--tone);
  }
  .tone-ok { --tone: var(--wlg-ok); }
  .tone-watch { --tone: var(--wlg-watch); }
  .tone-warn { --tone: var(--wlg-warn); }
  .tone-alarm { --tone: var(--wlg-alarm); }
  .tone-neutral { --tone: var(--wlg-muted); }
  .tone-alarm .orb { animation: pulse 1.6s ease-in-out infinite; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 8px color-mix(in srgb, var(--wlg-alarm) 0%, transparent), 0 0 0 4px color-mix(in srgb, var(--wlg-alarm) 25%, transparent); } }
  @media (prefers-reduced-motion: reduce) { .tone-alarm .orb { animation: none; } }
  .head-text { flex: 1; min-width: 0; }
  .eyebrow { font-size: 12px; color: var(--wlg-muted); letter-spacing: .02em; overflow-wrap: anywhere; }
  .headline { font-size: 19px; font-weight: 500; line-height: 1.2; overflow-wrap: anywhere; }
  .flags { display: flex; gap: 6px; flex-wrap: wrap; flex-basis: 100%; }
  .flags:empty { display: none; }
  .flag {
    display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px 3px 8px; border-radius: 999px;
    font-size: 12px; font-weight: 500; --mdc-icon-size: 16px;
  }
  .flag-alarm { background: var(--wlg-alarm); color: var(--text-primary-color, #fff); }
  .flag-shutoff { background: color-mix(in srgb, var(--wlg-alarm) 16%, transparent); color: var(--wlg-alarm); }

  .banner {
    display: flex; gap: 10px; align-items: flex-start; margin: 0 16px 10px; padding: 8px 12px;
    border-radius: 10px; font-size: 13px; line-height: 1.4;
  }
  .banner ha-icon { flex: none; margin-top: 1px; }
  .banner-alarm { background: color-mix(in srgb, var(--wlg-alarm) 14%, transparent); color: var(--primary-text-color); }
  .banner-alarm ha-icon { color: var(--wlg-alarm); }
  .banner-warn { background: color-mix(in srgb, var(--wlg-warn) 16%, transparent); color: var(--primary-text-color); }
  .banner-warn ha-icon { color: var(--wlg-warn); }

  .alarm {
    margin: 0 16px 10px; padding: 12px; border-radius: 12px;
    background: color-mix(in srgb, var(--wlg-alarm) 9%, transparent);
    border: 1px solid color-mix(in srgb, var(--wlg-alarm) 30%, transparent);
  }
  .event + .event { margin-top: 12px; padding-top: 12px; border-top: 1px solid color-mix(in srgb, var(--wlg-alarm) 22%, transparent); }
  .event-top { display: flex; justify-content: space-between; gap: 8px; align-items: flex-start; flex-wrap: wrap; }
  .event-kind { font-weight: 500; font-size: 15px; overflow-wrap: anywhere; }
  .event-meta { font-size: 13px; color: var(--wlg-muted); margin-top: 2px; }
  .event-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 10px; }

  .block { padding: 8px 16px 2px; border-top: 1px solid var(--wlg-line); }
  .block-head {
    display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap;
    font-size: 13px; font-weight: 500; color: var(--wlg-muted); margin-bottom: 4px;
  }
  .big { font-size: 22px; font-weight: 500; color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
  .muted { color: var(--wlg-muted); font-weight: 400; }

  .flow .block-head { margin-bottom: 0; align-items: center; }
  .flow-label { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .mon-ok { padding: 1px 8px; font-size: 11px; }
  .flags .mon-ok { font-size: 12px; }
  .big { line-height: 1.15; }
  .meter { position: relative; height: 8px; border-radius: 999px; background: var(--wlg-soft); margin: 4px 0 4px; }
  .meter-fill { height: 100%; border-radius: inherit; transition: width .6s ease; background: var(--wlg-water); }
  .meter-fill.level-warn { background: var(--wlg-warn); }
  .meter-fill.level-alarm { background: var(--wlg-alarm); }
  .tick { position: absolute; top: -3px; bottom: -3px; width: 2px; background: var(--wlg-warn); transform: translateX(-1px); }
  .tick-burst { background: var(--wlg-alarm); }
  .legend { display: flex; gap: 4px 14px; flex-wrap: wrap; font-size: 11px; color: var(--wlg-muted); margin-bottom: 4px; font-variant-numeric: tabular-nums; }
  .legend span { display: inline-flex; align-items: center; gap: 5px; }
  .key { width: 2px; height: 10px; background: var(--wlg-warn); display: inline-block; }
  .key-burst { background: var(--wlg-alarm); }

  .row { display: flex; align-items: center; gap: 10px; padding: 6px 0; }
  .row + .row { border-top: 1px dashed var(--wlg-line); }
  .row-text { flex: 1; min-width: 0; }
  .row-title { font-size: 14px; overflow-wrap: anywhere; }
  .row-sub { font-size: 12px; color: var(--wlg-muted); display: flex; align-items: center; gap: 4px; overflow-wrap: anywhere; }
  .mini { --mdc-icon-size: 14px; }

  /* Detectors: compact 2×2 status grid, status only (no switches, no links). */
  .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 6px; margin-bottom: 6px; }
  .tile {
    display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0;
    padding: 4px 6px 4px 10px; border-radius: 10px; background: var(--wlg-soft);
  }
  .tile-active { background: color-mix(in srgb, var(--wlg-alarm) 12%, transparent); }
  .tile-name { font-size: 13px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tile .pill { padding: 2px 8px; font-size: 11px; flex: none; }

  .pill {
    display: inline-flex; align-items: center; padding: 3px 10px; border-radius: 999px; font-size: 12px;
    font-weight: 500; white-space: nowrap; background: var(--wlg-soft); color: var(--wlg-muted);
  }
  .pill-ok, .pill-idle { background: color-mix(in srgb, var(--wlg-ok) 14%, transparent); color: var(--wlg-ok); }
  .pill-monitoring { background: color-mix(in srgb, var(--wlg-watch) 16%, transparent); color: var(--wlg-watch); }
  .pill-active, .pill-alarm { background: var(--wlg-alarm); color: var(--text-primary-color, #fff); }
  .pill-bypass, .pill-warn { background: color-mix(in srgb, var(--wlg-warn) 18%, transparent); color: var(--wlg-warn); }
  .pill-off, .pill-paused, .pill-unknown { background: var(--wlg-soft); color: var(--wlg-muted); }
  .pill-unknown { border: 1px dashed var(--wlg-line); }

  .monitor { margin: 0 16px 10px; padding: 0 12px; border-radius: 12px; background: var(--wlg-soft); }
  .monitor .row { padding: 6px 0; }
  .monitor-warn { background: color-mix(in srgb, var(--wlg-warn) 14%, transparent); }
  .monitor-monitoring { background: color-mix(in srgb, var(--wlg-watch) 10%, transparent); }
  .monitor .row-title { font-weight: 500; }
  .details { padding: 0 0 10px; font-size: 13px; }
  .details summary { cursor: pointer; color: var(--wlg-muted); font-size: 12px; line-height: 20px; padding: 12px 0; }
  .details dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 12px; margin: 0; }
  .details dt { color: var(--wlg-muted); }
  .details dd { margin: 0; overflow-wrap: anywhere; }
  .details code { font-size: 11px; color: var(--wlg-muted); background: none; }
  .linkish { color: var(--primary-color, #03a9f4); font-size: inherit; overflow-wrap: anywhere; text-align: left; }
  .how { margin: 8px 0 0; padding-left: 18px; font-size: 12px; color: var(--wlg-muted); line-height: 1.45; }
  .how li + li { margin-top: 2px; }

  /* Collapsible sections: summary row = real button (aria-expanded) + chevron. */
  .coll { padding-top: 0; padding-bottom: 0; }
  .sum { display: flex; align-items: center; gap: 8px; }
  .sum-btn {
    flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 2px 0;
    background: none; border: 0; cursor: pointer; text-align: left; border-radius: 8px;
  }
  .sum-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0; }
  .sum-title { font-size: 12px; font-weight: 500; color: var(--wlg-muted); line-height: 1.3; }
  .sum-status { font-size: 14px; line-height: 1.3; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; overflow-wrap: anywhere; }
  .sum-status .pill { padding: 1px 8px; font-size: 12px; }
  .sum-cov { color: var(--wlg-muted); font-variant-numeric: tabular-nums; }
  .bypass-on .sum-status .on { color: var(--wlg-warn); font-weight: 500; }
  .chev { color: var(--wlg-muted); flex: none; transition: transform .2s; }
  .sum-btn[aria-expanded="true"] .chev { transform: rotate(180deg); }
  .sec-body { padding: 2px 0 6px; }

  /* In-card confirmation: stays in view while the card scrolls underneath. */
  .confirm {
    position: sticky; top: 8px; z-index: 3; margin: 12px 16px 0; padding: 12px 14px;
    border-radius: 12px; border: 1px solid color-mix(in srgb, var(--wlg-alarm) 45%, transparent);
    background: var(--ha-card-background, var(--card-background-color, #fff));
    box-shadow: 0 4px 16px rgba(0, 0, 0, .18);
  }
  .confirm-text { white-space: pre-line; line-height: 1.45; margin-bottom: 8px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 6px; }
  .actions.end { justify-content: flex-end; }
  .btn {
    display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px; border-radius: 999px;
    border: 1px solid transparent; cursor: pointer; font-size: 14px; font-weight: 500; --mdc-icon-size: 18px;
    max-width: 100%; text-align: left;
  }
  .btn-small { min-height: 44px; padding: 0 12px; font-size: 13px; flex: none; }
  .btn[disabled] { opacity: .5; cursor: not-allowed; }
  .btn-primary { background: var(--primary-color, #03a9f4); color: var(--text-primary-color, #fff); }
  .btn-danger { background: var(--wlg-alarm); color: var(--text-primary-color, #fff); }
  .btn-danger-ghost { background: transparent; border-color: color-mix(in srgb, var(--wlg-alarm) 45%, transparent); color: var(--wlg-alarm); }
  .btn-danger-ghost:hover:not([disabled]) { background: color-mix(in srgb, var(--wlg-alarm) 10%, transparent); }
  .btn-ghost { background: transparent; border-color: var(--wlg-line); }
  .btn-ghost:hover:not([disabled]) { background: var(--wlg-soft); }
  .btn-quiet { background: transparent; color: var(--wlg-muted); padding: 0 8px; }
  .btn-quiet:hover:not([disabled]) { color: var(--wlg-alarm); }
  .btn:focus-visible, .link:focus-visible, .link-plain:focus-visible, .stat:focus-visible, .orb:focus-visible, .sum-btn:focus-visible {
    outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px;
  }

  .link, .link-plain, .stat { background: none; border: 0; padding: 0; cursor: pointer; text-align: left; }
  .link { color: var(--primary-text-color); font-size: 14px; }
  /* Small text links get a 44 px tall hit area without taking layout space. */
  .link, .link-plain { position: relative; }
  .link:not([disabled])::after, .link-plain::after { content: ""; position: absolute; inset: -12px -6px; min-height: 44px; }
  span.link { cursor: default; }
  .link[disabled] { cursor: default; }
  .note { font-size: 12px; color: var(--wlg-muted); line-height: 1.4; }
  .note.subtle { margin: 4px 0 2px; }
  .alarm .note.subtle { margin-top: 10px; }

  .progress { height: 4px; border-radius: 999px; background: var(--wlg-soft); overflow: hidden; margin: 2px 0 8px; }
  .progress div { height: 100%; background: var(--primary-color, #03a9f4); border-radius: inherit; }
  /* Four equal columns that never wrap, down to a 320 px card. */
  .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin: 0 0 4px; }
  .stat {
    display: flex; flex-direction: column; gap: 1px; min-width: 0; padding: 6px 6px; border-radius: 10px;
    background: var(--wlg-soft); text-align: left;
  }
  .stat { justify-content: space-between; }
  .stat-label { font-size: 10.5px; line-height: 1.2; color: var(--wlg-muted); overflow-wrap: anywhere; hyphens: auto; }
  .stat b { font-size: 14px; font-weight: 500; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .stat small { font-size: 10.5px; color: var(--wlg-muted); min-height: 1.2em; }
`;

/* ------------------------------------------------------------------- editor */

class WaterLeakGuardCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._form) {
      this._render();
      return;
    }
    this._form.hass = hass;
    const key = statusEntityIds(hass).join(",");
    if (key !== this._statusKey) {
      this._statusKey = key;
      this._form.schema = this._schema();
    }
  }

  _schema() {
    // HA's entity selector cannot filter by translation_key (filter keys: integration,
    // domain, device_class, supported_features, unit_of_measurement). include_entities
    // is supported, so offer exactly the status sensors when the registry is loaded.
    const ids = statusEntityIds(this._hass);
    const entity = { filter: { integration: DOMAIN, domain: "sensor" } };
    if (ids.length) entity.include_entities = ids;
    return [
      { name: "entity", selector: { entity } },
      { name: "title", selector: { text: {} } },
      {
        type: "grid",
        name: "",
        schema: ["show_flow", "show_detectors", "show_bypass", "show_external", "show_learning", "show_background", "collapsed"].map(
          (name) => ({ name, selector: { boolean: {} } })
        ),
      },
    ];
  }

  _render() {
    if (!this._hass || !this._config) return;
    const t = translator(this._hass);
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => t(`editor.${s.name}`);
      this._form.computeHelper = (s) => (s.name === "title" ? t("editor.title_hint") : undefined);
      this._form.addEventListener("value-changed", (ev) => {
        this._config = { ...this._config, ...ev.detail.value };
        fire(this, "config-changed", { config: this._config });
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._statusKey = statusEntityIds(this._hass).join(",");
    this._form.schema = this._schema();
    this._form.data = { ...DEFAULT_CONFIG, ...this._config };
  }
}

/* ------------------------------------------------------------- registration */

const loadedCard = customElements.get(CARD_TAG);
if (loadedCard && loadedCard.cardVersion !== CARD_VERSION) {
  // Custom elements cannot be redefined: the first loaded copy wins. The
  // integration loads its own copy; a manual dashboard resource is obsolete.
  console.warn(
    `water-leak-guard-card: version ${loadedCard.cardVersion || "≤ 0.2.0"} is already loaded, ` +
      `${CARD_VERSION} is ignored. Remove a manually added dashboard resource ` +
      `(/local/water-leak-guard-card.js) and reload the browser.`
  );
}

// Keep the elements registered in whichever registry is current. If another card or add-on
// loads the polyfill @webcomponents/scoped-custom-element-registry, it replaces
// window.customElements with a new, empty registry, and Home Assistant then reports
// "Custom element doesn't exist". That can happen long after this file ran, and the Lovelace
// loader cannot help: re-importing a module that is already loaded does not run it again.
// So the registration is idempotent and repeated: at once, every 500 ms during startup, then
// every 10 s, and on load, location-changed and visibility changes. One round looks up two
// names. The class that is already registered (first loaded copy) is the one carried over.
(function keepRegistered(definitions) {
  const ensure = () => {
    for (const [name, component] of definitions) {
      try {
        if (!customElements.get(name)) customElements.define(name, component);
      } catch (error) {
        // Name already taken or class rejected: another loader was faster.
      }
    }
  };
  ensure();
  let rounds = 0;
  const later = (delay) => {
    const timer = setTimeout(() => {
      ensure();
      later(rounds++ < 40 ? 500 : 10000);
    }, delay);
    if (timer && timer.unref) timer.unref(); // keeps Node-based tests from hanging
  };
  later(500);
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("load", ensure, { once: true });
    window.addEventListener("location-changed", ensure);
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", ensure);
  }
})([
  [CARD_TAG, loadedCard || WaterLeakGuardCard],
  [EDITOR_TAG, customElements.get(EDITOR_TAG) || WaterLeakGuardCardEditor],
]);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === CARD_TAG)) {
  window.customCards.push({
    type: CARD_TAG,
    name: "Water Leak Guard",
    description: "Status, flow, bypass, learning and external sensors of Water Leak Guard (Wasserwächter).",
    preview: true,
    documentationURL: "https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/docs/CARD.md",
  });
}

console.info(`%c WATER-LEAK-GUARD-CARD %c ${CARD_VERSION} `, "color:#fff;background:#039be5;font-weight:600", "color:#039be5");
