"""The web app's theme, converted for Tkinter.

Values are copied from `frontend/lib/theme/globals.css`; a test fails if they
drift apart.
"""

import math
import subprocess

LIGHT = {
    "background": (0.9834, 0.0028, 308.4288),
    "foreground": (0.2855, 0.0237, 311.0579),
    "card": (1.0000, 0, 0),
    "primary": (0.4685, 0.1522, 301.7014),
    "primary-foreground": (1.0000, 0, 0),
    "secondary": (0.4942, 0.1693, 276.2992),
    "secondary-foreground": (1.0000, 0, 0),
    "accent": (0.6070, 0.1984, 353.2048),
    "accent-foreground": (1.0000, 0, 0),
    "muted": (0.9674, 0.0013, 286.3752),
    "muted-foreground": (0.5517, 0.0138, 285.9385),
    "border": (0.9197, 0.0040, 286.3202),
    "destructive": (0.6368, 0.2078, 25.3313),
}

DARK = {
    "background": (0.1634, 0.0089, 307.8591),
    "foreground": (0.9775, 0.0028, 308.4286),
    "card": (0.2103, 0.0059, 285.8852),
    "primary": (0.7358, 0.1394, 299.7803),
    "primary-foreground": (0.1947, 0.0674, 299.8714),
    "secondary": (0.4504, 0.2265, 284.8942),
    "secondary-foreground": (0.9700, 0.0156, 2.6637),
    "accent": (0.7565, 0.1430, 355.9044),
    "accent-foreground": (0.2136, 0.0591, 355.8832),
    "muted": (0.2363, 0.0057, 285.9564),
    "muted-foreground": (0.7118, 0.0129, 286.0665),
    "border": (0.2951, 0.0090, 285.8368),
    "destructive": (0.6368, 0.2078, 25.3313),
}


def oklch_to_hex(lightness: float, chroma: float, hue: float) -> str:
    a = chroma * math.cos(math.radians(hue))
    b = chroma * math.sin(math.radians(hue))
    long = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
    medium = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
    short = (lightness - 0.0894841775 * a - 1.2914855480 * b) ** 3
    linear = (
        4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
        -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
        -0.0041960863 * long - 0.7034186147 * medium + 1.7076147010 * short,
    )

    def encode(value: float) -> int:
        value = min(max(value, 0.0), 1.0)
        if value <= 0.0031308:
            return round(255 * 12.92 * value)
        return round(255 * (1.055 * value ** (1 / 2.4) - 0.055))

    return "#" + "".join(f"{encode(channel):02x}" for channel in linear)


def mix(first: str, second: str, amount: float) -> str:
    """Blend `amount` of the second color into the first."""
    pairs = zip(
        (int(first[i : i + 2], 16) for i in (1, 3, 5)),
        (int(second[i : i + 2], 16) for i in (1, 3, 5)),
    )
    return "#" + "".join(f"{round(a + (b - a) * amount):02x}" for a, b in pairs)


def system_prefers_dark() -> bool:
    result = subprocess.run(
        ["/usr/bin/defaults", "read", "-g", "AppleInterfaceStyle"],
        capture_output=True,
        text=True,
        check=False,
    )
    return result.stdout.strip() == "Dark"


def palette(dark: bool) -> dict[str, str]:
    tokens = DARK if dark else LIGHT
    return {name: oklch_to_hex(*value) for name, value in tokens.items()}
