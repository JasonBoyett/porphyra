from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException, status
from sqlmodel import select

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events._responses import campus_event_response
from app.api.v1.events.date_time import (
    resolve_event_range_or_422,
    resolve_optional_time_or_422,
)
from app.api.v1.events.schemas import (
    CampusEventResponse,
    CreateCampusEventRequest,
    UpdateCampusEventDraftRequest,
    UpdateCampusEventDraftStructureRequest,
    UpdateCampusEventRequest,
)
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import (
    Campus,
    CampusEvent,
    CampusEventMinistry,
    CampusEventTeam,
    Ministry,
    Team,
)
from app.permissions import require_action
from app.scheduling.event_sessions import sync_event_sessions
from app.scheduling.session_changes import retime_session_teams
from app.schemas import EventStatus
from app.sync.audience import church_member_user_ids, permitted_church_member_user_ids
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()


def _editable_draft(
    event_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
) -> CampusEvent:
    event = db.get(CampusEvent, event_id)
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    membership = get_church_membership_or_404(event.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=event.church_id,
        campus_id=event.campus_id,
    )
    if event.status != "draft":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    return event


def _draft_response(event: CampusEvent, db: DatabaseSession) -> CampusEventResponse:
    return campus_event_response(
        event,
        sync_recipient_ids=permitted_church_member_user_ids(
            db,
            event.church_id,
            action="events.manage",
            campus_id=event.campus_id,
        ),
    )


def _update_event_details(
    event: CampusEvent,
    payload: UpdateCampusEventRequest,
    db: DatabaseSession,
    user: CurrentUser,
    *,
    draft_visibility: bool,
    now: datetime,
) -> CampusEventResponse:
    campus = db.exec(
        select(Campus).where(
            Campus.id == payload.campus_id,
            Campus.church_id == event.church_id,
        )
    ).one_or_none()
    if campus is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)
    membership = get_church_membership_or_404(event.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=event.church_id,
        campus_id=campus.id,
    )

    campus_changed = campus.id != event.campus_id
    time_zone = payload.time_zone or (
        campus.time_zone if campus_changed else event.time_zone
    )
    if (
        campus_changed or time_zone != event.time_zone
    ) and payload.timezone_change is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "code": "timezone_change_requires_policy",
                "message": (
                    "Choose how the event time should be preserved when changing "
                    "campus or timezone."
                ),
            },
        )
    starts_at, ends_at = resolve_event_range_or_422(
        payload.starts_at,
        payload.ends_at,
        time_zone,
    )

    # An omitted or unchanged door time was not chosen again, so it keeps moving
    # with the service. An explicit null clears it.
    previous_start = event.starts_at
    doors_moved = event.doors_moved
    chosen_doors = {}
    for field in ("building_opens_at", "public_doors_at"):
        if field not in payload.model_fields_set:
            continue
        value = resolve_optional_time_or_422(getattr(payload, field), time_zone)
        if value != getattr(event, field):
            chosen_doors[field] = value
    previous = {item.id: item.window(event)[0] for item in event.sessions}
    event.campus_id = campus.id
    event.campus = campus
    for item in event.sessions:
        if item.name == event.title:
            item.name = payload.title
    event.title = payload.title
    event.description = payload.description
    event.time_zone = time_zone
    opening = event.opening_session
    previous_timing = opening.session_time
    event.starts_at = starts_at
    event.ends_at = ends_at
    try:
        sync_event_sessions(event, opening)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    event.doors_moved = doors_moved
    if chosen_doors:
        event.doors_moved = False
    else:
        event.flag_moved_doors(previous_start)
    if "building_opens_at" in chosen_doors:
        event.set_building_opens_at(chosen_doors["building_opens_at"])
    if "public_doors_at" in chosen_doors:
        event.set_public_doors_at(chosen_doors["public_doors_at"])
    if opening.session_time != previous_timing:
        opening.template_session_id = None
    for item in event.sessions:
        shift = item.window(event)[0] - previous[item.id]
        retime_session_teams(
            db, item, previous_start=previous[item.id], delta=shift, now=now
        )
    db.add(event)
    db.flush()
    sync_recipient_ids = (
        permitted_church_member_user_ids(
            db,
            event.church_id,
            action="events.manage",
            campus_id=event.campus_id,
        )
        if draft_visibility
        else church_member_user_ids(db, event.church_id)
    )
    response = publish(
        campus_event_response(
            event,
            sync_recipient_ids=sync_recipient_ids,
        ),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response


@router.patch(
    "/{event_id}",
    operation_id="updateCampusEvent",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def update_campus_event(
    event_id: UUID,
    payload: UpdateCampusEventRequest,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    event = db.get(CampusEvent, event_id)
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    membership = get_church_membership_or_404(event.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=event.church_id,
        campus_id=event.campus_id,
    )
    if event.status != "published":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    return _update_event_details(
        event,
        payload,
        db,
        user,
        draft_visibility=False,
        now=now,
    )


def _create_campus_event(
    payload: CreateCampusEventRequest,
    db: DatabaseSession,
    user: CurrentUser,
    *,
    event_status: EventStatus,
) -> CampusEventResponse:
    membership = get_church_membership_or_404(payload.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=payload.church_id,
        campus_id=payload.campus_id,
    )
    campus = db.exec(
        select(Campus).where(
            Campus.church_id == payload.church_id,
            Campus.id == payload.campus_id,
        )
    ).one_or_none()
    if campus is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)
    time_zone = payload.time_zone or campus.time_zone
    starts_at, ends_at = resolve_event_range_or_422(
        payload.starts_at,
        payload.ends_at,
        time_zone,
    )
    event = CampusEvent(
        church_id=payload.church_id,
        campus_id=payload.campus_id,
        title=payload.title,
        description=payload.description,
        time_zone=time_zone,
        starts_at=starts_at,
        ends_at=ends_at,
        status=event_status,
    )
    event.set_building_opens_at(
        resolve_optional_time_or_422(payload.building_opens_at, time_zone)
    )
    event.set_public_doors_at(
        resolve_optional_time_or_422(payload.public_doors_at, time_zone)
    )
    sync_event_sessions(event)
    db.add(event)
    db.flush()
    db.refresh(event)
    recipient_ids = (
        permitted_church_member_user_ids(
            db,
            event.church_id,
            action="events.manage",
            campus_id=event.campus_id,
        )
        if event.status == "draft"
        else church_member_user_ids(db, event.church_id)
    )
    response = publish(
        campus_event_response(event, sync_recipient_ids=recipient_ids),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response


@router.post(
    "/",
    operation_id="createCampusEvent",
    status_code=status.HTTP_201_CREATED,
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def create_campus_event(
    payload: CreateCampusEventRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> CampusEventResponse:
    return _create_campus_event(
        payload,
        db,
        user,
        event_status="published",
    )


@router.post(
    "/drafts",
    operation_id="createCampusEventDraft",
    status_code=status.HTTP_201_CREATED,
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def create_campus_event_draft(
    payload: CreateCampusEventRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> CampusEventResponse:
    return _create_campus_event(
        payload,
        db,
        user,
        event_status="draft",
    )


@router.patch(
    "/drafts/{event_id}",
    operation_id="updateCampusEventDraft",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def update_campus_event_draft(
    event_id: UUID,
    payload: UpdateCampusEventDraftRequest,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusEventResponse:
    event = _editable_draft(event_id, db, user)
    return _update_event_details(
        event,
        payload,
        db,
        user,
        draft_visibility=True,
        now=now,
    )


@router.put(
    "/drafts/{event_id}/structure",
    operation_id="updateCampusEventDraftStructure",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def update_campus_event_draft_structure(
    event_id: UUID,
    payload: UpdateCampusEventDraftStructureRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> CampusEventResponse:
    event = _editable_draft(event_id, db, user)
    ministry_ids = [item.ministry_id for item in payload.ministries]
    if len(ministry_ids) != len(set(ministry_ids)):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)

    selected: list[tuple[Ministry, list[Team]]] = []
    for item in payload.ministries:
        ministry = db.get(Ministry, item.ministry_id)
        if ministry is None or ministry.church_id != event.church_id:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)
        if len(item.team_ids) != len(set(item.team_ids)):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)
        teams: list[Team] = []
        for team_id in item.team_ids:
            team = db.get(Team, team_id)
            if team is None or team.ministry_id != ministry.id:
                raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)
            teams.append(team)
        selected.append((ministry, teams))

    # Keep the snapshot (roles, notes and call times) for retained teams when
    # a planner revisits the ministry or team step of a recurring draft.
    existing = {item.ministry_id: item for item in event.ministries}
    for ministry_id, event_ministry in existing.items():
        if ministry_id not in ministry_ids:
            if any(
                team.session_id != event.opening_session.id
                for team in event_ministry.teams
            ):
                raise HTTPException(
                    409, "This ministry is also used by another session."
                )
            db.delete(event_ministry)
    for ministry, teams in selected:
        event_ministry = existing.get(ministry.id)
        if event_ministry is None:
            event_ministry = CampusEventMinistry(
                campus_event_id=event.id, ministry_id=ministry.id
            )
            db.add(event_ministry)
            db.flush()
        retained = {
            item.team_id: item
            for item in event_ministry.teams
            if item.session_id == event.opening_session.id
        }
        selected_ids = {team.id for team in teams}
        for team_id, snapshot in retained.items():
            if team_id not in selected_ids:
                db.delete(snapshot)
        for team in teams:
            if team.id in retained:
                continue
            db.add(
                CampusEventTeam(
                    session_id=event.opening_session.id,
                    campus_event_ministry_id=event_ministry.id,
                    team_id=team.id,
                )
            )
    db.flush()
    db.expire(event, ["ministries"])
    response = publish(
        _draft_response(event, db),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response


@router.post(
    "/{event_id}/publish",
    operation_id="publishCampusEvent",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def publish_campus_event(
    event_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
) -> CampusEventResponse:
    event = db.get(CampusEvent, event_id)
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    membership = get_church_membership_or_404(event.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=event.church_id,
        campus_id=event.campus_id,
    )
    if event.status != "draft":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    if not event.title.strip() or (
        event.ends_at is not None and event.ends_at < event.starts_at
    ):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)

    event.status = "published"
    db.add(event)
    db.flush()
    response = publish(
        campus_event_response(
            event,
            sync_recipient_ids=church_member_user_ids(db, event.church_id),
        ),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response
