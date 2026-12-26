"""Install Homebrew from its official signed installer package."""

import hashlib
import json
import platform
import tempfile
import urllib.request
from pathlib import Path

from porphyra_launcher.errors import LauncherError
from porphyra_launcher.runner import Log, Runner, find_tool

RELEASE_URL = "https://api.github.com/repos/Homebrew/brew/releases/latest"
# Developer ID team that signs Homebrew.pkg. Confirm a change against Homebrew's
# own documentation before editing: this installer runs as an administrator.
SIGNING_TEAM = "927JGANW46"
MANUAL_HELP = "You can install Homebrew from https://brew.sh and run setup again."

# The path arrives as an argument so it is never spliced into the script text.
INSTALL_SCRIPT = """on run argv
do shell script "/usr/sbin/installer -pkg " & quoted form of item 1 of argv & \
" -target /" with prompt "Porphyra needs your password to install Homebrew." \
with administrator privileges
end run"""


def installed() -> bool:
    return find_tool("brew") is not None


def select_package(release: dict) -> tuple[str, str]:
    """Return the download URL and SHA-256 of the installer in a release."""
    for asset in release.get("assets", []):
        digest = asset.get("digest") or ""
        if asset.get("name") == "Homebrew.pkg" and digest.startswith("sha256:"):
            return asset["browser_download_url"], digest.removeprefix("sha256:")
    raise LauncherError(f"Could not find the Homebrew installer. {MANUAL_HELP}")


def download(url: str, destination: Path, sha256: str) -> None:
    digest = hashlib.sha256()
    try:
        with urllib.request.urlopen(url, timeout=60) as response:
            with destination.open("wb") as file:
                while chunk := response.read(1024 * 1024):
                    digest.update(chunk)
                    file.write(chunk)
    except OSError as error:
        raise LauncherError(
            "Could not download Homebrew. Check your internet connection."
        ) from error
    if digest.hexdigest() != sha256:
        raise LauncherError("The Homebrew download was damaged. Please try again.")


def verify_signature(package: Path, runner: Runner) -> None:
    failure = f"The Homebrew installer failed its safety check. {MANUAL_HELP}"
    signature = runner.run(
        ["/usr/sbin/pkgutil", "--check-signature", str(package)], failure=failure
    )
    runner.run(
        ["/usr/sbin/spctl", "--assess", "--type", "install", str(package)],
        failure=failure,
    )
    if f"({SIGNING_TEAM})" not in signature:
        raise LauncherError(failure)


def install(runner: Runner, log: Log) -> None:
    if platform.machine() != "arm64":
        raise LauncherError("Porphyra setup needs a Mac with an Apple chip.")
    try:
        with urllib.request.urlopen(RELEASE_URL, timeout=30) as response:
            release = json.load(response)
    except (OSError, ValueError) as error:
        raise LauncherError(
            "Could not reach the Homebrew download. Check your internet connection."
        ) from error

    url, sha256 = select_package(release)
    with tempfile.TemporaryDirectory() as folder:
        package = Path(folder) / "Homebrew.pkg"
        log("Downloading Homebrew. This can take a few minutes.")
        download(url, package, sha256)
        verify_signature(package, runner)
        runner.run(
            ["/usr/bin/osascript", "-e", INSTALL_SCRIPT, str(package)],
            failure="Homebrew was not installed. The password may have been "
            "cancelled, or this account may not be an administrator.",
        )
    if not installed():
        raise LauncherError(f"Homebrew did not install correctly. {MANUAL_HELP}")
