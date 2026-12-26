"""Back up, restore and reset the local SQLite databases."""

import shutil
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

from porphyra_launcher.paths import Paths

KEPT_BACKUPS = 10


def _databases(paths: Paths) -> tuple[Path, Path]:
    return (paths.database, paths.auth_database)


def backup(paths: Paths, now: datetime) -> Path | None:
    """Copy the databases into a new backup folder, keeping the newest few."""
    existing = [database for database in _databases(paths) if database.exists()]
    if not existing:
        return None
    folder = paths.backups / now.strftime("%Y%m%d-%H%M%S-%f")
    folder.mkdir(parents=True)
    for database in existing:
        with closing(sqlite3.connect(database)) as source:
            with closing(sqlite3.connect(folder / database.name)) as destination:
                source.backup(destination)
    for old in sorted(paths.backups.iterdir())[:-KEPT_BACKUPS]:
        shutil.rmtree(old)
    return folder


def remove(paths: Paths) -> None:
    for database in _databases(paths):
        for suffix in ("", "-wal", "-shm", "-journal"):
            database.with_name(database.name + suffix).unlink(missing_ok=True)


def restore(paths: Paths, folder: Path) -> None:
    remove(paths)
    for database in _databases(paths):
        saved = folder / database.name
        if saved.exists():
            shutil.copy2(saved, database)
