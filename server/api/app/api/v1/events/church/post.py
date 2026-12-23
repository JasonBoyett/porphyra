from fastapi import APIRouter, status

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events._responses import church_event_response
from app.api.v1.events.date_time import (
    resolve_event_range_or_422,
    resolve_optional_time_or_422,
)
from app.api.v1.events.schemas import CreateChurchEventRequest, EventResponse
from app.auth import CurrentUser
from app.db.models import ChurchEvent
from app.permissions import require_action
from app.scheduling.event_sessions import sync_event_sessions

router = APIRouter()


@router.post("/", operation_id="createChurchEvent", status_code=status.HTTP_201_CREATED)
def create_church_event(
    payload: CreateChurchEventRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> EventResponse:
    membership = get_church_membership_or_404(payload.church_id, user=user, db=db)
    require_action(membership, db, action="events.manage", church_id=payload.church_id)
    starts_at, ends_at = resolve_event_range_or_422(
        payload.starts_at,
        payload.ends_at,
        payload.time_zone,
    )
    event = ChurchEvent(
        church_id=payload.church_id,
        title=payload.title,
        description=payload.description,
        time_zone=payload.time_zone,
        starts_at=starts_at,
        ends_at=ends_at,
        building_opens_at=resolve_optional_time_or_422(
            payload.building_opens_at, payload.time_zone
        ),
        public_doors_at=resolve_optional_time_or_422(
            payload.public_doors_at, payload.time_zone
        ),
    )
    sync_event_sessions(event)
    db.add(event)
    db.commit()
    db.refresh(event)
    return church_event_response(event)
