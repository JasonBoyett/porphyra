from datetime import datetime
from typing import Literal, cast
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy.exc import IntegrityError
from sqlmodel import select

from app.api.v1.campuses._responses import campus_location_response
from app.api.v1.churches.schemas import (
    CampusResponse,
    ChurchResponse,
    CreateCampusRequest,
    CreateChurchRequest,
    CreateMinistryRequest,
    CreateTeamRequest,
    MinistryResponse,
    RecurringServiceResponse,
    RenameRequest,
    SetPrimaryCampusRequest,
    TeamDetailResponse,
    TeamMemberResponse,
    TeamResponse,
    TeamSchedulingRequest,
    UpdateCampusRequest,
)
from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events.campus.recurring import follow_church_series
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import (
    Campus,
    CampusEventTeam,
    Church,
    ChurchEventTeam,
    ChurchMembership,
    ChurchRole,
    ChurchRoleAssignment,
    ChurchSeries,
    Ministry,
    RecurringEvent,
    RecurringEventTeam,
    RoleRule,
    StaffAssignment,
    Team,
    TeamMembership,
    TeamRequirement,
)
from app.permissions import require_action
from app.scheduling.recurrence import WEEKDAYS
from app.scheduling.requirements import unmet
from app.schemas import CampusType
from app.sync.audience import church_member_user_ids
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()


def _weekly_services(campus: Campus) -> list[RecurringServiceResponse]:
    """Keep the onboarding response compatible with the weekly-service form."""
    return [
        RecurringServiceResponse(
            id=series.id,
            name=series.title,
            starts_at=series.scheduled_start,
            duration_minutes=series.scheduled_duration,
            weekday=WEEKDAYS.index(day),
        )
        for series in campus.recurring_events
        if series.is_active
        and series.recurrence.get("freq") == "WEEKLY"
        and series.recurrence.get("interval", 1) == 1
        for day in WEEKDAYS
        if series.recurrence.get("byday") == [day]
    ]


def _campus_response(campus: Campus) -> CampusResponse:
    return CampusResponse(
        id=campus.id,
        name=campus.name,
        avatar_url=campus.avatar_url,
        campus_type=cast(CampusType, campus.campus_type),
        location=campus_location_response(campus),
        recurring_services=_weekly_services(campus),
    )


def _church_response(church: Church) -> ChurchResponse:
    return ChurchResponse(
        id=church.id,
        name=church.name,
        primary_campus_id=church.primary_campus_id,
        campuses=[_campus_response(campus) for campus in church.campuses],
    )


def _add_campus(
    db: DatabaseSession, church: Church, data: CreateCampusRequest, now: datetime
) -> Campus:
    """Create a campus and its optional weekly services inside the caller's work."""
    address = data.address
    campus = Campus(
        church_id=church.id,
        name=data.name,
        campus_type=data.campus_type,
        time_zone=data.time_zone,
        **(address.model_dump(by_alias=False) if address is not None else {}),
    )
    db.add(campus)
    db.flush()
    for service_data in data.recurring_services:
        db.add(
            RecurringEvent(
                campus_id=campus.id,
                title=service_data.name,
                start_date=now.astimezone(ZoneInfo(campus.time_zone)).date(),
                starts_at=service_data.starts_at,
                duration_minutes=service_data.duration_minutes,
                recurrence={
                    "freq": "WEEKLY",
                    "byday": [WEEKDAYS[service_data.weekday]],
                },
            )
        )
    # A new campus picks up whatever the church already does everywhere.
    for item in db.exec(
        select(ChurchSeries).where(ChurchSeries.church_id == church.id)
    ).all():
        follow_church_series(db, item, campus, now)
    return campus


@router.post(
    "/{church_id}/campuses",
    operation_id="createCampus",
    status_code=status.HTTP_201_CREATED,
    openapi_extra=sync_tags("dashboard", "campus-events"),
)
def create_campus(
    church_id: UUID,
    payload: CreateCampusRequest,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> CampusResponse:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="roles.manage", church_id=church_id)
    church = Church.get_or_404(db, church_id)
    if any(item.name.casefold() == payload.name.casefold() for item in church.campuses):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    campus = _add_campus(db, church, payload, now)
    if church.primary_campus_id is None:
        church.primary_campus_id = campus.id
        db.add(church)
    _commit_or_conflict(db)
    db.refresh(campus)
    return _campus_response(campus)


@router.post(
    "/",
    operation_id="createChurch",
    status_code=status.HTTP_201_CREATED,
    openapi_extra=sync_tags("dashboard"),
)
def create_church(
    payload: CreateChurchRequest, db: DatabaseSession, user: CurrentUser, now: Now
) -> ChurchResponse:
    existing = db.exec(
        select(Church)
        .join(ChurchMembership)
        .where(
            Church.onboarding_key == payload.idempotency_key,
            ChurchMembership.user_id == user.id,
        )
    ).one_or_none()
    if existing is not None:
        return _church_response(existing)
    if (
        db.exec(select(Church).where(Church.name == payload.name)).one_or_none()
        is not None
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)

    church = Church(name=payload.name, onboarding_key=payload.idempotency_key)
    db.add(church)
    db.flush()
    campuses = [_add_campus(db, church, item, now) for item in payload.campuses]

    if payload.primary_campus_index is not None:
        church.primary_campus_id = campuses[payload.primary_campus_index].id
    membership = ChurchMembership(user_id=user.id, church_id=church.id)
    administrator = ChurchRole(
        church_id=church.id, name="Administrator", is_administrator=True
    )
    db.add(membership)
    db.add(administrator)
    db.flush()
    db.add(
        ChurchRoleAssignment(
            church_membership_id=membership.id,
            church_role_id=administrator.id,
        )
    )
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from error
    db.refresh(church)
    return _church_response(church)


@router.patch(
    "/{church_id}/primary-campus",
    operation_id="setPrimaryCampus",
    openapi_extra=sync_tags("dashboard"),
)
def set_primary_campus(
    church_id: UUID,
    payload: SetPrimaryCampusRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> ChurchResponse:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="roles.manage", church_id=church_id)
    church = Church.get_or_404(db, church_id)
    if payload.primary_campus_id is not None:
        campus = db.exec(
            select(Campus).where(
                Campus.id == payload.primary_campus_id,
                Campus.church_id == church_id,
            )
        ).one_or_none()
        if campus is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)
    church.primary_campus_id = payload.primary_campus_id
    db.add(church)
    db.commit()
    db.refresh(church)
    return _church_response(church)


@router.patch(
    "/{church_id}/campuses/{campus_id}",
    operation_id="updateCampus",
    openapi_extra=sync_tags("dashboard"),
)
def update_campus(
    church_id: UUID,
    campus_id: UUID,
    payload: UpdateCampusRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> CampusResponse:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(
        membership, db, action="roles.manage", church_id=church_id, campus_id=campus_id
    )
    campus = db.exec(
        select(Campus).where(Campus.id == campus_id, Campus.church_id == church_id)
    ).one_or_none()
    if campus is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    values = payload.model_dump(exclude_unset=True, by_alias=False)
    if "time_zone" in values and values["time_zone"] is not None:
        try:
            ZoneInfo(values["time_zone"])
        except ZoneInfoNotFoundError as error:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT
            ) from error
    for name, value in values.items():
        setattr(campus, name, value.strip() if name == "name" and value else value)
    db.add(campus)
    db.commit()
    db.refresh(campus)
    return _campus_response(campus)


@router.delete(
    "/{church_id}/campuses/{campus_id}",
    operation_id="deleteCampus",
    status_code=status.HTTP_204_NO_CONTENT,
    openapi_extra=sync_tags("dashboard"),
)
def delete_campus(
    church_id: UUID, campus_id: UUID, db: DatabaseSession, user: CurrentUser
) -> Response:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(
        membership, db, action="roles.manage", church_id=church_id, campus_id=campus_id
    )
    church = Church.get_or_404(db, church_id)
    campus = db.exec(
        select(Campus).where(Campus.id == campus_id, Campus.church_id == church_id)
    ).one_or_none()
    if campus is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    if church.primary_campus_id == campus.id:
        church.primary_campus_id = None
        db.add(church)
        db.flush()
    db.delete(campus)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _ministry_response(ministry: Ministry) -> MinistryResponse:
    return MinistryResponse(
        id=ministry.id,
        name=ministry.name,
        scheduling_level=ministry.scheduling_level,
        teams=[TeamResponse(id=team.id, name=team.name) for team in ministry.teams],
    )


def _commit_or_conflict(db: DatabaseSession) -> None:
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from error


@router.post(
    "/{church_id}/ministries",
    operation_id="createMinistry",
    status_code=status.HTTP_201_CREATED,
    openapi_extra=sync_tags("dashboard"),
)
def create_ministry(
    church_id: UUID,
    payload: CreateMinistryRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> MinistryResponse:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="roles.manage", church_id=church_id)
    church = Church.get_or_404(db, church_id)
    if any(
        ministry.name.casefold() == payload.name.casefold()
        for ministry in church.ministries
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)

    ministry = Ministry(church_id=church_id, name=payload.name)
    db.add(ministry)
    _commit_or_conflict(db)
    db.refresh(ministry)
    return _ministry_response(ministry)


@router.post(
    "/{church_id}/ministries/{ministry_id}/teams",
    operation_id="createTeam",
    status_code=status.HTTP_201_CREATED,
    openapi_extra=sync_tags("dashboard"),
)
def create_team(
    church_id: UUID,
    ministry_id: UUID,
    payload: CreateTeamRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> TeamResponse:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="roles.manage", church_id=church_id)
    ministry = db.exec(
        select(Ministry).where(
            Ministry.id == ministry_id, Ministry.church_id == church_id
        )
    ).one_or_none()
    if ministry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    if any(team.name.casefold() == payload.name.casefold() for team in ministry.teams):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)

    team = Team(ministry_id=ministry.id, name=payload.name)
    db.add(team)
    _commit_or_conflict(db)
    db.refresh(team)
    return TeamResponse(id=team.id, name=team.name)


def _ministry_or_404(
    db: DatabaseSession, church_id: UUID, ministry_id: UUID
) -> Ministry:
    ministry = db.exec(
        select(Ministry).where(
            Ministry.id == ministry_id, Ministry.church_id == church_id
        )
    ).one_or_none()
    if ministry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return ministry


def _team_or_404(db: DatabaseSession, church_id: UUID, team_id: UUID) -> Team:
    team = db.get(Team, team_id)
    if team is None or team.ministry.church_id != church_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return team


def _managed(db: DatabaseSession, church_id: UUID, user: CurrentUser) -> None:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="roles.manage", church_id=church_id)


@router.patch(
    "/{church_id}/ministries/{ministry_id}",
    operation_id="renameMinistry",
    openapi_extra=sync_tags("dashboard"),
)
def rename_ministry(
    church_id: UUID,
    ministry_id: UUID,
    payload: RenameRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> MinistryResponse:
    _managed(db, church_id, user)
    ministry = _ministry_or_404(db, church_id, ministry_id)
    church = Church.get_or_404(db, church_id)
    if any(
        other.id != ministry.id and other.name.casefold() == payload.name.casefold()
        for other in church.ministries
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    ministry.name = payload.name
    db.add(ministry)
    _commit_or_conflict(db)
    db.refresh(ministry)
    return _ministry_response(ministry)


@router.delete(
    "/{church_id}/ministries/{ministry_id}",
    operation_id="deleteMinistry",
    status_code=status.HTTP_204_NO_CONTENT,
    openapi_extra=sync_tags("dashboard"),
)
def delete_ministry(
    church_id: UUID, ministry_id: UUID, db: DatabaseSession, user: CurrentUser
) -> Response:
    """Remove a ministry that nothing depends on; otherwise explain what does."""
    _managed(db, church_id, user)
    ministry = _ministry_or_404(db, church_id, ministry_id)
    staff = len(
        db.exec(
            select(StaffAssignment).where(StaffAssignment.ministry_id == ministry.id)
        ).all()
    )
    if ministry.teams or staff or ministry.campus_event_ministries:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "ministry_in_use",
                "teams": len(ministry.teams),
                "staff": staff,
                "events": len(ministry.campus_event_ministries),
            },
        )
    db.delete(ministry)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch(
    "/{church_id}/teams/{team_id}",
    operation_id="renameTeam",
    openapi_extra=sync_tags("dashboard"),
)
def rename_team(
    church_id: UUID,
    team_id: UUID,
    payload: RenameRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> TeamResponse:
    _managed(db, church_id, user)
    team = _team_or_404(db, church_id, team_id)
    if any(
        other.id != team.id and other.name.casefold() == payload.name.casefold()
        for other in team.ministry.teams
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    team.name = payload.name
    db.add(team)
    _commit_or_conflict(db)
    db.refresh(team)
    return TeamResponse(id=team.id, name=team.name)


@router.put(
    "/{church_id}/teams/{team_id}/scheduling",
    operation_id="setTeamScheduling",
    openapi_extra=sync_tags("dashboard", "campus-event-planning"),
)
def set_team_scheduling(
    church_id: UUID,
    team_id: UUID,
    payload: TeamSchedulingRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> TeamSchedulingRequest:
    """Choose whether a team is filled by session or by whole shift."""
    _managed(db, church_id, user)
    team = _team_or_404(db, church_id, team_id)
    team.scheduling_unit = payload.scheduling_unit
    db.add(team)
    publish(
        payload,
        tags=("dashboard", "campus-event-planning"),
        recipients=church_member_user_ids(db, church_id),
        session=db,
    )
    db.commit()
    return payload


def _team_usage(db: DatabaseSession, team: Team) -> dict[str, int]:
    def count(model: type, column: str) -> int:
        return len(
            db.exec(select(model).where(getattr(model, column) == team.id)).all()
        )

    role_ids = {role.id for role in team.roles}
    rules = (
        [
            rule
            for rule in db.exec(select(RoleRule)).all()
            if rule.source_role_id in role_ids or rule.target_role_id in role_ids
        ]
        if role_ids
        else []
    )
    return {
        "members": len(team.memberships),
        "events": count(CampusEventTeam, "team_id") + count(ChurchEventTeam, "team_id"),
        "series": count(RecurringEventTeam, "team_id"),
        "staff": count(StaffAssignment, "team_id"),
        "rules": len(rules),
    }


@router.delete(
    "/{church_id}/teams/{team_id}",
    operation_id="deleteTeam",
    status_code=status.HTTP_204_NO_CONTENT,
    openapi_extra=sync_tags("dashboard"),
)
def delete_team(
    church_id: UUID, team_id: UUID, db: DatabaseSession, user: CurrentUser
) -> Response:
    """Remove an unused team; a team with people or history is refused."""
    _managed(db, church_id, user)
    team = _team_or_404(db, church_id, team_id)
    usage = _team_usage(db, team)
    if any(usage.values()):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "team_in_use", **usage},
        )
    for requirement in db.exec(
        select(TeamRequirement).where(TeamRequirement.team_id == team.id)
    ):
        db.delete(requirement)
    db.delete(team)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/{church_id}/teams/{team_id}",
    operation_id="getTeam",
    openapi_extra=sync_tags("dashboard"),
)
def get_team(
    church_id: UUID,
    team_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> TeamDetailResponse:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="schedule.manage", church_id=church_id)
    team = _team_or_404(db, church_id, team_id)
    usage = _team_usage(db, team)
    members = [
        TeamMemberResponse(
            team_membership_id=item.id,
            user_id=item.church_membership.user_id,
            name=item.church_membership.user.name,
            avatar_url=item.church_membership.user.avatar_url,
            requirements_unmet=len(unmet(db, item, now=now, blocking=True)),
        )
        for item in sorted(
            db.exec(
                select(TeamMembership).where(TeamMembership.team_id == team.id)
            ).all(),
            key=lambda item: item.church_membership.user.name,
        )
    ]
    return TeamDetailResponse(
        id=team.id,
        name=team.name,
        ministry_id=team.ministry_id,
        ministry_name=team.ministry.name,
        scheduling_level=team.ministry.scheduling_level,
        scheduling_unit=cast(Literal["session", "shift"], team.scheduling_unit),
        members=members,
        planned_event_count=usage["events"],
        staff_count=usage["staff"],
        requirement_count=len(
            db.exec(
                select(TeamRequirement).where(TeamRequirement.team_id == team.id)
            ).all()
        ),
    )
