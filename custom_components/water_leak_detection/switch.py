"""Switches for Water Leak Guard."""

from __future__ import annotations

from homeassistant.components.switch import SwitchEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN
from .entity import WaterLeakEntity
from .manager import WaterLeakManager


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up detector and bypass switches."""
    manager: WaterLeakManager = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        [
            SlowLeakDetectionSwitch(manager),
            LowFlowDetectionSwitch(manager),
            HighFlowBypassSwitch(manager),
            LearnedBurstLimitSwitch(manager),
        ]
    )


class SlowLeakDetectionSwitch(WaterLeakEntity, SwitchEntity):
    """Enable or disable Slow Leak detection independently."""

    _attr_translation_key = "slow_leak_detection"
    _attr_icon = "mdi:water-search"

    def __init__(self, manager: WaterLeakManager) -> None:
        super().__init__(manager, "slow_leak_detection")

    @property
    def is_on(self) -> bool:
        return self.manager.engine.settings.slow_enabled

    async def async_turn_on(self, **kwargs) -> None:
        await self.manager.async_set_detector_enabled("slow", True)

    async def async_turn_off(self, **kwargs) -> None:
        await self.manager.async_set_detector_enabled("slow", False)


class LowFlowDetectionSwitch(WaterLeakEntity, SwitchEntity):
    """Enable or disable Low Flow detection independently."""

    _attr_translation_key = "low_flow_detection"
    _attr_icon = "mdi:water-check-outline"

    def __init__(self, manager: WaterLeakManager) -> None:
        super().__init__(manager, "low_flow_detection")

    @property
    def is_on(self) -> bool:
        return self.manager.engine.settings.low_enabled

    async def async_turn_on(self, **kwargs) -> None:
        await self.manager.async_set_detector_enabled("low", True)

    async def async_turn_off(self, **kwargs) -> None:
        await self.manager.async_set_detector_enabled("low", False)


class HighFlowBypassSwitch(WaterLeakEntity, SwitchEntity):
    """Temporarily suppress Slow Leak, Low Flow and High Flow detection."""

    _attr_translation_key = "high_flow_bypass"
    _attr_icon = "mdi:water-off-outline"
    # The countdown changes with every write; the remaining-time sensor records it.
    _unrecorded_attributes = frozenset({"remaining_seconds"})

    def __init__(self, manager: WaterLeakManager) -> None:
        super().__init__(manager, "high_flow_bypass")

    @property
    def is_on(self) -> bool:
        return self.manager.high_flow_bypass_active

    async def async_turn_on(self, **kwargs) -> None:
        await self.manager.async_start_bypass()

    async def async_turn_off(self, **kwargs) -> None:
        await self.manager.async_cancel_bypass()

    @property
    def extra_state_attributes(self):
        return {
            "remaining_seconds": self.manager.bypass_remaining_seconds,
            "finishes_at": self.manager.bypass_until.isoformat()
            if self.manager.bypass_until
            else None,
            "burst_leak_protection_active": True,
        }


class LearnedBurstLimitSwitch(WaterLeakEntity, SwitchEntity):
    """Use the learned Burst limit instead of only trying it out."""

    _attr_translation_key = "use_learned_burst_limit"
    _attr_icon = "mdi:brain"

    def __init__(self, manager: WaterLeakManager) -> None:
        super().__init__(manager, "use_learned_burst_limit")

    @property
    def is_on(self) -> bool:
        return self.manager.learned_burst_enabled

    async def async_turn_on(self, **kwargs) -> None:
        await self.manager.async_set_learned_burst_enabled(True)

    async def async_turn_off(self, **kwargs) -> None:
        await self.manager.async_set_learned_burst_enabled(False)
