"""The downloaded copy of Porphyra and how it moves to newer versions."""

import os
import re
import shutil
from dataclasses import dataclass

from porphyra_launcher.errors import LauncherError
from porphyra_launcher.paths import Paths
from porphyra_launcher.runner import Runner

REPOSITORY_URL = "https://github.com/JasonBoyett/porphyra.git"
RELEASE_TAG = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")


@dataclass(frozen=True)
class Version:
    ref: str
    label: str


def latest_release(tags: list[str]) -> str | None:
    """Pick the highest `vX.Y.Z` tag. Other tags are ignored."""
    releases = [
        (tuple(int(part) for part in match.groups()), tag)
        for tag in tags
        if (match := RELEASE_TAG.match(tag))
    ]
    return max(releases)[1] if releases else None


class Repository:
    def __init__(self, paths: Paths, runner: Runner) -> None:
        self._paths = paths
        self._runner = runner

    @property
    def exists(self) -> bool:
        return (self._paths.repo / ".git").is_dir()

    def clone(self) -> None:
        url = os.environ.get("PORPHYRA_LAUNCHER_REPOSITORY", REPOSITORY_URL)
        # Clone beside the final folder so an interrupted download is retried.
        partial = self._paths.home / "repo.partial"
        shutil.rmtree(partial, ignore_errors=True)
        self._runner.run(
            ["git", "clone", url, str(partial)],
            failure="Could not download Porphyra. Check your internet connection.",
        )
        shutil.rmtree(self._paths.repo, ignore_errors=True)
        partial.rename(self._paths.repo)
        target = self.target()
        self.checkout(target.ref)

    def head(self) -> str:
        return self._git("rev-parse", "HEAD").strip()

    def description(self) -> str:
        return self._git("describe", "--tags", "--always").strip()

    def fetch(self) -> None:
        self._git(
            "fetch",
            "--tags",
            "--prune",
            "origin",
            failure="Could not check for updates. Check your internet connection.",
        )

    def target(self) -> Version:
        """The version an update should move to."""
        release = latest_release(self._git("tag", "--list").split())
        if release:
            return Version(f"refs/tags/{release}", release)
        return Version("origin/main", "the latest development version")

    def has_update(self, target: Version) -> bool:
        """True only when the target is strictly ahead of this copy."""
        commit = self._git("rev-parse", f"{target.ref}^{{commit}}").strip()
        head = self.head()
        if commit == head:
            return False
        behind = self._git("rev-list", "--count", f"{commit}..{head}").strip()
        return behind == "0"

    def ensure_unchanged(self) -> None:
        if self._git("status", "--porcelain").strip():
            raise LauncherError(
                "Files inside Porphyra were changed on this Mac, so it was not "
                "updated. Ask your developer for help."
            )

    def checkout(self, ref: str) -> None:
        self._git("checkout", "--quiet", "--detach", ref)

    def _git(self, *arguments: str, failure: str | None = None) -> str:
        return self._runner.run(
            ["git", *arguments], cwd=self._paths.repo, failure=failure
        )
