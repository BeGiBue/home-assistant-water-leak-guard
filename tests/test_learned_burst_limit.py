"""Learned Burst limit: trial first, effective only when switched on, never looser."""

from datetime import timedelta
from unittest.mock import AsyncMock

import pytest
from homeassistant.exceptions import HomeAssistantError
from test_manager_runtime import report, start_manager
from test_notification_runtime import configure
from test_user_notices import phone_calls, tick

from custom_components.water_leak_detection.const import DOMAIN, DetectorKind, DetectorPhase
from custom_components.water_leak_detection.diagnostics import async_get_config_entry_diagnostics
from custom_components.water_leak_detection.learning import (
    AdaptiveFlowLearner,
    LearningSample,
    learned_burst_limit,
)
from custom_components.water_leak_detection.manager import WaterLeakManager
from custom_components.water_leak_detection.units import normalize_flow_lph

BURST = DetectorKind.BURST_LEAK
DEFAULTS = {"burst_threshold_lph": 3500}


def teach(manager, clock, usual=520.0, peak=1141.0, days=20):
    """Give the learner complete normal days up to now."""
    now = clock.utcnow()
    learner = manager.learner
    learner.samples = [
        LearningSample(now - timedelta(days=day, hours=hour + 1), usual)
        for day in range(days)
        for hour in range(5)
    ]
    learner.samples[7] = LearningSample(learner.samples[7].timestamp, peak)
    learner.peaks_since = now - timedelta(days=days)
    learner.update_burst_reference(now, None)


async def flow(hass, manager, clock, value, seconds, step=10):
    for _ in range(seconds // step):
        clock.advance(step)
        report(hass, clock, value)
        await manager.async_refresh()


async def started(hass, entry, clock, **options):
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, **DEFAULTS, **options}
    )
    return await start_manager(hass, entry, clock, 0)


@pytest.mark.parametrize(
    ("reference", "configured", "high", "expected"),
    [
        (None, 3500, 600, None),
        (900, 3500, 600, 1500),  # never below the floor
        (2054, 3500, 600, 2060),
        (9000, 3500, 600, 3500),  # never looser than configured
        (900, 1200, 600, 1200),
        (900, 3500, 2000, 2200),  # stays above High
    ],
)
def test_limit_is_bounded(reference, configured, high, expected):
    limit = learned_burst_limit(reference, configured_lph=configured, high_lph=high)
    assert limit == expected if expected is None else limit == pytest.approx(expected)


@pytest.mark.parametrize(("peak", "limit"), [(1141, 1500), (1800, 2340), (3200, 3500)])
async def test_limit_stays_above_the_highest_normal_peak(
    runtime_hass, runtime_entry, measurement_clock, peak, limit
):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    teach(m, measurement_clock, peak=peak)
    assert m.adaptive_thresholds().learned_burst_lph == limit
    assert m.adaptive_thresholds().effective_burst_lph == 3500
    assert m.learned_burst_status == ("trial" if limit < 3500 else "not_needed")


async def test_needs_fourteen_days_with_complete_peaks(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    teach(m, measurement_clock)
    now = measurement_clock.utcnow()
    # Samples from an older version lack every peak above High.
    m.learner.burst_reference_lph = None
    m.learner.peaks_since = now - timedelta(days=13)
    m.learner.update_burst_reference(now, None)
    assert m.learned_burst_status == "learning"
    with pytest.raises(HomeAssistantError):
        await m.async_set_learned_burst_enabled(True)
    assert not m.learned_burst_enabled


async def test_cannot_be_switched_on_without_a_trial(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    teach(m, measurement_clock, peak=3200)
    assert m.learned_burst_status == "not_needed"
    with pytest.raises(HomeAssistantError):
        await m.async_set_learned_burst_enabled(True)


async def test_burst_above_the_learned_limit_never_counts_as_quiet(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(
        runtime_hass, runtime_entry, measurement_clock, burst_reset_lph=2000
    )
    teach(m, measurement_clock)
    await m.async_set_learned_burst_enabled(True)
    await flow(runtime_hass, m, measurement_clock, 1800, 300)
    assert m.shutoff_request
    await flow(runtime_hass, m, measurement_clock, 0, 80)
    assert not m.shutoff_request


async def test_trial_counts_but_never_alarms(runtime_hass, runtime_entry, measurement_clock):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    teach(m, measurement_clock)
    await flow(runtime_hass, m, measurement_clock, 2000, 60)
    assert m.learner.trial_count == 1
    assert m.engine.runtimes[BURST].phase is DetectorPhase.IDLE
    assert not m.alarm_active and not m.shutoff_request
    # A normal long draw below the limit is not counted.
    await flow(runtime_hass, m, measurement_clock, 0, 120)
    await flow(runtime_hass, m, measurement_clock, 1200, 120)
    assert m.learner.trial_count == 1


async def test_switched_on_it_detects_a_small_burst_and_requests_shutoff(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    teach(m, measurement_clock)
    await m.async_set_learned_burst_enabled(True)
    assert m.learned_burst_status == "active"
    assert m.adaptive_thresholds().effective_burst_lph == 1500
    await flow(runtime_hass, m, measurement_clock, 1400, 60)
    assert m.engine.runtimes[BURST].phase is DetectorPhase.IDLE
    await flow(runtime_hass, m, measurement_clock, 2000, 40)
    assert m.engine.runtimes[BURST].phase is DetectorPhase.ACTIVE
    assert m.shutoff_request
    assert m.learner.trial_count == 0
    # Switching back does not end the running alarm.
    await m.async_set_learned_burst_enabled(False)
    assert m.shutoff_request
    assert m.adaptive_thresholds().effective_burst_lph == 3500


async def test_limit_survives_restart_and_holidays_but_not_a_reset(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    teach(m, measurement_clock)
    await m.async_set_learned_burst_enabled(True)
    m.learner.record_trial_alarm(measurement_clock.utcnow())
    await m.async_unload()
    measurement_clock.advance(25 * 86400)
    report(runtime_hass, measurement_clock, 0)
    again = WaterLeakManager(runtime_hass, runtime_entry)
    again.notifications._async_common_translations = AsyncMock(return_value={})
    runtime_hass.data[DOMAIN][runtime_entry.entry_id] = again
    await again.async_setup()
    assert again.adaptive_thresholds().effective_burst_lph == 1500
    assert again.learner.trial_count == 1
    diagnostics = await async_get_config_entry_diagnostics(runtime_hass, runtime_entry)
    assert diagnostics["learned_burst_limit"]["status"] == "active"
    await again.async_reset_learning()
    assert again.learned_burst_status == "learning"
    assert again.adaptive_thresholds().effective_burst_lph == 3500
    assert again.learner.trial_count == 0
    # Learned again, it has to go through the trial once more.
    assert not again.learned_burst_enabled
    teach(again, measurement_clock)
    assert again.learned_burst_status == "trial"
    assert again.adaptive_thresholds().effective_burst_lph == 3500


async def test_trial_restarts_when_the_limit_adapts_or_is_switched_back(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    teach(m, measurement_clock)
    await flow(runtime_hass, m, measurement_clock, 1800, 60)
    assert m.learner.trial_count == 1
    await flow(runtime_hass, m, measurement_clock, 0, 200)
    assert m.adaptive_thresholds().learned_burst_lph == 2340
    assert m.learner.trial_count == 0
    await flow(runtime_hass, m, measurement_clock, 1800, 60)
    assert m.learner.trial_count == 0
    await m.async_set_learned_burst_enabled(True)
    measurement_clock.advance(86400)
    await m.async_set_learned_burst_enabled(False)
    assert m.learner.trial_since == measurement_clock.utcnow()


async def test_trial_alarm_stays_visible_until_the_limit_exceeds_its_flow(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    teach(m, measurement_clock, peak=1000)
    await m.async_start_bypass(10)  # never learned as normal
    await flow(runtime_hass, m, measurement_clock, 1600, 60)
    await flow(runtime_hass, m, measurement_clock, 0, 700)
    assert m.learner.trial_count == 1
    await flow(runtime_hass, m, measurement_clock, 1010, 30)
    await flow(runtime_hass, m, measurement_clock, 0, 200)
    assert m.adaptive_thresholds().learned_burst_lph == 1500
    assert m.learner.trial_count == 1
    # The documented way out: enter the known flow by hand.
    runtime_hass.config_entries.async_update_entry(
        runtime_entry, options={**runtime_entry.options, "manual_max_flow_lph": 1600}
    )
    m.apply_options()
    await flow(runtime_hass, m, measurement_clock, 0, 10)
    assert m.adaptive_thresholds().learned_burst_lph == 2080
    assert m.learner.trial_count == 0


async def test_switched_on_the_limit_rises_but_never_falls(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    teach(m, measurement_clock, peak=1500)
    await m.async_set_learned_burst_enabled(True)
    teach(m, measurement_clock, peak=900)
    assert m.adaptive_thresholds().effective_burst_lph == 1950
    teach(m, measurement_clock, peak=1700)
    assert m.adaptive_thresholds().effective_burst_lph == 2210


async def test_high_peaks_are_learned_alarms_and_bypass_are_not(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    await flow(runtime_hass, m, measurement_clock, 1100, 60)
    await flow(runtime_hass, m, measurement_clock, 0, 200)
    assert [s.peak_lph for s in m.learner.samples] == [1100]
    # They never loosen the ordinary limit.
    assert m.learner.snapshot(measurement_clock.utcnow(), 600).sample_count == 0
    await flow(runtime_hass, m, measurement_clock, 5000, 60)
    assert m.shutoff_request
    await flow(runtime_hass, m, measurement_clock, 0, 400)
    await m.async_start_bypass(10)
    await flow(runtime_hass, m, measurement_clock, 1300, 60)
    await flow(runtime_hass, m, measurement_clock, 0, 200)
    assert [s.peak_lph for s in m.learner.samples] == [1100]


async def test_standstill_noise_counts_as_zero(runtime_hass, runtime_entry, measurement_clock):
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    await flow(runtime_hass, m, measurement_clock, 400, 60)
    for value in (-4, 0, -7, 0.5) * 6:
        await flow(runtime_hass, m, measurement_clock, value, 10)
    assert m.source_available and m.current_flow_lph == 0.5
    assert [s.peak_lph for s in m.learner.samples] == [400]
    await flow(runtime_hass, m, measurement_clock, -21, 10)
    assert not m.source_available


@pytest.mark.parametrize(("value", "unit"), [(-0.02, "m³/h"), (-0.3, "L/min"), (-20, "L/h")])
def test_standstill_noise_is_measured_in_litres_per_hour(value, unit):
    assert normalize_flow_lph(value, unit) == 0


def test_switched_off_while_learning_survives_a_restart(measurement_clock):
    now = measurement_clock.utcnow()
    learner = AdaptiveFlowLearner()
    learner.observe(now, 0, suspicious=False, high_flow_bypassed=False)
    learner.set_burst_enabled(False, now)
    restored = AdaptiveFlowLearner()
    restored.restore(learner.to_dict(), now)
    assert restored.burst_switched_off


def test_damaged_learned_limit_is_dropped(measurement_clock):
    now = measurement_clock.utcnow()
    for damage in ("nan", -5, None, True, "x"):
        learner = AdaptiveFlowLearner()
        learner.restore(
            {
                "samples": [],
                "peaks_since": now.isoformat(),
                "trial_since": now.isoformat(),
                "burst_reference_lph": damage,
                "trial_count": damage,
            },
            now,
        )
        assert learner.burst_reference_lph is None
        assert learner.trial_count == 0


async def use_daily(hass, m, clock, days, value=500):
    """Daily normal draws; only the last measurement of each day is really processed."""
    for _ in range(days):
        clock.advance(86400)
        now = clock.utcnow()
        if value:
            m.learner.samples += [LearningSample(now - timedelta(hours=h), value) for h in (1, 2)]
        m.learner._prune(now)
        await flow(hass, m, clock, 0, 10)


async def test_switches_itself_on_after_the_trial_and_tells_every_phone(
    runtime_hass, runtime_entry, measurement_clock
):
    calls = phone_calls(runtime_hass)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await started(
        runtime_hass, runtime_entry, measurement_clock, source_max_age_seconds=0
    )
    teach(m, measurement_clock)
    await use_daily(runtime_hass, m, measurement_clock, 13)
    assert not m.learned_burst_enabled
    assert m.learner.burst_enables_from > measurement_clock.utcnow()
    await use_daily(runtime_hass, m, measurement_clock, 2)
    assert m.learned_burst_enabled
    await flow(runtime_hass, m, measurement_clock, 0, 10)
    assert m.adaptive_thresholds().effective_burst_lph == 1500
    await tick(runtime_hass, m, measurement_clock)
    await tick(runtime_hass, m, measurement_clock, 301)
    notices = [c for c in calls if c["data"]["tag"].endswith("_limit")]
    assert len(notices) == 1
    assert "1500 L/h" in notices[0]["message"]
    # Once per phone, also across a restart and with a later outage.
    await m.async_unload()
    report(runtime_hass, measurement_clock, 0)
    again = WaterLeakManager(runtime_hass, runtime_entry)
    again.notifications._async_common_translations = AsyncMock(return_value={})
    runtime_hass.data[DOMAIN][runtime_entry.entry_id] = again
    await again.async_setup()
    assert again.learned_burst_enabled
    runtime_hass.states.async_set("sensor.flow", "unavailable")
    for _ in range(3):
        await tick(runtime_hass, again, measurement_clock, 3700)
    assert len(calls) == 2
    assert "1500" not in calls[1]["message"]


async def test_failed_message_about_the_limit_is_repeated(
    runtime_hass, runtime_entry, measurement_clock
):
    attempts = []

    async def notify(call):
        attempts.append(call.data)
        if len(attempts) == 1:
            raise OSError("no internet")

    runtime_hass.services.async_register("notify", "mobile_app_phone", notify)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await started(
        runtime_hass, runtime_entry, measurement_clock, source_max_age_seconds=0
    )
    teach(m, measurement_clock)
    await use_daily(runtime_hass, m, measurement_clock, 16)
    for _ in range(5):
        await flow(runtime_hass, m, measurement_clock, 0, 10)
        await tick(runtime_hass, m, measurement_clock, 600)
    assert len(attempts) == 2
    assert "1500 L/h" in attempts[1]["message"]


async def test_trial_alarm_restarts_the_fourteen_days(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(
        runtime_hass, runtime_entry, measurement_clock, source_max_age_seconds=0
    )
    teach(m, measurement_clock)
    await use_daily(runtime_hass, m, measurement_clock, 10)
    m.learner.record_trial_alarm(measurement_clock.utcnow())
    await use_daily(runtime_hass, m, measurement_clock, 13)
    assert not m.learned_burst_enabled
    await use_daily(runtime_hass, m, measurement_clock, 2)
    assert m.learned_burst_enabled


async def test_an_empty_house_does_not_pass_the_trial(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(
        runtime_hass, runtime_entry, measurement_clock, source_max_age_seconds=0
    )
    teach(m, measurement_clock)
    await use_daily(runtime_hass, m, measurement_clock, 40, value=None)
    assert not m.learned_burst_enabled
    assert m.adaptive_thresholds().effective_burst_lph == 3500


async def test_switched_off_by_the_user_it_stays_off(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(
        runtime_hass, runtime_entry, measurement_clock, source_max_age_seconds=0
    )
    teach(m, measurement_clock)
    await use_daily(runtime_hass, m, measurement_clock, 16)
    assert m.learned_burst_enabled
    await m.async_set_learned_burst_enabled(False)
    assert m.learner.burst_enables_from is None
    restored = AdaptiveFlowLearner()
    restored.restore(m.learner.to_dict(), measurement_clock.utcnow())
    assert restored.burst_switched_off
    await use_daily(runtime_hass, m, measurement_clock, 30)
    assert not m.learned_burst_enabled
    # Switching it on by hand works at any time and sends no message.
    await m.async_set_learned_burst_enabled(True)
    assert m.learner.burst_auto_enabled_at is None


async def test_days_without_a_real_trial_do_not_count(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(
        runtime_hass, runtime_entry, measurement_clock, source_max_age_seconds=0
    )
    teach(m, measurement_clock, peak=2900)
    await use_daily(runtime_hass, m, measurement_clock, 25)
    assert m.learned_burst_status == "not_needed"
    assert m.learner.burst_enables_from is None
    # The garden season ends: the old peak leaves the learning window.
    m.learner.samples = [s for s in m.learner.samples if s.peak_lph < 2900]
    m.learner.update_burst_reference(measurement_clock.utcnow(), None)
    await use_daily(runtime_hass, m, measurement_clock, 13)
    assert m.learned_burst_status == "trial"
    await use_daily(runtime_hass, m, measurement_clock, 2)
    assert m.learned_burst_status == "active"


async def test_only_the_loosest_limit_of_the_trial_is_switched_on(
    runtime_hass, runtime_entry, measurement_clock
):
    m = await started(
        runtime_hass, runtime_entry, measurement_clock, source_max_age_seconds=0
    )
    teach(m, measurement_clock, peak=1800)
    await use_daily(runtime_hass, m, measurement_clock, 12)
    m.learner.samples = [s for s in m.learner.samples if s.peak_lph < 1800]
    m.learner.update_burst_reference(measurement_clock.utcnow(), None)
    await use_daily(runtime_hass, m, measurement_clock, 1)
    assert m.adaptive_thresholds().learned_burst_lph == 1500
    await use_daily(runtime_hass, m, measurement_clock, 3)
    assert m.learned_burst_status == "active"
    assert m.adaptive_thresholds().effective_burst_lph == 2340


async def test_limit_message_is_separate_and_does_not_repeat_an_outage(
    runtime_hass, runtime_entry, measurement_clock
):
    calls = phone_calls(runtime_hass)
    configure(runtime_hass, runtime_entry, measurement_clock, "phone")
    m = await started(runtime_hass, runtime_entry, measurement_clock)
    outage = {"cellar": ("Cellar", True)}
    limit = {"learned_burst_limit": ("1500", True)}
    for now, notices in ((0, outage), (301, outage), (400, outage | limit), (800, outage | limit),
                         (1200, outage | limit)):
        m.notifications.report_outages(notices, now)
        await runtime_hass.async_block_till_done()
    assert [c["data"]["tag"].rsplit("_", 1)[1] for c in calls] == ["outage", "limit"]
    assert "Cellar" in calls[0]["message"] and "Cellar" not in calls[1]["message"]
    assert "learned limit" in calls[1]["title"]
