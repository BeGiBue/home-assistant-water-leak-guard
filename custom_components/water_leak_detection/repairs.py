"""Idempotent post-commit legacy-learning repair reconciliation."""

from __future__ import annotations

import voluptuous as vol
from homeassistant.components.repairs import RepairsFlow
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResult
from homeassistant.helpers import issue_registry as ir

from .const import DOMAIN
from .storage import LEGACY_MIGRATION_ID


def reconcile_legacy_repair(hass, entry, marker) -> None:
    """A stable registry ID preserves dismissal, including after a partial crash."""
    if not isinstance(marker, dict) or marker.get("legacy_learning_quarantined") is not True:
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        f"{entry.entry_id}_{LEGACY_MIGRATION_ID}",
        is_fixable=True,
        is_persistent=True,
        severity=ir.IssueSeverity.WARNING,
        translation_key="legacy_learning_quarantined",
        translation_placeholders={"name": entry.title},
        data={"entry_id": entry.entry_id},
    )


class LegacyLearningQuarantineRepairFlow(RepairsFlow):
    """Let the operator delete the quarantine marker after reading the hint.

    The legacy learning samples themselves were already discarded during the
    one-time migration; only the persisted marker keeps this repair alive.
    Confirmation removes that marker atomically, so the repair cannot return.
    """

    def __init__(self, entry_id: str | None) -> None:
        self._entry_id = entry_id

    async def async_step_init(self, user_input: dict | None = None) -> FlowResult:
        return await self.async_step_confirm()

    async def async_step_confirm(self, user_input: dict | None = None) -> FlowResult:
        manager = self.hass.data.get(DOMAIN, {}).get(self._entry_id)
        if manager is None:
            return self.async_abort(reason="entry_not_loaded")
        if user_input is not None:
            try:
                await manager.async_clear_legacy_learning_quarantine()
            except Exception:  # noqa: BLE001 - keep the repair, report failure in the UI
                return self.async_abort(reason="clear_failed")
            return self.async_create_entry(data={})
        return self.async_show_form(
            step_id="confirm",
            data_schema=vol.Schema({}),
            description_placeholders={"name": manager.entry.title},
        )


async def async_create_fix_flow(
    hass: HomeAssistant, issue_id: str, data: dict | None
) -> RepairsFlow:
    """Home Assistant repairs platform entry point."""
    if issue_id.endswith(f"_{LEGACY_MIGRATION_ID}"):
        entry_id = (data or {}).get("entry_id") or issue_id.removesuffix(
            f"_{LEGACY_MIGRATION_ID}"
        )
        return LegacyLearningQuarantineRepairFlow(entry_id)
    raise ValueError(f"Unknown fixable repair issue: {issue_id}")


def reconcile_mqtt_reports_repair(hass, entry, warning: bool) -> None:
    """Require actual repeated MQTT reports; never synthesize them from ticks."""
    issue_id = f"{entry.entry_id}_mqtt_identical_reports"
    if not warning:
        ir.async_delete_issue(hass, DOMAIN, issue_id)
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id,
        is_fixable=False,
        is_persistent=False,
        severity=ir.IssueSeverity.WARNING,
        translation_key="mqtt_identical_reports",
        translation_placeholders={"entity_id": entry.data["flow_entity"]},
    )


def reconcile_mqtt_provenance_repair(hass, entry, rejected: bool) -> None:
    """A blocked stream needs upstream origin data, never synthetic zero reports."""
    issue_id = f"{entry.entry_id}_mqtt_measurement_provenance"
    if not rejected:
        ir.async_delete_issue(hass, DOMAIN, issue_id)
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id,
        is_fixable=False,
        is_persistent=False,
        severity=ir.IssueSeverity.ERROR,
        translation_key="mqtt_measurement_provenance",
        translation_placeholders={"entity_id": entry.data["flow_entity"]},
    )


def reconcile_overdue_repair(hass, entry, overdue: bool) -> None:
    """No measurement for a long time: a leak would go unnoticed."""
    issue_id = f"{entry.entry_id}_measurement_overdue"
    if not overdue:
        ir.async_delete_issue(hass, DOMAIN, issue_id)
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id,
        is_fixable=False,
        is_persistent=False,
        severity=ir.IssueSeverity.WARNING,
        translation_key="measurement_overdue",
        translation_placeholders={"entity_id": entry.data["flow_entity"]},
    )


def reconcile_external_offline_repair(hass, entry, names: tuple[str, ...]) -> None:
    """These external leak sensors cannot report a leak."""
    issue_id = f"{entry.entry_id}_external_sensor_offline"
    if not names:
        ir.async_delete_issue(hass, DOMAIN, issue_id)
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id,
        is_fixable=False,
        is_persistent=False,
        severity=ir.IssueSeverity.WARNING,
        translation_key="external_sensor_offline",
        translation_placeholders={"names": ", ".join(names)},
    )


def reconcile_missing_notify_repair(hass, entry, names: tuple[str, ...]) -> None:
    """Alarms cannot reach these recipients."""
    issue_id = f"{entry.entry_id}_notify_service_missing"
    if not names:
        ir.async_delete_issue(hass, DOMAIN, issue_id)
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id,
        is_fixable=False,
        is_persistent=False,
        severity=ir.IssueSeverity.WARNING,
        translation_key="notify_service_missing",
        translation_placeholders={"names": ", ".join(names)},
    )


def delete_all_repairs(hass, entry_id: str) -> None:
    """Remove every notice of a deleted entry."""
    for domain, issue_id in tuple(ir.async_get(hass).issues):
        if domain == DOMAIN and issue_id.startswith(f"{entry_id}_"):
            ir.async_delete_issue(hass, DOMAIN, issue_id)


def reconcile_storage_repair(hass, entry, failed: bool) -> None:
    """Detection continues without a disk, but alarms would not survive a restart."""
    issue_id = f"{entry.entry_id}_runtime_storage_failed"
    if not failed:
        ir.async_delete_issue(hass, DOMAIN, issue_id)
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id,
        is_fixable=False,
        is_persistent=False,
        severity=ir.IssueSeverity.ERROR,
        translation_key="runtime_storage_failed",
        translation_placeholders={"name": entry.title},
    )


def reconcile_runtime_recovery(hass, entry, required: bool) -> None:
    """A safety quarantine needs operator recovery, never an automatic reset."""
    issue_id = f"{entry.entry_id}_runtime_safety_recovery"
    if not required:
        ir.async_delete_issue(hass, DOMAIN, issue_id)
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id,
        is_fixable=False,
        is_persistent=True,
        severity=ir.IssueSeverity.ERROR,
        translation_key="runtime_safety_recovery",
        translation_placeholders={"name": entry.title},
    )
