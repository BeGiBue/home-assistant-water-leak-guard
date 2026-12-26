"""Clock corrections, duplicate telegrams and failing disks must not stop detection."""

import json
from datetime import timedelta

import pytest
from homeassistant.components.mqtt.models import ReceiveMessage
from homeassistant.helpers import issue_registry as ir
from test_hydrus_mqtt_diagnostics import TOPIC, HydrusTransport

from custom_components.water_leak_detection.const import DOMAIN, DetectorKind, DetectorPhase
from custom_components.water_leak_detection.manager import WaterLeakManager

BURST = 5  # m³/h
PERIOD = 16


async def start(hass, entry, clock):
    transport = HydrusTransport(hass, entry, clock, True)
    manager = WaterLeakManager(hass, entry)
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = manager
    await manager.async_setup()
    return transport, manager


async def send(t, flow, stamp):
    message = ReceiveMessage(
        TOPIC,
        json.dumps({"flow_m3h": flow, "total_m3": t.total_m3, "timestamp": stamp.isoformat()}),
        0, False, TOPIC, t.clock.monotonic(),
    )
    for sensor in (t.sensor, t.total_sensor):
        sensor._message_callback(
            sensor._state_message_received,
            {"_attr_native_value", "_attr_last_reset", "_expired"}, message,
        )
    t.data.state_write_requests.process_write_state_requests(message)
    await t.hass.async_block_till_done()


async def telegram(t, flow, *, lag=0.1, sender_shift=0, copies=1):
    """One telegram; the sender shares the host clock except for sender_shift."""
    t.clock.advance(PERIOD)
    t.total_m3 += flow * PERIOD / 3600
    stamp = t.clock.utcnow() + timedelta(seconds=sender_shift - lag)
    for _ in range(copies):
        await send(t, flow, stamp)


def phase(manager, kind=DetectorKind.BURST_LEAK):
    return manager.engine.runtimes[kind].phase


@pytest.mark.parametrize("step", [30, 400, 86400, -10, -60, -400, -86400])
async def test_clock_correction_of_host_and_sender_keeps_detection(
    runtime_hass, runtime_entry, measurement_clock, step
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for _ in range(3):
        await telegram(t, 0)
    measurement_clock.wall_shift = step
    await telegram(t, BURST)
    # A clock step itself never proves flow duration.
    assert phase(m) is not DetectorPhase.ACTIVE
    for _ in range(6):
        await telegram(t, BURST)
    assert phase(m) is DetectorPhase.ACTIVE
    assert m.shutoff_request


@pytest.mark.parametrize("error", [30, 400, -60, -400])
async def test_correcting_only_a_wrong_host_clock_restores_detection(
    runtime_hass, runtime_entry, measurement_clock, error
):
    """The sender was right all along; the host started with a wrong clock."""
    measurement_clock.wall_shift = error
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    await telegram(t, 0, sender_shift=-error)
    measurement_clock.wall_shift = 0
    for _ in range(7):
        await telegram(t, BURST)
    assert phase(m) is DetectorPhase.ACTIVE


@pytest.mark.parametrize("step", [30, -60, -3600])
async def test_host_step_does_not_disturb_an_independent_sender(
    runtime_hass, runtime_entry, measurement_clock, step
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    await telegram(t, 0)
    measurement_clock.wall_shift = step
    for _ in range(4):
        await telegram(t, BURST, sender_shift=-step)
        assert m.source_available
    assert phase(m) is DetectorPhase.ACTIVE


@pytest.mark.parametrize("step", [30, -60])
async def test_clock_correction_keeps_active_alarm_and_adds_no_quiet_time(
    runtime_hass, runtime_entry, measurement_clock, step
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for _ in range(5):
        await telegram(t, BURST)
    event_id = m.engine.runtimes[DetectorKind.BURST_LEAK].event_id
    assert event_id
    await telegram(t, 0)
    measurement_clock.wall_shift = step
    # Rejected, then zero credit, then three periods of 16 s: below 60 s of quiet.
    for _ in range(5):
        await telegram(t, 0)
        assert m.engine.runtimes[DetectorKind.BURST_LEAK].event_id == event_id
        assert m.shutoff_request
    await telegram(t, 0)
    assert phase(m) is DetectorPhase.IDLE


async def test_buffered_telegrams_stay_rejected_after_a_clock_correction(
    runtime_hass, runtime_entry, measurement_clock
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for _ in range(3):
        await telegram(t, BURST)
    old = measurement_clock.utcnow() - timedelta(seconds=20)
    measurement_clock.wall_shift = 30
    await telegram(t, BURST)
    assert m._hydraulic_monitoring_reason == "clock_changed"
    await send(t, 0, old)
    assert not m.source_available
    assert m._flow_evidence.credited_seconds == 0


@pytest.mark.parametrize("lag", [5, 20, 40, 120])
async def test_sender_clock_running_late_still_starts_monitoring(
    runtime_hass, runtime_entry, measurement_clock, lag
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for _ in range(lag // PERIOD + 5):
        await telegram(t, BURST, lag=lag)
    assert phase(m) is DetectorPhase.ACTIVE


async def test_duplicated_telegrams_detect_exactly_like_single_ones(
    runtime_hass, runtime_entry, measurement_clock
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for expected in (0, 16, 32):
        await telegram(t, BURST, copies=3)
        assert m.source_available
        assert m.engine.burst_normal_evidence_seconds == pytest.approx(expected)
    assert phase(m) is DetectorPhase.ACTIVE


async def test_duplicates_never_add_quiet_time_or_hide_a_silent_source(
    runtime_hass, runtime_entry, measurement_clock
):
    runtime_hass.config_entries.async_update_entry(
        runtime_entry,
        options={**runtime_entry.options, "source_max_age_seconds": 60,
                 "source_gap_explicit": True},
    )
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for _ in range(4):
        await telegram(t, BURST)
    await telegram(t, 0)
    last = measurement_clock.utcnow() - timedelta(seconds=0.1)
    for _ in range(3):
        measurement_clock.advance(15)
        await send(t, 0, last)
    assert m.source_available and m.shutoff_request
    measurement_clock.advance(16)
    await m._async_tick(None)
    assert not m.source_available
    assert m._hydraulic_monitoring_reason == "source_timeout"
    assert m.shutoff_request


async def test_repeated_original_time_with_another_value_is_still_rejected(
    runtime_hass, runtime_entry, measurement_clock
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    await telegram(t, BURST)
    await send(t, 0, measurement_clock.utcnow() - timedelta(seconds=0.1))
    assert not m.source_available
    assert m._mqtt_provenance.reason == "replayed_or_out_of_order_measurement"


async def test_failing_disk_still_detects_and_tells_the_user(
    runtime_hass, runtime_entry, measurement_clock, monkeypatch
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    issue = (DOMAIN, f"{runtime_entry.entry_id}_runtime_storage_failed")

    async def fail(_data):
        raise OSError("disk full")

    with monkeypatch.context() as patch:
        patch.setattr(m._store, "async_save", fail)
        for _ in range(4):
            await telegram(t, BURST)
        assert phase(m) is DetectorPhase.ACTIVE
        assert m.shutoff_request
        await m._background_save()
        assert issue in ir.async_get(runtime_hass).issues
        assert m._save_handle is not None  # retried without a new telegram
    await m._background_save()
    assert issue not in ir.async_get(runtime_hass).issues


async def test_idle_telegrams_do_not_rewrite_the_store_each_time(
    runtime_hass, runtime_entry, measurement_clock, monkeypatch
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    await telegram(t, 0)
    writes = []
    original = m._store.async_save

    async def count(data):
        writes.append(data)
        await original(data)

    monkeypatch.setattr(m._store, "async_save", count)
    for _ in range(20):
        await telegram(t, 0)
    assert writes == []
    assert m._save_handle.when() - runtime_hass.loop.time() > 600
    # A leak candidate is saved within seconds, a confirmed alarm even faster.
    await telegram(t, BURST)
    assert m._save_handle.when() - runtime_hass.loop.time() <= 10
    for _ in range(3):
        await telegram(t, BURST)
    assert m._save_handle.when() - runtime_hass.loop.time() <= 1


async def test_failing_disk_never_ends_a_running_alarm(
    runtime_hass, runtime_entry, measurement_clock, monkeypatch
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for _ in range(4):
        await telegram(t, BURST)

    async def fail(_data):
        raise OSError("disk full")

    with monkeypatch.context() as patch:
        patch.setattr(m._store, "async_save", fail)
        await m._background_save()
        for _ in range(40):
            await telegram(t, 0)
        assert phase(m) is DetectorPhase.ACTIVE and m.shutoff_request
    for _ in range(5):
        await telegram(t, 0)
    assert phase(m) is DetectorPhase.IDLE


@pytest.mark.parametrize("lag", [10, 45, 120, 250])
async def test_corrected_sender_clock_is_not_counted_as_measured_time(
    runtime_hass, runtime_entry, measurement_clock, lag
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    for _ in range(lag // PERIOD + 6):
        await telegram(t, BURST, lag=lag)
    assert phase(m) is DetectorPhase.ACTIVE
    await telegram(t, 0, lag=lag)
    await telegram(t, 0)  # corrected: 16 s passed, plus at most 2 s of jitter
    assert m._flow_evidence.credited_seconds <= PERIOD + 2
    for _ in range(2):
        await telegram(t, 0)
        assert phase(m) is DetectorPhase.ACTIVE and m.shutoff_request
    await telegram(t, 0)
    assert phase(m) is DetectorPhase.IDLE


@pytest.mark.parametrize("disk_recovers", [True, False])
async def test_reload_with_a_failing_disk_keeps_monitoring(
    runtime_hass, runtime_entry, measurement_clock, monkeypatch, disk_recovers
):
    t, m = await start(runtime_hass, runtime_entry, measurement_clock)
    issue = (DOMAIN, f"{runtime_entry.entry_id}_runtime_storage_failed")

    async def fail(*_):
        raise OSError("disk full")

    with monkeypatch.context() as patch:
        patch.setattr(type(m._store), "async_save", fail)
        await m._background_save()
        await m.async_unload()
        assert issue in ir.async_get(runtime_hass).issues
        if not disk_recovers:
            m = WaterLeakManager(runtime_hass, runtime_entry)
            runtime_hass.data[DOMAIN][runtime_entry.entry_id] = m
            await m.async_setup()
            for _ in range(4):
                await telegram(t, BURST)
            assert phase(m) is DetectorPhase.ACTIVE and m.shutoff_request
            return
    m = WaterLeakManager(runtime_hass, runtime_entry)
    runtime_hass.data[DOMAIN][runtime_entry.entry_id] = m
    await m.async_setup()
    assert issue not in ir.async_get(runtime_hass).issues
