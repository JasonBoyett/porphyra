from datetime import datetime
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import AwareDatetime, Field
from sqlmodel import col, select

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events.campus.recurring import (
    EditSeriesInput,
    OccurrenceInput,
    ServiceGroupResponse,
    _response,  # pyright: ignore[reportPrivateUsage]
    edit_recurring_event,
    save_event_occurrence,
)
from app.api.v1.events.campus.teams.volunteers.post import request_volunteer
from app.api.v1.events.schemas import AssignVolunteerRequest, CampusEventResponse
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import (
    Campus,
    CampusEvent,
    CampusEventTeam,
    Church,
    ChurchMembership,
    MembershipRequirement,
    Ministry,
    RecurringEvent,
    RoleRule,
    ServiceGroup,
    StaffAssignment,
    StaffAssignmentRole,
    StaffOptOut,
    Team,
    TeamMembership,
    TeamRequirement,
    TeamRole,
    User,
    VolunteerRequest,
)
from app.db.schemas import RoleTemplateData
from app.permissions import require_action
from app.scheduling.requirements import is_met, materialize, review
from app.scheduling.rules import plan_cascade
from app.scheduling.staff import resolve_event_staff
from app.schemas import (
    ApiModel,
    RequirementKind,
    RuleKind,
    SchedulingLevel,
)
from app.sync.audience import church_member_user_ids
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()
_TAGS = ("campus-events", "campus-event-planning")


def _church_of_team(team: Team) -> UUID:
    return team.ministry.church_id


# --- Service groups --------------------------------------------------------


class ServiceGroupInput(ApiModel):
    id: UUID | None = None
    campus_id: UUID
    name: str = Field(min_length=1, max_length=120)


@router.post(
    "/groups",
    operation_id="saveServiceGroup",
    openapi_extra=sync_tags("campus-events"),
)
def save_service_group(
    payload: ServiceGroupInput, db: DatabaseSession, user: CurrentUser
) -> ServiceGroupResponse:
    campus = Campus.get_or_404(db, payload.campus_id)
    membership = get_church_membership_or_404(campus.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=campus.church_id,
        campus_id=campus.id,
    )
    name = payload.name.strip()
    duplicate = db.exec(
        select(ServiceGroup).where(
            ServiceGroup.campus_id == campus.id, ServiceGroup.name == name
        )
    ).first()
    if duplicate and duplicate.id != payload.id:
        raise HTTPException(status.HTTP_409_CONFLICT, "That group already exists.")
    group = db.get(ServiceGroup, payload.id) if payload.id else None
    if payload.id and (group is None or group.campus_id != campus.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    group = group or ServiceGroup(campus_id=campus.id, name=name)
    group.name = name
    db.add(group)
    db.flush()
    response = publish(
        ServiceGroupResponse(id=group.id, campus_id=campus.id, name=group.name),
        tags=("campus-events",),
        recipients=church_member_user_ids(db, campus.church_id),
        session=db,
    )
    db.commit()
    return response


class GroupSharedInput(ApiModel):
    """Fields shared by every service in a group. Times stay per service."""

    description: str | None = Field(default=None, max_length=5000)
    duration_minutes: int | None = Field(default=None, ge=1, le=1440)


@router.post(
    "/groups/{group_id}/shared",
    operation_id="editServiceGroupShared",
    openapi_extra=sync_tags("campus-events"),
)
def edit_group_shared(
    group_id: UUID,
    payload: GroupSharedInput,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> list[CampusEventResponse]:
    """Apply shared changes to each service, versioning each series as usual.

    Returns every upcoming plan affected so the planner can sync, edit or skip
    them per event, exactly as when editing one series.
    """
    group = ServiceGroup.get_or_404(db, group_id)
    campus = Campus.get_or_404(db, group.campus_id)
    membership = get_church_membership_or_404(campus.church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=campus.church_id,
        campus_id=campus.id,
    )
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(422, "Choose something to apply.")
    members = db.exec(
        select(RecurringEvent).where(RecurringEvent.group_id == group.id)
    ).all()
    affected: list[CampusEventResponse] = []
    for series in members:
        current = _response(series, db, now).model_dump()
        edit = EditSeriesInput.model_validate(
            {**current, **updates, "expectedRevision": series.revision}
        )
        affected.extend(edit_recurring_event(series.id, edit, db, user, now))
    return affected


# --- Scheduling level ------------------------------------------------------


class SchedulingLevelInput(ApiModel):
    level: SchedulingLevel


class SchedulingLevelResponse(ApiModel):
    ministry_id: UUID
    level: SchedulingLevel


@router.patch(
    "/ministries/{ministry_id}/level",
    operation_id="setMinistrySchedulingLevel",
    openapi_extra=sync_tags("dashboard"),
)
def set_ministry_level(
    ministry_id: UUID,
    payload: SchedulingLevelInput,
    db: DatabaseSession,
    user: CurrentUser,
) -> SchedulingLevelResponse:
    ministry = Ministry.get_or_404(db, ministry_id)
    membership = get_church_membership_or_404(ministry.church_id, user=user, db=db)
    require_action(membership, db, action="roles.manage", church_id=ministry.church_id)
    ministry.scheduling_level = payload.level
    db.add(ministry)
    db.commit()
    return SchedulingLevelResponse(
        ministry_id=ministry.id, level=ministry.scheduling_level
    )


# --- Team role library -----------------------------------------------------


class LibraryRoleResponse(ApiModel):
    id: UUID
    team_id: UUID
    name: str
    emoji: str | None
    location: str | None
    is_primary: bool | None
    window_start_offset_minutes: int | None
    window_end_offset_minutes: int | None


class LibraryRoleInput(ApiModel):
    emoji: str | None = Field(default=None, max_length=16)
    location: str | None = Field(default=None, max_length=80)
    is_primary: bool | None = None
    window_start_offset_minutes: int | None = Field(default=None, ge=-1440, le=1440)
    window_end_offset_minutes: int | None = Field(default=None, ge=-1440, le=1440)


def _role_response(role: TeamRole) -> LibraryRoleResponse:
    return LibraryRoleResponse.model_validate(role, from_attributes=True)


@router.get("/teams/{team_id}/roles", operation_id="listTeamRoles")
def list_team_roles(
    team_id: UUID, db: DatabaseSession, user: CurrentUser
) -> list[LibraryRoleResponse]:
    team = Team.get_or_404(db, team_id)
    get_church_membership_or_404(_church_of_team(team), user=user, db=db)
    return [_role_response(role) for role in sorted(team.roles, key=lambda r: r.name)]


@router.patch("/roles/{role_id}", operation_id="saveTeamRole")
def save_team_role(
    role_id: UUID,
    payload: LibraryRoleInput,
    db: DatabaseSession,
    user: CurrentUser,
) -> LibraryRoleResponse:
    role = TeamRole.get_or_404(db, role_id)
    church_id = _church_of_team(role.team)
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="schedule.manage", church_id=church_id)
    for field_name in payload.model_fields_set:
        setattr(role, field_name, getattr(payload, field_name))
    db.add(role)
    db.commit()
    return _role_response(role)


# --- Joining requirements ---------------------------------------------------


class TeamRequirementInput(ApiModel):
    kind: RequirementKind
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)
    blocking: bool = True
    valid_for_days: int | None = Field(default=None, ge=1, le=3650)
    # Existing members are not asked retroactively unless the planner chooses it.
    apply_to_existing: bool = False


class TeamRequirementResponse(ApiModel):
    id: UUID
    team_id: UUID
    kind: RequirementKind
    name: str
    description: str
    blocking: bool
    valid_for_days: int | None


class MembershipRequirementResponse(ApiModel):
    id: UUID
    team_membership_id: UUID
    team_id: UUID
    team_name: str
    person_name: str
    kind: RequirementKind
    name: str
    description: str
    blocking: bool
    valid_for_days: int | None
    status: str
    is_met: bool
    submitted_at: datetime | None
    reviewed_at: datetime | None
    expires_at: datetime | None
    note: str | None


class RequirementSubmission(ApiModel):
    note: str | None = Field(default=None, max_length=1000)


class RequirementReview(ApiModel):
    decision: Literal["approved", "rejected", "waived"]
    note: str | None = Field(default=None, max_length=1000)


def _team_requirement_response(item: TeamRequirement) -> TeamRequirementResponse:
    return TeamRequirementResponse.model_validate(item, from_attributes=True)


def _membership_requirement_response(
    db: DatabaseSession, item: MembershipRequirement, now: datetime
) -> MembershipRequirementResponse:
    member = TeamMembership.get_or_404(db, item.team_membership_id)
    return MembershipRequirementResponse(
        id=item.id,
        team_membership_id=member.id,
        team_id=member.team_id,
        team_name=member.team.name,
        person_name=member.church_membership.user.name,
        kind=item.kind,
        name=item.name,
        description=item.description,
        blocking=item.blocking,
        valid_for_days=item.valid_for_days,
        status=item.status,
        is_met=is_met(item, now=now),
        submitted_at=item.submitted_at,
        reviewed_at=item.reviewed_at,
        expires_at=item.expires_at,
        note=item.note,
    )


def _require_team_authority(db: DatabaseSession, team: Team, user: User) -> UUID:
    church_id = _church_of_team(team)
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="schedule.manage", church_id=church_id)
    return church_id


@router.get("/teams/{team_id}/requirements", operation_id="listTeamRequirements")
def list_team_requirements(
    team_id: UUID, db: DatabaseSession, user: CurrentUser
) -> list[TeamRequirementResponse]:
    team = Team.get_or_404(db, team_id)
    get_church_membership_or_404(_church_of_team(team), user=user, db=db)
    return [
        _team_requirement_response(item)
        for item in db.exec(
            select(TeamRequirement).where(TeamRequirement.team_id == team_id)
        )
    ]


@router.post(
    "/teams/{team_id}/requirements",
    operation_id="saveTeamRequirement",
    status_code=status.HTTP_201_CREATED,
)
def save_team_requirement(
    team_id: UUID,
    payload: TeamRequirementInput,
    db: DatabaseSession,
    user: CurrentUser,
) -> TeamRequirementResponse:
    team = Team.get_or_404(db, team_id)
    _require_team_authority(db, team, user)
    name = payload.name.strip()
    item = db.exec(
        select(TeamRequirement).where(
            TeamRequirement.team_id == team_id,
            TeamRequirement.kind == payload.kind,
            TeamRequirement.name == name,
        )
    ).first() or TeamRequirement(team_id=team_id, kind=payload.kind, name=name)
    item.description = payload.description
    item.blocking = payload.blocking
    item.valid_for_days = payload.valid_for_days
    db.add(item)
    db.flush()
    if payload.apply_to_existing:
        for member in team.memberships:
            materialize(db, member)
    db.commit()
    return _team_requirement_response(item)


@router.delete(
    "/requirements/{requirement_id}",
    operation_id="removeTeamRequirement",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_team_requirement(
    requirement_id: UUID, db: DatabaseSession, user: CurrentUser
) -> Response:
    item = TeamRequirement.get_or_404(db, requirement_id)
    team = Team.get_or_404(db, item.team_id)
    _require_team_authority(db, team, user)
    # Approved history is kept; anything still outstanding stops blocking people.
    for member in team.memberships:
        for row in db.exec(
            select(MembershipRequirement).where(
                MembershipRequirement.team_membership_id == member.id,
                MembershipRequirement.kind == item.kind,
                MembershipRequirement.name == item.name,
                col(MembershipRequirement.status).in_(
                    ["pending", "submitted", "rejected"]
                ),
            )
        ):
            db.delete(row)
    db.delete(item)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/teams/{team_id}/membership-requirements",
    operation_id="listMembershipRequirements",
)
def list_membership_requirements(
    team_id: UUID, db: DatabaseSession, user: CurrentUser, now: Now
) -> list[MembershipRequirementResponse]:
    """The review queue: everyone's progress on this team's requirements."""
    team = Team.get_or_404(db, team_id)
    _require_team_authority(db, team, user)
    rows = db.exec(
        select(MembershipRequirement)
        .join(TeamMembership)
        .where(TeamMembership.team_id == team_id)
    ).all()
    return [_membership_requirement_response(db, row, now) for row in rows]


@router.get("/me/{church_id}/requirements", operation_id="listMyRequirements")
def list_my_requirements(
    church_id: UUID, db: DatabaseSession, user: CurrentUser, now: Now
) -> list[MembershipRequirementResponse]:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    rows = db.exec(
        select(MembershipRequirement)
        .join(TeamMembership)
        .where(TeamMembership.church_membership_id == membership.id)
    ).all()
    return [_membership_requirement_response(db, row, now) for row in rows]


@router.post(
    "/membership-requirements/{requirement_id}/submit",
    operation_id="submitMembershipRequirement",
)
def submit_requirement(
    requirement_id: UUID,
    payload: RequirementSubmission,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> MembershipRequirementResponse:
    """The person reports they completed it (an audition done, a form sent)."""
    item = MembershipRequirement.get_or_404(db, requirement_id)
    member = TeamMembership.get_or_404(db, item.team_membership_id)
    if member.church_membership.user_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN)
    if item.status in {"approved", "waived"} and is_met(item, now=now):
        raise HTTPException(status.HTTP_409_CONFLICT, "Already complete.")
    item.status = "submitted"
    item.submitted_at = now
    item.note = payload.note
    db.add(item)
    db.commit()
    return _membership_requirement_response(db, item, now)


@router.post(
    "/membership-requirements/{requirement_id}/review",
    operation_id="reviewMembershipRequirement",
)
def review_requirement(
    requirement_id: UUID,
    payload: RequirementReview,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> MembershipRequirementResponse:
    """Approve, reject or explicitly waive. Every decision names its reviewer."""
    item = MembershipRequirement.get_or_404(db, requirement_id)
    member = TeamMembership.get_or_404(db, item.team_membership_id)
    _require_team_authority(db, member.team, user)
    if member.church_membership.user_id == user.id:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "You cannot review your own requirement."
        )
    review(
        item, decision=payload.decision, reviewer_id=user.id, note=payload.note, now=now
    )
    db.add(item)
    db.commit()
    return _membership_requirement_response(db, item, now)


# --- Staff -----------------------------------------------------------------


class StaffInput(ApiModel):
    user_id: UUID
    team_id: UUID | None = None
    ministry_id: UUID | None = None
    role_ids: list[UUID] = Field(default_factory=list)


class StaffResponse(ApiModel):
    id: UUID
    user_id: UUID
    name: str
    team_id: UUID | None
    ministry_id: UUID | None
    role_ids: list[UUID]


class StaffOptOutInput(ApiModel):
    campus_event_id: UUID | None = None
    recurring_event_id: UUID | None = None
    team_role_id: UUID | None = None
    note: str | None = Field(default=None, max_length=500)


class StaffOptOutResponse(ApiModel):
    id: UUID
    staff_assignment_id: UUID
    campus_event_id: UUID | None
    recurring_event_id: UUID | None
    team_role_id: UUID | None


def _staff_church(db: DatabaseSession, staff: StaffAssignment) -> UUID:
    if staff.team_id:
        return _church_of_team(Team.get_or_404(db, staff.team_id))
    return Ministry.get_or_404(db, staff.ministry_id).church_id  # type: ignore[arg-type]


def _staff_response(db: DatabaseSession, staff: StaffAssignment) -> StaffResponse:
    roles = db.exec(
        select(StaffAssignmentRole).where(
            StaffAssignmentRole.staff_assignment_id == staff.id
        )
    ).all()
    person = User.get_or_404(db, staff.user_id)
    return StaffResponse(
        id=staff.id,
        user_id=staff.user_id,
        name=person.name,
        team_id=staff.team_id,
        ministry_id=staff.ministry_id,
        role_ids=sorted((item.team_role_id for item in roles), key=str),
    )


@router.get("/staff/{church_id}", operation_id="listStaffAssignments")
def list_staff(
    church_id: UUID, db: DatabaseSession, user: CurrentUser
) -> list[StaffResponse]:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="schedule.manage", church_id=church_id)
    team_ids = [
        team.id for ministry in membership.church.ministries for team in ministry.teams
    ]
    ministry_ids = [ministry.id for ministry in membership.church.ministries]
    found = db.exec(
        select(StaffAssignment).where(
            col(StaffAssignment.team_id).in_(team_ids)
            | col(StaffAssignment.ministry_id).in_(ministry_ids)
        )
    ).all()
    return [_staff_response(db, item) for item in found]


@router.post(
    "/staff",
    operation_id="saveStaffAssignment",
    openapi_extra=sync_tags(*_TAGS),
)
def save_staff(
    payload: StaffInput, db: DatabaseSession, user: CurrentUser
) -> StaffResponse:
    if (payload.team_id is None) == (payload.ministry_id is None):
        raise HTTPException(422, "Link staff to exactly one team or ministry.")
    team = Team.get_or_404(db, payload.team_id) if payload.team_id else None
    ministry = (
        Ministry.get_or_404(db, payload.ministry_id) if payload.ministry_id else None
    )
    church_id = _church_of_team(team) if team else ministry.church_id  # type: ignore[union-attr]
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="schedule.manage", church_id=church_id)
    person = User.get_or_404(db, payload.user_id)
    church = Church.get_or_404(db, church_id)
    if not any(item.user_id == person.id for item in church.memberships):
        raise HTTPException(422, "Staff must belong to this church.")
    if ministry and payload.role_ids:
        raise HTTPException(422, "Ministry staff float and hold no roles.")
    library = {role.id for role in team.roles} if team else set()
    if any(role_id not in library for role_id in payload.role_ids):
        raise HTTPException(422, "Roles must come from the team's role library.")

    staff = db.exec(
        select(StaffAssignment).where(
            StaffAssignment.user_id == person.id,
            StaffAssignment.team_id == payload.team_id,
            StaffAssignment.ministry_id == payload.ministry_id,
        )
    ).first() or StaffAssignment(
        user_id=person.id, team_id=payload.team_id, ministry_id=payload.ministry_id
    )
    db.add(staff)
    db.flush()
    for link in db.exec(
        select(StaffAssignmentRole).where(
            StaffAssignmentRole.staff_assignment_id == staff.id
        )
    ):
        db.delete(link)
    db.flush()
    for role_id in dict.fromkeys(payload.role_ids):
        db.add(StaffAssignmentRole(staff_assignment_id=staff.id, team_role_id=role_id))
    db.flush()
    response = publish(
        _staff_response(db, staff),
        tags=_TAGS,
        recipients=church_member_user_ids(db, church_id),
        session=db,
    )
    db.commit()
    return response


@router.delete(
    "/staff/{staff_id}",
    operation_id="removeStaffAssignment",
    status_code=status.HTTP_204_NO_CONTENT,
    openapi_extra=sync_tags(*_TAGS),
)
def remove_staff(staff_id: UUID, db: DatabaseSession, user: CurrentUser) -> Response:
    staff = StaffAssignment.get_or_404(db, staff_id)
    church_id = _staff_church(db, staff)
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="schedule.manage", church_id=church_id)
    for model in (StaffAssignmentRole, StaffOptOut):
        for item in db.exec(
            select(model).where(col(model.staff_assignment_id) == staff.id)
        ):
            db.delete(item)
    db.delete(staff)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/staff/{staff_id}/opt-outs",
    operation_id="optOutStaff",
    status_code=status.HTTP_201_CREATED,
    openapi_extra=sync_tags(*_TAGS),
)
def opt_out_staff(
    staff_id: UUID,
    payload: StaffOptOutInput,
    db: DatabaseSession,
    user: CurrentUser,
) -> StaffOptOutResponse:
    if (payload.campus_event_id is None) == (payload.recurring_event_id is None):
        raise HTTPException(422, "Opt out of one event or one series.")
    staff = StaffAssignment.get_or_404(db, staff_id)
    church_id = _staff_church(db, staff)
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    if staff.user_id != user.id:
        # Planners may record an opt-out on someone's behalf.
        require_action(membership, db, action="schedule.manage", church_id=church_id)
    event = (
        CampusEvent.get_or_404(db, payload.campus_event_id)
        if payload.campus_event_id
        else RecurringEvent.get_or_404(db, payload.recurring_event_id)  # type: ignore[arg-type]
    )
    event_church = (
        event.church_id
        if isinstance(event, CampusEvent)
        else Campus.get_or_404(db, event.campus_id).church_id
    )
    if event_church != church_id:
        raise HTTPException(422, "That event belongs to a different church.")
    opt_out = StaffOptOut(
        staff_assignment_id=staff.id,
        campus_event_id=payload.campus_event_id,
        recurring_event_id=payload.recurring_event_id,
        team_role_id=payload.team_role_id,
        note=payload.note,
    )
    db.add(opt_out)
    db.flush()
    response = publish(
        StaffOptOutResponse(
            id=opt_out.id,
            staff_assignment_id=staff.id,
            campus_event_id=opt_out.campus_event_id,
            recurring_event_id=opt_out.recurring_event_id,
            team_role_id=opt_out.team_role_id,
        ),
        tags=_TAGS,
        recipients=church_member_user_ids(db, church_id),
        session=db,
    )
    db.commit()
    return response


class EventStaffResponse(ApiModel):
    user_id: UUID
    name: str
    event_team_id: UUID
    staff_assignment_id: UUID
    filled_role_ids: list[UUID]
    opted_out_role_ids: list[UUID]
    floating: bool
    opted_out: bool


@router.get("/events/{event_id}/staff", operation_id="getEventStaff")
def get_event_staff(
    event_id: UUID, db: DatabaseSession, user: CurrentUser
) -> list[EventStaffResponse]:
    event = CampusEvent.get_or_404(db, event_id)
    get_church_membership_or_404(event.church_id, user=user, db=db)
    return [
        EventStaffResponse(
            user_id=item.user_id,
            name=User.get_or_404(db, item.user_id).name,
            event_team_id=item.event_team_id,
            staff_assignment_id=item.staff_assignment_id,
            filled_role_ids=item.filled_role_ids,
            opted_out_role_ids=item.opted_out_role_ids,
            floating=item.floating,
            opted_out=item.opted_out,
        )
        for item in resolve_event_staff(db, event)
    ]


class StaffScheduleItem(ApiModel):
    series_id: UUID
    title: str
    occurrence_at: AwareDatetime
    event_id: UUID | None
    team_id: UUID
    role_ids: list[UUID]
    floating: bool
    opted_out: bool


@router.get("/staff/me/{church_id}/schedule", operation_id="getMyStaffSchedule")
def get_my_staff_schedule(
    church_id: UUID, db: DatabaseSession, user: CurrentUser, now: Now
) -> list[StaffScheduleItem]:
    """Every upcoming event the caller is on staff for, planned or not yet."""
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    mine = db.exec(
        select(StaffAssignment).where(StaffAssignment.user_id == user.id)
    ).all()
    items: list[StaffScheduleItem] = []
    for campus in membership.church.campuses:
        for series in campus.recurring_events:
            if str(user.id) in series.exempt_user_ids or not series.is_active:
                continue
            opted_series = {
                (out.staff_assignment_id, out.team_role_id)
                for out in db.exec(
                    select(StaffOptOut).where(
                        StaffOptOut.recurring_event_id == series.id
                    )
                )
            }
            planned = {
                event.original_occurrence_at: event
                for event in db.exec(
                    select(CampusEvent).where(
                        CampusEvent.recurring_event_id == series.id,
                        CampusEvent.status != "cancelled",
                    )
                )
                if event.starts_at > now
            }
            upcoming = _response(series, db, now).upcoming
            for team in series.teams:
                team_row = Team.get_or_404(db, team.team_id)
                for link in mine:
                    if link.team_id not in (None, team.team_id) or (
                        link.ministry_id not in (None, team_row.ministry_id)
                    ):
                        continue
                    role_ids = {
                        item.team_role_id
                        for item in db.exec(
                            select(StaffAssignmentRole).where(
                                StaffAssignmentRole.staff_assignment_id == link.id
                            )
                        )
                    }
                    team_roles = RoleTemplateData.model_validate(team.roles)
                    available = {
                        role.role_id
                        for role in team_roles.root.values()
                        if role.role_id
                    }
                    if role_ids and not role_ids & available:
                        continue
                    fills = sorted(role_ids & available, key=str)
                    opted = (link.id, None) in opted_series
                    for when, event in [
                        *((moment, None) for moment in upcoming),
                        *planned.items(),
                    ]:
                        if when is None:
                            continue
                        items.append(
                            StaffScheduleItem(
                                series_id=series.id,
                                title=event.title if event else series.title,
                                occurrence_at=event.starts_at if event else when,
                                event_id=event.id if event else None,
                                team_id=team.team_id,
                                role_ids=fills,
                                floating=not role_ids,
                                opted_out=opted,
                            )
                        )
    return sorted(items, key=lambda item: item.occurrence_at)


# --- Role rules ------------------------------------------------------------


class RoleRuleInput(ApiModel):
    source_series_id: UUID
    source_role_id: UUID
    target_series_id: UUID | None = None
    target_group_id: UUID | None = None
    target_role_id: UUID
    kind: RuleKind
    window_days: int = Field(default=7, ge=0, le=60)


class RoleRuleResponse(RoleRuleInput):
    id: UUID


def _rule_response(rule: RoleRule) -> RoleRuleResponse:
    return RoleRuleResponse.model_validate(rule, from_attributes=True)


def _series_church(db: DatabaseSession, series: RecurringEvent) -> UUID:
    return Campus.get_or_404(db, series.campus_id).church_id


def _target_series_ids(
    db: DatabaseSession, rule: RoleRuleInput | RoleRule
) -> set[UUID]:
    if rule.target_series_id:
        return {rule.target_series_id}
    return {
        series.id
        for series in db.exec(
            select(RecurringEvent).where(
                RecurringEvent.group_id == rule.target_group_id
            )
        )
    }


def _creates_cycle(db: DatabaseSession, new: RoleRuleInput) -> bool:
    """Whether following same-kind rules from the new target reaches its source."""
    seen: set[tuple[UUID, UUID]] = set()
    frontier = [
        (series_id, new.target_role_id) for series_id in _target_series_ids(db, new)
    ]
    while frontier:
        node = frontier.pop()
        if node == (new.source_series_id, new.source_role_id):
            return True
        if node in seen:
            continue
        seen.add(node)
        for rule in db.exec(
            select(RoleRule).where(
                RoleRule.source_series_id == node[0],
                RoleRule.source_role_id == node[1],
                RoleRule.kind == new.kind,
            )
        ):
            frontier.extend(
                (series_id, rule.target_role_id)
                for series_id in _target_series_ids(db, rule)
            )
    return False


@router.post(
    "/rules",
    operation_id="saveRoleRule",
    status_code=status.HTTP_201_CREATED,
)
def save_role_rule(
    payload: RoleRuleInput, db: DatabaseSession, user: CurrentUser
) -> RoleRuleResponse:
    if (payload.target_series_id is None) == (payload.target_group_id is None):
        raise HTTPException(422, "Point the rule at one series or one group.")
    source = RecurringEvent.get_or_404(db, payload.source_series_id)
    church_id = _series_church(db, source)
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=church_id,
        campus_id=source.campus_id,
    )
    source_role = TeamRole.get_or_404(db, payload.source_role_id)
    if source_role.team.ministry.scheduling_level != "detailed":
        raise HTTPException(
            422, "Rules need the source role's ministry at the Detailed level."
        )
    target_role = TeamRole.get_or_404(db, payload.target_role_id)
    if _church_of_team(target_role.team) != church_id:
        raise HTTPException(422, "Roles must belong to this church.")
    for series_id in _target_series_ids(db, payload):
        target = RecurringEvent.get_or_404(db, series_id)
        if _series_church(db, target) != church_id:
            raise HTTPException(422, "Targets must belong to this church.")
    if payload.target_series_id is None and not _target_series_ids(db, payload):
        raise HTTPException(422, "That group has no services yet.")
    if _creates_cycle(db, payload):
        raise HTTPException(409, "That rule would create a cycle.")
    rule = RoleRule(**payload.model_dump(by_alias=False))
    db.add(rule)
    db.commit()
    return _rule_response(rule)


@router.get("/rules/{series_id}", operation_id="listRoleRules")
def list_role_rules(
    series_id: UUID, db: DatabaseSession, user: CurrentUser
) -> list[RoleRuleResponse]:
    series = RecurringEvent.get_or_404(db, series_id)
    church_id = _series_church(db, series)
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=church_id,
        campus_id=series.campus_id,
    )
    return [
        _rule_response(rule)
        for rule in db.exec(
            select(RoleRule).where(RoleRule.source_series_id == series_id)
        )
    ]


@router.delete(
    "/rules/{rule_id}",
    operation_id="removeRoleRule",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_role_rule(rule_id: UUID, db: DatabaseSession, user: CurrentUser) -> Response:
    rule = RoleRule.get_or_404(db, rule_id)
    series = RecurringEvent.get_or_404(db, rule.source_series_id)
    church_id = _series_church(db, series)
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="events.manage",
        church_id=church_id,
        campus_id=series.campus_id,
    )
    db.delete(rule)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


class CascadePreviewInput(ApiModel):
    series_id: UUID
    role_id: UUID
    user_id: UUID
    occurrence_at: AwareDatetime


class CascadeEntry(ApiModel):
    series_id: UUID
    occurrence_at: AwareDatetime
    role_id: UUID
    skipped_reason: str | None = None


@router.post("/rules/cascade-preview", operation_id="previewRoleCascade")
def preview_cascade(
    payload: CascadePreviewInput, db: DatabaseSession, user: CurrentUser
) -> list[CascadeEntry]:
    """What assigning this person would add, for the planner to confirm."""
    series = RecurringEvent.get_or_404(db, payload.series_id)
    church_id = _series_church(db, series)
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="schedule.manage",
        church_id=church_id,
    )
    plan = plan_cascade(
        db,
        source_series_id=series.id,
        source_role_id=payload.role_id,
        source_start=payload.occurrence_at,
        user_id=payload.user_id,
    )
    return [
        *(
            CascadeEntry(
                series_id=item.series_id,
                occurrence_at=item.occurrence_at,
                role_id=item.role_id,
            )
            for item in plan.targets
        ),
        *(
            CascadeEntry(
                series_id=item.series_id,
                occurrence_at=item.occurrence_at,
                role_id=item.role_id,
                skipped_reason=item.reason,
            )
            for item in plan.skipped
        ),
    ]


class CascadeTarget(ApiModel):
    series_id: UUID
    occurrence_at: AwareDatetime


class CascadeApplyInput(CascadePreviewInput):
    """Apply the cascade for the targets a planner confirmed from the preview."""

    source_request_id: UUID | None = None
    targets: list[CascadeTarget] = Field(min_length=1, max_length=50)


class CascadeFailure(CascadeTarget):
    reason: str


class CascadeApplyResult(ApiModel):
    applied: list[CascadeTarget]
    failed: list[CascadeFailure]


def _role_name(series: RecurringEvent, role_id: UUID) -> str | None:
    for team in series.teams:
        for name, role in RoleTemplateData.model_validate(team.roles).root.items():
            if role.role_id == role_id:
                return name
    return None


def _failure_reason(error: HTTPException) -> str:
    detail = error.detail
    if isinstance(detail, dict):
        return str(detail.get("code", error.status_code))
    return str(detail)


@router.post(
    "/rules/cascade",
    operation_id="applyRoleCascade",
    openapi_extra=sync_tags(*_TAGS),
)
def apply_cascade(
    payload: CascadeApplyInput, db: DatabaseSession, user: CurrentUser, now: Now
) -> CascadeApplyResult:
    """Invite the person to each confirmed target, reporting what could not apply.

    Each target is independent: one that fails (a conflict, a missing team
    membership) never stops the others, and nothing is added silently.
    """
    series = RecurringEvent.get_or_404(db, payload.series_id)
    church_id = _series_church(db, series)
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(membership, db, action="schedule.manage", church_id=church_id)
    plan = plan_cascade(
        db,
        source_series_id=series.id,
        source_role_id=payload.role_id,
        source_start=payload.occurrence_at,
        user_id=payload.user_id,
    )
    allowed = {(item.series_id, item.occurrence_at): item for item in plan.targets}
    church_member = db.exec(
        select(ChurchMembership).where(
            ChurchMembership.user_id == payload.user_id,
            ChurchMembership.church_id == church_id,
        )
    ).first()
    result = CascadeApplyResult(applied=[], failed=[])
    for target in payload.targets:
        planned = allowed.get((target.series_id, target.occurrence_at))
        failure = CascadeFailure(
            series_id=target.series_id,
            occurrence_at=target.occurrence_at,
            reason="not_in_plan",
        )
        if planned is None:
            result.failed.append(failure)
            continue
        role = TeamRole.get_or_404(db, planned.role_id)
        member = (
            db.exec(
                select(TeamMembership).where(
                    TeamMembership.church_membership_id == church_member.id,
                    TeamMembership.team_id == role.team_id,
                )
            ).first()
            if church_member
            else None
        )
        target_series = RecurringEvent.get_or_404(db, planned.series_id)
        role_name = _role_name(target_series, role.id)
        if member is None or role_name is None:
            failure.reason = "not_on_team" if member is None else "not_applicable"
            result.failed.append(failure)
            continue
        invitation = AssignVolunteerRequest(
            team_membership_id=member.id, role_name=role_name
        )
        try:
            _invite(
                db, user, target_series, planned.occurrence_at, role, invitation, now
            )
        except HTTPException as error:
            db.rollback()
            failure.reason = _failure_reason(error)
            result.failed.append(failure)
            continue
        if payload.source_request_id:
            created = db.exec(
                select(VolunteerRequest)
                .where(VolunteerRequest.team_membership_id == member.id)
                .order_by(col(VolunteerRequest.created_at).desc())
            ).first()
            if created is not None:
                created.derived_from_id = payload.source_request_id
                db.add(created)
        db.commit()
        result.applied.append(target)
    return result


def _invite(
    db: DatabaseSession,
    user: User,
    series: RecurringEvent,
    occurrence_at: datetime,
    role: TeamRole,
    invitation: AssignVolunteerRequest,
    now: datetime,
) -> None:
    """Invite onto an existing plan, or create the plan with the invitation."""
    zone = series.campus.time_zone
    day = occurrence_at.astimezone(ZoneInfo(zone)).date()
    existing = next(
        (
            event
            for event in db.exec(
                select(CampusEvent).where(
                    CampusEvent.recurring_event_id == series.id,
                    CampusEvent.status != "cancelled",
                )
            )
            if event.original_occurrence_at
            and event.original_occurrence_at.astimezone(ZoneInfo(zone)).date() == day
        ),
        None,
    )
    if existing is None:
        save_event_occurrence(
            series.id,
            OccurrenceInput(
                original_occurrence_at=occurrence_at,
                status="published",
                invitation=invitation,
            ),
            db,
            user,
            now,
        )
        return
    # The recurring series supplies teams only to the primary session.
    event_team: CampusEventTeam | None = next(
        (
            planned
            for ministry in existing.ministries
            for planned in ministry.teams
            if planned.team_id == role.team_id
            and planned.session_id == existing.primary_session.id
        ),
        None,
    )
    if event_team is None:
        raise HTTPException(409, "not_applicable")
    request_volunteer(event_team.id, invitation, db, user, now)
