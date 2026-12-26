"""Install the exact Bun version that Porphyra pins.

Bun releases disagree about lockfiles, so the newest Bun from Homebrew can refuse
the committed `bun.lock`. The copy lives in the launcher's own folder and leaves
any other Bun on this Mac alone.
"""

import json
import platform
from pathlib import Path

from porphyra_launcher.errors import LauncherError
from porphyra_launcher.paths import Paths
from porphyra_launcher.runner import Runner

ARCHITECTURES = {"arm64": "aarch64", "aarch64": "aarch64", "x86_64": "x64"}


def pinned_version(paths: Paths) -> str:
    """Read the version from `packageManager`, for example "bun@1.3.11"."""
    try:
        package = json.loads((paths.repo / "package.json").read_text())
        name, version = package["packageManager"].split("+")[0].split("@")
    except (OSError, ValueError, KeyError) as error:
        raise LauncherError("Could not tell which Bun version to use.") from error
    if name != "bun":
        raise LauncherError("Could not tell which Bun version to use.")
    return version


def _package() -> str:
    machine = platform.machine()
    return f"bun-{platform.system().lower()}-{ARCHITECTURES.get(machine, machine)}"


def executable(paths: Paths) -> Path:
    folder = paths.tools / f"bun-{pinned_version(paths)}"
    return folder / "node_modules" / "@oven" / _package() / "bin" / "bun"


def install(paths: Paths, runner: Runner) -> None:
    if executable(paths).exists():
        return
    version = pinned_version(paths)
    # npm comes with Node and checks the download against its published hash. This
    # is the package holding the program itself, so no install script is needed.
    runner.run(
        [
            *("npm", "install", "--ignore-scripts", "--no-audit", "--no-fund"),
            *("--prefix", str(paths.tools / f"bun-{version}")),
            f"@oven/{_package()}@{version}",
        ],
        failure="Could not install Bun. Check your internet connection.",
    )
    if not executable(paths).exists():
        raise LauncherError("Bun did not install correctly. See details.")
