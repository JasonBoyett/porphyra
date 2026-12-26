"""Sessions are equals. The one that opens the day is worked out, never stored."""

from collections.abc import Iterable
from datetime import time
from typing import Protocol

from app.db.schemas.session_time import SessionTime


class _Timed(Protocol):
    @property
    def session_time(self) -> SessionTime: ...


def on_the_day[T: _Timed](sessions: Iterable[T]) -> list[T]:
    """Sessions on the event's own date, earliest first."""
    return sorted(
        (item for item in sessions if item.session_time.day_offset == 0),
        key=_order,
    )


def _order(item: _Timed) -> tuple[time, bool, str]:
    later = getattr(item, "disambiguation", None) == "later"
    return item.session_time.starts_at, later, str(getattr(item, "id", ""))
