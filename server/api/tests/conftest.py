import os
from collections.abc import Callable, Iterator
from datetime import datetime
from pathlib import Path

import pytest

test_database_path = Path(__file__).with_name("test-porphyra.sqlite3")
test_database_path.unlink(missing_ok=True)
os.environ["PORPHYRA_DATABASE_URL"] = f"sqlite:///{test_database_path}"


@pytest.fixture
def set_now() -> Iterator[Callable[[datetime], None]]:
    """Freeze the instant API requests are handled at, restoring it afterwards."""
    from app.clock import get_now
    from app.main import app

    def _set(value: datetime) -> None:
        app.dependency_overrides[get_now] = lambda: value

    try:
        yield _set
    finally:
        app.dependency_overrides.pop(get_now, None)
