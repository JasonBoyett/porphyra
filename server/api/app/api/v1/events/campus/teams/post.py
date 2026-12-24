from collections import Counter
from uuid import UUID, uuid7

from fastapi import APIRouter, HTTPException, status

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events.campus.sync import update_team_role_requirements_action
from app.api.v1.events.campus.teams.crew_roles import (
    affected_by,
    carry_change,
    change_team,
    requirements_of,
)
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
)
from app.permissions import require_action
from app.scheduling.roles import (
    ensure_team_roles,
)
from app.scheduling.shift_changes import arrange_shifts, extend_shifts
from app.scheduling.shifts import first_that_day, shift_rows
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
    session_id = payload.session_id or event.opening_session.id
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
    arrange_shifts(db, event, now)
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
    before = requirements_of(event_team)
    # One crew has one set of roles, so an edit reaches every session it still serves.
    crew = [event_team] + [
        row
        for row in shift_rows(event_team)
        if row.id != event_team.id and row.session.window(event)[0] > now
    ]
    # It arrives once a day, at the call time of the first session it serves.
    call_times = {row.id: row.call_time for row in crew}
    if "call_time" in payload.model_fields_set:
        arriving = first_that_day(event_team)
        if arriving.id not in call_times:
            crew.append(arriving)
        call_times[arriving.id] = (
            None
            if payload.call_time is None
            else resolve_wall_clock_or_422(payload.call_time, event.time_zone)
        )
    people = {
        item.id: item.team_membership_id for row in crew for item in row.volunteers
    }
    actions = {
        people[action.assignment_id]: action
        for action in payload.affected_volunteers
        if action.assignment_id in people
    }
    needed = {action.role_name for action in actions.values() if action.role_name}
    wanted = {
        row.id: requirements
        if row.id == event_team.id
        else carry_change(row, before, requirements, needed)
        for row in crew
    }
    asked_again = Counter(
        item.team_membership_id
        for row in crew
        for item in affected_by(row, wanted[row.id], call_times[row.id])
    )
    groups = {person: uuid7() for person, count in asked_again.items() if count > 1}
    schedule_user_ids = {
        item.team_membership.church_membership.user_id
        for row in crew
        for item in row.volunteers
    }
    for row in crew:
        change_team(db, row, wanted[row.id], call_times[row.id], actions, groups)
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
