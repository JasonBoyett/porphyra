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
from app.db.models import CampusEvent, EventSession
from app.db.schemas.session_time import SessionTime
from app.permissions import require_action
from app.scheduling.event_sessions import confirm_session, resolved_fold
from app.scheduling.session_changes import delete_session, retime_session_teams
from app.scheduling.shift_changes import extend_shifts, split_removed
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
    if session and session.is_primary and payload.day_offset:
        raise HTTPException(422, "Move the event to change its primary day.")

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
        start, end = timing.resolve(anchor, event.time_zone, choice)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error

    if session is None:
        session = EventSession(name=payload.name.strip())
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
    if session.is_primary:
        previous = event.starts_at
        event.starts_at, event.ends_at = start, end
        event.flag_moved_doors(previous)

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
    extend_shifts(db, event, now)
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
    if session.is_primary:
        raise HTTPException(409, "Cancel the event to remove its main session.")
    if session.window(event)[0] <= now:
        raise HTTPException(409, "Past sessions cannot be deleted.")
    delete_session(db, event, session)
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
    split_removed(db, event)
    extend_shifts(db, event, now)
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
