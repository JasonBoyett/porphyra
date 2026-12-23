"""A church's events over a date range, planned or not, for calendar views."""

from datetime import timedelta
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from pydantic import AwareDatetime
from sqlmodel import col, select

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events.campus.get import campus_event_list_item
from app.api.v1.events.campus.recurring import (
    occurrence_urgency,
    unplanned_occurrences,
)
from app.api.v1.events.schemas import CampusEventListItem
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import CampusEvent
from app.permissions import action_is_permitted, can_view_events
from app.schemas import ApiModel, TimeZoneName
from app.sync.openapi import sync_tags

router = APIRouter()

MAX_RANGE = timedelta(days=100)


class CalendarOpenDate(ApiModel):
    """A date a recurring series expects, with no plan saved for it yet."""

    series_id: UUID
    campus_id: UUID
    campus_name: str
    title: str
    time_zone: TimeZoneName
    starts_at: AwareDatetime
    # Only people who can plan this campus are told a date needs attention.
    urgency: Literal["warning", "severe"] | None


class EventCalendarResponse(ApiModel):
    manageable_campus_ids: list[UUID]
    planned: list[CampusEventListItem]
    open_dates: list[CalendarOpenDate]


@router.get(
    "/{church_id}",
    operation_id="getEventCalendar",
    openapi_extra=sync_tags("campus-events"),
)
def get_event_calendar(
    church_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
    range_start: Annotated[AwareDatetime, Query()],
    range_end: Annotated[AwareDatetime, Query()],
    now: Now,
) -> EventCalendarResponse:
    if range_end < range_start or range_end - range_start > MAX_RANGE:
        raise HTTPException(422, "Use a range of at most 100 days.")
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    church = membership.church

    manageable: set[UUID] = set()
    viewable: set[UUID] = set()
    for campus in church.campuses:
        can_manage = action_is_permitted(
            membership,
            db,
            action="events.manage",
            church_id=church_id,
            campus_id=campus.id,
        )
        if can_manage:
            manageable.add(campus.id)
        if can_manage or can_view_events(
            membership, db, church_id=church_id, campus_id=campus.id
        ):
            viewable.add(campus.id)

    # Published plans are visible to every member. Drafts belong to planners.
    events = db.exec(
        select(CampusEvent)
        .where(
            CampusEvent.church_id == church_id,
            col(CampusEvent.starts_at) >= range_start,
            col(CampusEvent.starts_at) <= range_end,
            col(CampusEvent.status).in_(["published", "draft"]),
        )
        .order_by(col(CampusEvent.starts_at))
    ).all()
    planned = [
        campus_event_list_item(event)
        for event in events
        if not event.has_ended(now)
        and (event.status == "published" or event.campus_id in manageable)
    ]

    open_dates = [
        CalendarOpenDate(
            series_id=series.id,
            campus_id=campus.id,
            campus_name=campus.name,
            title=series.title,
            time_zone=campus.time_zone,
            starts_at=occurrence,
            urgency=occurrence_urgency(series, occurrence, now)
            if campus.id in manageable
            else None,
        )
        for campus in church.campuses
        if campus.id in viewable
        for series in campus.recurring_events
        for occurrence in unplanned_occurrences(
            series, db, after=max(range_start, now), until=range_end
        )
    ]
    open_dates.sort(key=lambda item: item.starts_at)
    return EventCalendarResponse(
        manageable_campus_ids=sorted(manageable, key=str),
        planned=planned,
        open_dates=open_dates,
    )
