"""The actions behind each button."""

import threading
from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from porphyra_launcher import database, homebrew
from porphyra_launcher.errors import LauncherError
from porphyra_launcher.paths import Paths
from porphyra_launcher.repository import Repository
from porphyra_launcher.runner import Log, Runner, find_tool
from porphyra_launcher.services import Services, porphyra_services

# Tool name to Homebrew formula.
TOOLS = {"git": "git", "node": "node", "bun": "bun", "uv": "uv"}
# Only the web workflow is installed; the Expo apps are left out.
WORKSPACES = ("@porphyra/web", "@porphyra/auth", "@porphyra/frontend")

SETUP_STEPS = ("Homebrew", "Tools", "Download", "Install", "Data")

# Called with a step name when that step begins.
Progress = Callable[[str], None]


class Controller:
    def __init__(self, paths: Paths, log: Log) -> None:
        self._paths = paths
        self._log = log
        self._runner = Runner(log)
        self._repository = Repository(paths, self._runner)
        self._services = Services(paths)
        # The background check gets its own quiet runner, so it neither fills the
        # details panel nor becomes the command that quitting cancels.
        self._checker = Repository(paths, Runner(lambda _: None))
        # Two fetches of one copy at the same time can fail.
        self._fetching = threading.Lock()
        paths.create()

    @property
    def is_set_up(self) -> bool:
        return (
            self._repository.exists
            and self._marker.exists()
            and self._paths.database.exists()
            and all(find_tool(tool) for tool in TOOLS)
        )

    @property
    def is_running(self) -> bool:
        return self._services.running

    def stopped_service(self) -> str | None:
        return self._services.stopped_service()

    def service_log(self, name: str) -> str:
        try:
            return self._services.log_file(name).read_text(errors="replace")[-8000:]
        except OSError:
            return ""

    def version(self) -> str:
        if not self._repository.exists or not find_tool("git"):
            return ""
        return self._repository.description()

    def recover(self) -> None:
        self._services.stop_leftovers()

    def cancel(self) -> None:
        self._runner.cancel()
        self._services.stop()

    def update_available(self) -> bool | None:
        """Ask GitHub whether this copy is behind. None means it could not tell."""
        if not self._repository.exists or not find_tool("git"):
            return None
        with self._fetching:
            try:
                self._checker.fetch()
                return self._checker.has_update()
            except LauncherError:
                return None

    def setup(self, progress: Progress) -> None:
        progress("Homebrew")
        if not homebrew.installed():
            homebrew.install(self._runner, self._log)

        progress("Tools")
        missing = [formula for tool, formula in TOOLS.items() if not find_tool(tool)]
        if missing:
            self._runner.run(
                ["brew", "install", *missing],
                failure="Could not install the required tools. See details.",
            )

        progress("Download")
        if not self._repository.exists:
            self._repository.clone()

        progress("Install")
        self._install()

        progress("Data")
        self._migrate()

    def start(self) -> None:
        if not self.is_set_up:
            raise LauncherError("Run setup first.")
        # Skipping an unchanged install lets Porphyra start without internet.
        if self._marker.read_text() != self._repository.head():
            self._install()
        self._migrate()
        self._services.start(porphyra_services(self._paths))

    def stop(self) -> None:
        self._services.stop()

    def update(self) -> str:
        """Move to the newest version and return a message describing the result."""
        with self._fetching:
            self._repository.fetch()
        if not self._repository.has_update():
            return "Porphyra is already up to date."
        self._repository.ensure_unchanged()
        self.stop()

        previous = self._repository.head()
        saved = database.backup(self._paths, datetime.now())
        try:
            self._repository.checkout(self._repository.target)
            self._install()
            self._migrate()
        except Exception as error:
            self._log(f"Update failed: {error}")
            self._roll_back(previous, saved)
            raise LauncherError(
                "The update failed, so your previous version was put back."
            ) from error
        return "Porphyra was updated. Quit and reopen it to finish."

    def reset_data(self) -> None:
        self.stop()
        saved = database.backup(self._paths, datetime.now())
        try:
            database.remove(self._paths)
            # Starting the API fills an empty database with the demo church.
            self._migrate()
        except Exception:
            if saved:
                database.restore(self._paths, saved)
            raise

    @property
    def _marker(self) -> Path:
        return self._paths.data / "installed-revision"

    def _roll_back(self, revision: str, saved: Path | None) -> None:
        self._repository.checkout(revision)
        if saved:
            database.restore(self._paths, saved)
        self._install()

    def _install(self) -> None:
        self._marker.unlink(missing_ok=True)
        filters = [f"--filter={workspace}" for workspace in WORKSPACES]
        self._runner.run(
            ["bun", "install", "--frozen-lockfile", *filters],
            cwd=self._paths.repo,
            failure="Could not install the web app. Check your internet connection.",
        )
        self._runner.run(
            ["uv", "sync", "--frozen", "--no-dev"],
            cwd=self._paths.repo / "server" / "api",
            failure="Could not install the server. Check your internet connection.",
        )
        self._marker.write_text(self._repository.head())

    def _migrate(self) -> None:
        # Migrate before the API starts: it would otherwise create tables that
        # Alembic does not know about, and later updates could not apply.
        self._runner.run(
            ["uv", "run", "--no-sync", "alembic", "upgrade", "head"],
            cwd=self._paths.repo / "server" / "api",
            env={"PORPHYRA_DATABASE_URL": f"sqlite:///{self._paths.database}"},
            failure="Could not prepare the database. See details.",
        )
