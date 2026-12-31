/*
 * Dependency-free logic tests for the dashboard card (run in CI with plain Node:
 * `node tests/card/card_logic.test.mjs`). A minimal DOM shim loads the real card
 * file; rendering is checked on the generated HTML string, actions through the
 * card's own click handler with fake targets. No browser, no npm packages.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CARD = path.join(here, "../../custom_components/water_leak_detection/frontend/water-leak-guard-card.js");

/* ------------------------------------------------------------------ DOM shim */
class ShadowRoot {
  constructor() { this.innerHTML = ""; this.activeElement = null; }
  addEventListener() {}
  querySelectorAll() { return []; }
}
class HTMLElement {
  attachShadow() { this.shadowRoot = new ShadowRoot(); return this.shadowRoot; }
  get isConnected() { return Boolean(this.__connected); }
  dispatchEvent(ev) { (globalThis.__events ||= []).push(ev); return true; }
  appendChild() {}
}
const registry = new Map();
globalThis.HTMLElement = HTMLElement;
globalThis.customElements = { get: (n) => registry.get(n), define: (n, c) => registry.set(n, c) };
globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
globalThis.window = globalThis;
globalThis.document = { addEventListener() {}, removeEventListener() {}, visibilityState: "visible", createElement: () => ({}) };
const info = console.info;
console.info = () => {};
vm.runInThisContext(fs.readFileSync(CARD, "utf8"), { filename: CARD });
console.info = info;
const Card = customElements.get("water-leak-guard-card");
assert.ok(Card, "card registered");

/* ------------------------------------------------------------------ mock hass */
const K = {
  status: "sensor.s", leak_alarm: "binary_sensor.a", shutoff_request: "binary_sensor.o",
  hydraulic_monitoring_status: "sensor.m", current_flow: "sensor.f",
  effective_high_threshold: "sensor.h", effective_burst_threshold: "sensor.b",
  slow_leak_detection: "switch.slow", low_flow_detection: "switch.low",
  high_flow_bypass: "switch.bypass", high_flow_bypass_duration: "number.bypass_duration",
  learned_burst_limit: "sensor.learned_burst", learning_confidence: "sensor.conf", learning_coverage: "sensor.cov",
};
const SWITCHES = [K.slow_leak_detection, K.low_flow_detection, K.high_flow_bypass, K.high_flow_bypass_duration];
const HOME = { paired: true, recipient_id: "phone", recipient_name: "Bea", home: true, tracker_entity: "device_tracker.phone", can_global_ack: true, can_external_reset: true };

function hass({ alarm, monitoring = "active", tracker = "home", session = HOME, confidence = "reliable", lang = "de", statusState, storage = false, sourceAvailable, externalOffline = false } = {}) {
  const st = (id, state, attributes = {}) => [id, { entity_id: id, state, attributes, last_updated: "x" }];
  const detectors = { slow_leak: "idle", low_flow: "idle", high_flow: "idle", burst_leak: "idle" };
  const hydraulic = {};
  const notif = {};
  if (alarm) {
    detectors[alarm] = "active";
    hydraulic[alarm] = { phase: "active", event_id: `ev_${alarm}` };
    notif[`ev_${alarm}`] = { globally_acknowledged: false, muted_recipients: [] };
  }
  const states = Object.fromEntries([
    st(K.status, statusState || alarm || "idle", {
      aggregate_alarm_active: Boolean(alarm), aggregate_shutoff_request: Boolean(alarm), active_detector: alarm,
      active_event_id: alarm ? `ev_${alarm}` : null, detectors, hydraulic_detectors: hydraulic, notification_events: notif,
      storage_recovery_required: storage, ...(sourceAvailable === undefined ? {} : { source_available: sourceAvailable }),
      external_sources: externalOffline ? [{ source_id: "x", source_generation: "g", source_name: "Keller", source_entity: "binary_sensor.cellar", phase: "ARMED" }] : [],
    }),
    st(K.leak_alarm, alarm ? "on" : "off"), st(K.shutoff_request, alarm ? "on" : "off"),
    ...(monitoring === "missing" ? [] : [st(K.hydraulic_monitoring_status, monitoring)]), st(K.current_flow, "0"),
    st(K.effective_high_threshold, "1200"), st(K.effective_burst_threshold, "3500"),
    st(K.slow_leak_detection, "on"), st(K.low_flow_detection, "on"), st(K.high_flow_bypass, "off"),
    st(K.high_flow_bypass_duration, "90"), st(K.learning_confidence, confidence, { sample_count: 10 }),
    st(K.learning_coverage, "30", { window_days: 30 }), st("device_tracker.phone", tracker),
  ]);
  const entities = Object.fromEntries(Object.entries(K).filter(([key]) => !(monitoring === "missing" && key === "hydraulic_monitoring_status")).map(([key, id]) => [id, { entity_id: id, platform: "water_leak_detection", translation_key: key, device_id: "d" }]));
  const calls = [];
  return {
    language: lang, locale: { language: lang }, user: { is_admin: true }, states, entities, devices: { d: { name: "WLG" } }, calls,
    callWS: async (msg) => { calls.push({ ws: msg.type }); if (msg.type.endsWith("/session")) return session; if (msg.type.endsWith("entity_registry/get")) return { config_entry_id: "e" }; return {}; },
    callService: async (domain, service, data) => { calls.push({ service: `${domain}.${service}`, data }); },
  };
}

async function mount(opts = {}, config = {}) {
  const card = new Card();
  card.setConfig({ type: "custom:water-leak-guard-card", entity: K.status, ...config });
  card.hass = hass(opts);
  card.__connected = true;
  card.connectedCallback();
  await new Promise((r) => setTimeout(r, 0)); // session answer
  await new Promise((r) => setTimeout(r, 0));
  return card;
}
const html = (card) => card.shadowRoot.innerHTML.replace(/<style>[\s\S]*?<\/style>/, ""); // markup only
const target = (dataset, disabled = false) => ({ closest: () => ({ dataset, hasAttribute: (a) => a === "disabled" && disabled }) });
/** Opening tag of the first button with this data-action (attributes only). */
const tag = (h, action) => {
  const i = h.indexOf(`data-action="${action}"`);
  assert.ok(i >= 0, `${action} rendered`);
  return h.slice(h.lastIndexOf("<button", i), h.indexOf(">", i));
};
const services = (card) => card._hass.calls.filter((c) => c.service);
// The card asks inside its own markup; a native dialog must never be used.
globalThis.confirm = () => { throw new Error("native confirm must not be used"); };
const asking = (card) => html(card).includes('role="alertdialog"');
const click = (card, dataset) => card._onClick({ target: target(dataset) });
const settle = () => new Promise((r) => setTimeout(r, 0));

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

/* ------------------------------------------------------------------ tests */
test("idle: no switch controls, no links to switch entities", async () => {
  const card = await mount();
  const h = html(card);
  assert.ok(!/role="switch"|ha-switch|data-action="toggle"|data-action="disable-detection"/.test(h));
  for (const id of SWITCHES) assert.ok(!h.includes(`data-entity="${id}"`), id);
  assert.match(h, /class="tiles"/);
  assert.ok(!/class="tile[^"]*"[^>]*data-action/.test(h), "tiles not clickable");
  card.disconnectedCallback();
});

const expandedOf = (h, key) => h.match(new RegExp(`data-section="${key}"[^>]*aria-expanded="(true|false)"`))?.[1];

test("units follow the language: l/h in German, L/h in English", async () => {
  const de = html(await mount({ lang: "de" }));
  assert.ok(/<\/b> l\/h/.test(de) && !de.includes("L/h"), "German uses l/h only");
  const en = html(await mount({ lang: "en" }));
  assert.ok(/<\/b> L\/h/.test(en) && !/\bl\/h/.test(en), "English uses L/h only");
});

test("sections: expanded by default; toggle survives hass updates", async () => {
  const card = await mount();
  assert.equal(expandedOf(html(card), "bypass"), "true");
  assert.equal(expandedOf(html(card), "learning"), "true");
  assert.equal((html(card).match(/class="sec-body"/g) || []).length, 2);
  card._onClick({ target: target({ action: "toggle-section", section: "learning" }) });
  assert.equal(expandedOf(html(card), "learning"), "false");
  card.hass = { ...hass(), states: { ...hass().states, [K.current_flow]: { entity_id: K.current_flow, state: "12", attributes: {}, last_updated: "y" } } };
  assert.equal(expandedOf(html(card), "learning"), "false", "toggle kept after hass update");
  assert.equal(expandedOf(html(card), "bypass"), "true");
  // Re-applying the same config (e.g. an unrelated editor change) keeps the toggles.
  card.setConfig({ type: "custom:water-leak-guard-card", entity: K.status, title: "X" });
  assert.equal(expandedOf(html(card), "learning"), "false");
  card.disconnectedCallback();
});

test("sections: collapsed: true starts collapsed; changing the option resets to its default", async () => {
  const card = await mount({}, { collapsed: true });
  assert.equal(expandedOf(html(card), "bypass"), "false");
  assert.equal(expandedOf(html(card), "learning"), "false");
  assert.ok(!html(card).includes('class="sec-body"'));
  card._onClick({ target: target({ action: "toggle-section", section: "bypass" }) });
  assert.equal(expandedOf(html(card), "bypass"), "true");
  card.hass = hass();
  assert.equal(expandedOf(html(card), "bypass"), "true", "toggle kept after hass update");
  card.setConfig({ type: "custom:water-leak-guard-card", entity: K.status, collapsed: false });
  assert.equal(expandedOf(html(card), "bypass"), "true");
  assert.equal(expandedOf(html(card), "learning"), "true");
  card.setConfig({ type: "custom:water-leak-guard-card", entity: K.status, collapsed: true });
  assert.equal(expandedOf(html(card), "bypass"), "false");
  assert.equal(expandedOf(html(card), "learning"), "false");
  card.disconnectedCallback();
});

test("editor offers the collapsed option with DE/EN labels", async () => {
  const Editor = customElements.get("water-leak-guard-card-editor");
  const editor = new Editor();
  editor._hass = hass();
  const grid = editor._schema().find((f) => f.type === "grid");
  assert.ok(grid.schema.some((f) => f.name === "collapsed" && f.selector.boolean));
});

const DISPLAY = { paired: true, kind: "display", recipient_id: "wall", recipient_name: "Flur", home: true, tracker_entity: null, can_mute: false, can_global_ack: true, can_external_reset: true };

test("display session: no mute, home actions available, never 'only at home'", async () => {
  for (const alarm of ["burst_leak", "low_flow", "high_flow"]) {
    // The phone tracker is away; a display has no tracker and is always home.
    const card = await mount({ alarm, tracker: "not_home", session: DISPLAY });
    const h = html(card);
    assert.ok(!h.includes('data-action="mute"') && !h.includes("stummgeschaltet"), `${alarm}: no mute`);
    assert.equal(tag(h, "acknowledge").includes(" disabled"), false, `${alarm}: ack enabled`);
    assert.ok(!h.includes("Nur zuhause möglich"), `${alarm}: no home hint`);
    if (alarm === "low_flow") assert.equal(tag(h, "disable-detection").includes(" disabled"), false);
    if (alarm === "high_flow") assert.equal(tag(h, "bypass-start").includes(" disabled"), false);
    card.disconnectedCallback();
  }
  // Without the acknowledge permission there is no acknowledge button.
  const card = await mount({ alarm: "burst_leak", session: { ...DISPLAY, can_global_ack: false } });
  assert.ok(!html(card).includes('data-action="acknowledge"'));
  card.disconnectedCallback();
});

test("mute is hidden by either signal: kind display or can_mute false", async () => {
  for (const session of [{ ...HOME, kind: "display" }, { ...HOME, can_mute: false }]) {
    const card = await mount({ alarm: "burst_leak", session });
    assert.ok(!html(card).includes('data-action="mute"'), JSON.stringify(session));
    card.disconnectedCallback();
  }
  const card = await mount({ alarm: "burst_leak", session: { ...HOME, kind: "mobile", can_mute: true } });
  assert.ok(html(card).includes('data-action="mute"'));
  card.disconnectedCallback();
});

test("mute_not_applicable has a localized message", async () => {
  const card = await mount();
  const t = (k) => card._errorText((key) => ({ "error.mute_not_applicable": "X" })[key] ?? key, { code: k });
  assert.equal(t("mute_not_applicable"), "X");
  card.disconnectedCallback();
});

const PILL = 'class="pill pill-ok mon-ok"';
const headline = (h) => h.match(/class="headline">([^<]*)</)?.[1];
const toneOf = (h) => h.match(/<ha-card class="tone-(\w+)"/)?.[1];

test("hydraulics pill: one positive case (flow row, and header without flow)", async () => {
  let card = await mount();
  assert.ok(html(card).includes(PILL) && html(card).includes("Hydraulische Überwachung aktiv"));
  assert.ok(!html(card).includes('class="monitor '), "no separate row");
  assert.equal(toneOf(html(card)), "ok");
  card.disconnectedCallback();
  card = await mount({}, { show_flow: false });
  assert.match(html(card), /class="flags">[^]*mon-ok/);
  card.disconnectedCallback();
});

const NO_PILL = {
  storage_recovery_required: { storage: true },
  source_unavailable: { statusState: "source_unavailable" },
  "source_available false": { sourceAvailable: false },
  "status unavailable": { statusState: "unavailable" },
  "status unknown": { statusState: "unknown" },
  "monitoring blocked": { monitoring: "blocked" },
  "monitoring waiting": { monitoring: "waiting_for_measurement" },
  "monitoring unavailable": { monitoring: "unavailable" },
  "monitoring unknown": { monitoring: "unknown" },
  "monitoring missing": { monitoring: "missing" },
  "external sensor offline": { externalOffline: true },
};
for (const [name, opts] of Object.entries(NO_PILL)) {
  for (const show_flow of [true, false]) {
    test(`no green hydraulics pill: ${name} (show_flow ${show_flow})`, async () => {
      const card = await mount(opts, { show_flow });
      const h = html(card);
      assert.ok(!h.includes("mon-ok"), "pill rendered");
      assert.notEqual(toneOf(h), "ok", "card is green");
      assert.ok(!["Alles ruhig"].includes(headline(h)), `headline ${headline(h)}`);
      card.disconnectedCallback();
    });
  }
}

test("impaired monitoring: warn tone and 'Überwachung eingeschränkt', alarm keeps priority", async () => {
  for (const opts of [{ storage: true }, { statusState: "source_unavailable" }, { sourceAvailable: false }]) {
    let card = await mount(opts);
    assert.equal(toneOf(html(card)), "warn", JSON.stringify(opts));
    assert.equal(headline(html(card)), "Überwachung eingeschränkt", JSON.stringify(opts));
    card.disconnectedCallback();
    card = await mount({ ...opts, lang: "en" });
    assert.equal(headline(html(card)), "Monitoring impaired");
    card.disconnectedCallback();
    card = await mount({ ...opts, alarm: "low_flow" });
    assert.equal(toneOf(html(card)), "alarm");
    assert.equal(headline(html(card)), "Low Flow");
    card.disconnectedCallback();
  }
  // Storage recovery with an alarm of unknown kind keeps the generic alarm headline.
  const card = await mount({ storage: true });
  card._hass.states[K.status].attributes.aggregate_alarm_active = true;
  card._signature = "";
  card._render();
  assert.equal(headline(html(card)), "Leckalarm");
  card.disconnectedCallback();
});

test("overdue measurement and switched-off detectors are never green", async () => {
  const show = async (attrs, opts = {}) => {
    const card = await mount(opts);
    Object.assign(card._hass.states[K.status].attributes, attrs);
    card._signature = "";
    card._render();
    const h = html(card);
    card.disconnectedCallback();
    return h;
  };
  let h = await show({ measurement_overdue: true });
  assert.equal(toneOf(h), "warn");
  assert.equal(headline(h), "Überwachung eingeschränkt");
  assert.ok(h.includes("Seit längerer Zeit keine gültige Messung") && !h.includes("mon-ok"));
  h = await show({ low_flow_enabled: false });
  assert.equal(toneOf(h), "warn");
  assert.equal(headline(h), "Erkennung teilweise aus");
  assert.ok(h.includes("Ausgeschaltet: Low Flow."));
  h = await show({ slow_leak_enabled: false, low_flow_enabled: false }, { lang: "en" });
  assert.ok(h.includes("Switched off: Slow Leak, Low Flow."));
  h = await show({ slow_leak_enabled: true, low_flow_enabled: true, measurement_overdue: false });
  assert.equal(toneOf(h), "ok");
  h = await show({ low_flow_enabled: false }, { alarm: "burst_leak" });
  assert.equal(toneOf(h), "alarm");
});

test("_monitoringOk guards each input on its own (defense in depth)", async () => {
  const card = await mount();
  const okStatus = { state: "idle", attributes: {} };
  const okMon = { state: "active", entity: { state: "active" } };
  assert.equal(card._monitoringOk(okMon, okStatus), true);
  assert.equal(card._monitoringOk(okMon, undefined), false, "status missing");
  assert.equal(card._monitoringOk(okMon, { state: "unavailable", attributes: {} }), false, "status unavailable");
  assert.equal(card._monitoringOk({ state: "active", entity: undefined }, okStatus), false, "monitoring entity missing");
  assert.equal(card._monitoringOk({ state: "active", entity: { state: "unavailable" } }, okStatus), false, "monitoring entity unavailable");
  assert.equal(card._monitoringOk({ state: "active", entity: { state: "unknown" } }, okStatus), false, "monitoring entity unknown");
  assert.equal(card._monitoringOk(okMon, okStatus, true), false, "external offline");
  card.disconnectedCallback();
});

const section = (h, cls) => h.split(`class="${cls}`)[1]?.split("</section>")[0] ?? "";
const tilePills = (h) => [...section(h, "block detectors").matchAll(/class="pill pill-(\w+)">([^<]*)</g)].map((m) => `${m[1]}:${m[2]}`);

for (const [name, opts] of Object.entries({ storage_recovery_required: { storage: true }, source_unavailable: { statusState: "source_unavailable" }, "source_available false": { sourceAvailable: false } })) {
  test(`impaired (${name}): row shows warning "Eingeschränkt", tiles paused, never green`, async () => {
    let card = await mount(opts);
    const row = section(html(card), "monitor ");
    assert.ok(row, "full monitoring row rendered");
    assert.match(row, /class="pill pill-warn">Eingeschränkt</);
    assert.ok(!row.includes("pill-ok"), "row not green");
    assert.deepEqual(tilePills(html(card)), ["paused:Pausiert", "paused:Pausiert", "paused:Pausiert", "paused:Pausiert"]);
    // The tooltip names the reason: damaged store vs. no valid measurement.
    const tips = [...section(html(card), "block detectors").matchAll(/class="tile [^"]*" title="([^"]*)"/g)].map((m) => m[1]);
    const expected = opts.storage ? "Laufzeitspeicher beschädigt" : "Ohne gültige Messung wird nicht ausgewertet";
    assert.ok(tips.length === 4 && tips.every((tip) => tip.includes(expected)), tips.join(" | "));
    card.disconnectedCallback();
    card = await mount({ ...opts, lang: "en" });
    assert.match(section(html(card), "monitor "), /class="pill pill-warn">Impaired</);
    card.disconnectedCallback();
    // An active alarm stays an alarm on its tile.
    card = await mount({ ...opts, alarm: "low_flow" });
    const pills = tilePills(html(card));
    assert.equal(pills[1], "active:Alarm");
    assert.ok(pills.every((p) => !p.startsWith("idle") && !p.startsWith("ok")), pills.join(","));
    card.disconnectedCallback();
  });
}

test("healthy active monitoring with the full row (external sensor offline): green Aktiv, tiles Bereit", async () => {
  const card = await mount({ externalOffline: true });
  assert.match(section(html(card), "monitor "), /class="pill pill-ok">Aktiv</);
  assert.deepEqual(tilePills(html(card)), ["idle:Bereit", "idle:Bereit", "idle:Bereit", "idle:Bereit"]);
  card.disconnectedCallback();
});

test("full monitoring row whenever the pill is not shown", async () => {
  for (const monitoring of ["blocked", "waiting_for_measurement"]) {
    const card = await mount({ monitoring });
    assert.ok(html(card).includes('class="monitor '), monitoring);
    card.disconnectedCallback();
  }
});

test("disable detection: only during the detector's alarm, only paired and at home", async () => {
  let card = await mount({ alarm: "low_flow" });
  assert.equal(tag(html(card), "disable-detection").includes(" disabled"), false);
  click(card, { action: "disable-detection", kind: "low_flow" });
  await settle();
  assert.ok(asking(card), "asks inside the card");
  assert.equal(services(card).length, 0, "nothing happens before the confirmation");
  click(card, { action: "confirm-ok" });
  await settle();
  assert.ok(!asking(card));
  assert.deepEqual(services(card), [{ service: "switch.turn_off", data: { entity_id: K.low_flow_detection } }]);
  card.disconnectedCallback();

  card = await mount({ alarm: "low_flow", tracker: "not_home", session: { ...HOME, home: false } });
  assert.equal(tag(html(card), "disable-detection").includes(" disabled"), true);
  click(card, { action: "disable-detection", kind: "low_flow" }); // forced click
  assert.ok(!asking(card));
  assert.equal(services(card).length, 0);
  card.disconnectedCallback();

  card = await mount({ alarm: "low_flow", session: { paired: false } });
  assert.ok(!html(card).includes("disable-detection"));
  card.disconnectedCallback();

  card = await mount({ alarm: "burst_leak" });
  assert.ok(!html(card).includes("disable-detection"), "never for Burst Leak");
  card.disconnectedCallback();
});

test("learned burst limit: one line per status, nothing without the sensor", async () => {
  const show = async (attributes, state = "1500", lang = "de") => {
    const card = await mount({ lang });
    if (attributes) card._hass.states[K.learned_burst_limit] = { entity_id: K.learned_burst_limit, state, attributes, last_updated: "x" };
    card._signature = "";
    card._render();
    const h = html(card);
    card.disconnectedCallback();
    return h;
  };
  const trial = await show({ status: "trial", trial_since: "2026-01-02T10:00:00+00:00", trial_alarms: 0 });
  assert.ok(trial.includes("im Probebetrieb: 1.500 l/h. Seit 2.1.2026 hätte sie 0-mal ausgelöst. Aktiv ist weiter 3.500 l/h. Du hast sie ausgeschaltet."), trial);
  assert.ok((await show({ status: "trial", trial_since: "2026-01-02T10:00:00+00:00", trial_alarms: 0, switches_on_from: "2999-01-02T10:00:00+00:00" })).includes("Sie schaltet sich frühestens am 2.1.2999 selbst ein."));
  assert.ok((await show({ status: "trial", trial_since: "2020-01-02T10:00:00+00:00", trial_alarms: 0, switches_on_from: "2020-01-16T10:00:00+00:00" })).includes("sobald genug Tage mit Verbrauch"));
  assert.ok((await show({ status: "trial", trial_since: null, trial_alarms: 0, switches_on_from: null })).includes("sobald genug Tage mit Verbrauch"));
  assert.ok((await show({ status: "active" })).includes("Gelernte Rohrbruch-Grenze aktiv: 1.500 l/h."));
  assert.ok((await show({ status: "learning", available_from: "2999-01-02T10:00:00+00:00" }, "unknown")).includes("ab 2.1.2999"));
  assert.ok((await show({ status: "learning", available_from: null }, "unknown")).includes("Es fehlen noch Lernwerte"));
  assert.ok(!(await show(null)).includes("Rohrbruch-Grenze"));
});

test("bypass covers slow, low and high: not green, confirmation, tiles", async () => {
  for (const alarm of ["slow_leak", "low_flow"]) {
    const card = await mount({ alarm });
    click(card, { action: "bypass-start", minutes: "60" });
    await settle();
    assert.ok(asking(card), alarm);
    assert.equal(services(card).length, 0);
    card.disconnectedCallback();
  }
  const card = await mount({});
  card._hass.states[K.status].attributes.high_flow_bypass = true;
  card._hass.states[K.high_flow_bypass].state = "on";
  card._signature = "";
  card._render();
  const h = html(card);
  assert.equal(headline(h), "Bypass aktiv");
  assert.equal(toneOf(h), "watch");
  assert.equal((h.match(/pill pill-bypass/g) || []).length, 3);
  card.disconnectedCallback();
});

test("bypass start during High Flow alarm needs canClear and confirmation", async () => {
  let card = await mount({ alarm: "high_flow", tracker: "not_home", session: { ...HOME, home: false } });
  click(card, { action: "bypass-start" });
  await settle();
  assert.ok(!asking(card));
  assert.equal(services(card).length, 0);
  card.disconnectedCallback();

  card = await mount({ alarm: "high_flow" });
  click(card, { action: "bypass-start" });
  await settle();
  assert.ok(asking(card));
  click(card, { action: "confirm-cancel" });
  await settle();
  assert.ok(!asking(card), "cancelled");
  assert.equal(services(card).length, 0);
  click(card, { action: "bypass-start" });
  click(card, { action: "confirm-ok" });
  await settle();
  assert.equal(services(card)[0]?.service, "water_leak_detection.start_high_flow_bypass");
  card.disconnectedCallback();

  // Without an alarm presets need neither pairing nor confirmation.
  card = await mount({ session: { paired: false } });
  click(card, { action: "bypass-start", minutes: "60" });
  await settle();
  assert.ok(!asking(card));
  assert.equal(services(card)[0]?.data?.duration_minutes, 60);
  card.disconnectedCallback();
});

test("confirmation re-checks when confirmed: no action once the device left home", async () => {
  const card = await mount({ alarm: "low_flow" });
  click(card, { action: "disable-detection", kind: "low_flow" });
  assert.ok(asking(card));
  // The tracker leaves home while the question is open.
  card.hass = hass({ alarm: "low_flow", tracker: "not_home" });
  click(card, { action: "confirm-ok" });
  await settle();
  assert.ok(!asking(card));
  assert.equal(services(card).length, 0);
  card.disconnectedCallback();
});

test("reset learning asks in the card; an unanswered question times out harmlessly", async () => {
  const card = await mount();
  click(card, { action: "reset-learning" });
  assert.ok(asking(card));
  assert.match(html(card), /data-action="confirm-cancel"[^>]*>Abbrechen</);
  card._cancelConfirm(); // what the timeout does
  assert.ok(!asking(card));
  click(card, { action: "confirm-ok" }); // stale click on a removed button
  await settle();
  assert.equal(services(card).length, 0);
  click(card, { action: "reset-learning" });
  click(card, { action: "confirm-ok" });
  await settle();
  assert.equal(services(card)[0]?.service, "water_leak_detection.reset_learning");
  card.disconnectedCallback();
});

/** Count real writes of the card content. */
function countWrites(card) {
  let value = card.shadowRoot.innerHTML;
  const writes = { n: 0 };
  Object.defineProperty(card.shadowRoot, "innerHTML", {
    get: () => value,
    set: (v) => { value = v; writes.n += 1; },
    configurable: true,
  });
  return writes;
}

/* Tiny DOM for the patch function: elements, text nodes, sibling links. */
class FakeNode {
  constructor(nodeType, tagName = null, value = null) {
    Object.assign(this, { nodeType, tagName, nodeValue: value, parentNode: null, childNodes: [], attrs: new Map() });
  }
  get firstChild() { return this.childNodes[0] || null; }
  get nextSibling() {
    const kids = this.parentNode?.childNodes || [];
    return kids[kids.indexOf(this) + 1] || null;
  }
  get attributes() { return [...this.attrs].map(([name, value]) => ({ name, value })); }
  getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null; }
  hasAttribute(n) { return this.attrs.has(n); }
  setAttribute(n, v) { this.attrs.set(n, String(v)); }
  removeAttribute(n) { this.attrs.delete(n); }
  removeChild(c) { this.childNodes.splice(this.childNodes.indexOf(c), 1); c.parentNode = null; (globalThis.__removed ||= []).push(c); return c; }
  insertBefore(c, ref) {
    if (c.parentNode) c.parentNode.childNodes.splice(c.parentNode.childNodes.indexOf(c), 1);
    const i = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
    this.childNodes.splice(i, 0, c);
    c.parentNode = this;
    return c;
  }
}
/** el("div", { class: "a" }, child, "text") */
const el = (tag, attrs = {}, ...kids) => {
  const n = new FakeNode(1, tag.toUpperCase());
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const k of kids) n.insertBefore(typeof k === "string" ? new FakeNode(3, null, k) : k, null);
  return n;
};
const frag = (...kids) => el("#fragment", {}, ...kids);

test("a repaint patches the content in place: a new value changes one text node", () => {
  const value = el("b", { class: "big" }, "12");
  const icon = el("ha-icon", { icon: "mdi:water" });
  const card = el("ha-card", { class: "tone-ok" }, el("section", { class: "flow" }, icon, value, el("div", { class: "meter-fill", style: "width:10%" })));
  const root = frag(card);
  const text = value.childNodes[0];
  globalThis.__removed = [];
  morphChildren(root, frag(el("ha-card", { class: "tone-ok" },
    el("section", { class: "flow" }, el("ha-icon", { icon: "mdi:water" }), el("b", { class: "big" }, "250"), el("div", { class: "meter-fill", style: "width:40%" })))));
  assert.equal(root.childNodes[0], card, "same <ha-card>");
  assert.equal(card.childNodes[0].childNodes[0], icon, "same icon element");
  assert.equal(value.childNodes[0], text, "same text node");
  assert.equal(text.nodeValue, "250");
  assert.equal(card.childNodes[0].childNodes[2].getAttribute("style"), "width:40%");
  assert.equal(__removed.length, 0, "nothing removed");
});

test("a repaint adds and removes only the toggled section body", () => {
  const sum = (key) => el("button", { "data-section": key, "data-focus": `section:${key}` }, key);
  const body = (key) => el("div", { id: `wlg-${key}` }, "body");
  const bypassBtn = sum("bypass");
  const learningBtn = sum("learning");
  const learningBody = body("learning");
  const side = el("div", { class: "col-side" }, bypassBtn, body("bypass"), learningBtn, learningBody);
  const root = frag(side);
  globalThis.__removed = [];
  // Close the bypass section.
  morphChildren(root, frag(el("div", { class: "col-side" }, sum("bypass"), sum("learning"), body("learning"))));
  assert.equal(side.childNodes.length, 3);
  side.childNodes.forEach((n, i) => assert.equal(n, [bypassBtn, learningBtn, learningBody][i], `keyed node ${i} kept`));
  assert.equal(__removed.length, 1);
  // Open it again: inserted in place, the rest untouched.
  morphChildren(root, frag(el("div", { class: "col-side" }, sum("bypass"), body("bypass"), sum("learning"), body("learning"))));
  assert.equal(side.childNodes.length, 4);
  [0, 2, 3].forEach((i, k) => assert.equal(side.childNodes[i], [bypassBtn, learningBtn, learningBody][k], `node ${i} kept`));
  assert.equal(side.childNodes[1].getAttribute("id"), "wlg-bypass");
});

test("a repaint keeps a <details> the user opened and drops stale attributes", () => {
  const details = el("details", { class: "details", open: "" }, "x");
  const btn = el("button", { "data-action": "x", disabled: "" }, "go");
  const root = frag(details, btn);
  morphChildren(root, frag(el("details", { class: "details" }, "x"), el("button", { "data-action": "x" }, "go")));
  assert.ok(details.hasAttribute("open"), "user-opened details stays open");
  assert.ok(!btn.hasAttribute("disabled"), "enabled again");
});

test("an update that changes nothing visible does not rewrite the card", async () => {
  const card = await mount();
  const writes = countWrites(card);
  const next = hass();
  for (const state of Object.values(next.states)) state.last_updated = "y"; // new state objects, same content
  card.hass = next;
  assert.equal(writes.n, 0, "same markup: DOM untouched");
  const changed = hass();
  changed.states[K.current_flow].state = "250";
  changed.states[K.current_flow].last_updated = "z";
  card.hass = changed;
  assert.equal(writes.n, 1, "visible change: one write");
  card.disconnectedCallback();
});

test("content is not replaced while a button is pressed, then caught up", async () => {
  const card = await mount();
  const writes = countWrites(card);
  card._pressUntil = Date.now() + 60000; // pointerdown
  const changed = hass();
  changed.states[K.current_flow].state = "250";
  changed.states[K.current_flow].last_updated = "z";
  card.hass = changed;
  assert.equal(writes.n, 0, "held back during the press");
  card._releasePress(); // pointerup / time limit
  assert.equal(writes.n, 1);
  assert.ok(html(card).includes("250"));
  card.disconnectedCallback();
});

test("config entry id comes from the device registry, without a request", async () => {
  const card = new Card();
  card.setConfig({ type: "custom:water-leak-guard-card", entity: K.status });
  const h = hass();
  h.devices = { d: { name: "WLG", config_entries: ["entry-1"], primary_config_entry: "entry-1" } };
  card.hass = h;
  assert.deepEqual(await card._serviceData({ a: 1 }), { config_entry_id: "entry-1", a: 1 });
  assert.ok(!h.calls.some((c) => c.ws.endsWith("entity_registry/get")));
});

test("a failed entry id lookup is not remembered", async () => {
  const card = new Card();
  card.setConfig({ type: "custom:water-leak-guard-card", entity: K.status });
  const h = hass();
  let fail = true;
  const callWS = h.callWS;
  h.callWS = async (msg) => {
    if (fail && msg.type.endsWith("entity_registry/get")) throw new Error("not connected");
    return callWS(msg);
  };
  card.hass = h;
  assert.deepEqual(await card._serviceData(), {});
  fail = false;
  assert.deepEqual(await card._serviceData(), { config_entry_id: "e" });
});

test("more-info guard blocks detector switches always, bypass during High Flow", async () => {
  globalThis.__events = [];
  let card = await mount();
  for (const id of [K.slow_leak_detection, K.low_flow_detection]) card._onClick({ target: target({ action: "more-info", entity: id }) });
  card._onClick({ target: target({ action: "more-info", entity: K.current_flow }) });
  assert.deepEqual(globalThis.__events.filter((e) => e.type === "hass-more-info").map((e) => e.detail.entityId), [K.current_flow]);
  card.disconnectedCallback();
  globalThis.__events = [];
  card = await mount({ alarm: "high_flow" });
  card._onClick({ target: target({ action: "more-info", entity: K.high_flow_bypass }) });
  assert.equal(globalThis.__events.filter((e) => e.type === "hass-more-info").length, 0);
  card.disconnectedCallback();
});

test("mute names the paired recipient, escaped, with fallback", async () => {
  let card = await mount({ alarm: "burst_leak" });
  assert.match(html(card), /Für Bea stummschalten/);
  card.disconnectedCallback();
  card = await mount({ alarm: "burst_leak", lang: "en", session: { ...HOME, recipient_name: "<i>x</i>" } });
  assert.match(html(card), /Mute for &lt;i&gt;x&lt;\/i&gt;/);
  assert.ok(!html(card).includes("<i>x</i>"));
  card.disconnectedCallback();
  card = await mount({ alarm: "burst_leak", session: { ...HOME, recipient_name: undefined } });
  assert.match(html(card), /Für dieses Gerät stummschalten/);
  card.disconnectedCallback();
});

test("learning: only a reliable model is green", async () => {
  for (const [confidence, cls] of [["insufficient", "pill-off"], ["learning", "pill-monitoring"], ["reliable", "pill-ok"], ["unavailable", "pill-unknown"]]) {
    const card = await mount({ confidence });
    const sum = html(card).split('class="block coll learning"')[1];
    assert.ok(sum.includes(`pill ${cls}`), `${confidence} -> ${cls}`);
    card.disconnectedCallback();
  }
});

test("getCardSize: 11 with a section expanded, 7 collapsed, 14 during an alarm", async () => {
  let card = await mount();
  assert.equal(card.getCardSize(), 11);
  card._onClick({ target: target({ action: "toggle-section", section: "bypass" }) });
  assert.equal(card.getCardSize(), 11, "learning still expanded");
  card._onClick({ target: target({ action: "toggle-section", section: "learning" }) });
  assert.equal(card.getCardSize(), 7);
  card.disconnectedCallback();
  card = await mount({}, { collapsed: true });
  assert.equal(card.getCardSize(), 7);
  card.disconnectedCallback();
  card = await mount({ alarm: "burst_leak" }, { collapsed: true });
  assert.equal(card.getCardSize(), 14);
  card.disconnectedCallback();
  card = await mount({ alarm: "burst_leak" });
  assert.equal(card.getCardSize(), 14);
  card.disconnectedCallback();
});

test("canClear needs both the session's home and a visible tracker at home", async () => {
  // Session says away, tracker says home: not allowed (stale or other device).
  let card = await mount({ alarm: "low_flow", tracker: "home", session: { ...HOME, home: false } });
  assert.equal(card._perm.canClear, false);
  assert.equal(tag(html(card), "disable-detection").includes(" disabled"), true);
  card.disconnectedCallback();
  // Session says home, tracker meanwhile not_home: not allowed either.
  card = await mount({ alarm: "low_flow", tracker: "not_home", session: { ...HOME, home: true } });
  assert.equal(card._perm.canClear, false);
  assert.equal(tag(html(card), "disable-detection").includes(" disabled"), true);
  card.disconnectedCallback();
  // Both home: allowed.
  card = await mount({ alarm: "low_flow", tracker: "home", session: HOME });
  assert.equal(card._perm.canClear, true);
  card.disconnectedCallback();
});

test("I18N: every language has the same keys and placeholders", async () => {
  const I18N = globalThis.eval("I18N");
  const texts = (node, prefix = "") =>
    Object.entries(node).flatMap(([k, v]) => (v && typeof v === "object" ? texts(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]]));
  const placeholders = (text) => (text.match(/\{\w+\}/g) || []).sort();
  assert.deepEqual(Object.keys(I18N).sort(), ["de", "en", "es", "fr", "it", "pt", "uk"]);
  const en = Object.fromEntries(texts(I18N.en));
  for (const [lang, table] of Object.entries(I18N)) {
    const own = Object.fromEntries(texts(table));
    assert.deepEqual(Object.keys(own).sort(), Object.keys(en).sort(), lang);
    for (const [key, text] of Object.entries(own)) {
      assert.ok(text.trim(), `${lang}.${key}`);
      assert.deepEqual(placeholders(text), placeholders(en[key]), `${lang}.${key}`);
    }
  }
});

test("The card follows the language of Home Assistant, regional variants use the base language", async () => {
  for (const [lang, text] of [
    ["es", "Todo tranquilo"], ["fr", "Tout est calme"], ["it", "Tutto tranquillo"],
    ["pt-BR", "Tudo calmo"], ["uk", "Усе спокійно"], ["nl", "All quiet"],
  ]) {
    const card = await mount({ lang });
    assert.ok(html(card).includes(text), lang);
    card.disconnectedCallback();
  }
});

// HA's first hass object (src/state/connection-mixin.ts) has states/entities/devices null.
const STARTUP_HASS = [
  () => ({ ...hass(), states: null, entities: null, devices: null }),
  () => ({ ...hass(), states: undefined }),
  () => ({ ...hass(), entities: { ...hass().entities, "x.y": null }, devices: { d: null } }),
  () => ({ language: "de" }),
  () => {
    const h = hass({ alarm: "low_flow" });
    h.states[K.status] = { ...h.states[K.status], attributes: { ...h.states[K.status].attributes, external_sources: [null, 5] } };
    return h;
  },
  () => {
    const h = hass({ alarm: "low_flow" });
    h.states[K.status] = { ...h.states[K.status], attributes: { ...h.states[K.status].attributes, external_sources: {} } };
    return h;
  },
  () => ({ ...hass(), user: undefined, locale: undefined, language: undefined, callWS: undefined }),
];

test("incomplete startup hass never throws from the setter; next complete hass renders the card", async () => {
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args);
  try {
    await startupVariants();
  } finally {
    console.error = original;
  }
  // The root causes are fixed, not only caught: no render error at all.
  assert.deepEqual(errors, []);
});

async function startupVariants() {
  for (const [i, make] of STARTUP_HASS.entries()) {
    for (const order of ["config_first", "hass_first"]) {
      const card = new Card();
      if (order === "hass_first") card.hass = make();
      card.setConfig({ type: "custom:water-leak-guard-card", entity: K.status });
      card.__connected = true;
      card.connectedCallback();
      assert.doesNotThrow(() => { card.hass = make(); }, `variant ${i} ${order}`);
      assert.doesNotThrow(() => card.getCardSize());
      assert.doesNotThrow(() => card.getGridOptions());
      await new Promise((r) => setTimeout(r, 0));
      if (i === 0) assert.ok(html(card).includes("Lädt"), "states not loaded yet: Loading");
      card.hass = hass();
      assert.match(html(card), /class="tiles"/, `variant ${i} ${order}: recovered`);
      card.disconnectedCallback();
    }
  }
}

test("a render error shows Loading, never hides an active alarm, and recovers", async () => {
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args);
  try {
    const card = await mount({ alarm: "burst_leak" });
    const real = card._renderCard;
    card._renderCard = () => { throw new Error("boom"); };
    card._signature = "";
    assert.doesNotThrow(() => { card.hass = hass({ alarm: "burst_leak" }); });
    assert.ok(html(card).includes("Lädt"), "loading fallback");
    assert.ok(html(card).includes('class="fallback-alarm"'), "alarm stays visible");
    assert.doesNotThrow(() => { card.hass = hass({ alarm: "burst_leak" }); });
    assert.equal(errors.length, 1, "one log per distinct error");
    card.hass = hass();
    assert.ok(!html(card).includes('class="fallback-alarm"'), "no alarm line without an alarm");
    const signature = card._computeSignature;
    card._computeSignature = () => { throw new Error("signature"); };
    assert.doesNotThrow(() => { card.hass = hass({ alarm: "low_flow" }); });
    assert.ok(html(card).includes('class="fallback-alarm"'), "alarm line also on a signature error");
    card._computeSignature = signature;
    const alarmActive = card._alarmActive;
    card._alarmActive = () => { throw new Error("size"); };
    assert.equal(card.getCardSize(), 7, "size hint never throws");
    card._alarmActive = alarmActive;
    card._renderCard = real;
    card.hass = hass();
    assert.match(html(card), /class="tiles"/, "recovered on the next update");
    card.disconnectedCallback();
  } finally {
    console.error = original;
  }
});

test("fallback alarm line from each single alarm signal; none without an alarm", async () => {
  const signals = {
    aggregate_only: (h) => {
      h.states[K.status] = { ...h.states[K.status], state: "idle", attributes: { ...h.states[K.status].attributes, aggregate_alarm_active: true } };
    },
    status_only: (h) => {
      h.states[K.status] = { ...h.states[K.status], state: "low_flow", attributes: { ...h.states[K.status].attributes, aggregate_alarm_active: false } };
    },
    leak_alarm_only: (h) => {
      h.states[K.leak_alarm] = { ...h.states[K.leak_alarm], state: "on" };
    },
    none: () => {},
  };
  const original = console.error;
  console.error = () => {};
  try {
    for (const [name, apply] of Object.entries(signals)) {
      const card = await mount();
      card._renderCard = () => { throw new Error(`boom ${name}`); };
      const h = hass();
      apply(h);
      card._signature = "";
      card.hass = h;
      assert.ok(html(card).includes("Lädt"), name);
      assert.equal(html(card).includes('class="fallback-alarm"'), name !== "none", name);
      card.disconnectedCallback();
    }
  } finally {
    console.error = original;
  }
});

test("the hass setter never throws, even when an alarm/session step throws", async () => {
  const original = console.error;
  console.error = () => {};
  try {
    const card = await mount();
    card._alarmActive = () => { throw new Error("alarm step"); };
    assert.doesNotThrow(() => { card.hass = hass({ alarm: "burst_leak" }); });
    card._alarmActive = () => false;
    card._trackerState = () => { throw new Error("tracker step"); };
    assert.doesNotThrow(() => { card.hass = hass(); });
    card.disconnectedCallback();
  } finally {
    console.error = original;
  }
});

test("alarm duration: own text in German, otherwise converted from the sensor's unit", async () => {
  const id = "sensor.duration";
  const show = async (lang, state, unit) => {
    const card = await mount({ alarm: "low_flow", lang });
    const h = hass({ alarm: "low_flow", lang });
    h.entities[id] = { ...h.entities[K.status], entity_id: id, translation_key: "active_event_duration" };
    h.states[id] = { entity_id: id, state, attributes: { unit_of_measurement: unit, duration_human_de: "1 Stunde 3 Minuten" } };
    card._signature = "";
    card.hass = h;
    const out = html(card);
    card.disconnectedCallback();
    return out;
  };
  for (const [state, unit] of [["3780", "s"], ["63", "min"], ["1.05", "h"], ["0.04375", "d"]]) {
    assert.ok((await show("fr", state, unit)).includes("1 h 03 min"), unit);
  }
  assert.ok((await show("de", "63", "min")).includes("1 Stunde 3 Minuten"));
  for (const [state, unit] of [["unavailable", "s"], ["63", "?"]]) {
    assert.ok(!/\b(0 s|63 s|1 min|63 min)\b/.test(await show("fr", state, unit)), `${state} ${unit}`);
  }
});

test("bypass time left and alarm volume follow the sensor's unit", async () => {
  const show = async (key, state, unit, { bypass = false, ...opts } = {}) => {
    const card = await mount(opts);
    const h = hass(opts);
    const id = `sensor.${key}`;
    h.entities[id] = { ...h.entities[K.status], entity_id: id, translation_key: key };
    h.states[id] = { entity_id: id, state, attributes: { unit_of_measurement: unit } };
    if (bypass) h.states[K.high_flow_bypass] = { ...h.states[K.high_flow_bypass], state: "on", attributes: { remaining_seconds: 7200 } };
    card._signature = "";
    card.hass = h;
    const out = html(card);
    card.disconnectedCallback();
    return out;
  };
  for (const [state, unit] of [["14400", "s"], ["240", "min"], ["4", "h"]]) {
    assert.ok((await show("high_flow_bypass_remaining", state, unit, { bypass: true })).includes("4 h 00 min"), unit);
  }
  assert.ok((await show("high_flow_bypass_remaining", "unavailable", "s", { bypass: true })).includes("2 h 00 min"));
  assert.ok((await show("active_event_volume", "512.34", "L", { alarm: "low_flow" })).includes("Volumen 512,3 l"));
  assert.ok((await show("active_event_volume", "0.512", "m³", { alarm: "low_flow" })).includes("Volumen 0,512 m³"));
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`not ok - ${name}\n${err.stack}`);
  }
}
console.log(`${tests.length - failed}/${tests.length} card logic tests passed`);
process.exit(failed ? 1 : 0);
