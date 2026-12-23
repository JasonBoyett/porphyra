from uuid import UUID

from fastapi import APIRouter, HTTPException, status

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events.campus.sync import update_team_role_requirements_action
from app.api.v1.events.date_time import resolve_wall_clock_or_422
from app.api.v1.events.schemas import (
    ScheduledTeamResponse,
    ScheduleTeamRequest,
    TeamRoleResponseData,
    UpdateTeamRoleRequirementsRequest,
)
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import (
    CampusEventMinistry,
    CampusEventTeam,
    Team,
    VolunteerRequest,
)
from app.permissions import require_action
from app.scheduling.roles import (
    RoleAssignment,
    build_team_role_data,
    ensure_team_roles,
)
from app.scheduling.shift_changes import extend_shifts
from app.sync.audience import church_member_user_ids
from app.sync.contracts import SyncTarget
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()


@router.post(
    "/ministries/{event_ministry_id}/teams",
    operation_id="scheduleCampusEventTeam",
    status_code=status.HTTP_201_CREATED,
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def schedule_team(
    event_ministry_id: UUID,
    payload: ScheduleTeamRequest,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> ScheduledTeamResponse:
    event_ministry = db.get(CampusEventMinistry, event_ministry_id)
    if event_ministry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    membership = get_church_membership_or_404(
        event_ministry.event.church_id, user=user, db=db
    )
    require_action(
        membership,
        db,
        action="schedule.manage",
        church_id=event_ministry.event.church_id,
        campus_id=event_ministry.event.campus_id,
        team_id=payload.team_id,
    )
    team = db.get(Team, payload.team_id)
    if team is None or team.ministry_id != event_ministry.ministry_id:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)
    event = event_ministry.event
    session_id = payload.session_id or event.primary_session.id
    if not any(item.id == session_id for item in event.sessions):
        raise HTTPException(422, "Session does not belong to this event.")
    if any(
        planned_team.team_id == team.id and planned_team.session_id == session_id
        for planned_team in event_ministry.teams
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    call_time = (
        None
        if payload.call_time is None
        else resolve_wall_clock_or_422(
            payload.call_time,
            event_ministry.event.time_zone,
        )
    )
    event_team = CampusEventTeam(
        session_id=session_id,
        campus_event_ministry_id=event_ministry.id,
        team_id=team.id,
        call_time=call_time,
        notes=payload.notes,
    )
    db.add(event_team)
    db.flush()
    db.expire(event_ministry, ["teams"])
    extend_shifts(db, event, now)
    db.refresh(event_team)
    response = publish(
        ScheduledTeamResponse(
            sync_recipient_ids=church_member_user_ids(
                db, event_ministry.event.church_id
            ),
            id=event_team.id,
            team_id=event_team.team_id,
            call_time=event_team.call_time,
            notes=event_team.notes,
            confirmed_at=event_team.confirmed_at,
            is_fully_staffed=event_team.is_fully_staffed,
            roles=TeamRoleResponseData.from_role_data(event_team.role_data),
        ),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response


@router.patch(
    "/{event_team_id}/roles",
    operation_id="updateCampusEventTeamRoleRequirements",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
@update_team_role_requirements_action.bind
def update_team_role_requirements(
    event_team_id: UUID,
    payload: UpdateTeamRoleRequirementsRequest,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> ScheduledTeamResponse:
    event_team = db.get(CampusEventTeam, event_team_id)
    if event_team is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    membership = get_church_membership_or_404(
        event_team.event_ministry.event.church_id, user=user, db=db
    )
    require_action(
        membership,
        db,
        action="schedule.manage",
        church_id=event_team.event_ministry.event.church_id,
        campus_id=event_team.event_ministry.event.campus_id,
        team_id=event_team.team_id,
    )

    event = event_team.event_ministry.event
    requirements = ensure_team_roles(db, event_team.team_id, payload.roles)
    call_time = event_team.call_time
    if "call_time" in payload.model_fields_set:
        call_time = (
            None
            if payload.call_time is None
            else resolve_wall_clock_or_422(payload.call_time, event.time_zone)
        )
    call_time_changed = event_team.call_time != call_time
    actions = {action.assignment_id: action for action in payload.affected_volunteers}
    affected_assignments = [
        assignment
        for assignment in event_team.volunteers
        if call_time_changed or assignment.role_name not in requirements.root
    ]
    schedule_user_ids = {
        assignment.team_membership.church_membership.user_id
        for assignment in event_team.volunteers
    }
    missing_actions = [
        assignment.id
        for assignment in affected_assignments
        if assignment.id not in actions
    ]
    if missing_actions:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Choose whether to drop or reassign every affected volunteer.",
        )

    for assignment in affected_assignments:
        action = actions[assignment.id]
        if action.action not in {"drop", "reassign"}:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)
        if action.action == "reassign" and action.role_name not in requirements.root:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Reassigned volunteers must use a configured role.",
            )

    retained_assignments = [
        assignment
        for assignment in event_team.volunteers
        if assignment not in affected_assignments
    ]
    for assignment in retained_assignments:
        role = requirements.root[assignment.role_name or ""]
        assignment.role_emoji = role.emoji
        assignment.secondary_role_names = [
            name
            for name in assignment.secondary_role_names
            if name in requirements.root
        ]
    for request in event_team.volunteer_requests:
        if request.status == "pending":
            request.secondary_role_names = [
                name
                for name in request.secondary_role_names
                if name in requirements.root
            ]

    role_data = build_team_role_data(
        requirements,
        [
            RoleAssignment(
                role_name=assignment.role_name,
                user_id=assignment.team_membership.church_membership.user_id,
                extra=assignment.secondary_role_names,
            )
            for assignment in retained_assignments
        ],
    )
    if any(len(role.scheduled_users) > role.count for role in role_data.root.values()):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "A role cannot require fewer volunteers than are currently assigned."
            ),
        )
    reserved_roles = {
        role_name: len(role.scheduled_users)
        + sum(
            request.status == "pending"
            and (
                request.role_name == role_name
                or role_name in request.secondary_role_names
            )
            for request in event_team.volunteer_requests
        )
        for role_name, role in role_data.root.items()
    }
    for assignment in affected_assignments:
        action = actions[assignment.id]
        if action.action != "reassign":
            continue
        role_name = action.role_name or ""
        if reserved_roles[role_name] >= role_data.root[role_name].count:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The selected role has no remaining openings.",
            )
        reserved_roles[role_name] += 1
    # Reassigned people keep the extra roles that still fit.
    carried: dict[UUID, list[str]] = {}
    for assignment in affected_assignments:
        action = actions[assignment.id]
        if action.action != "reassign":
            continue
        for name in assignment.secondary_role_names:
            if (
                name != action.role_name
                and name in role_data.root
                and reserved_roles[name] < role_data.root[name].count
            ):
                reserved_roles[name] += 1
                carried.setdefault(assignment.id, []).append(name)

    event_team.roles = role_data.model_dump(mode="json")
    event_team.call_time = call_time
    if call_time_changed:
        event_team.confirmed_at = None
        event_team.confirmed_by_team_membership_id = None

    for assignment in affected_assignments:
        action = actions[assignment.id]
        if action.action == "reassign":
            role = requirements.root[action.role_name or ""]
            request = VolunteerRequest(
                campus_event_team_id=event_team.id,
                team_membership_id=assignment.team_membership_id,
                role_name=action.role_name,
                role_emoji=role.emoji,
                secondary_role_names=carried.get(assignment.id, []),
            )
            db.add(request)
        db.delete(assignment)

    for request in event_team.volunteer_requests:
        if request.status == "pending" and request.role_name not in requirements.root:
            request.status = "resolved"
            db.add(request)

    db.add(event_team)
    db.flush()
    extend_shifts(db, event, now)
    db.refresh(event_team)
    for schedule_user_id in schedule_user_ids:
        publish(
            ScheduledTeamResponse(
                sync_recipient_ids=[schedule_user_id],
                id=event_team.id,
                team_id=event_team.team_id,
                call_time=event_team.call_time,
                notes=event_team.notes,
                confirmed_at=event_team.confirmed_at,
                is_fully_staffed=event_team.is_fully_staffed,
                roles=TeamRoleResponseData.from_role_data(event_team.role_data),
            ),
            targets=(
                SyncTarget(
                    "my-volunteer-assignments",
                    {"userId": str(schedule_user_id)},
                ),
            ),
            session=db,
        )
    response = publish(
        ScheduledTeamResponse(
            sync_recipient_ids=church_member_user_ids(
                db, event_team.event_ministry.event.church_id
            ),
            id=event_team.id,
            team_id=event_team.team_id,
            call_time=event_team.call_time,
            notes=event_team.notes,
            confirmed_at=event_team.confirmed_at,
            is_fully_staffed=event_team.is_fully_staffed,
            roles=TeamRoleResponseData.from_role_data(event_team.role_data),
        ),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response
