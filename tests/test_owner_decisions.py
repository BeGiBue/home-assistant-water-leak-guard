"""Behaviour decided by the project owner: reminders, critical alerts, bypass range."""

import pytest
from test_manager_runtime import report, start_manager
from test_notification_runtime import activate, configure, recipient
from test_user_notices import phone_calls

from custom_components.water_leak_detection.const import DetectorKind, DetectorPhase
from custom_components.water_leak_detection.notifications import NotificationRecipient

MIN = 60


async def run(hass, manager, clock, seconds, flow=None, step=60):
    """Advance in steps with one tick each, optionally with a fresh measurement."""
    for _ in range(int(seconds // step)):
        clock.advance(step)
        if flow is not None:
            report(hass, clock, flow)
            await manager.async_refresh()
        await manager._async_tick(None)
        await hass.async_block_till_done()


async def with_external(hass, entry, clock, **recipient_options):
    hass.states.async_set("binary_sensor.cellar", "off")
    hass.states.async_set("device_tracker.phone", "not_home")
    hass.config_entries.async_update_entry(entry, options={
        "notification_recipients": [{**recipient("phone"), **recipient_options}],
        "external_sensors": [{"id": "cellar", "entity_id": "binary_sensor.cellar",
                              "name": "Cellar", "contributes_to_shutoff": True}],
    })
    manager = await start_manager(hass, entry, clock, 0)
    hass.states.async_set("binary_sensor.cellar", "on")
    await hass.async_block_till_done()
    return manager, next(iter(manager.external.active_events()))


async def test_burst_is_repeated_until_muted(runtime_hass, runtime_entry, measurement_clock):
    calls = phone_calls(runtime_hass)

    def alarms():
        # The silent source also causes one separate outage notice.
        return [call for call in calls if not call["data"]["tag"].endswith("_outage")]

    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    event_id = await activate(m, runtime_hass, measurement_clock)
    assert len(alarms()) == 1 and not alarms()[0]["title"].startswith("Reminder")
    await run(runtime_hass, m, measurement_clock, 13 * MIN)
    assert len(alarms()) == 1
    await run(runtime_hass, m, measurement_clock, 3 * MIN)
    assert len(alarms()) == 2
    assert alarms()[1]["title"].startswith("Reminder")
    assert alarms()[1]["data"]["wld_event_id"] == event_id
    await run(runtime_hass, m, measurement_clock, 30 * MIN)
    assert len(alarms()) == 4
    m.notifications.acknowledgements[event_id].muted_recipients.add("phone")
    await run(runtime_hass, m, measurement_clock, 60 * MIN)
    assert len(alarms()) == 4


async def test_other_alarms_are_sent_once(runtime_hass, runtime_entry, measurement_clock):
    calls = phone_calls(runtime_hass)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    runtime_hass.config_entries.async_update_entry(
        runtime_entry, options={**runtime_entry.options, "source_max_age_seconds": 0}
    )
    await run(runtime_hass, m, measurement_clock, 180 * MIN, flow=300)
    assert m.engine.runtimes[DetectorKind.LOW_FLOW].phase is DetectorPhase.ACTIVE
    assert len(calls) == 1


async def test_reminder_failure_waits_for_the_next_interval(
    runtime_hass, runtime_entry, measurement_clock
):
    attempts = []

    async def notify(call):
        attempts.append(call.data)
        if len(attempts) == 2:
            raise OSError("phone not connected")

    runtime_hass.services.async_register("notify", "mobile_app_phone", notify)
    m, _ = await with_external(runtime_hass, runtime_entry, measurement_clock)
    assert len(attempts) == 1
    await run(runtime_hass, m, measurement_clock, 16 * MIN)
    assert len(attempts) == 2
    await run(runtime_hass, m, measurement_clock, 16 * MIN)
    assert len(attempts) == 3


async def test_external_leak_is_repeated_until_acknowledged_or_dry(
    runtime_hass, runtime_entry, measurement_clock
):
    calls = phone_calls(runtime_hass)
    m, event_id = await with_external(runtime_hass, runtime_entry, measurement_clock)
    await run(runtime_hass, m, measurement_clock, 31 * MIN)
    assert len(calls) == 3 and "Cellar" in calls[-1]["title"]
    m.notifications.acknowledgements[event_id].globally_acknowledged = True
    await run(runtime_hass, m, measurement_clock, 31 * MIN)
    assert len(calls) == 3
    runtime_hass.states.async_set("binary_sensor.cellar", "off")
    await runtime_hass.async_block_till_done()
    assert not m.notifications._last_sent


async def test_homecoming_text_is_not_repeated_by_reminders(
    runtime_hass, runtime_entry, measurement_clock
):
    calls = phone_calls(runtime_hass)
    m, _ = await with_external(runtime_hass, runtime_entry, measurement_clock)
    runtime_hass.states.async_set("device_tracker.phone", "home")
    await runtime_hass.async_block_till_done()
    assert "returned home" in calls[-1]["message"]
    await run(runtime_hass, m, measurement_clock, 16 * MIN)
    assert calls[-1]["title"].startswith("Reminder")
    assert "returned home" not in calls[-1]["message"]


@pytest.mark.parametrize(
    ("options", "critical"),
    [
        ({"critical_enabled": True}, True),  # saved before the option existed
        ({"critical_enabled": False}, False),
        ({"critical_enabled": False, "critical_external_enabled": True}, True),
        ({"critical_enabled": True, "critical_external_enabled": False}, False),
    ],
)
async def test_critical_external_alert_has_its_own_option(
    runtime_hass, runtime_entry, measurement_clock, options, critical
):
    calls = phone_calls(runtime_hass)
    await with_external(runtime_hass, runtime_entry, measurement_clock, **options)
    assert ("push" in calls[0]["data"]) is critical
    assert NotificationRecipient.from_dict(
        {**recipient("phone"), **options}
    ).critical_enabled is options["critical_enabled"]


@pytest.mark.parametrize(
    ("flow", "kind"),
    [(100, DetectorKind.SLOW_LEAK), (500, DetectorKind.LOW_FLOW), (1200, DetectorKind.HIGH_FLOW)],
)
async def test_bypass_covers_garden_use_and_ends_by_itself(
    runtime_hass, runtime_entry, measurement_clock, flow, kind
):
    m = await start_manager(runtime_hass, runtime_entry, measurement_clock, 0)
    await m.async_start_bypass(120)
    await run(runtime_hass, m, measurement_clock, 118 * MIN, flow=flow)
    assert all(r.phase is DetectorPhase.IDLE for r in m.engine.runtimes.values())
    await run(runtime_hass, m, measurement_clock, 70 * MIN, flow=flow)
    assert not m.high_flow_bypass_active
    assert m.engine.runtimes[kind].phase is DetectorPhase.ACTIVE
    # Starting it again ends the running alarm at once.
    await m.async_start_bypass(60)
    assert m.engine.runtimes[kind].phase is DetectorPhase.IDLE


async def test_bypass_never_hides_a_burst_or_an_external_leak(
    runtime_hass, runtime_entry, measurement_clock
):
    m, event_id = await with_external(runtime_hass, runtime_entry, measurement_clock)
    await m.async_start_bypass(120)
    await activate(m, runtime_hass, measurement_clock)
    assert m.engine.runtimes[DetectorKind.BURST_LEAK].phase is DetectorPhase.ACTIVE
    assert event_id in m.active_events()
    assert m.shutoff_request
