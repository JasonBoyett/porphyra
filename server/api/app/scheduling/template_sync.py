"""Carry template changes onto saved dates. Past sessions are never touched."""

from collections.abc import Sequence
from datetime import datetime
from uuid import UUID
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
from app.scheduling.event_sessions import (
    is_only_one_on_the_day,
    refresh_start,
    resolved_fold,
)
from app.scheduling.series_sync import replace_roles
from app.scheduling.session_changes import (
    ask_again,
    delete_session,
    delete_team,
    retime_session_teams,
)
from app.scheduling.session_teams import (
    SeriesTeam,
    add_session_teams,
    call_time,
    resolved,
)
from app.scheduling.shift_changes import align_crews, arrange_shifts
from app.scheduling.shifts import shift_of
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


def _described(db: Session, slot: TemplateSession) -> list[SeriesTeam]:
    return resolved(db, [SeriesTeam.model_validate(team) for team in slot.teams])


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
        add_session_teams(db, event, session, _described(db, slot))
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
            if slot.session_time.day_offset and is_only_one_on_the_day(event, session):
                continue
            _move(db, event, session, slot, window, now)
        session.name = slot.name
        session.is_public = slot.is_public
        db.add(session)
        _update_teams(db, event, session, slot, previous_teams, _described(db, slot))


def _template_crews(
    slot: TemplateSession, rows: Sequence[CampusEventTeam]
) -> dict[UUID, UUID | None]:
    """The template's crew that each of one team's saved rows belongs to.

    A date that arranged its own crews has its own ids. They are then matched by
    name, and a single renamed crew by being the only one left.
    """
    serving = {
        UUID(item["id"]): item["name"]
        for item in slot.template.shifts
        if str(slot.id) in item["template_session_ids"]
        and (not item["team_ids"] or str(rows[0].team_id) in item["team_ids"])
    }
    found: dict[UUID, UUID | None] = {row.id: None for row in rows}
    crews = {row.id: crew for row in rows if (crew := shift_of(row))}

    def pair(row_id: UUID, crew_id: UUID) -> None:
        found[row_id] = crew_id
        del crews[row_id], serving[crew_id]

    for row_id, crew in list(crews.items()):
        if crew.id in serving:
            pair(row_id, crew.id)
    for row_id, crew in list(crews.items()):
        named = next((i for i, name in serving.items() if name == crew.name), None)
        if named:
            pair(row_id, named)
    if len(crews) == len(serving) == 1:
        pair(next(iter(crews)), next(iter(serving)))
    return found


def _update_teams(
    db: Session,
    event: CampusEvent,
    session: EventSession,
    slot: TemplateSession,
    before: list[SeriesTeam],
    after: list[SeriesTeam],
) -> None:
    """Apply only what the template changed, never dropping someone's place."""
    old = {(item.team_id, item.shift_id): item for item in before}
    new = {(item.team_id, item.shift_id): item for item in after}
    # Where the series put its own teams, those take priority over the template.
    if session.follows_series and event.recurring_event_id:
        series = db.get(RecurringEvent, event.recurring_event_id)
        for team in series.teams if series else []:
            old = {key: old[key] for key in old if key[0] != team.team_id}
            new = {key: new[key] for key in new if key[0] != team.team_id}
    rows = list(session.campus_teams)
    saved = {row.team_id for row in rows}
    described, wanted = {team for team, _ in old}, {team for team, _ in new}
    add_session_teams(
        db,
        event,
        session,
        [item for item in new.values() if item.team_id not in described | saved],
    )
    start, _ = session.window(event)
    crews: dict[UUID, UUID | None] = {}
    for team_id in saved:
        crews |= _template_crews(slot, [row for row in rows if row.team_id == team_id])
    for row in rows:
        if row.team_id in described - wanted:
            if not has_people_on(row):
                delete_team(db, row)
            continue
        crew_id = crews[row.id]
        if crew_id is None and any(
            crews[other.id] for other in rows if other.team_id == row.team_id
        ):
            continue  # A crew this date added. The template describes the others.
        key, everyone = (row.team_id, crew_id), (row.team_id, None)
        previous = old.get(key) or old.get(everyone)
        item = new.get(key) or new.get(everyone)
        if previous is None or item is None or previous == item:
            continue
        if item.template_id and item.template_id == previous.template_id:
            continue  # The team template carries its own changes.
        row.team_template_id = item.template_id
        if previous.notes != item.notes:
            row.notes = list(item.notes)
        if previous.call_time_offset_minutes != item.call_time_offset_minutes:
            row.call_time = call_time(start, item)
            ask_again(db, row)
        if previous.roles != item.roles:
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
    start, _ = window
    previous = session.window(event)[0]
    local = start.astimezone(ZoneInfo(event.time_zone))
    session.timing = dict(slot.timing)
    session.local_day = local.date()
    session.disambiguation = resolved_fold(local)
    refresh_start(event)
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


def _following(
    db: Session, template: SessionTemplate, now: datetime
) -> Sequence[CampusEvent]:
    return db.exec(
        select(CampusEvent).where(
            CampusEvent.session_template_id == template.id,
            col(CampusEvent.status).in_(["draft", "published"]),
            col(CampusEvent.starts_at) > now,
        )
    ).all()


def match_crews(db: Session, template: SessionTemplate, now: datetime) -> None:
    """Sort saved teams into the template's crews, without inviting anybody yet."""
    for event in _following(db, template, now):
        align_crews(db, event)


def apply_shifts(db: Session, template: SessionTemplate, now: datetime) -> None:
    """Carry new shift groupings to upcoming dates that follow the template."""
    for event in _following(db, template, now):
        arrange_shifts(db, event, now)
