"""The launcher window.

Work runs on a background thread. Only the main thread touches Tk, and the
worker reports back through a queue.
"""

import fcntl
import queue
import signal
import threading
import tkinter as tk
import webbrowser
from collections.abc import Callable
from pathlib import Path
from tkinter import font as tkfont
from tkinter import messagebox

from porphyra_launcher.controller import SETUP_STEPS, Controller
from porphyra_launcher.errors import LauncherError
from porphyra_launcher.paths import Paths
from porphyra_launcher.services import WEB_URL
from porphyra_launcher.theme import palette, system_prefers_dark
from porphyra_launcher.widgets import Button

# How often to ask GitHub for a newer version while the window is open.
CHECK_EVERY_MS = 15 * 60 * 1000

STEP_LABELS = {
    "Homebrew": "Install Homebrew",
    "Tools": "Install git, Node, Bun and uv",
    "Download": "Download Porphyra",
    "Install": "Install Porphyra",
    "Data": "Create your demo data",
}


class Window:
    def __init__(self, root: tk.Tk, paths: Paths) -> None:
        self._root = root
        self._paths = paths
        self._events: queue.Queue[tuple[str, object]] = queue.Queue()
        self._controller = Controller(paths, self._log_from_worker)
        self._busy = False
        self._closing = False
        self._update_available = False
        self._checking = False
        self._colors = palette(system_prefers_dark())
        self._fonts = self._load_fonts()
        self._step: str | None = None
        self._log_path = paths.logs / "launcher.log"
        self._log_path.write_text("")
        self._build()
        self._controller.recover()
        self._refresh()
        self._poll()
        self._check_regularly()

    def close(self) -> None:
        if self._busy and not messagebox.askyesno(
            "Quit Porphyra?",
            "Porphyra is still working. Quitting now may leave it unfinished. "
            "Quit anyway?",
            default="no",
        ):
            return
        self._closing = True
        self._controller.cancel()
        self._root.destroy()

    def _load_fonts(self) -> dict[str, tkfont.Font]:
        families = set(tkfont.families(self._root))

        def pick(*names: str) -> str:
            fallback = tkfont.nametofont("TkDefaultFont").actual("family")
            return next((name for name in names if name in families), fallback)

        sans = pick("Inter", "Helvetica Neue")
        serif = pick("Lora", "Georgia")
        return {
            "title": tkfont.Font(family=serif, size=26, weight="bold"),
            "heading": tkfont.Font(family=serif, size=20, weight="bold"),
            "body": tkfont.Font(family=sans, size=14),
            "button": tkfont.Font(family=sans, size=13, weight="bold"),
            "mono": tkfont.Font(family=pick("JetBrains Mono", "Menlo"), size=11),
        }

    def _label(self, master: tk.Misc, font: str, color: str, **options) -> tk.Label:
        return tk.Label(
            master,
            font=self._fonts[font],
            foreground=self._colors[color],
            background=master.cget("background"),
            anchor="w",
            justify="left",
            **options,
        )

    def _button(self, master, text, command, variant="default", surface="card"):
        return Button(
            master,
            text,
            command,
            colors=self._colors,
            font=self._fonts["button"],
            variant=variant,
            surface=surface,
        )

    def _build(self) -> None:
        colors = self._colors
        root = self._root
        root.title("Porphyra")
        root.configure(background=colors["background"])
        root.minsize(560, 0)
        root.resizable(False, False)

        header = tk.Frame(root, background=colors["background"])
        header.pack(fill="x", padx=28, pady=(22, 16))
        logo_path = Path(__file__).parent / "assets" / "logo.png"
        self._logo = tk.PhotoImage(file=str(logo_path)).subsample(2)
        tk.Label(header, image=self._logo, background=colors["background"]).pack(
            side="left"
        )
        self._label(header, "title", "foreground", text="Porphyra").pack(
            side="left", padx=8
        )
        self._version = self._label(header, "body", "muted-foreground")
        self._version.pack(side="right")

        card = tk.Frame(
            root,
            background=colors["card"],
            highlightthickness=1,
            highlightbackground=colors["border"],
        )
        card.pack(fill="x", padx=28)
        inner = tk.Frame(card, background=colors["card"])
        inner.pack(fill="x", padx=24, pady=24)

        self._title = self._label(inner, "heading", "foreground")
        self._title.pack(fill="x")
        self._message = self._label(inner, "body", "muted-foreground", wraplength=450)
        self._message.pack(fill="x", pady=(6, 0))

        self._steps = tk.Frame(inner, background=colors["card"])
        self._step_labels = {
            step: self._label(self._steps, "body", "muted-foreground")
            for step in SETUP_STEPS
        }
        for label in self._step_labels.values():
            label.pack(fill="x", pady=2)

        self._actions = tk.Frame(inner, background=colors["card"])
        self._actions.pack(fill="x", pady=(20, 0))
        self._primary = self._button(self._actions, "Start", self._on_primary)
        self._open = self._button(
            self._actions, "Open in browser", self._on_open, "secondary"
        )

        footer = tk.Frame(root, background=colors["background"])
        footer.pack(fill="x", padx=28, pady=16)
        self._update = self._button(
            footer, "Update", self._on_update, "outline", "background"
        )
        self._update.pack(side="left")
        self._reset = self._button(
            footer, "Reset demo data", self._on_reset, "destructive", "background"
        )
        self._reset.pack(side="left", padx=8)
        self._toggle = self._button(
            footer, "Show details", self._on_details, "outline", "background"
        )
        self._toggle.pack(side="right")

        self._details = tk.Frame(root, background=colors["background"])
        self._text = tk.Text(
            self._details,
            height=14,
            width=1,
            font=self._fonts["mono"],
            background=colors["muted"],
            foreground=colors["foreground"],
            highlightthickness=0,
            borderwidth=0,
            padx=10,
            pady=10,
            wrap="char",
            state="disabled",
        )
        self._text.pack(fill="x")
        self._button(
            self._details, "Copy details", self._on_copy, "outline", "background"
        ).pack(anchor="e", pady=(8, 0))

    def _show(self, title: str, message: str, color: str = "foreground") -> None:
        self._title.configure(text=title, foreground=self._colors[color])
        self._message.configure(text=message)

    def _refresh(self, message: str | None = None) -> None:
        """Show the resting state: not set up, stopped or running."""
        set_up = self._controller.is_set_up
        running = self._controller.is_running
        self._steps.pack_forget()
        if running:
            self._show("Porphyra is running", message or "Sign in with dev@a244.tech.")
            self._primary.set(text="Stop", enabled=True)
        elif set_up:
            self._show("Ready to start", message or "Press Start to open Porphyra.")
            self._primary.set(text="Start", enabled=True)
        else:
            self._show(
                "Welcome",
                message
                or "Set up installs what Porphyra needs. It takes a few minutes, "
                "and your Mac may ask for your password once.",
            )
            self._primary.set(text="Set up", enabled=True)
        self._primary.pack(side="left")
        if running:
            self._open.pack(side="left", padx=8)
        else:
            self._open.pack_forget()
        self._update.set(enabled=set_up)
        self._mark_update()
        self._reset.set(enabled=set_up)
        self._version.configure(text=self._controller.version())

    def _mark_update(self) -> None:
        available = self._update_available
        self._update.set(
            text="Update available" if available else "Update",
            variant="accent" if available else "outline",
        )

    def _check_for_update(self) -> None:
        if self._checking or self._busy:
            return
        self._checking = True

        def work() -> None:
            available = None
            try:
                available = self._controller.update_available()
            finally:
                self._events.put(("checked", available))

        threading.Thread(target=work, daemon=True).start()

    def _check_regularly(self) -> None:
        self._check_for_update()
        self._root.after(CHECK_EVERY_MS, self._check_regularly)

    def _run(
        self, title: str, task: Callable[[], str | None], *, open_after: bool = False
    ) -> None:
        self._busy = True
        self._show(title, "This can take a few minutes.")
        for button in (self._primary, self._update, self._reset):
            button.set(enabled=False)
        self._open.pack_forget()

        def work() -> None:
            try:
                self._events.put(("done", (task(), open_after)))
            except LauncherError as error:
                self._events.put(("failed", str(error)))
            except Exception as error:
                self._log_from_worker(repr(error))
                self._events.put(("failed", "Something went wrong. See details."))

        threading.Thread(target=work, daemon=True).start()

    def _on_primary(self) -> None:
        if self._controller.is_running:
            self._run("Stopping…", self._controller.stop)
        elif self._controller.is_set_up:
            self._run("Starting…", self._controller.start, open_after=True)
        else:
            self._step = None
            for step, label in self._step_labels.items():
                label.configure(text=f"○  {STEP_LABELS[step]}")
            self._run(
                "Setting up…",
                lambda: self._controller.setup(
                    lambda step: self._events.put(("step", step))
                ),
            )
            self._steps.pack(fill="x", pady=(14, 0), before=self._actions)

    def _on_open(self) -> None:
        webbrowser.open(WEB_URL)

    def _on_update(self) -> None:
        if messagebox.askokcancel(
            "Update Porphyra?",
            "Porphyra will stop if an update is found. Your data is backed up first.",
        ):
            self._run("Updating…", self._controller.update)

    def _on_reset(self) -> None:
        if messagebox.askyesno(
            "Reset demo data?",
            "Everything you have entered will be replaced with fresh demo data. "
            "A backup is kept.",
            default="no",
        ):
            self._run("Resetting…", self._controller.reset_data)

    def _on_details(self) -> None:
        if self._details.winfo_ismapped():
            self._details.pack_forget()
            self._toggle.set(text="Show details")
        else:
            self._details.pack(fill="x", padx=28, pady=(0, 20))
            self._toggle.set(text="Hide details")

    def _on_copy(self) -> None:
        self._root.clipboard_clear()
        self._root.clipboard_append(self._log_path.read_text(errors="replace")[-20000:])

    def _log_from_worker(self, line: str) -> None:
        self._events.put(("log", line))

    def _append(self, line: str) -> None:
        with self._log_path.open("a") as file:
            file.write(line + "\n")
        self._text.configure(state="normal")
        self._text.insert("end", line + "\n")
        # Keep the panel responsive during long installs.
        self._text.delete("1.0", "end-1000l")
        self._text.see("end")
        self._text.configure(state="disabled")

    def _mark_step(self, mark: str) -> None:
        if self._step:
            self._step_labels[self._step].configure(
                text=f"{mark}  {STEP_LABELS[self._step]}"
            )

    def _handle(self, kind: str, value) -> None:
        if kind == "log":
            self._append(value)
        elif kind == "checked":
            self._checking = False
            # Keep the last answer when offline.
            if value is not None:
                self._update_available = value
                self._mark_update()
        elif kind == "step":
            self._mark_step("✓")
            self._step = value
            self._mark_step("●")
        elif kind == "done":
            message, open_after = value
            self._busy = False
            self._mark_step("✓")
            self._step = None
            self._refresh(message)
            self._check_for_update()
            if open_after:
                webbrowser.open(WEB_URL)
        elif kind == "failed":
            self._busy = False
            setting_up = self._step is not None
            self._mark_step("✗")
            self._step = None
            self._refresh()
            self._show("That didn't work", value, "destructive")
            if setting_up:
                self._steps.pack(fill="x", pady=(14, 0), before=self._actions)

    def _poll(self) -> None:
        while not self._closing and not self._events.empty():
            self._handle(*self._events.get())
        stopped = None if self._busy else self._controller.stopped_service()
        if stopped:
            self._append(self._controller.service_log(stopped))
            self._controller.stop()
            self._refresh()
            self._show(
                "Porphyra stopped",
                f"The {stopped} server stopped. Press Start to try again.",
                "destructive",
            )
        self._root.after(150, self._poll)


def main() -> None:
    paths = Paths.default()
    paths.create()
    root = tk.Tk()

    # Two launchers would fight over the same servers and data.
    lock = (paths.home / "launcher.lock").open("w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        root.withdraw()
        messagebox.showinfo("Porphyra", "Porphyra is already open.")
        return

    window = Window(root, paths)
    root.protocol("WM_DELETE_WINDOW", window.close)
    root.createcommand("::tk::mac::Quit", window.close)
    for name in (signal.SIGTERM, signal.SIGINT):
        signal.signal(name, lambda *_: root.after(0, window.close))
    root.mainloop()
