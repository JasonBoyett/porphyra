"""Church-wide session definitions and campus-scoped series links."""

from datetime import time
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException
from pydantic import Field
from sqlmodel import col, update

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.auth import CurrentUser
from app.db.models import (
    CampusEvent,
    EventSession,
    RecurringEvent,
    SessionTemplate,
    TemplateSession,
)
from app.db.schemas import SessionTime
from app.permissions import require_action
from app.scheduling.event_sessions import resolved_fold
from app.schemas import ApiModel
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


class TemplateFields(ApiModel):
    name: str = Field(min_length=1, max_length=200)
    # The first row is always the primary session.
    sessions: list[TemplateSlot] = Field(min_length=1, max_length=100)


class SessionTemplateDetails(TemplateFields):
    id: UUID
    revision: int


def template_details(template: SessionTemplate) -> SessionTemplateDetails:
    ordered = sorted(template.sessions, key=lambda item: (not item.is_primary, item.id))
    return SessionTemplateDetails(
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
            )
            for item in ordered
        ],
    )


class SaveSessionTemplate(TemplateFields):
    id: UUID | None = None
    expected_revision: int | None = None


@router.post(
    "/{church_id}",
    operation_id="saveSessionTemplate",
    openapi_extra=sync_tags("campus-events"),
)
def save_template(
    church_id: UUID,
    payload: SaveSessionTemplate,
    db: DatabaseSession,
    user: CurrentUser,
) -> SessionTemplateDetails:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="events.manage", church_id=church_id)
    if not payload.name.strip() or payload.sessions[0].day_offset:
        raise HTTPException(
            422, "Name the template and keep the main session on day zero."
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
    for index, slot in enumerate(payload.sessions):
        primary = index == 0
        if (
            not slot.name.strip()
            or slot.local_start.tzinfo
            or slot.local_start.microsecond
        ):
            raise HTTPException(422, "Use a name and a local clock time.")
        if slot.id:
            item = existing.pop(slot.id, None)
            if item is None or item.is_primary != primary:
                raise HTTPException(422, "Unknown, repeated or reordered main session.")
        else:
            if payload.id:
                raise HTTPException(
                    409,
                    "Adding to an existing template requires pending-session review.",
                )
            item = TemplateSession(name=slot.name.strip(), is_primary=primary)
            template.sessions.append(item)
        item.name = slot.name.strip()
        item.is_public = slot.is_public
        item.timing = SessionTime(
            day_offset=slot.day_offset,
            starts_at=slot.local_start,
            duration_minutes=slot.duration_minutes,
        ).model_dump(mode="json")
    if existing:
        raise HTTPException(
            409, "Removing sessions requires reviewing scheduled people."
        )
    db.flush()
    response = publish(
        template_details(template),
        tags=("campus-events",),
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
    series_id: UUID, payload: TemplateLink, db: DatabaseSession, user: CurrentUser
) -> TemplateLink:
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
    if payload.template_id is not None:
        template = SessionTemplate.get_or_404(db, payload.template_id)
        if template.church_id != church_id:
            raise HTTPException(404)
    elif series.session_template_id:
        series.starts_at = series.scheduled_start
        series.duration_minutes = series.scheduled_duration
    series.session_template_id = payload.template_id
    db.add(series)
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
    for slot in template.sessions:
        if slot.is_primary:
            primary = event.primary_session
            primary.name = slot.name
            primary.is_public = slot.is_public
            if primary.session_time == slot.session_time:
                primary.template_session_id = slot.id
            continue
        try:
            start, _ = slot.session_time.resolve(anchor, event.time_zone, "earlier")
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        local = start.astimezone(zone)
        event.sessions.append(
            EventSession(
                template_session_id=slot.id,
                name=slot.name,
                is_public=slot.is_public,
                timing=dict(slot.timing),
                local_day=local.date(),
                disambiguation=resolved_fold(local),
            )
        )
