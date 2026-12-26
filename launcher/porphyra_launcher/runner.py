"""Run command line tools without ever showing a terminal."""

import os
import shutil
import signal
import subprocess
import threading
from collections.abc import Callable, Mapping, Sequence
from pathlib import Path

from porphyra_launcher.errors import LauncherError

Log = Callable[[str], None]

# Apps opened from Finder get a very small PATH, so look in these as well.
EXTRA_PATHS = (
    "/opt/homebrew/bin",
    "/opt/homebrew/sbin",
    str(Path.home() / ".bun" / "bin"),
    str(Path.home() / ".local" / "bin"),
)


def environment(extra: Mapping[str, str] | None = None) -> dict[str, str]:
    env = dict(os.environ)
    # A virtualenv belonging to the launcher must not leak into the API commands.
    env.pop("VIRTUAL_ENV", None)
    paths = [*EXTRA_PATHS, env.get("PATH", "/usr/bin:/bin:/usr/sbin:/sbin")]
    env["PATH"] = os.pathsep.join(paths)
    env.update(
        {
            "NO_COLOR": "1",
            "NONINTERACTIVE": "1",
            "HOMEBREW_NO_ENV_HINTS": "1",
            "GIT_TERMINAL_PROMPT": "0",
        }
    )
    env.update(extra or {})
    return env


def find_tool(name: str) -> str | None:
    found = shutil.which(name, path=environment()["PATH"])
    # macOS ships a placeholder git that only asks to install developer tools.
    if name == "git" and found == "/usr/bin/git":
        return None
    return found


class Runner:
    def __init__(self, log: Log) -> None:
        self._log = log
        self._current: subprocess.Popen[str] | None = None
        self._lock = threading.Lock()

    def run(
        self,
        command: Sequence[str],
        *,
        cwd: Path | None = None,
        env: Mapping[str, str] | None = None,
        failure: str | None = None,
    ) -> str:
        """Run a command, log its output and return it."""
        full_env = environment(env)
        program = shutil.which(command[0], path=full_env["PATH"]) or command[0]
        self._log(f"$ {' '.join(command)}")
        try:
            process = subprocess.Popen(
                [program, *command[1:]],
                cwd=cwd,
                env=full_env,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                errors="replace",
                start_new_session=True,
            )
        except OSError as error:
            raise LauncherError(failure or f"Could not run {command[0]}.") from error

        with self._lock:
            self._current = process
        lines: list[str] = []
        assert process.stdout is not None
        with process.stdout:
            for line in process.stdout:
                lines.append(line)
                self._log(line.rstrip())
        code = process.wait()
        with self._lock:
            self._current = None

        output = "".join(lines)
        if code != 0:
            raise LauncherError(failure or f"{command[0]} failed. See details.")
        return output

    def cancel(self) -> None:
        with self._lock:
            process = self._current
        if process is not None and process.poll() is None:
            try:
                os.killpg(process.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
