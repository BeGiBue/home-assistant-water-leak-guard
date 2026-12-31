"""Human duration display; seconds remain the automation sensor's numeric state."""

from math import isfinite

# Singular and plural per unit. Unit symbols need no plural forms.
_UNITS = {
    "de": [("Sekunde", "Sekunden"), ("Minute", "Minuten"), ("Stunde", "Stunden"), ("Tag", "Tage")],
    "en": [("second", "seconds"), ("minute", "minutes"), ("hour", "hours"), ("day", "days")],
    "es": [("s", "s"), ("min", "min"), ("h", "h"), ("d", "d")],
    "fr": [("s", "s"), ("min", "min"), ("h", "h"), ("j", "j")],
    "it": [("s", "s"), ("min", "min"), ("h", "h"), ("g", "g")],
    "pt": [("s", "s"), ("min", "min"), ("h", "h"), ("d", "d")],
    "uk": [("с", "с"), ("хв", "хв"), ("год", "год"), ("дн.", "дн.")],
}


def human_duration(seconds: float, language: str = "en") -> str:
    if not isfinite(seconds) or seconds < 0:
        seconds = 0
    seconds = int(seconds)
    names = _UNITS.get(language.split("-")[0], _UNITS["en"])
    if seconds < 60:
        parts = [(seconds, 0)]
    elif seconds < 3600:
        parts = [(seconds // 60, 1)]
    elif seconds < 86400:
        parts = [(seconds // 3600, 2), (seconds % 3600 // 60, 1)]
    else:
        parts = [(seconds // 86400, 3), (seconds % 86400 // 3600, 2)]
    return " ".join(
        f"{value} {names[unit][0 if value == 1 else 1]}"
        for value, unit in parts
        if value or seconds == 0
    )
