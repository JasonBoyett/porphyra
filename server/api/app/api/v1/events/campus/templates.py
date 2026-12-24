"""Church-wide session definitions and campus-scoped series links."""

from datetime import time
from uuid import UUID, uuid7
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException
from pydantic import AwareDatetime, Field
from sqlmodel import col, update

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import (
    CampusEvent,
    ChurchSeries,
    EventSession,
    RecurringEvent,
    SessionTemplate,
    TemplateSession,
)
from app.db.schemas import SessionTime
from app.permissions import require_action
from app.scheduling.event_sessions import refresh_start, resolved_fold
from app.scheduling.session_teams import (
    SeriesTeam,
    link_roles,
    resolved,
    validate_teams,
)
from app.scheduling.template_sync import (
    add_pending,
    apply_shifts,
    has_people,
    match_crews,
    remove_template_sessions,
    upcoming_linked,
    update_linked,
)
from app.schemas import ApiModel, TimeZoneName
from app.sync.audience import church_member_user_ids
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()


class TemplateSlot(ApiModel):
    id: UUID | None = None
    name: str = Field(min_length=1, max_length=200)
    day_offset: int = Field(default=0, ge=-366, le=366)
    local_start: time
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    is_public: bool = False
    teams: list[SeriesTeam] = Field(default_factory=list, max_length=100)


class TemplateShift(ApiModel):
    id: UUID | None = None
    name: str = Field(min_length=1, max_length=200)
    # Positions in `sessions`, so a new session can be grouped as it is added.
    session_indexes: list[int] = Field(min_length=1, max_length=100)
    team_ids: list[UUID] = Field(default_factory=list, max_length=100)


class TemplateFields(ApiModel):
    shifts: list[TemplateShift] = Field(default_factory=list, max_length=50)
    name: str = Field(min_length=1, max_length=200)
    sessions: list[TemplateSlot] = Field(min_length=1, max_length=100)


class SessionTemplateDetails(TemplateFields):
    id: UUID
    revision: int


def template_details(
    db: DatabaseSession, template: SessionTemplate
) -> SessionTemplateDetails:
    ordered = sorted(
        template.sessions,
        key=lambda item: (
            item.session_time.day_offset,
            item.session_time.starts_at,
            item.id,
        ),
    )
    position = {str(item.id): index for index, item in enumerate(ordered)}
    return SessionTemplateDetails(
        shifts=[
            TemplateShift(
                id=shift["id"],
                name=shift["name"],
                session_indexes=[
                    position[slot]
                    for slot in shift["template_session_ids"]
                    if slot in position
                ],
                team_ids=shift["team_ids"],
            )
            for shift in template.shifts
        ],
        id=template.id,
        name=template.name,
        revision=template.revision,
        sessions=[
            TemplateSlot(
                id=item.id,
                name=item.name,
                is_public=item.is_public,
                day_offset=item.session_time.day_offset,
                local_start=item.session_time.starts_at,
                duration_minutes=item.session_time.duration_minutes,
                teams=resolved(
                    db, [SeriesTeam.model_validate(team) for team in item.teams]
                ),
            )
            for item in ordered
        ],
    )


class SaveSessionTemplate(TemplateFields):
    id: UUID | None = None
    expected_revision: int | None = None
    # Carry edited sessions onto saved dates that still follow the template.
    update_upcoming: bool = False
    # Saved sessions to remove along with a removed template session. Anything
    # with people scheduled has to be named separately, so it is never implied.
    remove_session_ids: list[UUID] = Field(default_factory=list)
    cancel_scheduled_session_ids: list[UUID] = Field(default_factory=list)


class TemplateUsage(ApiModel):
    """An upcoming saved session that still follows a template session."""

    session_id: UUID
    template_session_id: UUID
    event_id: UUID
    event_title: str
    campus_name: str
    time_zone: TimeZoneName
    starts_at: AwareDatetime
    has_people: bool


@router.get(
    "/{church_id}/{template_id}/usage",
    operation_id="getSessionTemplateUsage",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def get_template_usage(
    church_id: UUID,
    template_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> list[TemplateUsage]:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="events.manage", church_id=church_id)
    template = SessionTemplate.get_or_404(db, template_id)
    if template.church_id != church_id:
        raise HTTPException(404)
    return [
        TemplateUsage(
            session_id=session.id,
            template_session_id=slot.id,
            event_id=event.id,
            event_title=event.title,
            campus_name=event.campus.name,
            time_zone=event.time_zone,
            starts_at=session.window(event)[0],
            has_people=has_people(session),
        )
        for slot in template.sessions
        for event, session in upcoming_linked(db, slot.id, now)
    ]


@router.post(
    "/{church_id}",
    operation_id="saveSessionTemplate",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def save_template(
    church_id: UUID,
    payload: SaveSessionTemplate,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> SessionTemplateDetails:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="events.manage", church_id=church_id)
    if not payload.name.strip() or all(slot.day_offset for slot in payload.sessions):
        raise HTTPException(
            422, "Name the template and keep a session on the day itself."
        )
    if payload.id:
        template = SessionTemplate.get_or_404(db, payload.id)
        if template.church_id != church_id:
            raise HTTPException(404)
        # Guard against competing editors even on databases without row locks.
        result = db.exec(
            update(SessionTemplate)
            .where(
                col(SessionTemplate.id) == template.id,
                col(SessionTemplate.revision) == payload.expected_revision,
            )
            .values(revision=template.revision + 1)
        )
        if result.rowcount != 1:
            raise HTTPException(409, "Refresh the template before editing.")
    else:
        template = SessionTemplate(church_id=church_id, name=payload.name.strip())
        db.add(template)
    template.name = payload.name.strip()
    existing = {item.id: item for item in template.sessions}
    added: list[TemplateSession] = []
    changed: list[tuple[TemplateSession, bool, list[SeriesTeam]]] = []
    saved: list[TemplateSession] = []
    for slot in payload.sessions:
        if (
            not slot.name.strip()
            or slot.local_start.tzinfo
            or slot.local_start.microsecond
        ):
            raise HTTPException(422, "Use a name and a local clock time.")
        timing = SessionTime(
            day_offset=slot.day_offset,
            starts_at=slot.local_start,
            duration_minutes=slot.duration_minutes,
        ).model_dump(mode="json")
        validate_teams(slot.teams, church_id, db)
        link_roles(slot.teams, db)
        teams = [team.model_dump(mode="json") for team in slot.teams]
        if slot.id:
            item = existing.pop(slot.id, None)
            if item is None:
                raise HTTPException(422, "Unknown or repeated session.")
            retimed = item.timing != timing
            if (
                retimed
                or item.name != slot.name.strip()
                or item.is_public != slot.is_public
                or item.teams != teams
            ):
                previous = resolved(
                    db, [SeriesTeam.model_validate(team) for team in item.teams]
                )
                changed.append((item, retimed, previous))
        else:
            item = TemplateSession(name=slot.name.strip(), timing=timing)
            template.sessions.append(item)
            if payload.id:
                added.append(item)
        saved.append(item)
        item.name = slot.name.strip()
        item.is_public = slot.is_public
        item.timing = timing
        item.teams = teams
    for shift in payload.shifts:
        if not shift.name.strip() or not all(
            0 <= index < len(saved) for index in shift.session_indexes
        ):
            raise HTTPException(
                422, "Name each shift and use this template's sessions."
            )
    crews = {
        (index, team_id, shift.id)
        for shift in payload.shifts
        for index in shift.session_indexes
        for team_id in shift.team_ids
    }
    if any(
        team.shift_id and (index, team.team_id, team.shift_id) not in crews
        for index, slot in enumerate(payload.sessions)
        for team in slot.teams
    ):
        raise HTTPException(422, "A crew's setup has to be where that crew serves.")
    db.flush()
    remove_template_sessions(
        db,
        list(existing.values()),
        remove=set(payload.remove_session_ids),
        cancel_scheduled=set(payload.cancel_scheduled_session_ids),
        now=now,
    )
    for item in existing.values():
        template.sessions.remove(item)
        db.delete(item)
    template.shifts = [
        {
            "id": str(shift.id or uuid7()),
            "name": shift.name.strip(),
            "template_session_ids": [str(saved[i].id) for i in shift.session_indexes],
            "team_ids": [str(team) for team in shift.team_ids],
        }
        for shift in payload.shifts
    ]
    db.add(template)
    db.flush()
    if payload.update_upcoming:
        match_crews(db, template, now)
        for item, retimed, previous in changed:
            update_linked(db, item, retimed=retimed, previous_teams=previous, now=now)
    for item in added:
        add_pending(db, template, item, now)
    db.flush()
    apply_shifts(db, template, now)
    db.flush()
    response = publish(
        template_details(db, template),
        tags=("campus-events", "campus-event-planning"),
        recipients=church_member_user_ids(db, church_id),
        session=db,
    )
    db.commit()
    return response


class TemplateLink(ApiModel):
    template_id: UUID | None


@router.put(
    "/series/{series_id}",
    operation_id="linkSessionTemplate",
    openapi_extra=sync_tags("campus-events"),
)
def link_template(
    series_id: UUID,
    payload: TemplateLink,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> TemplateLink:
    """Choose the template for one campus's series.

    On a church pattern, a different choice stays with this campus. Choosing the
    church's template follows the church again.
    """
    # Imported here because recurring planning builds on this module.
    from app.api.v1.events.campus.recurring import follow_church_series

    series = RecurringEvent.get_or_404(db, series_id)
    church_id = series.campus.church_id
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=church_id,
        campus_id=series.campus_id,
    )
    template = None
    if payload.template_id is not None:
        template = SessionTemplate.get_or_404(db, payload.template_id)
        if template.church_id != church_id:
            raise HTTPException(404)
    elif series.session_template_id:
        series.starts_at = series.scheduled_start
        series.duration_minutes = series.scheduled_duration
    series.session_template_id = payload.template_id
    church_series = (
        db.get(ChurchSeries, series.church_series_id)
        if series.church_series_id
        else None
    )
    if church_series:
        series.session_template = template  # type: ignore[assignment]
        series.has_own_template = (
            payload.template_id != church_series.session_template_id
        )
    db.add(series)
    if church_series:
        db.flush()
        follow_church_series(db, church_series, series.campus, now)
    publish(
        payload,
        tags=("campus-events",),
        recipients=church_member_user_ids(db, church_id),
        session=db,
    )
    db.commit()
    return payload


def materialize_sessions(event: CampusEvent, series: RecurringEvent) -> None:
    template = series.session_template
    if template is None or event.status == "cancelled":
        return
    event.session_template_id = template.id
    zone = ZoneInfo(event.time_zone)
    anchor = event.starts_at.astimezone(zone).date()
    # The date was created with its opening session, perhaps at a chosen time.
    opening, opening_slot = event.opening_session, template.opening
    for slot in template.sessions:
        if slot is opening_slot:
            opening.name = slot.name
            opening.is_public = slot.is_public
            opening.origin_template_session_id = slot.id
            if opening.session_time == slot.session_time:
                opening.template_session_id = slot.id
            continue
        try:
            start, _ = slot.session_time.resolve(anchor, event.time_zone, "earlier")
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        local = start.astimezone(zone)
        event.sessions.append(
            EventSession(
                template_session_id=slot.id,
                origin_template_session_id=slot.id,
                name=slot.name,
                is_public=slot.is_public,
                timing=dict(slot.timing),
                local_day=local.date(),
                disambiguation=resolved_fold(local),
            )
        )
    refresh_start(event)
