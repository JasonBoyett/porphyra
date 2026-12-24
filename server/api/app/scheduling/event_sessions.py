"""Apply event-level timing changes while preserving each session's wall time."""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from app.db.models import CampusEvent, ChurchEvent, EventSession
from app.db.schemas.session_time import SessionTime
from app.schemas.date_time import LocalTimeDisambiguation


def resolved_fold(local: datetime) -> LocalTimeDisambiguation | None:
    """Only retain a choice for an actual repeated wall-clock time."""
    if local.replace(fold=0).utcoffset() == local.replace(fold=1).utcoffset():
        return None
    return "later" if local.fold else "earlier"


def confirm_session(
    session: EventSession, event: CampusEvent | ChurchEvent, now: datetime
) -> None:
    """Confirm a pending session, unless its day has already arrived."""
    if session.has_lapsed(event, now):
        raise HTTPException(409, "This session was not confirmed in time.")
    if session.is_pending:
        session.is_pending = False
        refresh_start(event)


def is_only_one_on_the_day(event: CampusEvent, session: EventSession) -> bool:
    return session.session_time.day_offset == 0 and not any(
        item is not session
        and item.session_time.day_offset == 0
        and not item.is_pending
        for item in event.sessions
    )


def keep_one_on_the_day(event: CampusEvent, leaving: EventSession) -> None:
    """An event happens on its date, so something has to be on that date."""
    if is_only_one_on_the_day(event, leaving):
        raise HTTPException(
            409, "This is the only session that day. Cancel the event instead."
        )


def refresh_start(event: CampusEvent | ChurchEvent) -> None:
    """The event begins, and its doors open, with its earliest session."""
    previous = event.starts_at
    event.starts_at, event.ends_at = event.opening_session.window(event)
    event.flag_moved_doors(previous)


def sync_event_sessions(
    event: CampusEvent | ChurchEvent, moved: EventSession | None = None
) -> None:
    """Follow a changed event date or time.

    A new date takes every session with it. A new time moves one session, the
    one that opens the day unless another is named.
    """
    zone = ZoneInfo(event.time_zone)
    local = event.starts_at.astimezone(zone)
    duration = None
    if event.ends_at is not None:
        elapsed = event.ends_at.astimezone(UTC) - event.starts_at.astimezone(UTC)
        duration = int(elapsed // timedelta(minutes=1)) or None
    timing = SessionTime(starts_at=local.time(), duration_minutes=duration)
    if not event.sessions:
        event.sessions.append(
            EventSession(name=event.title, timing=timing.model_dump(mode="json"))
        )
    session = moved or event.opening_session
    session.timing = timing.model_dump(mode="json")
    session.disambiguation = resolved_fold(local)
    for item in event.sessions:
        start, _ = item.window(event)
        item.local_day = start.astimezone(zone).date()
    refresh_start(event)
