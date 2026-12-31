"""Every language has the same texts, placeholders and defaults."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from custom_components.water_leak_detection.config_flow import EXPERT_SECTIONS
from custom_components.water_leak_detection.duration import human_duration

FOLDER = Path("custom_components/water_leak_detection/translations")
LANGUAGES = ("de", "en", "es", "fr", "it", "pt", "uk")
# Home Assistant only loads exact matches, so these are copies of the European texts.
VARIANTS = {"es-419": "es", "pt-BR": "pt"}


def load(language: str) -> dict:
    return json.loads((FOLDER / f"{language}.json").read_text(encoding="utf-8"))


def flat(node: dict, prefix: str = "") -> dict[str, str]:
    result = {}
    for key, value in node.items():
        if isinstance(value, dict):
            result |= flat(value, f"{prefix}{key}.")
        else:
            result[prefix + key] = value
    return result


def test_all_files_are_known():
    assert {path.stem for path in FOLDER.glob("*.json")} == {*LANGUAGES, *VARIANTS}


@pytest.mark.parametrize(("variant", "language"), VARIANTS.items())
def test_variants_equal_the_european_texts(variant, language):
    assert load(variant) == load(language)


@pytest.mark.parametrize("language", LANGUAGES)
def test_same_texts_placeholders_and_line_breaks(language):
    english, texts = flat(load("en")), flat(load(language))
    assert texts.keys() == english.keys()
    for key, text in texts.items():
        assert text.strip(), key
        for pattern in (r"\{\w+\}", r"\n", r"\*\*"):
            expected = sorted(re.findall(pattern, english[key]))
            assert sorted(re.findall(pattern, text)) == expected, key


@pytest.mark.parametrize("language", LANGUAGES)
def test_common_texts_can_be_filled(language):
    values = dict.fromkeys(("detector", "flow", "volume", "names", "limit"), "x")
    for key, text in load(language)["common"].items():
        assert not re.search(r"[{}]", text.format(**values)), key


@pytest.mark.parametrize(
    ("language", "marker", "off", "on"),
    [
        ("es", "Por defecto: ", "desactivado", "activado"),
        ("fr", "Par défaut\u00a0: ", "désactivé", "activé"),
        ("it", "Predefinito: ", "disattivato", "attivato"),
        ("pt", "Predefinição: ", "desativado", "ativado"),
        ("uk", "Типово: ", "вимкнено", "увімкнено"),
    ],
)
def test_every_expert_setting_names_its_default(language, marker, off, on):
    sections = load(language)["options"]["step"]["expert"]["sections"]
    for name, fields in EXPERT_SECTIONS.items():
        for key, default, _ in fields:
            if isinstance(default, bool):
                shown = on if default else off
            else:
                shown = f"{default:.10g}".replace(".", ",")
            text = sections[name]["data_description"][key]
            assert re.search(re.escape(marker + shown) + r"(?!\d)", text), key


@pytest.mark.parametrize("language", LANGUAGES)
def test_texts_name_controls_as_shown(language):
    data = load(language)
    entities, common = data["entity"], data["common"]
    assert entities["switch"]["use_learned_burst_limit"]["name"] in common["learned_limit_message"]
    menu = data["options"]["step"]["init"]["menu_options"]["notifications"]
    assert menu in data["issues"]["notify_service_missing"]["description"]


@pytest.mark.parametrize(
    ("language", "text"),
    [
        ("es", "1 h 3 min"),
        ("fr", "1 h 3 min"),
        ("it", "1 h 3 min"),
        ("pt-BR", "1 h 3 min"),
        ("uk", "1 год 3 хв"),
        ("nl", "1 hour 3 minutes"),
    ],
)
def test_duration_follows_the_language(language, text):
    assert human_duration(3780, language) == text
