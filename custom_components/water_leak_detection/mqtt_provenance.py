"""Fail-closed physical MQTT evidence, independent of HA reception timestamps.

The HA MQTT adapter exposes the original state-topic message in its bounded debug
queue. This is a read-only, version-tested bridge; missing adapter data never falls
back to treating reception/force_update as proof of a physical measurement.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping

from .validation import parse_datetime

MAX_MEASUREMENT_DELIVERY_AGE_SECONDS = 300
MAX_MEASUREMENT_FUTURE_SKEW_SECONDS = 2
MAX_PAYLOAD_BYTES = 65536
DUPLICATE = "duplicate_measurement"
REPLAYED = "replayed_or_out_of_order_measurement"
_CLOCK_REASONS = {
    "future_measurement",
    "stale_measurement",
    "pre_startup_measurement",
    "out_of_order_original_message",
    REPLAYED,
}
_TEMPLATE_FIELD = re.compile(r"\bvalue_json\.([A-Za-z_]\w*)")


def _measurement_fields(config: Mapping) -> set[str]:
    """Return the payload fields the sensor renders; empty when not statically known."""
    template = config.get("value_template")
    source = getattr(template, "template", template)
    return set(_TEMPLATE_FIELD.findall(source)) if isinstance(source, str) else set()


def original_time_missing(hass, entity_id) -> bool:
    """Whether the latest telegram of an MQTT sensor provably has no usable time."""
    data = hass.data.get("mqtt")
    info = getattr(data, "debug_info_entities", {}).get(entity_id, {})
    component = hass.data.get("sensor")
    entity = component.get_entity(entity_id) if hasattr(component, "get_entity") else None
    config = getattr(entity, "_config", {})
    topic = config.get("state_topic") if isinstance(config, Mapping) else None
    messages = info.get("subscriptions", {}).get(topic, {}).get("messages", ())
    if not messages:
        return False  # Nothing received yet: unknown, so no warning.
    try:
        raw = json.loads(messages[-1].payload)
    except ValueError, TypeError, UnicodeError:
        return True
    return not isinstance(raw, dict) or parse_datetime(raw.get("timestamp")) is None


class MqttProvenance:
    """Durable per-generation strictly increasing original measurement timestamp."""

    def __init__(self, generation: str) -> None:
        self.generation = generation
        self.timestamp = None
        self.sequence = None
        self.observed = None
        self.started_at = None
        self._startup_bound = False
        self.reason = "awaiting_original_measurement"

    def restore(self, raw) -> None:
        if isinstance(raw, dict) and raw.get("source_generation") == self.generation:
            self.timestamp = parse_datetime(raw.get("measurement_timestamp"))
            self.started_at = parse_datetime(raw.get("admission_since"))
            seq = raw.get("telegram_id")
            self.sequence = seq if type(seq) is int and 0 <= seq < 2**63 else None

    def to_dict(self) -> dict:
        return {
            "source_generation": self.generation,
            "measurement_timestamp": self.timestamp.isoformat() if self.timestamp else None,
            "telegram_id": self.sequence,
            "admission_since": self.started_at.isoformat() if self.started_at else None,
        }

    def bind_startup(self, started_at) -> None:
        """Bind after restore, preserving stricter persisted/F15 boundaries."""
        if not self._startup_bound:
            self.started_at = max(self.started_at, started_at) if self.started_at else started_at
            self._startup_bound = True

    def validate(self, hass, entity_id, state, now):
        """Return a new provenance marker or refuse all consumption/reset credit."""
        self.observed = None
        if not self._startup_bound:
            # Reception can follow the physical timestamp by normal transport
            # latency. Only the manager knows the actual startup/rebind boundary.
            self.reason = "startup_not_initialized"
            return None
        component = hass.data.get("sensor")
        entity = component.get_entity(entity_id) if hasattr(component, "get_entity") else None
        config = getattr(entity, "_config", {})
        if not isinstance(config, Mapping):
            self.reason = "unsupported_mqtt_adapter"
            return None
        topic = config.get("state_topic")
        data = hass.data.get("mqtt")
        info = getattr(data, "debug_info_entities", {}).get(entity_id, {})
        messages = info.get("subscriptions", {}).get(topic, {}).get("messages", ())
        self.reason = "original_measurement_missing"
        if not messages:
            return None
        msg = messages[-1]
        if msg.topic != topic or msg.retain:
            self.reason = "retained_or_unbound_message"
            return None
        payload = msg.payload
        if not isinstance(payload, (str, bytes)) or len(payload) > MAX_PAYLOAD_BYTES:
            return None
        try:
            raw = json.loads(payload)
        except ValueError, TypeError, UnicodeError:
            return None
        stamp = parse_datetime(raw.get("timestamp")) if isinstance(raw, dict) else None
        self.observed = stamp
        # Invalid/template-suppressed packets are still observed by MQTT. An
        # older valid value must not outrun a newer original frame in that queue.
        for earlier in messages:
            if earlier is msg or earlier.retain or earlier.topic != topic:
                continue
            body = earlier.payload
            if not isinstance(body, (str, bytes)) or len(body) > MAX_PAYLOAD_BYTES:
                continue
            try:
                record = json.loads(body)
            except ValueError, TypeError, UnicodeError:
                continue
            observed = parse_datetime(record.get("timestamp")) if isinstance(record, dict) else None
            if (
                stamp is not None
                and observed is not None
                and observed > stamp
                and (observed - now).total_seconds() <= MAX_MEASUREMENT_FUTURE_SKEW_SECONDS
            ):
                self.reason = "out_of_order_original_message"
                return None
        if stamp is None:
            return None
        # A template may render the previous state for a telegram without this
        # field. A new timestamp must not turn that old value into a measurement.
        fields = _measurement_fields(config)
        if fields and not fields.intersection(raw):
            self.reason = "measurement_field_missing"
            return None
        if stamp < self.started_at:
            self.reason = "pre_startup_measurement"
            return None
        # Match the actual MQTT entity rendering; an unrelated HA state write is
        # not a measurement even when it happens to share a numerical flow.
        try:
            # Sensor.state includes HA unit conversion; native_value does not.
            rendered = entity.state
        except AttributeError, TypeError, ValueError:
            rendered = None
        if rendered is None or str(rendered) != state.state:
            self.reason = "unbound_rendered_state"
            return None
        seq = raw.get("telegram_id")
        if "telegram_id" in raw and not (type(seq) is int and 0 <= seq < 2**63):
            self.reason = "invalid_original_identity"
            return None
        seq = seq if type(seq) is int and 0 <= seq < 2**63 else None
        same_time_new_frame = (
            stamp == self.timestamp
            and seq is not None
            and self.sequence is not None
            and seq > self.sequence
        )
        if self.timestamp is not None and (
            stamp < self.timestamp or (stamp == self.timestamp and not same_time_new_frame)
        ):
            same = stamp == self.timestamp and seq == self.sequence
            self.reason = DUPLICATE if same else REPLAYED
            return None
        age = (now - stamp).total_seconds()
        if age < -MAX_MEASUREMENT_FUTURE_SKEW_SECONDS:
            self.reason = "future_measurement"
            return None
        if age > MAX_MEASUREMENT_DELIVERY_AGE_SECONDS:
            self.reason = "stale_measurement"
            return None
        self.reason = "verified_original_measurement"
        return stamp, seq

    def follows_corrected_clock(self, now, wall) -> bool:
        """Whether the rejected original only fits the host clock after a correction.

        ``now`` continues the clock the measurements were accepted on, ``wall`` is
        the current system clock. An independent sender keeps fitting ``now``.
        """
        if self.reason not in _CLOCK_REASONS or self.observed is None:
            return False
        if abs((wall - now).total_seconds()) <= MAX_MEASUREMENT_FUTURE_SKEW_SECONDS:
            return False
        age = (wall - self.observed).total_seconds()
        return (
            -MAX_MEASUREMENT_FUTURE_SKEW_SECONDS <= age <= MAX_MEASUREMENT_DELIVERY_AGE_SECONDS
            and abs(age) < abs((now - self.observed).total_seconds())
        )

    def rebind_clock(self, wall) -> None:
        """Start over on the corrected clock; earlier originals stay excluded."""
        self.timestamp = None
        self.sequence = None
        self.started_at = wall

    def commit(self, marker) -> None:
        self.timestamp, self.sequence = marker

    def interrupt(self, now) -> None:
        """An exclusion boundary is not evidence; require post-outage originals."""
        self.started_at = max(self.started_at, now) if self.started_at else now
