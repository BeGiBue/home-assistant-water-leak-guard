"""Water Leak Guard integration."""

from __future__ import annotations

import logging

import probatio
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import translation
from homeassistant.helpers.storage import Store

from .card import async_register_card, async_remove_loader_resource
from .const import (
    ATTR_CONFIG_ENTRY_ID,
    ATTR_DURATION_MINUTES,
    DOMAIN,
    NAME,
    PLATFORMS,
    SERVICE_CANCEL_HIGH_FLOW_BYPASS,
    SERVICE_EXTERNAL_RESET,
    SERVICE_RESET_LEARNING,
    SERVICE_START_HIGH_FLOW_BYPASS,
    STORAGE_KEY_PREFIX,
    STORAGE_VERSION,
)
from .manager import WaterLeakManager
from .repairs import delete_all_repairs
from .websocket import async_register as async_register_websocket

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

_LEGACY_DEFAULT_TITLES = {
    "Home Assistant Water Leak Detection",
    "Water leak detection",
    "Wasserleck-Erkennung",
}


def _service_error(key: str, message: str, **placeholders: str) -> HomeAssistantError:
    """English message for logs and scripts; the UI shows the translated one."""
    return HomeAssistantError(
        message,
        translation_domain=DOMAIN,
        translation_key=key,
        translation_placeholders=placeholders or None,
    )


def _manager_for_call(hass: HomeAssistant, call: ServiceCall) -> WaterLeakManager:
    managers: dict[str, WaterLeakManager] = hass.data.get(DOMAIN, {})
    entry_id = call.data.get(ATTR_CONFIG_ENTRY_ID)
    if entry_id:
        manager = managers.get(entry_id)
        if manager is None:
            raise _service_error(
                "unknown_config_entry",
                f"Unknown Water Leak Guard config entry: {entry_id}",
                entry_id=str(entry_id),
            )
        return manager
    if len(managers) == 1:
        return next(iter(managers.values()))
    if not managers:
        raise _service_error("no_config_entry", "No Water Leak Guard config entry is loaded")
    raise _service_error(
        "config_entry_required",
        "Multiple Water Leak Guard entries are loaded; config_entry_id is required",
    )


async def async_setup(hass: HomeAssistant, _config: dict) -> bool:
    """Set up integration-level actions."""
    hass.data.setdefault(DOMAIN, {})

    async def _start_bypass(call: ServiceCall) -> None:
        manager = _manager_for_call(hass, call)
        duration = call.data.get(ATTR_DURATION_MINUTES)
        await manager.async_start_bypass(float(duration) if duration is not None else None)

    async def _cancel_bypass(call: ServiceCall) -> None:
        manager = _manager_for_call(hass, call)
        await manager.async_cancel_bypass()

    async def _reset_learning(call: ServiceCall) -> None:
        manager = _manager_for_call(hass, call)
        await manager.async_reset_learning()

    async def _acknowledge_event(call: ServiceCall) -> None:
        manager = _manager_for_call(hass, call)
        if not await manager.async_acknowledge_event(
            call.data["event_id"], call.data["recipient_id"], call.data["recipient_token"]
        ):
            raise _service_error(
                "acknowledgement_rejected",
                "Acknowledgement rejected: current recipient, event and Home required",
            )

    async def _external_reset(call: ServiceCall) -> None:
        manager = _manager_for_call(hass, call)
        if not await manager.async_external_reset(dict(call.data)):
            raise _service_error(
                "external_reset_rejected", "External reset rejected or not durably committed"
            )

    async def _request_external_reset(call: ServiceCall) -> None:
        manager = _manager_for_call(hass, call)
        if not await manager.async_request_external_reset_action(
            call.data["source_id"],
            call.data["recipient_id"],
            call.data.get("source_generation"),
            call.data.get("event_id"),
        ):
            raise _service_error(
                "external_reset_action_unavailable",
                "External reset action unavailable or recipient not Home-authorized",
            )

    hass.services.async_register(
        DOMAIN,
        SERVICE_START_HIGH_FLOW_BYPASS,
        _start_bypass,
        schema=probatio.Schema(
            {
                probatio.Optional(ATTR_CONFIG_ENTRY_ID): str,
                probatio.Optional(ATTR_DURATION_MINUTES): probatio.All(
                    probatio.Coerce(float), probatio.Range(min=1, max=1440)
                ),
            }
        ),
    )
    hass.services.async_register(
        DOMAIN,
        SERVICE_CANCEL_HIGH_FLOW_BYPASS,
        _cancel_bypass,
        schema=probatio.Schema({probatio.Optional(ATTR_CONFIG_ENTRY_ID): str}),
    )
    hass.services.async_register(
        DOMAIN,
        SERVICE_EXTERNAL_RESET,
        _external_reset,
        schema=probatio.Schema(
            {
                probatio.Required(field): str
                for field in (
                    "action_kind",
                    ATTR_CONFIG_ENTRY_ID,
                    "source_id",
                    "source_generation",
                    "event_id",
                    "recipient_id",
                    "recipient_token",
                    "reset_nonce",
                )
            }
        ),
    )
    hass.services.async_register(
        DOMAIN,
        "request_external_reset_action",
        _request_external_reset,
        schema=probatio.Schema(
            {
                probatio.Required(ATTR_CONFIG_ENTRY_ID): str,
                probatio.Required("source_id"): str,
                probatio.Required("recipient_id"): str,
                probatio.Optional("source_generation"): str,
                probatio.Optional("event_id"): str,
            }
        ),
    )
    hass.services.async_register(
        DOMAIN,
        "acknowledge_event",
        _acknowledge_event,
        schema=probatio.Schema(
            {
                probatio.Optional(ATTR_CONFIG_ENTRY_ID): str,
                probatio.Required("event_id"): str,
                probatio.Required("recipient_id"): str,
                probatio.Required("recipient_token"): str,
            }
        ),
    )
    hass.services.async_register(
        DOMAIN,
        SERVICE_RESET_LEARNING,
        _reset_learning,
        schema=probatio.Schema({probatio.Optional(ATTR_CONFIG_ENTRY_ID): str}),
    )
    async_register_websocket(hass)
    await async_register_card(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up one configured water meter."""
    if entry.title == NAME or entry.title in _LEGACY_DEFAULT_TITLES:
        translations = await translation.async_get_translations(
            hass,
            hass.config.language,
            "title",
            [DOMAIN],
        )
        localized_title = translations.get(f"component.{DOMAIN}.title", NAME)
        if localized_title != entry.title:
            hass.config_entries.async_update_entry(entry, title=localized_title)

    manager = WaterLeakManager(hass, entry)
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = manager
    try:
        await manager.async_setup()
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    except BaseException:
        # Roll back manager-owned listeners/tasks even if HA aborts setup midway.
        try:
            await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
        except Exception:
            _LOGGER.exception("Platform rollback failed for %s", entry.entry_id)
        try:
            await manager.async_unload(save=False)
        except Exception:
            _LOGGER.exception("Manager rollback failed for %s", entry.entry_id)
        finally:
            hass.data[DOMAIN].pop(entry.entry_id, None)
        raise
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    return True


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Apply options live; source changes use the explicit reconfigure reload."""
    manager = hass.data.get(DOMAIN, {}).get(entry.entry_id)
    if manager is None or manager.closed:
        return
    if manager.flow_entity_id != entry.data.get("flow_entity") or (
        manager.total_entity_id != (entry.data.get("total_entity") or None)
    ):
        return
    if not manager.options_applied(entry):
        # Options the manager changed itself are already applied and persisted.
        await manager.async_apply_options()
    await manager.async_refresh()
    await manager.notifications.async_retry_pending()


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a configured water meter."""
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    manager: WaterLeakManager = hass.data[DOMAIN].pop(entry.entry_id)
    await manager.async_unload()
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Remove saved state and notices, and the card resource with the last entry."""
    await Store(hass, STORAGE_VERSION, f"{STORAGE_KEY_PREFIX}.{entry.entry_id}").async_remove()
    delete_all_repairs(hass, entry.entry_id)
    if not any(
        other.entry_id != entry.entry_id for other in hass.config_entries.async_entries(DOMAIN)
    ):
        await async_remove_loader_resource(hass)
