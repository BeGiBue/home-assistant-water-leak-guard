"""The user must learn when leaks go unnoticed or alarms cannot reach anybody."""

import logging
from pathlib import Path

import pytest
from homeassistant.core import CoreState
from homeassistant.helpers import issue_registry as ir
from test_config_runtime import options_flow
from test_hydrus_mqtt_diagnostics import HydrusTransport
from test_manager_runtime import report, start_manager
from test_mqtt_detection_outages import BURST, start, telegram
from test_notification_runtime import activate, configure

from custom_components.water_leak_detection import async_remove_entry
from custom_components.water_leak_detection.const import DOMAIN, DetectorKind, DetectorPhase
from custom_components.water_leak_detection.sensor import WaterLeakStatusSensor


def has_issue(hass, entry, key):
    return (DOMAIN, f"{entry.entry_id}_{key}") in ir.async_get(hass).issues


async def test_silent_mqtt_meter_is_reported_after_an_hour(
    runtime_hass, runtime_entry, measurement_clock
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    await telegram(t, 0)
    measurement_clock.advance(3500)
    await m._async_tick(None)
    assert not m.measurement_overdue
    measurement_clock.advance(200)
    await m._async_tick(None)
    status = WaterLeakStatusSensor(m)
    assert status.extra_state_attributes["measurement_overdue"] is True
    assert has_issue(runtime_hass, runtime_entry, "measurement_overdue")
    await telegram(t, 0)
    await m._async_tick(None)
    assert not m.measurement_overdue
    assert not has_issue(runtime_hass, runtime_entry, "measurement_overdue")


async def test_mqtt_without_force_update_is_not_reported_every_night(
    runtime_hass, runtime_entry, measurement_clock
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    t.sensor._attr_force_update = False
    await telegram(t, 0)
    measurement_clock.advance(8 * 3600)
    await m._async_tick(None)
    assert not m.measurement_overdue
    measurement_clock.advance(17 * 3600)
    await m._async_tick(None)
    assert has_issue(runtime_hass, runtime_entry, "measurement_overdue")
    await m.async_unload()  # e.g. disabled because the meter is broken
    assert not has_issue(runtime_hass, runtime_entry, "measurement_overdue")


async def test_overdue_attribute_is_published_even_without_its_own_notice(
    runtime_hass, runtime_entry, measurement_clock
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    await telegram(t, 0, lag=1000)  # one old telegram, then silence
    published = []
    m.async_add_listener(lambda: published.append(m.measurement_overdue))
    measurement_clock.advance(4000)
    await m._async_tick(None)
    assert published[-1] is True


async def test_restart_is_not_a_return_home(runtime_hass, runtime_entry, measurement_clock):
    async def notify(_call):
        return None

    runtime_hass.services.async_register("notify", "mobile_app_phone", notify)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    event_id = await activate(m, runtime_hass, measurement_clock)
    m.notifications.acknowledgements[event_id].muted_recipients.add("phone")
    await m.async_unload()
    runtime_hass.states.async_set("device_tracker.phone", "unavailable")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 2500)
    runtime_hass.states.async_set("device_tracker.phone", "home")
    await runtime_hass.async_block_till_done()
    assert "phone" in m.notifications.acknowledgements[event_id].muted_recipients


async def test_other_sensors_may_stay_silent_for_a_day(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    measurement_clock.advance(86000)
    await m._async_tick(None)
    assert not has_issue(runtime_hass, runtime_entry, "measurement_overdue")
    measurement_clock.advance(500)
    await m._async_tick(None)
    assert has_issue(runtime_hass, runtime_entry, "measurement_overdue")


async def test_unavailable_sensor_is_reported_an_hour_after_it_was_lost(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    measurement_clock.advance(20000)  # legitimate silence does not count as outage
    runtime_hass.states.async_set("sensor.flow", "unavailable")
    await runtime_hass.async_block_till_done()
    await m._async_tick(None)
    assert not has_issue(runtime_hass, runtime_entry, "measurement_overdue")
    measurement_clock.advance(3600)
    await m._async_tick(None)
    assert has_issue(runtime_hass, runtime_entry, "measurement_overdue")


async def test_rejected_telegrams_show_only_the_precise_notice(
    runtime_hass, runtime_entry, measurement_clock
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for _ in range(3700 // 16):
        await telegram(t, 0, lag=1000)
    await m._async_tick(None)
    assert m.measurement_overdue
    assert has_issue(runtime_hass, runtime_entry, "mqtt_measurement_provenance")
    assert not has_issue(runtime_hass, runtime_entry, "measurement_overdue")


async def test_missing_notify_service_is_reported_before_an_alarm(
    runtime_hass, runtime_entry, measurement_clock, caplog
):
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    measurement_clock.advance(1000)
    await m._async_tick(None)
    assert not has_issue(runtime_hass, runtime_entry, "notify_service_missing")  # starting
    runtime_hass.set_state(CoreState.running)
    await m._async_tick(None)
    measurement_clock.advance(299)
    await m._async_tick(None)
    assert not has_issue(runtime_hass, runtime_entry, "notify_service_missing")
    measurement_clock.advance(1)
    await m._async_tick(None)
    assert has_issue(runtime_hass, runtime_entry, "notify_service_missing")

    report(runtime_hass, measurement_clock, 0)
    with caplog.at_level(logging.WARNING):
        await activate(m, runtime_hass, measurement_clock)
        for _ in range(5):
            await m._async_tick(None)
            await runtime_hass.async_block_till_done()
    assert caplog.text.count("is unavailable") == 1  # once per event, not every 10 s

    calls = []

    async def notify(call):
        calls.append(call.data)

    runtime_hass.services.async_register("notify", "mobile_app_phone", notify)
    await m._async_tick(None)
    await runtime_hass.async_block_till_done()
    assert calls
    assert not has_issue(runtime_hass, runtime_entry, "notify_service_missing")


@pytest.mark.parametrize(
    ("path", "returned"),
    [
        (["unavailable", "home"], False),
        (["unknown", "unavailable", "home"], False),
        (["not_home", "home"], True),
        (["not_home", "unavailable", "home"], True),
    ],
)
async def test_only_a_real_return_home_ends_a_mute(
    runtime_hass, runtime_entry, measurement_clock, path, returned
):
    async def notify(_call):
        return None

    runtime_hass.services.async_register("notify", "mobile_app_phone", notify)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    event_id = await activate(m, runtime_hass, measurement_clock)
    m.notifications.acknowledgements[event_id].muted_recipients.add("phone")
    for state in path:
        runtime_hass.states.async_set("device_tracker.phone", state)
        await runtime_hass.async_block_till_done()
    muted = m.notifications.acknowledgements[event_id].muted_recipients
    assert ("phone" not in muted) is returned


async def test_status_keeps_naming_the_alarm_while_the_sensor_is_lost(
    runtime_hass, runtime_entry, measurement_clock
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for _ in range(4):
        await telegram(t, BURST)
    assert m.engine.runtimes[DetectorKind.BURST_LEAK].phase is DetectorPhase.ACTIVE
    runtime_hass.states.async_set("sensor.flow", "unavailable")
    await runtime_hass.async_block_till_done()
    assert not m.source_available
    assert WaterLeakStatusSensor(m).native_value == "burst_leak"


@pytest.mark.parametrize("has_time", [True, False])
async def test_mqtt_sensor_without_time_is_named_during_setup(
    runtime_hass, runtime_entry, measurement_clock, has_time
):
    t = HydrusTransport(runtime_hass, runtime_entry, measurement_clock, True)
    runtime_hass.states.async_set("sensor.flow", "0", {"unit_of_measurement": "m³/h"})
    flow = options_flow(runtime_hass, runtime_entry)
    assert flow._validate_sources("sensor.flow", None) == {}  # nothing received yet
    await telegram(t, 0)
    if not has_time:
        messages = t.data.debug_info_entities["sensor.flow"]["subscriptions"]
        queue = next(iter(messages.values()))["messages"]
        queue[-1] = type("Message", (), {"payload": '{"flow_m3h": 0}'})()
    flow = options_flow(runtime_hass, runtime_entry)
    expected = {} if has_time else {"flow_entity": "mqtt_timestamp_missing"}
    assert flow._validate_sources("sensor.flow", None) == expected
    assert flow._validate_sources("sensor.flow", None) == {}  # confirmed by submitting again


@pytest.mark.parametrize("total", [None, "sensor.total"])
async def test_warning_keeps_the_newly_selected_sensor_in_the_form(
    runtime_hass, runtime_entry, measurement_clock, total
):
    """Submitting the displayed form again must apply the new sensor."""
    t = HydrusTransport(runtime_hass, runtime_entry, measurement_clock, True)
    await telegram(t, 0)
    subscriptions = t.data.debug_info_entities["sensor.flow"]["subscriptions"]
    queue = next(iter(subscriptions.values()))["messages"]
    queue[-1] = type("Message", (), {"payload": '{"flow_m3h": 0}'})()
    runtime_hass.states.async_set("sensor.old", "0", {"unit_of_measurement": "L/h"})
    runtime_hass.config_entries.async_update_entry(
        runtime_entry, data={"flow_entity": "sensor.old", "total_entity": "sensor.total"}
    )
    flow = options_flow(runtime_hass, runtime_entry)
    await flow.async_step_sources()
    selected = {"flow_entity": "sensor.flow", **({"total_entity": total} if total else {})}
    form = await flow.async_step_sources(dict(selected))
    assert form["errors"] == {"flow_entity": "mqtt_timestamp_missing"}
    shown = {
        str(marker.schema): marker.description["suggested_value"]
        for marker in form["data_schema"].schema
        if marker.description and marker.description.get("suggested_value")
    }
    assert shown == selected
    # A field without suggestion must not fall back to the previously saved value.
    assert form["data_schema"]({**shown, "go_back": False}).get("total_entity") == total
    await flow.async_step_sources(dict(shown))
    assert runtime_entry.data["flow_entity"] == "sensor.flow"
    assert runtime_entry.data.get("total_entity") == total


async def test_removed_entry_leaves_no_state_or_notices(
    runtime_hass, runtime_entry, measurement_clock, monkeypatch
):
    async def no_card(_hass):
        return None

    monkeypatch.setattr(
        "custom_components.water_leak_detection.async_remove_loader_resource", no_card
    )
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    path = Path(m._store.path)
    measurement_clock.advance(90000)
    await m._async_tick(None)
    assert has_issue(runtime_hass, runtime_entry, "measurement_overdue")
    await m.async_unload()
    assert path.exists()
    await async_remove_entry(runtime_hass, runtime_entry)
    assert not path.exists()
    assert not has_issue(runtime_hass, runtime_entry, "measurement_overdue")


def phone_calls(hass, name="phone"):
    calls = []

    async def notify(call):
        calls.append(call.data)

    hass.services.async_register("notify", f"mobile_app_{name}", notify)
    return calls


async def tick(hass, manager, clock, seconds=0):
    clock.advance(seconds)
    await manager._async_tick(None)
    await hass.async_block_till_done()


async def test_meter_outage_is_sent_once_per_outage_even_across_a_restart(
    runtime_hass, runtime_entry, measurement_clock
):
    calls = phone_calls(runtime_hass)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    runtime_hass.states.async_set("sensor.flow", "unavailable")
    await runtime_hass.async_block_till_done()
    await tick(runtime_hass, m, measurement_clock, 3500)
    assert calls == []
    for _ in range(4):
        await tick(runtime_hass, m, measurement_clock, 200)
    assert len(calls) == 1
    assert "critical" not in str(calls[0])
    await m.async_unload()
    strings = m.notifications._async_common_translations
    m = type(m)(runtime_hass, runtime_entry)
    m.notifications._async_common_translations = strings
    runtime_hass.data[DOMAIN][runtime_entry.entry_id] = m
    await m.async_setup()
    await tick(runtime_hass, m, measurement_clock)
    await tick(runtime_hass, m, measurement_clock, 4000)
    assert len(calls) == 1
    report(runtime_hass, measurement_clock, 0)
    await m.async_refresh()
    await tick(runtime_hass, m, measurement_clock)
    runtime_hass.states.async_set("sensor.flow", "unavailable")
    await runtime_hass.async_block_till_done()
    await tick(runtime_hass, m, measurement_clock, 3700)
    await tick(runtime_hass, m, measurement_clock, 300)
    assert len(calls) == 2
    assert "only on changes" not in calls[-1]["message"]


@pytest.mark.parametrize(("state", "limit"), [("unavailable", 3600), ("unknown", 86400)])
async def test_unreachable_external_sensor_is_reported_and_sent(
    runtime_hass, runtime_entry, measurement_clock, state, limit
):
    calls = phone_calls(runtime_hass)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    runtime_hass.states.async_set("binary_sensor.cellar", "off")
    runtime_hass.states.async_set("binary_sensor.bath", "off")
    runtime_hass.config_entries.async_update_entry(
        runtime_entry,
        options={
            **runtime_entry.options,
            "external_sensors": [
                {"id": name, "entity_id": f"binary_sensor.{name}", "name": name.title(),
                 "contributes_to_shutoff": True}
                for name in ("cellar", "bath")
            ],
        },
    )
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    runtime_hass.states.async_set("binary_sensor.cellar", state)
    await runtime_hass.async_block_till_done()
    await tick(runtime_hass, m, measurement_clock)
    report(runtime_hass, measurement_clock, 0)
    await m.async_refresh()
    await tick(runtime_hass, m, measurement_clock, limit - 10)
    assert not has_issue(runtime_hass, runtime_entry, "external_sensor_offline")
    await tick(runtime_hass, m, measurement_clock, 10)
    assert has_issue(runtime_hass, runtime_entry, "external_sensor_offline")
    if state == "unavailable":
        # Not reported again yet: the outage goes on.
        runtime_hass.states.async_set("binary_sensor.cellar", "unknown")
        await runtime_hass.async_block_till_done()
    await tick(runtime_hass, m, measurement_clock, 300)
    assert has_issue(runtime_hass, runtime_entry, "external_sensor_offline")
    external = [c for c in calls if "Cellar" in c["message"]]
    assert external and "Bath" not in external[-1]["message"]
    count = len(calls)
    runtime_hass.states.async_set("binary_sensor.cellar", "off")
    await runtime_hass.async_block_till_done()
    await tick(runtime_hass, m, measurement_clock)
    assert not has_issue(runtime_hass, runtime_entry, "external_sensor_offline")
    assert len(calls) == count


async def test_mere_silence_is_explained_in_the_message(
    runtime_hass, runtime_entry, measurement_clock
):
    calls = phone_calls(runtime_hass)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    runtime_hass.config_entries.async_update_entry(
        runtime_entry, options={**runtime_entry.options, "source_max_age_seconds": 0}
    )
    await tick(runtime_hass, m, measurement_clock, 86400)
    await tick(runtime_hass, m, measurement_clock, 300)
    assert len(calls) == 1
    assert "only on changes" in calls[0]["message"]


async def test_silent_meter_with_force_update_is_a_real_outage(
    runtime_hass, runtime_entry, measurement_clock
):
    calls = phone_calls(runtime_hass)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)

    async def strings():
        return {}

    m.notifications._async_common_translations = strings
    runtime_hass.config_entries.async_update_entry(
        runtime_entry, options={**runtime_entry.options, "source_max_age_seconds": 0}
    )
    await telegram(t, 0)
    await tick(runtime_hass, m, measurement_clock, 3600)
    await tick(runtime_hass, m, measurement_clock, 300)
    assert len(calls) == 1
    assert "only on changes" not in calls[0]["message"]
    # Becoming unavailable afterwards continues the same outage.
    runtime_hass.states.async_set("sensor.flow", "unavailable")
    await runtime_hass.async_block_till_done()
    await tick(runtime_hass, m, measurement_clock, 10)
    assert has_issue(runtime_hass, runtime_entry, "measurement_overdue")
    assert len(calls) == 1


async def test_sensors_failing_one_by_one_give_one_message(
    runtime_hass, runtime_entry, measurement_clock
):
    calls = phone_calls(runtime_hass)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    outages = {}
    for number in range(8):
        outages[f"s{number}"] = (f"Sensor {number}", True)
        m.notifications.report_outages(outages, 1000 + 10 * number)
    await runtime_hass.async_block_till_done()
    assert calls == []
    m.notifications.report_outages(outages, 1300)
    m.notifications.report_outages(outages, 1310)
    await runtime_hass.async_block_till_done()
    assert len(calls) == 1
    assert "Sensor 0" in calls[0]["message"] and "Sensor 7" in calls[0]["message"]


async def test_failed_outage_message_is_retried_later(
    runtime_hass, runtime_entry, measurement_clock
):
    attempts = []

    async def notify(call):
        attempts.append(call.data)
        if len(attempts) == 1:
            raise OSError("phone not connected")

    runtime_hass.services.async_register("notify", "mobile_app_phone", notify)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    outages = {"cellar": ("Cellar", True)}
    for now, expected in ((0, 0), (300, 1), (310, 1), (1190, 1), (1200, 2), (9000, 2)):
        m.notifications.report_outages(outages, now)
        await runtime_hass.async_block_till_done()
        assert len(attempts) == expected, now


async def test_lost_external_sensor_with_running_alarm_is_reported(
    runtime_hass, runtime_entry, measurement_clock
):
    runtime_hass.states.async_set("binary_sensor.cellar", "on")
    runtime_hass.config_entries.async_update_entry(
        runtime_entry,
        options={
            "external_sensors": [
                {"id": "cellar", "entity_id": "binary_sensor.cellar", "name": "Cellar",
                 "contributes_to_shutoff": True}
            ]
        },
    )
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    assert m.shutoff_request
    runtime_hass.states.async_set("binary_sensor.cellar", "unavailable")
    await runtime_hass.async_block_till_done()
    await tick(runtime_hass, m, measurement_clock)
    await tick(runtime_hass, m, measurement_clock, 3600)
    assert has_issue(runtime_hass, runtime_entry, "external_sensor_offline")
    assert m.shutoff_request
