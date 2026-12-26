"""Start and stop the web, API and sign-in servers on this Mac only."""

import json
import os
import signal
import subprocess
import time
import urllib.request
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path

from porphyra_launcher import bun
from porphyra_launcher.errors import LauncherError
from porphyra_launcher.paths import Paths
from porphyra_launcher.runner import environment

WEB_URL = "http://localhost:3000"


@dataclass(frozen=True)
class Service:
    name: str
    command: tuple[str, ...]
    folder: str
    health_url: str
    env: Mapping[str, str] = field(default_factory=dict)


def porphyra_services(paths: Paths) -> list[Service]:
    """The three servers the web application needs.

    The ports are fixed because the web app and CORS settings expect them. Every
    server listens on this Mac only, since sign-in has no password yet.
    """
    bun_program = str(bun.executable(paths))
    database = f"sqlite:///{paths.database}"
    return [
        Service(
            "sign-in",
            (bun_program, "src/index.ts"),
            "server/auth",
            "http://localhost:4000/health",
            {
                "PORPHYRA_AUTH_HOST": "127.0.0.1",
                "PORPHYRA_AUTH_DATABASE_PATH": str(paths.auth_database),
            },
        ),
        Service(
            "api",
            (
                *("uv", "run", "--no-sync", "fastapi", "run", "app/main.py"),
                *("--host", "127.0.0.1", "--port", "8000"),
            ),
            "server/api",
            "http://localhost:8000/health",
            {"PORPHYRA_DATABASE_URL": database},
        ),
        Service(
            "web",
            (
                *(bun_program, "run", "vite", "--host", "localhost"),
                *("--port", "3000", "--strictPort"),
            ),
            "frontend/app/web",
            WEB_URL,
        ),
    ]


def responds(url: str) -> bool:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(url, timeout=1):
            return True
    except OSError:
        return False


def _command_of(pid: int) -> str:
    result = subprocess.run(
        ["/bin/ps", "-p", str(pid), "-o", "command="],
        capture_output=True,
        text=True,
        check=False,
    )
    return result.stdout.strip()


def _group_alive(pid: int) -> bool:
    try:
        os.killpg(pid, 0)
    except (ProcessLookupError, PermissionError):
        return False
    return True


def _stop_group(pid: int, process: subprocess.Popen | None = None) -> None:
    for sent, wait in ((signal.SIGTERM, 5.0), (signal.SIGKILL, 2.0)):
        try:
            os.killpg(pid, sent)
        except (ProcessLookupError, PermissionError):
            return
        deadline = time.monotonic() + wait
        while time.monotonic() < deadline:
            if process is not None:
                process.poll()
            if not _group_alive(pid):
                return
            time.sleep(0.1)


class Services:
    def __init__(self, paths: Paths) -> None:
        self._paths = paths
        self._processes: list[tuple[Service, subprocess.Popen]] = []
        self._record = paths.data / "services.json"

    @property
    def running(self) -> bool:
        return bool(self._processes) and self.stopped_service() is None

    def stopped_service(self) -> str | None:
        for service, process in self._processes:
            if process.poll() is not None:
                return service.name
        return None

    def start(self, services: list[Service], *, timeout: float = 180) -> None:
        self.stop()
        for service in services:
            if responds(service.health_url):
                raise LauncherError(
                    "Something else is already using Porphyra's address "
                    f"({service.health_url}). Close it, or restart this Mac."
                )
        try:
            for service in services:
                self._launch(service)
            self._wait_until_ready(timeout)
        except BaseException:
            self.stop()
            raise

    def stop(self) -> None:
        for _, process in self._processes:
            _stop_group(process.pid, process)
        self._processes = []
        self._record.unlink(missing_ok=True)

    def stop_leftovers(self) -> None:
        """Stop servers left running if the launcher was force quit."""
        try:
            records = json.loads(self._record.read_text())
        except (OSError, ValueError):
            return
        for record in records:
            # Process numbers are reused, so only stop an exact command match.
            if _command_of(record["pid"]) == record["command"]:
                _stop_group(record["pid"])
        self._record.unlink(missing_ok=True)

    def log_file(self, name: str) -> Path:
        return self._paths.logs / f"{name}.log"

    def _launch(self, service: Service) -> None:
        with self.log_file(service.name).open("w") as log:
            try:
                env = environment(service.env)
                process = subprocess.Popen(
                    service.command,
                    cwd=self._paths.repo / service.folder,
                    env=env,
                    executable=_resolve(service.command[0], env["PATH"]),
                    stdin=subprocess.DEVNULL,
                    stdout=log,
                    stderr=subprocess.STDOUT,
                    start_new_session=True,
                )
            except OSError as error:
                raise LauncherError(
                    f"Could not start the {service.name} server. Run setup again."
                ) from error
        self._processes.append((service, process))
        self._save_record()

    def _save_record(self) -> None:
        records = [
            {"pid": process.pid, "command": _command_of(process.pid)}
            for _, process in self._processes
        ]
        self._record.write_text(json.dumps(records))

    def _wait_until_ready(self, timeout: float) -> None:
        waiting = [service for service, _ in self._processes]
        deadline = time.monotonic() + timeout
        while waiting:
            stopped = self.stopped_service()
            if stopped:
                raise LauncherError(f"The {stopped} server stopped. See details.")
            if time.monotonic() > deadline:
                names = ", ".join(service.name for service in waiting)
                raise LauncherError(f"Timed out waiting for: {names}. See details.")
            waiting = [s for s in waiting if not responds(s.health_url)]
            time.sleep(0.3)
        # Commands such as `uv run` settle on their final command line late.
        self._save_record()


def _resolve(program: str, path: str) -> str | None:
    for folder in path.split(os.pathsep):
        candidate = Path(folder) / program
        if os.access(candidate, os.X_OK):
            return str(candidate)
    return None
