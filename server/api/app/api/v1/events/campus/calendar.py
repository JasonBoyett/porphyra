"""A church's events over a date range, planned or not, for calendar views."""

from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo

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
from app.db.models import CampusEvent, EventSession, RecurringEvent
from app.permissions import action_is_permitted, can_view_events
from app.schemas import ApiModel, LocalDateTimeResolutionError, TimeZoneName
from app.sync.openapi import sync_tags

router = APIRouter()

MAX_RANGE = timedelta(days=100)


class CalendarOpenDate(ApiModel):
    """A date a recurring series expects, with no plan saved for it yet."""

    original_occurrence_at: AwareDatetime | None = None
    template_session_id: UUID | None = None
    session_name: str | None = None
    series_id: UUID
    campus_id: UUID
    campus_name: str
    title: str
    is_church_wide: bool = False
    time_zone: TimeZoneName
    starts_at: AwareDatetime
    # Only people who can plan this campus are told a date needs attention.
    urgency: Literal["warning", "severe"] | None


class EventCalendarResponse(ApiModel):
    manageable_campus_ids: list[UUID]
    planned: list[CampusEventListItem]
    open_dates: list[CalendarOpenDate]


def _project_dates(
    series: RecurringEvent,
    db: DatabaseSession,
    start: datetime,
    end: datetime,
    now: datetime,
    can_manage: bool,
) -> list[CalendarOpenDate]:
    campus = series.campus
    zone = ZoneInfo(campus.time_zone)
    template = series.session_template
    slots = template.sessions if template else []
    offsets = [slot.session_time.day_offset for slot in slots] or [0]
    # Include anchors outside this window, even across a change in UTC offset.
    after = start - timedelta(days=max(offsets) + 1) if slots else start
    until = end - timedelta(days=min(offsets) - 1) if slots else end
    dates = []
    for origin in unplanned_occurrences(series, db, after=after, until=until):
        day = origin.astimezone(zone).date()
        for slot in slots or [None]:
            instant = origin
            if slot and not slot.is_primary:
                try:
                    instant, _ = slot.session_time.resolve(
                        day, campus.time_zone, "earlier"
                    )
                except LocalDateTimeResolutionError:
                    # Match the recurrence engine's spring-forward gap policy.
                    continue
            if start <= instant <= end:
                dates.append(
                    CalendarOpenDate(
                        series_id=series.id,
                        campus_id=campus.id,
                        campus_name=campus.name,
                        title=series.title,
                        is_church_wide=series.is_church_wide,
                        time_zone=campus.time_zone,
                        starts_at=instant,
                        original_occurrence_at=origin if slot else None,
                        template_session_id=slot.id if slot else None,
                        session_name=slot.name if slot else None,
                        urgency=occurrence_urgency(series, origin, now)
                        if can_manage
                        else None,
                    )
                )
    return dates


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
    # A session can fall arbitrarily far from the anchor. Bound the query
    # by its indexed local day, allowing a day either side for all time zones,
    # then test the exact instants below.
    candidates = select(EventSession.campus_event_id).where(
        col(EventSession.local_day)
        >= range_start.astimezone(UTC).date() - timedelta(days=1),
        col(EventSession.local_day)
        <= range_end.astimezone(UTC).date() + timedelta(days=1),
    )
    events = db.exec(
        select(CampusEvent)
        .where(
            CampusEvent.church_id == church_id,
            col(CampusEvent.id).in_(candidates),
            col(CampusEvent.status).in_(["published", "draft"]),
        )
        .order_by(col(CampusEvent.starts_at))
    ).all()
    planned = [
        campus_event_list_item(event)
        for event in events
        if not event.has_ended(now)
        and (event.status == "published" or event.campus_id in manageable)
        and any(
            range_start <= item.window(event)[0] <= range_end
            for item in event.sessions
            if not item.has_lapsed(event, now)
        )
    ]

    open_dates = [
        item
        for campus in church.campuses
        for series in campus.recurring_events
        # A shared gathering is everyone's, wherever it is hosted.
        if campus.id in viewable or series.is_church_wide and viewable
        for item in _project_dates(
            series, db, max(range_start, now), range_end, now, campus.id in manageable
        )
    ]
    open_dates.sort(key=lambda item: item.starts_at)
    return EventCalendarResponse(
        manageable_campus_ids=sorted(manageable, key=str),
        planned=planned,
        open_dates=open_dates,
    )
