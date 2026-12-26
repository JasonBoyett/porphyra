import hashlib
import re
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from porphyra_launcher import database, homebrew, theme
from porphyra_launcher.controller import Controller
from porphyra_launcher.errors import LauncherError
from porphyra_launcher.paths import Paths
from porphyra_launcher.repository import Repository
from porphyra_launcher.runner import Runner
from porphyra_launcher.services import Service, Services, responds

ROOT = Path(__file__).parents[2]


def git(folder: Path, *arguments: str) -> None:
    identity = ("-c", "user.name=Test", "-c", "user.email=test@example.com")
    subprocess.run(
        ["git", *identity, "-c", "commit.gpgsign=false", *arguments],
        cwd=folder,
        check=True,
        capture_output=True,
    )


def commit(folder: Path, content: str) -> None:
    (folder / "file.txt").write_text(content)
    git(folder, "add", "file.txt")
    git(folder, "commit", "-m", content)


@pytest.fixture
def paths(tmp_path: Path) -> Paths:
    paths = Paths(tmp_path / "home with spaces")
    paths.create()
    return paths


@pytest.fixture
def origin(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    origin = tmp_path / "origin"
    origin.mkdir()
    git(origin, "init", "-b", "main")
    commit(origin, "one")
    monkeypatch.setenv("PORPHYRA_LAUNCHER_REPOSITORY", str(origin))
    return origin


def repository(paths: Paths) -> Repository:
    return Repository(paths, Runner(lambda _: None))


def test_update_follows_main_and_ignores_release_tags(paths, origin) -> None:
    git(origin, "tag", "v1.0.0")
    commit(origin, "unreleased")
    copy = repository(paths)
    copy.clone()
    assert (paths.repo / "file.txt").read_text() == "unreleased"
    assert not copy.has_update()

    commit(origin, "newer")
    copy.fetch()
    assert copy.has_update()
    copy.checkout(copy.target)
    assert (paths.repo / "file.txt").read_text() == "newer"


def test_update_check_notices_new_commits(paths, origin) -> None:
    controller = Controller(paths, lambda _: None)
    assert controller.update_available() is None

    repository(paths).clone()
    assert controller.update_available() is False
    commit(origin, "two")
    assert controller.update_available() is True

    origin.rename(origin.with_name("offline"))
    assert controller.update_available() is None


def test_local_changes_block_an_update(paths, origin) -> None:
    copy = repository(paths)
    copy.clone()
    copy.ensure_unchanged()
    (paths.repo / "file.txt").write_text("edited")

    with pytest.raises(LauncherError):
        copy.ensure_unchanged()


def test_backup_restores_data_and_keeps_only_recent_copies(paths) -> None:
    paths.database.write_bytes(b"")
    runner_now = datetime.now()
    subprocess.run(
        ["sqlite3", str(paths.database), "create table t(v); insert into t values(1)"],
        check=True,
    )
    saved = database.backup(paths, runner_now)
    database.remove(paths)
    assert not paths.database.exists()

    database.restore(paths, saved)
    query = ["sqlite3", str(paths.database), "select v from t"]
    assert subprocess.check_output(query, text=True).strip() == "1"

    for offset in range(1, database.KEPT_BACKUPS + 3):
        database.backup(paths, runner_now + timedelta(seconds=offset))
    assert len(list(paths.backups.iterdir())) == database.KEPT_BACKUPS
    assert not saved.exists()


def test_installer_must_match_its_published_checksum(tmp_path: Path) -> None:
    source = tmp_path / "source"
    source.write_bytes(b"installer")
    good = hashlib.sha256(b"installer").hexdigest()

    homebrew.download(source.as_uri(), tmp_path / "copy", good)
    with pytest.raises(LauncherError):
        homebrew.download(source.as_uri(), tmp_path / "copy", "0" * 64)


def test_a_release_without_a_checksum_is_refused() -> None:
    asset = {"name": "Homebrew.pkg", "browser_download_url": "https://example.test"}
    with pytest.raises(LauncherError):
        homebrew.select_package({"assets": [asset]})


def test_installer_signed_by_another_team_is_refused(tmp_path: Path) -> None:
    class OtherSigner(Runner):
        def run(self, command, **_):
            return "1. Developer ID Installer: Someone Else (ABCDE12345)"

    with pytest.raises(LauncherError):
        homebrew.verify_signature(tmp_path / "x.pkg", OtherSigner(lambda _: None))


def test_services_start_and_stop_with_their_children(paths) -> None:
    (paths.repo).mkdir()
    port = 48231
    url = f"http://127.0.0.1:{port}"
    server = f"{sys.executable} -m http.server {port} --bind 127.0.0.1"
    service = Service("test", ("sh", "-c", f"{server} & wait"), ".", url)
    services = Services(paths)

    services.start([service], timeout=20)
    assert services.running and responds(url)

    # A second launcher instance can clean up after a force quit.
    Services(paths).stop_leftovers()
    assert not responds(url)
    services.stop()


def test_a_server_that_exits_is_reported(paths) -> None:
    paths.repo.mkdir()
    service = Service("broken", ("false",), ".", "http://127.0.0.1:48232")

    with pytest.raises(LauncherError, match="broken"):
        Services(paths).start([service], timeout=20)


def test_theme_matches_the_web_app() -> None:
    css = (ROOT / "frontend/lib/theme/globals.css").read_text()
    light, dark = css.split("\n.dark {")

    for block, tokens in ((light, theme.LIGHT), (dark, theme.DARK)):
        for name, value in tokens.items():
            match = re.search(rf"--{name}: oklch\(([^)]*)\)", block)
            assert match, name
            assert tuple(float(part) for part in match[1].split()) == value, name
