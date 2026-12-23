from datetime import UTC, date, datetime, time, timedelta
from typing import Literal, Self
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException
from pydantic import AwareDatetime, Field, model_validator
from sqlalchemy.exc import IntegrityError
from sqlmodel import col, select

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events._responses import campus_event_response
from app.api.v1.events.campus.teams.volunteers.post import request_volunteer
from app.api.v1.events.campus.templates import (
    SessionTemplateDetails,
    materialize_sessions,
    template_details,
)
from app.api.v1.events.date_time import resolve_wall_clock_or_422
from app.api.v1.events.schemas import AssignVolunteerRequest, CampusEventResponse
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import (
    Campus,
    CampusEvent,
    CampusEventMinistry,
    CampusEventTeam,
    RecurringEvent,
    RecurringEventRevision,
    RecurringEventTeam,
    ServiceGroup,
    SessionTemplate,
    Team,
    TeamMembership,
)
from app.db.schemas import RoleTemplateData
from app.permissions import action_is_permitted, require_action
from app.scheduling.event_sessions import sync_event_sessions
from app.scheduling.recurrence import Recurrence
from app.scheduling.requirements import unmet
from app.scheduling.roles import build_team_role_data, ensure_team_roles
from app.scheduling.series_sync import sync_plan
from app.schemas import ApiModel, WallClockDateTime
from app.sync.audience import church_member_user_ids, permitted_church_member_user_ids
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()


class SeriesTeam(ApiModel):
    team_id: UUID
    roles: RoleTemplateData
    notes: list[str] = Field(default_factory=list)
    call_time_offset_minutes: int | None = Field(default=None, ge=-10080, le=10080)


class SeriesFields(ApiModel):
    campus_id: UUID
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    start_date: date = Field(ge=date(1900, 1, 1), le=date(2200, 12, 31))
    starts_at: time
    duration_minutes: int | None = Field(default=None, ge=1, le=1440)
    recurrence: Recurrence
    teams: list[SeriesTeam]
    group_id: UUID | None = None
    # Staff not expected at this series. Nobody is told; they just don't appear.
    exempt_user_ids: list[UUID] = Field(default_factory=list)
    is_active: bool = True
    reminder_days: int = Field(
        default=7,
        ge=0,
        le=365,
        description="Days before an unplanned occurrence to remind planners; 0 is off.",
    )
    severe_days: int = Field(default=3, ge=0, le=364)
    visibility_days: int = Field(default=30, ge=1, le=365)

    @model_validator(mode="after")
    def check_schedule(self) -> Self:
        if "visibility_days" not in self.model_fields_set:
            self.visibility_days = max(self.visibility_days, self.reminder_days)
        if self.visibility_days < self.reminder_days:
            raise ValueError("Visibility must cover the warning window.")
        if "severe_days" not in self.model_fields_set:
            self.severe_days = max(0, min(3, self.reminder_days - 1))
        if self.severe_days and self.severe_days >= self.reminder_days:
            raise ValueError(
                "Severe reminders must be closer to the event than warnings."
            )
        if (
            self.starts_at.tzinfo
            or self.starts_at.microsecond
            or not self.title.strip()
        ):
            raise ValueError("Use a title and a local time precise to seconds.")
        if self.recurrence.until and self.recurrence.until < self.start_date:
            raise ValueError("The end date precedes the start date.")
        return self


class SeriesInput(SeriesFields):
    id: UUID | None = None


class EditSeriesInput(SeriesFields):
    expected_revision: int = Field(ge=1)


class SyncSeriesInput(ApiModel):
    expected_revision: int = Field(ge=1)


class SeriesResponse(SeriesFields):
    session_template_id: UUID | None = None
    id: UUID
    revision: int
    needs_customization: bool
    urgency: Literal["warning", "severe"] | None
    time_zone: str
    upcoming: list[AwareDatetime]
    next_visibility_at: AwareDatetime | None = None


class VolunteerChoice(ApiModel):
    team_id: UUID
    team_membership_id: UUID
    name: str
    # Blocking joining requirements still open; they cannot be scheduled yet.
    requirements_unmet: int = 0


class ServiceGroupResponse(ApiModel):
    id: UUID
    campus_id: UUID
    name: str


class RecurringSchedule(ApiModel):
    templates: list[SessionTemplateDetails] = Field(default_factory=list)
    can_manage_templates: bool = False
    groups: list[ServiceGroupResponse] = Field(default_factory=list)
    series: list[SeriesResponse]
    volunteers: list[VolunteerChoice]


class OccurrenceInput(ApiModel):
    original_occurrence_at: AwareDatetime
    status: Literal["draft", "published", "cancelled"]
    starts_at: WallClockDateTime | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=1440)
    teams: list[SeriesTeam] | None = None
    invitation: AssignVolunteerRequest | None = None


def _team_defaults(series: RecurringEvent) -> list[SeriesTeam]:
    return [
        SeriesTeam.model_validate(item, from_attributes=True) for item in series.teams
    ]


def _saved_days(
    series: RecurringEvent, db: DatabaseSession, after: datetime
) -> set[date]:
    """Campus-local days that already hold a plan, cancelled or not.

    A series can have one occurrence per campus-local day. Changing its start
    time must not resurrect a cancelled or already planned slot.
    """
    timezone = ZoneInfo(series.campus.time_zone)
    return {
        instant.astimezone(timezone).date()
        for instant in db.exec(
            select(CampusEvent.original_occurrence_at).where(
                CampusEvent.recurring_event_id == series.id,
                col(CampusEvent.original_occurrence_at) >= after - timedelta(days=1),
            )
        ).all()
        if instant is not None
    }


def occurrence_urgency(
    series: RecurringEvent, occurrence: datetime, now: datetime
) -> Literal["warning", "severe"] | None:
    """How loudly planners are told that an unplanned occurrence needs a plan."""
    if not series.reminder_days:
        return None
    remaining = occurrence - now
    if series.severe_days and remaining <= timedelta(days=series.severe_days):
        return "severe"
    if remaining <= timedelta(days=series.reminder_days):
        return "warning"
    return None


def unplanned_occurrences(
    series: RecurringEvent,
    db: DatabaseSession,
    *,
    after: datetime,
    until: datetime,
) -> list[datetime]:
    """Unplanned occurrences from `after` through `until`, ignoring visibility."""
    if not series.is_active:
        return []
    timezone = ZoneInfo(series.campus.time_zone)
    saved = _saved_days(series, db, after)
    rule = Recurrence.model_validate(series.recurrence)
    found: list[datetime] = []
    for occurrence in rule.occurrences(
        series.start_date, series.scheduled_start, series.campus.time_zone, after
    ):
        if occurrence > until:
            break
        if occurrence.astimezone(timezone).date() not in saved:
            found.append(occurrence)
    return found


def _response(
    series: RecurringEvent, db: DatabaseSession, now: datetime
) -> SeriesResponse:
    rule = Recurrence.model_validate(series.recurrence)
    zone = series.campus.time_zone
    timezone = ZoneInfo(zone)
    saved = _saved_days(series, db, now)
    projected = rule.occurrences(series.start_date, series.scheduled_start, zone, now)
    window = timedelta(days=series.visibility_days)
    cutoff = now + window
    upcoming: list[datetime] = []
    next_visibility_at = None
    if series.is_active:
        for occurrence in projected:
            if occurrence.astimezone(timezone).date() in saved:
                continue
            if occurrence > cutoff:
                next_visibility_at = occurrence - window
                break
            upcoming.append(occurrence)
    urgency = occurrence_urgency(series, upcoming[0], now) if upcoming else None
    return SeriesResponse(
        session_template_id=series.session_template_id,
        id=series.id,
        revision=series.revision,
        campus_id=series.campus_id,
        title=series.title,
        description=series.description,
        start_date=series.start_date,
        starts_at=series.scheduled_start,
        duration_minutes=series.scheduled_duration,
        recurrence=rule,
        teams=_team_defaults(series),
        group_id=series.group_id,
        exempt_user_ids=[UUID(item) for item in series.exempt_user_ids],
        time_zone=zone,
        is_active=series.is_active,
        reminder_days=series.reminder_days,
        severe_days=series.severe_days,
        visibility_days=series.visibility_days,
        next_visibility_at=next_visibility_at,
        upcoming=upcoming,
        needs_customization=urgency is not None,
        urgency=urgency,
    )


@router.get(
    "/{church_id}",
    operation_id="getRecurringEvents",
    openapi_extra=sync_tags("campus-events"),
)
def get_recurring_events(
    church_id: UUID, db: DatabaseSession, user: CurrentUser, now: Now
) -> RecurringSchedule:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    series = []
    choices = []
    for campus in membership.church.campuses:
        if not action_is_permitted(
            membership,
            db,
            action="events.manage",
            church_id=church_id,
            campus_id=campus.id,
        ):
            continue
        series.extend(_response(item, db, now) for item in campus.recurring_events)
    if series:
        for ministry in membership.church.ministries:
            for team in ministry.teams:
                if action_is_permitted(
                    membership,
                    db,
                    action="schedule.manage",
                    church_id=church_id,
                    team_id=team.id,
                ):
                    choices.extend(
                        VolunteerChoice(
                            team_id=team.id,
                            team_membership_id=m.id,
                            name=m.church_membership.user.name,
                            requirements_unmet=len(
                                unmet(db, m, now=now, blocking=True)
                            ),
                        )
                        for m in team.memberships
                        if m.church_membership.church_id == church_id
                    )
    groups = [
        ServiceGroupResponse(id=group.id, campus_id=group.campus_id, name=group.name)
        for campus in membership.church.campuses
        for group in db.exec(
            select(ServiceGroup).where(ServiceGroup.campus_id == campus.id)
        )
    ]
    can_manage = action_is_permitted(
        membership, db, action="events.manage", church_id=church_id
    )
    templates = (
        db.exec(
            select(SessionTemplate)
            .where(SessionTemplate.church_id == church_id)
            .order_by(col(SessionTemplate.name))
        ).all()
        if series or can_manage
        else []
    )
    return RecurringSchedule(
        groups=groups,
        series=series,
        volunteers=choices,
        templates=[template_details(t) for t in templates],
        can_manage_templates=can_manage,
    )


def _authorize(campus: Campus, db: DatabaseSession, user: CurrentUser) -> None:
    membership = get_church_membership_or_404(campus.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=campus.church_id,
        campus_id=campus.id,
    )


def _validate_teams(
    items: list[SeriesTeam], church_id: UUID, db: DatabaseSession
) -> dict[UUID, Team]:
    teams = {}
    for item in items:
        team = db.get(Team, item.team_id)
        if not team or team.ministry.church_id != church_id or team.id in teams:
            raise HTTPException(422, "Invalid or duplicate team.")
        teams[team.id] = team
    return teams


def _valid_group_id(
    group_id: UUID | None, campus: Campus, db: DatabaseSession
) -> UUID | None:
    if group_id is None:
        return None
    group = db.get(ServiceGroup, group_id)
    if group is None or group.campus_id != campus.id:
        raise HTTPException(422, "Choose a group from this campus.")
    return group.id


def _link_roles(items: list[SeriesTeam], db: DatabaseSession) -> None:
    """Attach each team's library role ids so comparisons ignore display drift."""
    for item in items:
        item.roles = ensure_team_roles(db, item.team_id, item.roles)


def _save_template(
    payload: SeriesFields,
    db: DatabaseSession,
    user: CurrentUser,
    series_id: UUID | None,
    now: datetime,
    expected_revision: int | None = None,
) -> tuple[RecurringEvent, bool]:
    campus = Campus.get_or_404(db, payload.campus_id)
    _authorize(campus, db, user)
    _validate_teams(payload.teams, campus.church_id, db)
    _link_roles(payload.teams, db)
    changed = False
    if series_id:
        series = db.exec(
            select(RecurringEvent)
            .where(
                RecurringEvent.id == series_id, RecurringEvent.campus_id == campus.id
            )
            .with_for_update()
        ).one_or_none()
        if not series:
            raise HTTPException(404)
        if expected_revision is not None and series.revision != expected_revision:
            raise HTTPException(409, "This series has changed. Refresh before saving.")
        if series.session_template_id and (
            payload.starts_at != series.scheduled_start
            or payload.duration_minutes != series.scheduled_duration
        ):
            raise HTTPException(
                409, "Edit the linked session template to change its times."
            )
        previous = SeriesFields.model_validate(_response(series, db, now).model_dump())
        # Display and reminder settings do not change any individual plan.
        defaults = {
            "title",
            "description",
            "start_date",
            "starts_at",
            "duration_minutes",
            "recurrence",
            "teams",
        }
        changed = previous.model_dump(include=defaults) != payload.model_dump(
            include=defaults
        )
        if changed:
            db.add(
                RecurringEventRevision(
                    recurring_event_id=series.id,
                    revision=series.revision,
                    template=previous.model_dump(mode="json"),
                )
            )
            series.revision += 1
            try:
                db.flush()
            except IntegrityError as error:
                db.rollback()
                raise HTTPException(409, "This series has changed.") from error
        series.teams.clear()
        db.flush()
    else:
        series = RecurringEvent(
            campus_id=campus.id,
            title=payload.title,
            start_date=payload.start_date,
            starts_at=payload.starts_at,
        )
    series.title = payload.title.strip()
    series.description = payload.description
    series.start_date = payload.start_date
    if not series.session_template_id:
        series.starts_at = payload.starts_at
        series.duration_minutes = payload.duration_minutes
    series.recurrence = payload.recurrence.model_dump(mode="json", exclude_none=True)
    series.is_active = payload.is_active
    series.exempt_user_ids = [str(item) for item in payload.exempt_user_ids]
    series.group_id = _valid_group_id(payload.group_id, campus, db)
    series.reminder_days = payload.reminder_days
    series.severe_days = payload.severe_days
    series.visibility_days = payload.visibility_days
    series.teams = [
        RecurringEventTeam(
            team_id=t.team_id,
            roles=t.roles.model_dump(mode="json"),
            notes=t.notes,
            call_time_offset_minutes=t.call_time_offset_minutes,
        )
        for t in payload.teams
    ]
    db.add(series)
    db.flush()
    return series, changed


@router.post(
    "/", operation_id="saveRecurringEvent", openapi_extra=sync_tags("campus-events")
)
def save_recurring_event(
    payload: SeriesInput, db: DatabaseSession, user: CurrentUser, now: Now
) -> SeriesResponse:
    series, _ = _save_template(payload, db, user, payload.id, now)
    response = publish(
        _response(series, db, now),
        tags=("campus-events",),
        recipients=church_member_user_ids(db, series.campus.church_id),
        session=db,
    )
    db.commit()
    return response


@router.patch(
    "/{series_id}",
    operation_id="editRecurringEvent",
    openapi_extra=sync_tags("campus-events"),
)
def edit_recurring_event(
    series_id: UUID,
    payload: EditSeriesInput,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> list[CampusEventResponse]:
    """Commit the template only. Return plans for explicit, per-date review."""
    series, changed = _save_template(
        payload, db, user, series_id, now, payload.expected_revision
    )
    affected: list[CampusEventResponse] = []
    if changed:
        plans = db.exec(
            select(CampusEvent)
            .where(
                CampusEvent.recurring_event_id == series.id,
                col(CampusEvent.starts_at) > now,
                col(CampusEvent.status).in_(["draft", "published"]),
            )
            .order_by(col(CampusEvent.starts_at))
        ).all()
        for event in plans:
            _authorize(event.campus, db, user)
            affected.append(campus_event_response(event, sync_recipient_ids=[]))
    publish(
        affected,
        tags=("campus-events",),
        session=db,
        recipients=church_member_user_ids(db, series.campus.church_id),
    )
    db.commit()
    return affected


@router.post(
    "/{series_id}/events/{event_id}/sync",
    operation_id="syncRecurringEvent",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def sync_recurring_event(
    series_id: UUID,
    event_id: UUID,
    payload: SyncSeriesInput,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    series = RecurringEvent.get_or_404(db, series_id)
    _authorize(series.campus, db, user)
    event = CampusEvent.get_or_404(db, event_id)
    if event.recurring_event_id != series.id:
        raise HTTPException(404)
    _authorize(event.campus, db, user)
    if (
        event.status == "cancelled"
        or event.starts_at <= now
        or series.revision != payload.expected_revision
    ):
        raise HTTPException(409, "This event cannot be synchronized.")
    if event.series_revision != series.revision:
        snapshot = db.exec(
            select(RecurringEventRevision).where(
                RecurringEventRevision.recurring_event_id == series.id,
                RecurringEventRevision.revision == event.series_revision,
            )
        ).one_or_none()
        if not snapshot:
            raise HTTPException(409, "Missing template revision.")
        old = SeriesFields.model_validate(snapshot.template)
        sync_plan(db, event, series, old, now)
        event.series_revision = series.revision
        db.flush()
        db.refresh(event)
    recipients = (
        church_member_user_ids(db, event.church_id)
        if event.status == "published"
        else permitted_church_member_user_ids(
            db, event.church_id, action="events.manage", campus_id=event.campus_id
        )
    )
    response = publish(
        campus_event_response(event, sync_recipient_ids=recipients),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response


@router.post(
    "/{series_id}/occurrences",
    operation_id="saveEventOccurrence",
    status_code=201,
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def save_event_occurrence(
    series_id: UUID,
    payload: OccurrenceInput,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    series = RecurringEvent.get_or_404(db, series_id)
    campus = series.campus
    _authorize(campus, db, user)
    origin = payload.original_occurrence_at.astimezone(UTC)
    rule = Recurrence.model_validate(series.recurrence)
    dates = rule.occurrences(
        series.start_date, series.scheduled_start, campus.time_zone, origin
    )
    if not series.is_active or next(dates, None) != origin:
        raise HTTPException(422, "Not an occurrence of this series.")
    zone = ZoneInfo(campus.time_zone)
    local_date = origin.astimezone(zone).date()
    existing = db.exec(
        select(CampusEvent.original_occurrence_at).where(
            CampusEvent.recurring_event_id == series.id,
            col(CampusEvent.original_occurrence_at) >= origin - timedelta(days=1),
            col(CampusEvent.original_occurrence_at) <= origin + timedelta(days=1),
        )
    ).all()
    if any(d and d.astimezone(zone).date() == local_date for d in existing):
        raise HTTPException(409, "This date already has a plan.")
    start = (
        resolve_wall_clock_or_422(payload.starts_at, campus.time_zone)
        if payload.starts_at
        else origin
    )
    duration = (
        payload.duration_minutes
        if "duration_minutes" in payload.model_fields_set
        else series.scheduled_duration
    )
    defaults = _team_defaults(series)
    items = payload.teams if payload.teams is not None else defaults
    teams = _validate_teams(items, campus.church_id, db)
    _link_roles(items, db)
    if payload.invitation and payload.status != "published":
        raise HTTPException(422, "Only published dates can invite volunteers.")
    event = CampusEvent(
        church_id=campus.church_id,
        campus_id=campus.id,
        time_zone=campus.time_zone,
        title=payload.title or series.title,
        description=series.description
        if payload.description is None
        else payload.description,
        starts_at=start,
        ends_at=start + timedelta(minutes=duration) if duration else None,
        recurring_event_id=series.id,
        series_revision=series.revision,
        original_occurrence_at=origin,
        status=payload.status,
    )
    sync_event_sessions(event)
    materialize_sessions(event, series)
    db.add(event)
    try:
        db.flush()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "This occurrence already has a plan.") from error
    ministries: dict[UUID, CampusEventMinistry] = {}
    snapshots = {}
    for item in items:
        team = teams[item.team_id]
        if team.ministry_id not in ministries:
            ministry = CampusEventMinistry(
                campus_event_id=event.id, ministry_id=team.ministry_id
            )
            db.add(ministry)
            ministries[team.ministry_id] = ministry
        offset = item.call_time_offset_minutes
        snapshot = CampusEventTeam(
            session_id=event.primary_session.id,
            campus_event_ministry_id=ministries[team.ministry_id].id,
            team_id=team.id,
            roles=build_team_role_data(item.roles, []).model_dump(mode="json"),
            notes=item.notes,
            call_time=start + timedelta(minutes=offset) if offset is not None else None,
        )
        snapshots[team.id] = snapshot
        db.add(snapshot)
    db.flush()
    if payload.invitation:
        member = TeamMembership.get_or_404(db, payload.invitation.team_membership_id)
        if member.team_id not in snapshots:
            raise HTTPException(422, "Volunteer is not on a selected team.")
        request_volunteer(
            snapshots[member.team_id].id, payload.invitation, db, user, now
        )
    recipients = (
        church_member_user_ids(db, campus.church_id)
        if event.status == "published"
        else permitted_church_member_user_ids(
            db, campus.church_id, action="events.manage", campus_id=campus.id
        )
    )
    response = publish(
        campus_event_response(event, sync_recipient_ids=recipients),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response
