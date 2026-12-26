"""Rolling adaptive learning for normal household water flow."""

from __future__ import annotations

import json
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from hashlib import sha256
from math import ceil, isfinite
from typing import Any

from .validation import nonnegative_float, parse_datetime

# Learned Burst limit: above every normal peak, never above the configured limit.
LEARNED_BURST_MIN_DAYS = 14
LEARNED_BURST_FLOOR_LPH = 1500.0
# Days without a trial alarm before the learned limit switches itself on.
LEARNED_BURST_TRIAL_DAYS = 14
LEARNED_BURST_USUAL_FACTOR = 1.8
LEARNED_BURST_PEAK_FACTOR = 1.3


class LearningConfidence(StrEnum):
    """Confidence state for the adaptive model."""

    INSUFFICIENT = "insufficient"
    LEARNING = "learning"
    RELIABLE = "reliable"


@dataclass(slots=True, frozen=True)
class LearningSample:
    """One completed, non-suspicious water-use episode."""

    timestamp: datetime
    peak_lph: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "timestamp": self.timestamp.isoformat(),
            "peak_lph": self.peak_lph,
        }


@dataclass(slots=True, frozen=True)
class LearningSnapshot:
    """Current rolling learning result."""

    learned_max_lph: float | None
    short_reference_lph: float | None
    long_reference_lph: float | None
    sample_count: int
    coverage_days: int
    age_days: int
    window_days: int
    confidence: LearningConfidence


@dataclass(slots=True)
class _Episode:
    """In-progress water-use episode; never persisted as normal evidence."""

    started_at: datetime
    peak_lph: float
    excluded: bool = False
    quiet_since: datetime | None = None


class AdaptiveFlowLearner:
    """Learn a robust rolling normal peak from completed safe episodes."""

    def __init__(
        self,
        *,
        window_days: int = 30,
        quiet_flow_lph: float = 1.0,
        quiet_seconds: float = 120.0,
    ) -> None:
        self.window_days = max(7, int(window_days))
        self.quiet_flow_lph = max(0.0, float(quiet_flow_lph))
        self.quiet_seconds = max(10.0, float(quiet_seconds))
        self.samples: list[LearningSample] = []
        self._episode: _Episode | None = None
        self._clock_utc: datetime | None = None
        self._clock_runtime: datetime | None = None
        self._rollback_samples: set[str] = set()
        self._clear_burst_reference()

    def _clear_burst_reference(self) -> None:
        # Peaks above the High threshold are complete only since this moment.
        self.peaks_since: datetime | None = None
        # Kept while learning pauses (e.g. holidays), replaced by the next reliable one.
        self.burst_reference_lph: float | None = None
        # Part of the learned state: after a reset or a new meter it is on trial again.
        self.burst_enabled = False
        self.burst_auto_enabled_at: datetime | None = None
        self.burst_switched_off = False  # By the user: never switch it on again by itself.
        self.trial_since: datetime | None = None
        self.trial_count = 0
        self.trial_peak_lph = 0.0  # Highest flow during a trial alarm.
        self.trial_limit_lph = 0.0  # Loosest limit on trial: the only one it proves.
        self.trial_last: datetime | None = None

    @property
    def burst_reference_from(self) -> datetime | None:
        """Earliest moment a learned Burst limit may exist."""
        if self.peaks_since is None:
            return None
        return self.peaks_since + timedelta(days=LEARNED_BURST_MIN_DAYS)

    def update_burst_reference(self, now: datetime, confirmed_peak_lph: float | None) -> None:
        """Derive the learned Burst limit from enough complete normal days."""
        if self.burst_reference_from is None or now < self.burst_reference_from:
            return
        snapshot = self.snapshot(now)
        if (
            snapshot.confidence is not LearningConfidence.RELIABLE
            or snapshot.learned_max_lph is None
        ):
            return
        peak = max(*(sample.peak_lph for sample in self.samples), confirmed_peak_lph or 0.0)
        reference = max(
            snapshot.learned_max_lph * LEARNED_BURST_USUAL_FACTOR,
            peak * LEARNED_BURST_PEAK_FACTOR,
        )
        if self.burst_enabled:
            # A tighter limit would act without having been on trial.
            reference = max(reference, self.burst_reference_lph or 0.0)
        self.burst_reference_lph = reference

    def restart_trial(self, now: datetime | None) -> None:
        """Begin counting anew; None while nothing is on trial."""
        self.trial_since = now
        self.trial_count = 0
        self.trial_peak_lph = 0.0
        self.trial_limit_lph = 0.0

    def set_burst_enabled(self, enabled: bool, now: datetime) -> None:
        """Put the learned limit into effect or back on trial."""
        if self.burst_enabled and not enabled:
            self.restart_trial(now)
        self.burst_switched_off = not enabled
        self.burst_enabled = enabled
        self.burst_auto_enabled_at = None

    @property
    def burst_enables_from(self) -> datetime | None:
        """Earliest moment the limit switches itself on; None if it never does."""
        if self.trial_since is None or self.burst_enabled or self.burst_switched_off:
            return None
        start = max(self.trial_since, self.trial_last or self.trial_since)
        return start + timedelta(days=LEARNED_BURST_TRIAL_DAYS)

    def enable_burst_after_trial(self, now: datetime) -> bool:
        """Switch the limit on after enough days of normal use without a trial alarm."""
        due = self.burst_enables_from
        if due is None or now < due:
            return False
        start = due - timedelta(days=LEARNED_BURST_TRIAL_DAYS)
        used = {s.timestamp.date() for s in self.samples if s.timestamp >= start}
        if len(used) < self._reliable_days:
            return False  # An empty house or a silent meter proves nothing.
        self.burst_reference_lph = max(self.burst_reference_lph or 0.0, self.trial_limit_lph)
        self.set_burst_enabled(True, now)
        self.burst_auto_enabled_at = now
        return True

    @property
    def _reliable_days(self) -> int:
        return min(14, max(7, self.window_days // 2))

    def record_trial_alarm(self, now: datetime) -> None:
        """Count an alarm the learned limit would have raised."""
        self.trial_count += 1
        self.trial_last = now

    def update_window(self, window_days: int, now: datetime) -> None:
        """Change the rolling window while retaining still-valid samples."""
        self.window_days = max(7, int(window_days))
        self._prune(now)

    def observe(
        self,
        now: datetime,
        flow_lph: float,
        *,
        runtime_now: datetime | None = None,
        suspicious: bool,
        high_flow_bypassed: bool,
    ) -> bool:
        """Observe a flow sample.

        Returns True when the learned sample set changed.
        """
        timing = now if runtime_now is None else runtime_now
        if runtime_now is not None:
            self.observe_clock(now, runtime_now)
        self.peaks_since = self.peaks_since or now
        flow = max(0.0, float(flow_lph))
        changed = self._prune(now)

        if self._episode is None:
            if flow >= self.quiet_flow_lph:
                self._episode = _Episode(
                    started_at=timing,
                    peak_lph=flow,
                    excluded=suspicious or high_flow_bypassed,
                )
            return changed

        episode = self._episode
        episode.peak_lph = max(episode.peak_lph, flow)
        if suspicious or high_flow_bypassed:
            episode.excluded = True

        if flow < self.quiet_flow_lph:
            episode.quiet_since = episode.quiet_since or timing
            quiet_elapsed = (timing - episode.quiet_since).total_seconds()
            if quiet_elapsed >= self.quiet_seconds:
                if not episode.excluded and episode.peak_lph > 0:
                    self.samples.append(LearningSample(timestamp=now, peak_lph=episode.peak_lph))
                    changed = True
                self._episode = None
        else:
            episode.quiet_since = None

        return changed

    def suspend_current_episode(self) -> None:
        """Discard incomplete normal evidence at any unsafe observation boundary."""
        self._episode = None

    def reset(self) -> None:
        """Clear only the independent rolling channel and its F15 context."""
        self.samples.clear()
        self._episode = None
        self._rollback_samples.clear()
        self._clear_burst_reference()
        self._clock_utc = None
        self._clock_runtime = None

    def snapshot(self, now: datetime, below_lph: float | None = None) -> LearningSnapshot:
        """Return robust references and confidence, optionally of lower peaks only."""
        self._prune(now)
        samples = [
            sample
            for sample in self.samples
            if below_lph is None or sample.peak_lph < below_lph
        ]
        peaks = [sample.peak_lph for sample in samples]
        short_cutoff = now - timedelta(days=min(7, self.window_days))
        short_peaks = [
            sample.peak_lph for sample in samples if sample.timestamp >= short_cutoff
        ]

        long_ref = _percentile(peaks, 0.95)
        short_ref = _percentile(short_peaks, 0.95)

        learned: float | None
        if long_ref is None:
            learned = None
        elif short_ref is None:
            learned = long_ref
        else:
            # Short-term behavior gets more weight for seasonal adaptation while
            # the long-term reference prevents abrupt drops.
            weighted = (0.65 * short_ref) + (0.35 * long_ref)
            learned = max(weighted, long_ref * 0.85)

        coverage_dates = {sample.timestamp.date() for sample in samples}
        coverage_days = len(coverage_dates)
        age_days = 0
        if samples:
            age_days = max(
                1,
                int(
                    (now - min(sample.timestamp for sample in samples)).total_seconds()
                    // 86400
                )
                + 1,
            )

        sample_count = len(samples)
        if sample_count < 5 or coverage_days < 3:
            confidence = LearningConfidence.INSUFFICIENT
        elif sample_count < 20 or coverage_days < self._reliable_days:
            confidence = LearningConfidence.LEARNING
        else:
            confidence = LearningConfidence.RELIABLE

        return LearningSnapshot(
            learned_max_lph=learned,
            short_reference_lph=short_ref,
            long_reference_lph=long_ref,
            sample_count=sample_count,
            coverage_days=coverage_days,
            age_days=age_days,
            window_days=self.window_days,
            confidence=confidence,
        )

    def observe_clock(self, now: datetime, runtime_now: datetime) -> None:
        """Record rollback evidence only for samples admitted before the correction."""
        if self._clock_utc is not None and self._clock_runtime is not None:
            expected = self._clock_utc + (runtime_now - self._clock_runtime)
            # datetime resolution is one microsecond; one millisecond suppresses
            # clock-read/numeric jitter while reliably detecting a 0.5 s step.
            if now < expected - timedelta(milliseconds=1):
                self._rollback_samples.update(
                    _fingerprint(sample) for sample in self.samples if sample.timestamp > now
                )
        self._clock_utc = now
        self._clock_runtime = runtime_now
        self._trim_clock_context(now)

    def _trim_clock_context(self, now: datetime) -> None:
        """Drop identities after UTC catches up or the corresponding sample is pruned."""
        self._rollback_samples.intersection_update(
            _fingerprint(sample) for sample in self.samples if sample.timestamp > now
        )

    def to_dict(
        self, *, now: datetime | None = None, runtime_now: datetime | None = None
    ) -> dict[str, Any]:
        """Serialize Rolling only; High provenance belongs exclusively to LT."""
        if now is not None and runtime_now is not None:
            self.observe_clock(now, runtime_now)
        result: dict[str, Any] = {
            "samples": [sample.to_dict() for sample in self.samples],
            "peaks_since": _iso(self.peaks_since),
            "burst_reference_lph": self.burst_reference_lph,
            "burst_enabled": self.burst_enabled,
            "burst_auto_enabled_at": _iso(self.burst_auto_enabled_at),
            "burst_switched_off": self.burst_switched_off,
            "trial_since": _iso(self.trial_since),
            "trial_count": self.trial_count,
            "trial_peak_lph": self.trial_peak_lph,
            "trial_limit_lph": self.trial_limit_lph,
            "trial_last": _iso(self.trial_last),
        }
        future = [
            sample
            for sample in self.samples
            if now is not None
            and now < sample.timestamp <= now + timedelta(days=1)
            and _fingerprint(sample) in self._rollback_samples
        ]
        if future:
            result["clock_rollback"] = {
                "observed_at": now.isoformat(),
                "valid_until": max(sample.timestamp for sample in future).isoformat(),
                "fingerprints": sorted(_fingerprint(sample) for sample in future),
            }
        return result

    def restore(self, raw: Any, now: datetime) -> None:
        """Restore valid admitted samples."""
        if not isinstance(raw, dict):
            return
        self.peaks_since = parse_datetime(raw.get("peaks_since"))
        if self.peaks_since is not None:
            reference = nonnegative_float(raw.get("burst_reference_lph"))
            self.trial_since = parse_datetime(raw.get("trial_since"))
            if reference:
                self.burst_reference_lph = reference
                self.burst_enabled = raw.get("burst_enabled") is True
                self.burst_auto_enabled_at = parse_datetime(raw.get("burst_auto_enabled_at"))
            self.burst_switched_off = raw.get("burst_switched_off") is True
            self.trial_count = int(nonnegative_float(raw.get("trial_count")) or 0)
            self.trial_peak_lph = nonnegative_float(raw.get("trial_peak_lph")) or 0.0
            self.trial_limit_lph = nonnegative_float(raw.get("trial_limit_lph")) or 0.0
            self.trial_last = parse_datetime(raw.get("trial_last"))
        samples = raw.get("samples", [])
        if not isinstance(samples, list):
            samples = []

        valid_until = now
        fingerprints: Counter[str] = Counter()
        context = raw.get("clock_rollback")
        if isinstance(context, dict):
            try:
                observed_at = datetime.fromisoformat(context["observed_at"])
                admitted_until = datetime.fromisoformat(context["valid_until"])
                identities = context.get("fingerprints")
                if (
                    observed_at.tzinfo is not None
                    and admitted_until.tzinfo is not None
                    and observed_at <= now < admitted_until
                    and admitted_until - observed_at <= timedelta(days=1)
                    and isinstance(identities, list)
                    and len(identities) <= len(samples)
                    and all(
                        isinstance(identity, str)
                        and len(identity) == 64
                        and all(char in "0123456789abcdef" for char in identity)
                        for identity in identities
                    )
                ):
                    valid_until = admitted_until
                    fingerprints = Counter(identities)
            except KeyError, TypeError, ValueError:
                pass

        restored: list[LearningSample] = []
        for item in samples:
            if not isinstance(item, dict):
                continue
            timestamp_raw = item.get("timestamp")
            peak_raw = item.get("peak_lph")
            if not isinstance(timestamp_raw, str):
                continue
            try:
                timestamp = datetime.fromisoformat(timestamp_raw)
                peak = float(peak_raw)
            except TypeError, ValueError:
                continue
            sample = LearningSample(timestamp=timestamp, peak_lph=peak)
            if (
                timestamp.tzinfo is not None
                and isfinite(peak)
                and peak > 0
                and timestamp <= valid_until
                and (timestamp <= now or fingerprints[_fingerprint(sample)] > 0)
            ):
                restored.append(sample)
                if timestamp > now:
                    fingerprints[_fingerprint(sample)] -= 1
        self.samples = restored
        self._episode = None
        self._rollback_samples = set(fingerprints)
        self._prune(now)

    def _prune(self, now: datetime) -> bool:
        cutoff = now - timedelta(days=self.window_days)
        before = len(self.samples)
        self.samples = [sample for sample in self.samples if sample.timestamp >= cutoff]
        self._trim_clock_context(now)
        return len(self.samples) != before


def learned_burst_limit(
    reference_lph: float | None, *, configured_lph: float, high_lph: float
) -> float | None:
    """Return the learned Burst limit; it only ever tightens the configured one."""
    if reference_lph is None:
        return None
    limit = max(LEARNED_BURST_FLOOR_LPH, high_lph * 1.10, reference_lph)
    return min(configured_lph, ceil(limit / 10) * 10.0)


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value is not None else None


def _fingerprint(sample: LearningSample) -> str:
    """Bind permission to all persisted semantic fields, never just a time range."""
    payload = json.dumps(
        {"timestamp": sample.timestamp.isoformat(), "peak_lph": float(sample.peak_lph)},
        sort_keys=True,
        separators=(",", ":"),
        allow_nan=False,
    )
    return sha256(payload.encode()).hexdigest()


def _percentile(values: list[float], quantile: float) -> float | None:
    """Return a linearly interpolated percentile without external dependencies."""
    if not values:
        return None
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    position = (len(ordered) - 1) * quantile
    lower = int(position)
    upper = min(lower + 1, len(ordered) - 1)
    fraction = position - lower
    return ordered[lower] + (ordered[upper] - ordered[lower]) * fraction
