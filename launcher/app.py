"""Entry point of Porphyra.app.

The app bundle stays the same between releases. It prefers the launcher code in
the downloaded copy of Porphyra, so launcher fixes arrive through Update. The
launcher inside the bundle takes over when that code is broken, or when setup
never finished, since the download may then be the reason it failed.
"""

import gc
import sys
import tkinter as tk
import traceback

from porphyra_launcher.paths import Paths


def _forget_launcher() -> None:
    for name in [n for n in sys.modules if n.split(".")[0] == "porphyra_launcher"]:
        del sys.modules[name]


def _close_windows() -> None:
    root = getattr(tk, "_default_root", None)
    if root is not None:
        try:
            root.destroy()
        except tk.TclError:
            pass


def _run_downloaded(paths: Paths) -> bool:
    """Run the downloaded launcher. False means that it crashed."""
    folder = str(paths.repo / "launcher")
    sys.path.insert(0, folder)
    _forget_launcher()
    try:
        from porphyra_launcher.ui import main

        main()
        return True
    except Exception:
        try:
            paths.create()
            (paths.logs / "launcher-crash.log").write_text(traceback.format_exc())
        except OSError:
            pass
        return False
    finally:
        sys.path.remove(folder)


def run() -> None:
    paths = Paths.default()
    downloaded = paths.repo / "launcher" / "porphyra_launcher" / "ui.py"
    if downloaded.is_file() and paths.installed_revision.is_file():
        if _run_downloaded(paths):
            return
        _close_windows()
        _forget_launcher()
        # Lets go of the crashed launcher's lock on the data folder.
        gc.collect()

    from porphyra_launcher.ui import main

    main()


if __name__ == "__main__":
    run()
