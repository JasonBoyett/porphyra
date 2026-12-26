"""Entry point of Porphyra.app.

The app bundle stays the same between releases. It prefers the launcher code in
the downloaded copy of Porphyra, so launcher fixes arrive through Update.
"""

import sys

from porphyra_launcher.paths import Paths


def _forget_launcher() -> None:
    for name in [n for n in sys.modules if n.split(".")[0] == "porphyra_launcher"]:
        del sys.modules[name]


def run() -> None:
    downloaded = Paths.default().repo / "launcher"
    if (downloaded / "porphyra_launcher" / "ui.py").is_file():
        sys.path.insert(0, str(downloaded))
        _forget_launcher()
        try:
            from porphyra_launcher.ui import main
        except Exception:
            # A broken download must not stop the app from opening.
            sys.path.remove(str(downloaded))
            _forget_launcher()
            from porphyra_launcher.ui import main
    else:
        from porphyra_launcher.ui import main
    main()


if __name__ == "__main__":
    run()
