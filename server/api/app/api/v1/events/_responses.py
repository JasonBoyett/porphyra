from typing import cast
from uuid import UUID

from app.api.v1.campuses._responses import campus_location_response
from app.api.v1.events.schemas import (
    CampusEventResponse,
    EventResponse,
    EventSessionResponse,
    EventShift,
)
from app.db.models import CampusEvent, ChurchEvent
from app.scheduling.shifts import event_shifts
from app.schemas import EventStatus


def event_session_responses(
    event: CampusEvent | ChurchEvent,
) -> list[EventSessionResponse]:
    sessions = []
    for item in event.sessions:
        timing = item.session_time
        start, end = item.window(event)
        sessions.append(
            EventSessionResponse(
                template_session_id=item.template_session_id,
                disambiguation=item.disambiguation,
                id=item.id,
                name=item.name,
                is_public=item.is_public,
                is_primary=item.is_primary,
                is_pending=item.is_pending,
                confirm_before=item.confirm_before(event),
                day_offset=timing.day_offset,
                local_start=timing.starts_at,
                duration_minutes=timing.duration_minutes,
                starts_at=start,
                ends_at=end,
            )
        )
    return sorted(sessions, key=lambda item: (item.starts_at, item.id))


def event_shift_responses(event: CampusEvent) -> list[EventShift]:
    return [
        EventShift.model_validate(item.model_dump()) for item in event_shifts(event)
    ]


def campus_event_response(
    event: CampusEvent,
    *,
    sync_recipient_ids: list[UUID],
) -> CampusEventResponse:
    return CampusEventResponse(
        shifts=event_shift_responses(event),
        has_own_shifts=event.shifts is not None,
        doors_moved=event.doors_moved,
        sessions=event_session_responses(event),
        session_template_id=event.session_template_id,
        series_revision=event.series_revision,
        recurring_event_id=event.recurring_event_id,
        original_occurrence_at=event.original_occurrence_at,
        sync_recipient_ids=sync_recipient_ids,
        id=event.id,
        church_id=event.church_id,
        campus_id=event.campus_id,
        campus_location=campus_location_response(event.campus),
        title=event.title,
        description=event.description,
        building_opens_at=event.building_opens_at,
        public_doors_at=event.public_doors_at,
        time_zone=event.time_zone,
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        status=cast(EventStatus, event.status),
        is_staffed=event.is_staffed,
        is_fully_staffed=event.is_fully_staffed,
        teams_needing_confirmation=[
            team.id for team in event.teams_needing_confirmation
        ],
    )


def church_event_response(event: ChurchEvent) -> EventResponse:
    return EventResponse(
        sessions=event_session_responses(event),
        id=event.id,
        church_id=event.church_id,
        title=event.title,
        description=event.description,
        building_opens_at=event.building_opens_at,
        public_doors_at=event.public_doors_at,
        time_zone=event.time_zone,
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        status=cast(EventStatus, event.status),
        is_staffed=event.is_staffed,
        is_fully_staffed=event.is_fully_staffed,
        teams_needing_confirmation=[
            team.id for team in event.teams_needing_confirmation
        ],
    )
