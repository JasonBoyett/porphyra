from typing import cast
from uuid import UUID

from app.api.v1.campuses._responses import campus_location_response
from app.api.v1.events.schemas import CampusEventResponse, EventResponse
from app.db.models import CampusEvent, ChurchEvent
from app.schemas import EventStatus


def campus_event_response(
	event: CampusEvent,
	*,
	sync_recipient_ids: list[UUID],
) -> CampusEventResponse:
	return CampusEventResponse(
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
		id=event.id,
		church_id=event.church_id,
		title=event.title,
		description=event.description,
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
