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
    session.is_pending = False


def sync_event_sessions(event: CampusEvent | ChurchEvent) -> None:
    """Create the initial session, or move existing sessions with the event."""
    zone = ZoneInfo(event.time_zone)
    local = event.starts_at.astimezone(zone)
    duration = None
    if event.ends_at is not None:
        elapsed = event.ends_at.astimezone(UTC) - event.starts_at.astimezone(UTC)
        duration = int(elapsed // timedelta(minutes=1)) or None
    timing = SessionTime(starts_at=local.time(), duration_minutes=duration)
    if not event.sessions:
        event.sessions.append(EventSession(name=event.title, is_primary=True))
    primary = event.primary_session
    primary.timing = timing.model_dump(mode="json")
    primary.local_day = local.date()
    primary.disambiguation = resolved_fold(local)
    for item in event.sessions:
        if item.is_primary:
            continue
        start, _ = item.window(event)
        item.local_day = start.astimezone(zone).date()
