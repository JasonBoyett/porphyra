import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Paths:
    """Where the launcher keeps code, data and logs.

    Data lives outside the code checkout so updating never touches it.
    """

    home: Path

    @classmethod
    def default(cls) -> "Paths":
        override = os.environ.get("PORPHYRA_LAUNCHER_HOME")
        if override:
            return cls(Path(override))
        return cls(Path.home() / "Library" / "Application Support" / "Porphyra")

    @property
    def repo(self) -> Path:
        return self.home / "repo"

    @property
    def data(self) -> Path:
        return self.home / "data"

    @property
    def installed_revision(self) -> Path:
        """Holds the commit whose install last finished. Missing until one does."""
        return self.data / "installed-revision"

    @property
    def tools(self) -> Path:
        return self.home / "tools"

    @property
    def backups(self) -> Path:
        return self.home / "backups"

    @property
    def logs(self) -> Path:
        return self.home / "logs"

    @property
    def database(self) -> Path:
        return self.data / "porphyra.sqlite3"

    @property
    def auth_database(self) -> Path:
        return self.data / "porphyra-auth.sqlite3"

    def create(self) -> None:
        for folder in (self.data, self.backups, self.logs):
            folder.mkdir(parents=True, exist_ok=True)
