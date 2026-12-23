"""Carry template changes onto saved dates. Past sessions are never touched."""

from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlmodel import Session, col, select

from app.db.models import (
    CampusEvent,
    CampusEventTeam,
    EventSession,
    RecurringEvent,
    SessionTemplate,
    TemplateSession,
)
from app.scheduling.event_sessions import resolved_fold
from app.scheduling.series_sync import replace_roles
from app.scheduling.session_changes import (
    ask_again,
    delete_session,
    retime_session_teams,
)
from app.scheduling.session_teams import (
    SeriesTeam,
    add_session_teams,
    call_time,
)
from app.scheduling.shift_changes import extend_shifts, split_removed
from app.schemas import LocalDateTimeResolutionError


def upcoming_linked(
    db: Session, template_session_id: object, now: datetime
) -> list[tuple[CampusEvent, EventSession]]:
    sessions = db.exec(
        select(EventSession).where(
            EventSession.template_session_id == template_session_id,
            col(EventSession.campus_event_id).is_not(None),
        )
    ).all()
    return sorted(
        (
            (item.campus_event, item)
            for item in sessions
            if item.campus_event.status in {"draft", "published"}
            and item.window(item.campus_event)[0] > now
        ),
        key=lambda pair: pair[1].window(pair[0])[0],
    )


def has_people_on(team: CampusEventTeam) -> bool:
    return bool(team.volunteers) or any(
        request.status == "pending" for request in team.volunteer_requests
    )


def has_people(session: EventSession) -> bool:
    return any(has_people_on(team) for team in session.campus_teams)


def _place(
    event: CampusEvent, slot: TemplateSession
) -> tuple[datetime, datetime | None] | None:
    """The slot's window on this date, or None if clocks skip that time."""
    anchor = event.starts_at.astimezone(ZoneInfo(event.time_zone)).date()
    try:
        return slot.session_time.resolve(anchor, event.time_zone, "earlier")
    except LocalDateTimeResolutionError:
        return None


def _described(slot: TemplateSession) -> list[SeriesTeam]:
    return [SeriesTeam.model_validate(team) for team in slot.teams]


def add_pending(
    db: Session, template: SessionTemplate, slot: TemplateSession, now: datetime
) -> None:
    """Offer a new template session to every upcoming date still linked."""
    events = db.exec(
        select(CampusEvent).where(
            CampusEvent.session_template_id == template.id,
            col(CampusEvent.status).in_(["draft", "published"]),
            col(CampusEvent.starts_at) > now,
        )
    ).all()
    for event in events:
        window = _place(event, slot)
        if window is None or window[0] <= now:
            continue
        local = window[0].astimezone(ZoneInfo(event.time_zone))
        session = EventSession(
            template_session_id=slot.id,
            origin_template_session_id=slot.id,
            name=slot.name,
            is_public=slot.is_public,
            is_pending=True,
            timing=dict(slot.timing),
            local_day=local.date(),
            disambiguation=resolved_fold(local),
        )
        event.sessions.append(session)
        db.flush()
        add_session_teams(db, event, session, _described(slot))
        db.add(event)


def update_linked(
    db: Session,
    slot: TemplateSession,
    *,
    retimed: bool,
    previous_teams: list[SeriesTeam],
    now: datetime,
) -> None:
    """Apply an edited template session to the saved sessions still following it."""
    for event, session in upcoming_linked(db, slot.id, now):
        if retimed:
            window = _place(event, slot)
            if window is None or window[0] <= now:
                continue
            _move(db, event, session, slot, window, now)
        session.name = slot.name
        session.is_public = slot.is_public
        db.add(session)
        _update_teams(db, event, session, previous_teams, _described(slot), now)


def _update_teams(
    db: Session,
    event: CampusEvent,
    session: EventSession,
    before: list[SeriesTeam],
    after: list[SeriesTeam],
    now: datetime,
) -> None:
    """Apply only what the template changed, never dropping someone's place."""
    old = {item.team_id: item for item in before}
    new = {item.team_id: item for item in after}
    # On the main session the series' own teams take priority over the template.
    if session.is_primary and event.recurring_event_id:
        series = db.get(RecurringEvent, event.recurring_event_id)
        for team in series.teams if series else []:
            old.pop(team.team_id, None)
            new.pop(team.team_id, None)
    saved = {team.team_id: team for team in session.campus_teams}
    add_session_teams(
        db,
        event,
        session,
        [item for key, item in new.items() if key not in old and key not in saved],
    )
    start, _ = session.window(event)
    for key, row in saved.items():
        if key in old and key not in new:
            if not has_people_on(row):
                session.campus_teams.remove(row)
                db.delete(row)
            continue
        if key not in old or old[key] == new[key]:
            continue
        item = new[key]
        if old[key].notes != item.notes:
            row.notes = list(item.notes)
        if old[key].call_time_offset_minutes != item.call_time_offset_minutes:
            row.call_time = call_time(start, item)
            ask_again(db, row)
        if old[key].roles != item.roles:
            replace_roles(row, item.roles)
        db.add(row)
    db.flush()


def _move(
    db: Session,
    event: CampusEvent,
    session: EventSession,
    slot: TemplateSession,
    window: tuple[datetime, datetime | None],
    now: datetime,
) -> None:
    start, end = window
    previous = session.window(event)[0]
    local = start.astimezone(ZoneInfo(event.time_zone))
    session.timing = dict(slot.timing)
    session.local_day = local.date()
    session.disambiguation = resolved_fold(local)
    if session.is_primary:
        event.starts_at, event.ends_at = start, end
        event.flag_moved_doors(previous)
        db.add(event)
    retime_session_teams(
        db, session, previous_start=previous, delta=start - previous, now=now
    )


def remove_template_sessions(
    db: Session,
    slots: list[TemplateSession],
    *,
    remove: set[object],
    cancel_scheduled: set[object],
    now: datetime,
) -> None:
    """Delete the chosen saved sessions and unlink every one that stays."""
    removable: set[object] = set()
    for slot in slots:
        for event, session in upcoming_linked(db, slot.id, now):
            removable.add(session.id)
            if has_people(session):
                if session.id in cancel_scheduled:
                    delete_session(db, event, session)
                elif session.id in remove:
                    raise HTTPException(
                        409, "People are now scheduled. Review the dates again."
                    )
            elif session.id in remove or session.id in cancel_scheduled:
                delete_session(db, event, session)
    if (remove | cancel_scheduled) - removable:
        raise HTTPException(409, "Those dates have changed. Review them again.")
    db.flush()
    for slot in slots:
        for session in db.exec(
            select(EventSession).where(EventSession.template_session_id == slot.id)
        ).all():
            session.template_session_id = None
            session.origin_template_session_id = None
            db.add(session)
        for session in db.exec(
            select(EventSession).where(
                EventSession.origin_template_session_id == slot.id
            )
        ).all():
            session.origin_template_session_id = None
            db.add(session)
    db.flush()


def apply_shifts(db: Session, template: SessionTemplate, now: datetime) -> None:
    """Carry new shift groupings to upcoming dates that follow the template."""
    events = db.exec(
        select(CampusEvent).where(
            CampusEvent.session_template_id == template.id,
            col(CampusEvent.status).in_(["draft", "published"]),
            col(CampusEvent.starts_at) > now,
        )
    ).all()
    for event in events:
        if event.shifts is None:
            split_removed(db, event)
            extend_shifts(db, event, now)
