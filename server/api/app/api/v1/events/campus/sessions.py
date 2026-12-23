from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events._responses import campus_event_response
from app.api.v1.events.schemas import CampusEventResponse, SaveCampusEventSessionRequest
from app.auth import CurrentUser
from app.db.models import CampusEvent, EventSession
from app.db.schemas.session_time import SessionTime
from app.permissions import require_action
from app.scheduling.event_sessions import resolved_fold
from app.sync.audience import church_member_user_ids, permitted_church_member_user_ids
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()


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
) -> CampusEventResponse:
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
        for team in session.campus_teams:
            if team.call_time is not None:
                team.call_time += start - previous_start
    session.name = payload.name.strip()
    session.is_public = payload.is_public
    session.timing = timing.model_dump(mode="json")
    session.disambiguation = resolved_fold(start.astimezone(zone))
    session.local_day = start.astimezone(zone).date()
    if session.is_primary:
        event.starts_at, event.ends_at = start, end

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
