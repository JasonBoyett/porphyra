from datetime import time
from uuid import UUID, uuid7
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException
from pydantic import Field

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events._responses import campus_event_response
from app.api.v1.events.schemas import CampusEventResponse, SaveCampusEventSessionRequest
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import CampusEvent, CampusEventTeam, EventSession, TeamTemplate
from app.db.schemas import RoleTemplateData
from app.db.schemas.session_time import SessionTime
from app.permissions import require_action
from app.scheduling.event_sessions import (
    confirm_session,
    keep_one_on_the_day,
    refresh_start,
    resolved_fold,
)
from app.scheduling.session_changes import delete_session, retime_session_teams
from app.scheduling.session_teams import SeriesTeam, add_session_teams
from app.scheduling.shift_changes import (
    arrange_shifts,
    bring_crews,
    copy_team,
    set_team_shift,
    split_by_team,
)
from app.scheduling.shifts import ShiftData, event_shifts
from app.schemas import ApiModel
from app.sync.audience import church_member_user_ids, permitted_church_member_user_ids
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()


def _editable_event(
    event_id: UUID, db: DatabaseSession, user: CurrentUser
) -> CampusEvent:
    event = CampusEvent.get_or_404(db, event_id)
    membership = get_church_membership_or_404(event.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=event.church_id,
        campus_id=event.campus_id,
    )
    if event.status not in {"draft", "published"}:
        raise HTTPException(409, "Cancelled events cannot be edited.")
    return event


def _commit(event: CampusEvent, db: DatabaseSession) -> CampusEventResponse:
    db.add(event)
    db.flush()
    recipients = (
        permitted_church_member_user_ids(
            db, event.church_id, action="events.manage", campus_id=event.campus_id
        )
        if event.status == "draft"
        else church_member_user_ids(db, event.church_id)
    )
    response = publish(
        campus_event_response(event, sync_recipient_ids=recipients),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response


@router.post(
    "/{event_id}/sessions",
    operation_id="saveCampusEventSession",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def save_campus_event_session(
    event_id: UUID,
    payload: SaveCampusEventSessionRequest,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    event = _editable_event(event_id, db, user)
    if not payload.name.strip():
        raise HTTPException(422, "A session needs a name.")
    session = next((item for item in event.sessions if item.id == payload.id), None)
    if payload.id is not None and session is None:
        raise HTTPException(404, "Session does not belong to this event.")
    if session and payload.day_offset:
        keep_one_on_the_day(event, session)

    zone = ZoneInfo(event.time_zone)
    anchor = event.starts_at.astimezone(zone).date()
    try:
        timing = SessionTime(
            day_offset=payload.day_offset,
            starts_at=payload.local_start,
            duration_minutes=payload.duration_minutes,
        )
        choice = payload.disambiguation
        if session and choice is None:
            previous = session.session_time
            if (
                previous.day_offset == timing.day_offset
                and previous.starts_at == timing.starts_at
            ):
                choice = session.disambiguation
        start, _ = timing.resolve(anchor, event.time_zone, choice)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error

    if session is None:
        session = EventSession(
            name=payload.name.strip(), timing=timing.model_dump(mode="json")
        )
        event.sessions.append(session)
    else:
        if (
            session.name != payload.name.strip()
            or session.is_public != payload.is_public
            or session.session_time != timing
            or session.window(event)[0] != start
        ):
            session.template_session_id = None
        previous_start, _ = session.window(event)
        retime_session_teams(
            db,
            session,
            previous_start=previous_start,
            delta=start - previous_start,
            now=now,
        )
    session.name = payload.name.strip()
    session.is_public = payload.is_public
    session.timing = timing.model_dump(mode="json")
    session.disambiguation = resolved_fold(start.astimezone(zone))
    session.local_day = start.astimezone(zone).date()
    refresh_start(event)

    return _commit(event, db)


@router.post(
    "/{event_id}/sessions/{session_id}/confirm",
    operation_id="confirmCampusEventSession",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def confirm_campus_event_session(
    event_id: UUID,
    session_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    event = _editable_event(event_id, db, user)
    session = next((item for item in event.sessions if item.id == session_id), None)
    if session is None:
        raise HTTPException(404, "Session does not belong to this event.")
    confirm_session(session, event, now)
    arrange_shifts(db, event, now)
    return _commit(event, db)


@router.post(
    "/{event_id}/sessions/{session_id}/delete",
    operation_id="deleteCampusEventSession",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def delete_campus_event_session(
    event_id: UUID,
    session_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    """Delete a session that has not started. Past sessions are history."""
    event = _editable_event(event_id, db, user)
    session = next((item for item in event.sessions if item.id == session_id), None)
    if session is None:
        raise HTTPException(404, "Session does not belong to this event.")
    if session.window(event)[0] <= now:
        raise HTTPException(409, "Past sessions cannot be deleted.")
    delete_session(db, event, session)
    arrange_shifts(db, event, now)
    return _commit(event, db)


class CloneSession(ApiModel):
    local_start: time
    name: str | None = Field(default=None, min_length=1, max_length=200)
    # Names the block when the original is not in one yet.
    block_name: str = Field(min_length=1, max_length=200)


@router.post(
    "/{event_id}/sessions/{session_id}/clone",
    operation_id="cloneCampusEventSession",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def clone_campus_event_session(
    event_id: UUID,
    session_id: UUID,
    payload: CloneSession,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    """Repeat a session with the same teams, each with the same people."""
    event = _editable_event(event_id, db, user)
    original = next((item for item in event.sessions if item.id == session_id), None)
    if original is None:
        raise HTTPException(404, "Session does not belong to this event.")
    name = (payload.name or original.name).strip()
    if not name or not payload.block_name.strip():
        raise HTTPException(422, "A session and its block need names.")
    zone = ZoneInfo(event.time_zone)
    try:
        timing = SessionTime(
            day_offset=original.session_time.day_offset,
            starts_at=payload.local_start,
            duration_minutes=original.session_time.duration_minutes,
        )
        anchor = event.starts_at.astimezone(zone).date()
        start, _ = timing.resolve(anchor, event.time_zone, "earlier")
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    clone = EventSession(
        name=name,
        is_public=original.is_public,
        timing=timing.model_dump(mode="json"),
        disambiguation=resolved_fold(start.astimezone(zone)),
        local_day=start.astimezone(zone).date(),
    )
    shifts = split_by_team(event)
    event.sessions.append(clone)
    db.flush()

    # Each team keeps its own people across both, and can change that by itself.
    for team_id in {row.team_id for row in original.campus_teams}:
        crews = [
            shift
            for shift in shifts
            if team_id in shift.team_ids and original.id in shift.session_ids
        ]
        for shift in crews:
            shift.session_ids.append(clone.id)
        if not crews:
            shifts.append(
                ShiftData(
                    id=uuid7(),
                    name=payload.block_name.strip(),
                    session_ids=[original.id, clone.id],
                    team_ids=[team_id],
                )
            )
    event.shifts = [shift.model_dump(mode="json") for shift in shifts]

    moved = start - original.window(event)[0]
    copied: set[UUID] = set()
    for row in list(original.campus_teams):
        # One row each. Arranging the shifts adds any further crews.
        if row.team_id not in copied:
            copied.add(row.team_id)
            copy_team(db, row, clone, moved)
    refresh_start(event)
    arrange_shifts(db, event, now)
    return _commit(event, db)


class AddEventTeam(ApiModel):
    team_id: UUID
    template_id: UUID | None = None
    session_ids: list[UUID] = Field(min_length=1, max_length=100)


@router.post(
    "/{event_id}/teams",
    operation_id="addCampusEventTeam",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def add_campus_event_team(
    event_id: UUID,
    payload: AddEventTeam,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    """Put a team, set up from its template if one is named, on some sessions."""
    event = CampusEvent.get_or_404(db, event_id)
    membership = get_church_membership_or_404(event.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="schedule.manage",
        church_id=event.church_id,
        campus_id=event.campus_id,
        team_id=payload.team_id,
    )
    if event.status not in {"draft", "published"}:
        raise HTTPException(409, "Cancelled events cannot be edited.")
    chosen = set(payload.session_ids)
    sessions = [item for item in event.sessions if item.id in chosen]
    if len(sessions) != len(chosen):
        raise HTTPException(422, "Session does not belong to this event.")
    if payload.template_id and db.get(TeamTemplate, payload.template_id) is None:
        raise HTTPException(404, "That template no longer exists.")
    added = [
        session
        for session in sessions
        if all(row.team_id != payload.team_id for row in session.campus_teams)
    ]
    if not added:
        raise HTTPException(409, "That team is already there.")
    item = SeriesTeam(
        team_id=payload.team_id,
        template_id=payload.template_id,
        roles=RoleTemplateData({}),
    )
    for session in added:
        add_session_teams(db, event, session, [item])
    for ministry in event.ministries:
        db.expire(ministry, ["teams"])
    arrange_shifts(db, event, now)
    return _commit(event, db)


class CopyEventTeams(ApiModel):
    from_session_id: UUID
    session_ids: list[UUID] = Field(min_length=1, max_length=100)


@router.post(
    "/{event_id}/teams/copy",
    operation_id="copyCampusEventTeams",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def copy_campus_event_teams(
    event_id: UUID,
    payload: CopyEventTeams,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    """Set sessions up with another session's teams and roles, but not its people."""
    event = CampusEvent.get_or_404(db, event_id)
    membership = get_church_membership_or_404(event.church_id, user=user, db=db)
    sessions = {item.id: item for item in event.sessions}
    chosen = set(payload.session_ids)
    if not chosen | {payload.from_session_id} <= sessions.keys():
        raise HTTPException(422, "Session does not belong to this event.")
    source = sessions[payload.from_session_id]
    # A session with two crews has a row for each. Either one describes the team.
    rows = {row.team_id: row for row in source.campus_teams}
    missing = [
        (row, sessions[session_id])
        for session_id in chosen
        for row in rows.values()
        if all(
            item.team_id != row.team_id for item in sessions[session_id].campus_teams
        )
    ]
    for team_id in {row.team_id for row, _ in missing}:
        require_action(
            membership,
            db,
            action="schedule.manage",
            church_id=event.church_id,
            campus_id=event.campus_id,
            team_id=team_id,
        )
    if event.status not in {"draft", "published"}:
        raise HTTPException(409, "Cancelled events cannot be edited.")
    if not missing:
        raise HTTPException(409, "Those teams are already there.")
    for row, session in missing:
        moved = session.window(event)[0] - source.window(event)[0]
        copy_team(db, row, session, moved)
    arrange_shifts(db, event, now)
    return _commit(event, db)


class SetTeamShift(ApiModel):
    # Always includes the session the team was opened from.
    session_ids: list[UUID] = Field(min_length=1, max_length=100)
    # Tells two crews of one team apart where they meet.
    name: str = Field(min_length=1, max_length=200)


@router.post(
    "/{event_id}/teams/{event_team_id}/shift",
    operation_id="setCampusEventTeamShift",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def set_campus_event_team_shift(
    event_id: UUID,
    event_team_id: UUID,
    payload: SetTeamShift,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    """Choose the sessions one team's crew serves, leaving other teams alone."""
    event = CampusEvent.get_or_404(db, event_id)
    membership = get_church_membership_or_404(event.church_id, user=user, db=db)
    row = db.get(CampusEventTeam, event_team_id)
    if row is None or row.event_ministry.event.id != event.id:
        raise HTTPException(404, "That team is not on this event.")
    require_action(
        membership,
        db,
        action="schedule.manage",
        church_id=event.church_id,
        campus_id=event.campus_id,
        team_id=row.team_id,
    )
    if event.status not in {"draft", "published"}:
        raise HTTPException(409, "Cancelled events cannot be edited.")
    chosen = set(payload.session_ids)
    name = payload.name.strip()
    if row.session_id not in chosen or not chosen <= {i.id for i in event.sessions}:
        raise HTTPException(422, "Use this date's sessions, including the open one.")
    if not name:
        raise HTTPException(422, "Name this shift.")
    set_team_shift(db, row, chosen, name, now)
    return _commit(event, db)


@router.post(
    "/{event_id}/door-times/acknowledge",
    operation_id="acknowledgeCampusEventDoorTimes",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def acknowledge_door_times(
    event_id: UUID, db: DatabaseSession, user: CurrentUser
) -> CampusEventResponse:
    """The planner has seen that the doors moved with the service."""
    event = _editable_event(event_id, db, user)
    event.doors_moved = False
    return _commit(event, db)


class ShiftInput(ApiModel):
    id: UUID | None = None
    name: str = Field(min_length=1, max_length=200)
    session_ids: list[UUID] = Field(min_length=1, max_length=100)
    team_ids: list[UUID] = Field(default_factory=list, max_length=100)


class SaveEventShifts(ApiModel):
    # None goes back to following the template.
    shifts: list[ShiftInput] | None = Field(max_length=50)


@router.post(
    "/{event_id}/shifts",
    operation_id="saveCampusEventShifts",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def save_campus_event_shifts(
    event_id: UUID,
    payload: SaveEventShifts,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    """Arrange one date's shifts."""
    event = _editable_event(event_id, db, user)
    present = {item.id for item in event.sessions}
    for shift in payload.shifts or []:
        if not shift.name.strip() or not set(shift.session_ids) <= present:
            raise HTTPException(422, "Name each shift and use this date's sessions.")
    before = event_shifts(event)
    event.shifts = (
        None
        if payload.shifts is None
        else [
            ShiftData(
                id=shift.id or uuid7(),
                name=shift.name.strip(),
                session_ids=shift.session_ids,
                team_ids=shift.team_ids,
            ).model_dump(mode="json")
            for shift in payload.shifts
        ]
    )
    db.add(event)
    db.flush()
    bring_crews(db, event, before)
    arrange_shifts(db, event, now)
    return _commit(event, db)


@router.post(
    "/{event_id}/detach-template",
    operation_id="detachCampusEventTemplate",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def detach_campus_event_template(
    event_id: UUID, db: DatabaseSession, user: CurrentUser
) -> CampusEventResponse:
    """Make this date its own thing, so template changes no longer reach it."""
    event = _editable_event(event_id, db, user)
    # Keep the shifts the date had while it followed the template.
    if event.shifts is None:
        event.shifts = [item.model_dump(mode="json") for item in event_shifts(event)]
    event.session_template_id = None
    for session in event.sessions:
        session.template_session_id = None
    return _commit(event, db)
