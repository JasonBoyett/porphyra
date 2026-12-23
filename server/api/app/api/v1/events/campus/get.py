from datetime import datetime
from typing import cast
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, status
from sqlalchemy.orm import Session, object_session
from sqlmodel import select

from app.api.v1.campuses._responses import campus_location_response
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events._responses import (
    event_session_responses,
    event_shift_responses,
)
from app.api.v1.events.campus.sync import (
    my_volunteer_assignments_refresh,
    volunteer_request_refresh,
)
from app.api.v1.events.schemas import (
    CampusEventListItem,
    CampusEventMinistryScheduleResponse,
    CampusEventPlanningResponse,
    CampusEventTeamScheduleResponse,
    MyVolunteerAssignmentResponse,
    MyVolunteerAssignmentsResponse,
    ScheduledVolunteerResponse,
    TeamRoleResponseData,
    VolunteerRequestRosterResponse,
)
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import (
    CampusEvent,
    CampusEventTeam,
    CampusEventTeamVolunteer,
    ChurchMembership,
    TeamMembership,
    VolunteerRequest,
)
from app.permissions import action_is_permitted, require_action
from app.scheduling.conflicts import get_schedule_conflicts
from app.scheduling.shifts import shift_rows
from app.schemas import EventStatus
from app.sync.audience import church_member_user_ids
from app.sync.openapi import sync_tags

router = APIRouter()


def _scheduled_volunteer(
    assignment: CampusEventTeamVolunteer,
) -> ScheduledVolunteerResponse:
    team_membership = assignment.team_membership
    user = team_membership.church_membership.user
    return ScheduledVolunteerResponse(
        assignment_id=assignment.id,
        team_membership_id=team_membership.id,
        user_id=user.id,
        name=user.name,
        email=user.email,
        avatar_url=user.avatar_url,
        role_name=assignment.role_name,
        role_emoji=assignment.role_emoji,
        conflict_confirmed_at=assignment.conflict_confirmed_at,
        secondary_role_names=assignment.secondary_role_names,
        dropped_role_names=assignment.dropped_role_names,
    )


def _eligible_volunteer(
    team_membership: TeamMembership,
) -> ScheduledVolunteerResponse:
    user = team_membership.church_membership.user
    return ScheduledVolunteerResponse(
        assignment_id=team_membership.id,
        team_membership_id=team_membership.id,
        user_id=user.id,
        name=user.name,
        email=user.email,
        avatar_url=user.avatar_url,
        role_name=None,
        role_emoji=None,
        conflict_confirmed_at=None,
    )


def _call_time(
    db: Session | None, row: CampusEventTeam, group: UUID | None
) -> datetime | None:
    """A shift has one arrival a day: that of its first session on that day."""
    if db is None or group is None:
        return row.call_time
    event = row.event_ministry.event
    zone = ZoneInfo(event.time_zone)

    def starts(item: CampusEventTeam) -> datetime:
        return item.session.window(event)[0]

    day = starts(row).astimezone(zone).date()
    first = min(
        (
            item.event_team
            for item in db.scalars(
                select(VolunteerRequest).where(
                    VolunteerRequest.invitation_group_id == group
                )
            ).all()
            if starts(item.event_team).astimezone(zone).date() == day
        ),
        key=starts,
    )
    return first.call_time or starts(first)


def _accepted_group(assignment: CampusEventTeamVolunteer) -> UUID | None:
    return next(
        (
            item.invitation_group_id
            for item in assignment.event_team.volunteer_requests
            if item.team_membership_id == assignment.team_membership_id
            and item.status == "accepted"
            and item.invitation_group_id
        ),
        None,
    )


def _also_on(db: Session | None, request: VolunteerRequest) -> list[str]:
    if db is None or request.invitation_group_id is None:
        return []
    accepted = db.scalars(
        select(VolunteerRequest).where(
            VolunteerRequest.invitation_group_id == request.invitation_group_id,
            VolunteerRequest.status == "accepted",
        )
    ).all()
    sessions = [
        (item.event_team.session, item.event_team.event_ministry.event)
        for item in accepted
        if item.id != request.id
    ]
    return [
        session.name
        for session, _ in sorted(sessions, key=lambda pair: pair[0].window(pair[1])[0])
    ]


def _request_roster_item(
    request: VolunteerRequest,
) -> VolunteerRequestRosterResponse:
    user = request.team_membership.church_membership.user
    event_team = request.event_team
    event = event_team.event_ministry.event
    return VolunteerRequestRosterResponse(
        id=request.id,
        campus_event_team_id=request.campus_event_team_id,
        team_membership_id=request.team_membership_id,
        role_name=request.role_name,
        secondary_role_names=request.secondary_role_names,
        role_emoji=request.role_emoji,
        status=request.status,
        replacing_id=request.replacing_id,
        user_id=user.id,
        name=user.name,
        email=user.email,
        avatar_url=user.avatar_url,
        church_name=event.church.name,
        campus_name=event.campus.name,
        event_title=event.title,
        event_starts_at=event_team.session.window(event)[0],
        call_time=_call_time(
            object_session(request), event_team, request.invitation_group_id
        ),
        session_name=event_team.session.name,
        invitation_group_id=request.invitation_group_id,
        also_on_session_names=_also_on(object_session(request), request)
        if request.status == "pending"
        else [],
        time_zone=event.time_zone,
    )


def _my_volunteer_assignment(
    assignment: CampusEventTeamVolunteer,
) -> MyVolunteerAssignmentResponse:
    event_team = assignment.event_team
    event_ministry = event_team.event_ministry
    event = event_ministry.event
    return MyVolunteerAssignmentResponse(
        id=assignment.id,
        campus_event_team_id=event_team.id,
        campus_id=event.campus_id,
        campus_name=event.campus.name,
        campus_location=campus_location_response(event.campus),
        event_id=event.id,
        event_title=event.title,
        time_zone=event.time_zone,
        event_starts_at=event_team.session.window(event)[0],
        ministry_id=event_ministry.ministry_id,
        ministry_name=event_ministry.ministry.name,
        team_id=event_team.id,
        team_name=event_team.team.name,
        role_name=assignment.role_name,
        secondary_role_names=assignment.secondary_role_names,
        role_emoji=assignment.role_emoji,
        call_time=_call_time(
            object_session(assignment), event_team, _accepted_group(assignment)
        ),
        session_name=event_team.session.name,
        invitation_group_id=_accepted_group(assignment),
        notes=event_team.notes,
    )


def _terminal_requests(
    event_team_id: UUID, db: DatabaseSession
) -> list[VolunteerRequest]:
    requests = db.exec(
        select(VolunteerRequest).where(
            VolunteerRequest.campus_event_team_id == event_team_id
        )
    ).all()
    replaced_ids = {
        request.replacing_id for request in requests if request.replacing_id
    }
    return [request for request in requests if request.id not in replaced_ids]


def _role_response(event_team, db: DatabaseSession) -> TeamRoleResponseData:
    terminal_requests = _terminal_requests(event_team.id, db)
    accepted_counts: dict[str, int] = {}
    pending_counts: dict[str, int] = {}
    for assignment in event_team.volunteers:
        if assignment.role_name is not None:
            accepted_counts[assignment.role_name] = (
                accepted_counts.get(assignment.role_name, 0) + 1
            )
    for request in terminal_requests:
        if request.status != "pending":
            continue
        for name in (request.role_name, *request.secondary_role_names):
            if name is not None:
                pending_counts[name] = pending_counts.get(name, 0) + 1
    return TeamRoleResponseData.from_role_data(
        event_team.role_data,
        accepted_counts=accepted_counts,
        pending_counts=pending_counts,
    )


def _planning_response(
    db: DatabaseSession,
    event: CampusEvent,
) -> CampusEventPlanningResponse:
    return CampusEventPlanningResponse(
        shifts=event_shift_responses(event),
        has_own_shifts=event.shifts is not None,
        doors_moved=event.doors_moved,
        sessions=event_session_responses(event),
        session_template_id=event.session_template_id,
        series_revision=event.series_revision,
        recurring_event_id=event.recurring_event_id,
        original_occurrence_at=event.original_occurrence_at,
        sync_recipient_ids=church_member_user_ids(db, event.church_id),
        id=event.id,
        church_id=event.church_id,
        church_name=event.church.name,
        campus_id=event.campus_id,
        campus_name=event.campus.name,
        campus_location=campus_location_response(event.campus),
        title=event.title,
        description=event.description,
        building_opens_at=event.building_opens_at,
        public_doors_at=event.public_doors_at,
        time_zone=event.time_zone,
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        status=cast(EventStatus, event.status),
        is_staffed=event.is_staffed,
        is_fully_staffed=event.is_fully_staffed,
        teams_needing_confirmation=[
            team.id for team in event.teams_needing_confirmation
        ],
        ministries=[
            CampusEventMinistryScheduleResponse(
                id=event_ministry.id,
                ministry_id=event_ministry.ministry_id,
                name=event_ministry.ministry.name,
                teams=[
                    CampusEventTeamScheduleResponse(
                        session_id=event_team.session_id,
                        shift_session_ids=[
                            row.session_id for row in shift_rows(event_team)
                        ]
                        if event_team.team.scheduling_unit == "shift"
                        else [],
                        id=event_team.id,
                        team_id=event_team.team_id,
                        name=event_team.team.name,
                        call_time=event_team.call_time,
                        notes=event_team.notes,
                        confirmed_at=event_team.confirmed_at,
                        is_fully_staffed=event_team.is_fully_staffed,
                        roles=_role_response(event_team, db),
                        volunteers=[
                            _scheduled_volunteer(assignment)
                            for assignment in event_team.volunteers
                        ],
                        volunteer_requests=[
                            _request_roster_item(request)
                            for request in _terminal_requests(event_team.id, db)
                            if request.status
                            not in {
                                "resolved",
                                "rejected_resolved",
                            }
                        ],
                        eligible_volunteers=[
                            _eligible_volunteer(team_membership)
                            for team_membership in event_team.team.memberships
                            if team_membership.church_membership.church_id
                            == event.church_id
                            and not any(
                                get_schedule_conflicts(db, row, team_membership)
                                for row in shift_rows(event_team)
                            )
                            and not any(
                                assignment.team_membership_id == team_membership.id
                                for assignment in event_team.volunteers
                            )
                            and not any(
                                request.team_membership_id == team_membership.id
                                and request.status == "pending"
                                for request in _terminal_requests(event_team.id, db)
                            )
                        ],
                    )
                    for event_team in event_ministry.teams
                ],
            )
            for event_ministry in event.ministries
        ],
    )


def campus_event_list_item(event: CampusEvent) -> CampusEventListItem:
    return CampusEventListItem(
        is_church_wide=event.is_church_wide,
        sessions=event_session_responses(event),
        series_revision=event.series_revision,
        recurring_event_id=event.recurring_event_id,
        original_occurrence_at=event.original_occurrence_at,
        id=event.id,
        church_id=event.church_id,
        church_name=event.church.name,
        campus_id=event.campus_id,
        campus_name=event.campus.name,
        campus_location=campus_location_response(event.campus),
        title=event.title,
        time_zone=event.time_zone,
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        status=cast(EventStatus, event.status),
        is_staffed=event.is_staffed,
        is_fully_staffed=event.is_fully_staffed,
    )


@router.get(
    "/",
    operation_id="getCampusEvents",
    openapi_extra=sync_tags("campus-events"),
)
def get_campus_events(
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> list[CampusEventListItem]:
    memberships = db.exec(
        select(ChurchMembership).where(ChurchMembership.user_id == user.id)
    ).all()
    return sorted(
        [
            campus_event_list_item(event)
            for membership in memberships
            for event in membership.church.campus_events
            if not event.has_ended(now)
            and (
                event.status == "published"
                or event.status == "draft"
                and action_is_permitted(
                    membership,
                    db,
                    action="events.manage",
                    church_id=event.church_id,
                    campus_id=event.campus_id,
                )
            )
        ],
        key=lambda event: event.starts_at,
    )


def get_campus_event_planning(
    event_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
) -> CampusEventPlanningResponse:
    event = db.get(CampusEvent, event_id)
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    membership = db.exec(
        select(ChurchMembership).where(
            ChurchMembership.church_id == event.church_id,
            ChurchMembership.user_id == user.id,
        )
    ).one_or_none()
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    if event.status == "draft":
        require_action(
            membership,
            db,
            action="events.manage",
            church_id=event.church_id,
            campus_id=event.campus_id,
        )
    return _planning_response(db, event)


@router.get(
    "/teams/{event_team_id}/volunteer-requests",
    operation_id="getCampusEventTeamVolunteerRequests",
    openapi_extra={
        "x-sync-resource-views": [
            {
                "tag": "volunteer-requests",
                "path": "$[]",
                "identity": ["id", "campusEventTeamId"],
            }
        ],
        "x-sync-query-targets": [
            {
                "tag": "campus-event-team-volunteer-requests",
                "identity": {"eventTeamId": "$input.event_team_id"},
            }
        ],
    },
)
@volunteer_request_refresh.bind
def get_team_volunteer_requests(
    event_team_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
    include_resolved: bool = False,
) -> list[VolunteerRequestRosterResponse]:
    """Coordinator request list; resolved rejections are available as history."""
    event_team = db.get(CampusEventTeam, event_team_id)
    if event_team is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    membership = db.exec(
        select(ChurchMembership).where(
            ChurchMembership.church_id == event_team.event_ministry.event.church_id,
            ChurchMembership.user_id == user.id,
        )
    ).one_or_none()
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    requests = db.exec(
        select(VolunteerRequest).where(
            VolunteerRequest.campus_event_team_id == event_team.id
        )
    ).all()
    if not include_resolved:
        requests = [
            request
            for request in requests
            if request.status
            not in {
                "rejected_resolved",
                "resolved",
            }
        ]
    return [_request_roster_item(request) for request in requests]


@router.get(
    "/volunteer-assignments",
    operation_id="getMyVolunteerAssignments",
    openapi_extra=sync_tags("campus-events", "campus-event-planning")
    | {
        "x-sync-resource-views": [
            {
                "tag": "my-volunteer-assignments",
                "path": "$",
                "identity": ["userId"],
            },
            {
                "tag": "volunteer-assignments",
                "path": "$.assignments[]",
                "identity": ["id", "campusEventTeamId"],
            },
        ],
    },
)
@my_volunteer_assignments_refresh.bind
def get_my_volunteer_assignments(
    db: DatabaseSession,
    user: CurrentUser,
) -> MyVolunteerAssignmentsResponse:
    """Accepted campus-event assignments for the signed-in volunteer."""
    assignments = db.exec(select(CampusEventTeamVolunteer)).all()
    my_assignments = [
        assignment
        for assignment in assignments
        if assignment.team_membership.church_membership.user_id == user.id
        and assignment.event_team.event_ministry.event.status == "published"
    ]
    return MyVolunteerAssignmentsResponse(
        user_id=user.id,
        assignments=sorted(
            [_my_volunteer_assignment(assignment) for assignment in my_assignments],
            key=lambda assignment: assignment.event_starts_at,
        ),
    )


@router.get(
    "/volunteer-requests",
    operation_id="getMyVolunteerRequests",
    openapi_extra=sync_tags("campus-events", "campus-event-planning")
    | {
        "x-sync-resource-views": [
            {
                "tag": "volunteer-requests",
                "path": "$[]",
                "identity": ["id", "campusEventTeamId"],
            }
        ]
    },
)
def get_my_volunteer_requests(
    db: DatabaseSession,
    user: CurrentUser,
    include_resolved: bool = False,
) -> list[VolunteerRequestRosterResponse]:
    """Pending requests for the signed-in volunteer, unless history is requested."""
    requests = db.exec(select(VolunteerRequest)).all()
    return [
        _request_roster_item(request)
        for request in requests
        if request.team_membership.church_membership.user_id == user.id
        and request.event_team.event_ministry.event.status == "published"
        and (include_resolved or request.status == "pending")
    ]


router.add_api_route(
    "/{event_id}",
    get_campus_event_planning,
    methods=["GET"],
    operation_id="getCampusEventPlanning",
    response_model=CampusEventPlanningResponse,
    openapi_extra=sync_tags("campus-events", "campus-event-planning")
    | {
        "x-sync-resource-views": [
            {
                "tag": "campus-event-teams",
                "path": "$.ministries[].teams[]",
                "identity": ["id"],
            }
        ]
    },
)
