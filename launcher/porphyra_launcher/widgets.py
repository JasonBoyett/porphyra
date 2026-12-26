"""Small Canvas widgets matching the web app's rounded shadcn components.

Native Tk buttons on macOS ignore colors, so these draw their own.
"""

import tkinter as tk
from collections.abc import Callable
from tkinter import font as tkfont

from porphyra_launcher.theme import mix


def rounded(canvas: tk.Canvas, box: tuple, radius: int, **options) -> int:
    x1, y1, x2, y2 = box
    points = (
        *(x1 + radius, y1, x2 - radius, y1, x2, y1, x2, y1 + radius),
        *(x2, y2 - radius, x2, y2, x2 - radius, y2, x1 + radius, y2),
        *(x1, y2, x1, y2 - radius, x1, y1 + radius, x1, y1),
    )
    return canvas.create_polygon(points, smooth=True, **options)


class Button(tk.Canvas):
    def __init__(
        self,
        master: tk.Misc,
        text: str,
        command: Callable[[], None],
        *,
        colors: dict[str, str],
        font: tkfont.Font,
        variant: str = "default",
        surface: str = "background",
    ) -> None:
        super().__init__(
            master,
            width=font.measure(text) + 36,
            height=40,
            background=colors[surface],
            highlightthickness=0,
            takefocus=True,
        )
        self._text = text
        self._command = command
        self._colors = colors
        self._font = font
        self._variant = variant
        self._enabled = True
        self._hover = False
        self.bind("<Button-1>", lambda _: self._press())
        self.bind("<space>", lambda _: self._press())
        self.bind("<Return>", lambda _: self._press())
        self.bind("<Enter>", lambda _: self._set_hover(True))
        self.bind("<Leave>", lambda _: self._set_hover(False))
        self.bind("<FocusIn>", lambda _: self._draw())
        self.bind("<FocusOut>", lambda _: self._draw())
        self.bind("<Configure>", lambda _: self._draw())
        self._draw()

    def set(
        self,
        *,
        text: str | None = None,
        enabled: bool | None = None,
        variant: str | None = None,
    ) -> None:
        if variant is not None:
            self._variant = variant
        if text is not None:
            self._text = text
            self.configure(width=self._font.measure(text) + 36)
        if enabled is not None:
            self._enabled = enabled
        self._draw()

    def _press(self) -> None:
        if self._enabled:
            self._command()

    def _set_hover(self, hover: bool) -> None:
        self._hover = hover
        self._draw()

    def _draw(self) -> None:
        colors = self._colors
        under = self.cget("background")
        fill, text, outline = {
            "default": (colors["primary"], colors["primary-foreground"], ""),
            "secondary": (colors["secondary"], colors["secondary-foreground"], ""),
            "accent": (colors["accent"], colors["accent-foreground"], ""),
            "outline": (under, colors["foreground"], colors["border"]),
            "destructive": (under, colors["destructive"], colors["border"]),
        }[self._variant]
        if not self._enabled:
            fill, text = mix(fill, under, 0.5), mix(text, under, 0.5)
        elif self._hover:
            fill = mix(fill, colors["foreground"], 0.08)
        if self.focus_get() is self:
            outline = colors["primary"]

        width = max(self.winfo_width(), int(self.cget("width")))
        height = int(self.cget("height"))
        self.delete("all")
        rounded(
            self,
            (1, 1, width - 2, height - 2),
            12,
            fill=fill,
            outline=outline or fill,
        )
        self.create_text(
            width / 2, height / 2, text=self._text, fill=text, font=self._font
        )
        self.configure(cursor="pointinghand" if self._enabled else "arrow")
