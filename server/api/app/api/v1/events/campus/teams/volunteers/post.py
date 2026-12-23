from datetime import datetime
from typing import Literal
from uuid import UUID, uuid7

from fastapi import APIRouter, HTTPException, status
from pydantic import Field
from sqlalchemy.exc import IntegrityError
from sqlmodel import col, select

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.api.v1.events.campus.sync import (
    accept_volunteer_request_action,
    assign_team_volunteer_action,
    cancel_volunteer_assignment_action,
    change_team_volunteer_role_action,
    create_team_volunteer_replacement_action,
    decline_volunteer_request_action,
    drop_team_volunteer_action,
)
from app.api.v1.events.schemas import (
    AssignVolunteerRequest,
    UpdateVolunteerRoleRequest,
    VolunteerAssignmentResponse,
    VolunteerRequestResponse,
)
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import (
    AssignmentOverride,
    CampusEventTeam,
    CampusEventTeamVolunteer,
    TeamMembership,
    VolunteerRequest,
)
from app.permissions import Permission, require_action
from app.scheduling.conflicts import get_schedule_conflicts
from app.scheduling.event_sessions import confirm_session
from app.scheduling.levels import rank, team_level
from app.scheduling.requirements import unmet
from app.scheduling.roles import (
    assign_user_to_role,
    places_taken,
    set_secondary_roles,
)
from app.scheduling.shift_changes import extend_shifts, has_room
from app.scheduling.shifts import shift_rows
from app.scheduling.warnings import SchedulingWarning, assignment_warnings
from app.schemas import ApiModel
from app.sync.audience import church_member_user_ids
from app.sync.contracts import SyncTarget
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()


class VolunteerResponseInput(ApiModel):
    """An optional note a volunteer leaves with their answer."""

    note: str | None = Field(default=None, max_length=500)


class SecondaryRolesInput(ApiModel):
    role_names: list[str] = Field(max_length=10)


class BulkResponseItem(ApiModel):
    event_team_id: UUID
    request_id: UUID


class BulkResponseInput(ApiModel):
    """Answer every request in an invitation at once, with one shared note."""

    action: Literal["accept", "decline"]
    responses: list[BulkResponseItem] = Field(min_length=1, max_length=100)
    note: str | None = Field(default=None, max_length=500)


class BulkResponseResult(ApiModel):
    succeeded: list[UUID]
    failed: list[UUID]


def _request_response(request: VolunteerRequest) -> VolunteerRequestResponse:
    return VolunteerRequestResponse(
        id=request.id,
        campus_event_team_id=request.campus_event_team_id,
        team_membership_id=request.team_membership_id,
        role_name=request.role_name,
        role_emoji=request.role_emoji,
        status=request.status,
        replacing_id=request.replacing_id,
        secondary_role_names=request.secondary_role_names,
    )


def _get_event_team(
    event_team_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
    *,
    action: Permission | None = "schedule.manage",
) -> CampusEventTeam:
    event_team = db.get(CampusEventTeam, event_team_id)
    if event_team is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    membership = get_church_membership_or_404(
        event_team.event_ministry.event.church_id, user=user, db=db
    )
    if action is not None:
        require_action(
            membership,
            db,
            action=action,
            church_id=event_team.event_ministry.event.church_id,
            campus_id=event_team.event_ministry.event.campus_id,
            team_id=event_team.team_id,
        )
    if event_team.event_ministry.event.status != "published":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Volunteers can only be scheduled for published events.",
        )
    return event_team


def _validate_membership(
    event_team: CampusEventTeam,
    team_membership_id: UUID,
    db: DatabaseSession,
) -> TeamMembership:
    team_membership = db.get(TeamMembership, team_membership_id)
    if (
        team_membership is None
        or team_membership.team_id != event_team.team_id
        or team_membership.church_membership.church_id
        != event_team.event_ministry.event.church_id
    ):
        # Only team members can be scheduled. To bring someone in, invite them to
        # the team, which also starts any joining requirements.
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={"code": "not_a_team_member"},
        )
    return team_membership


def _terminal_requests(
    db: DatabaseSession, event_team_id: UUID
) -> list[VolunteerRequest]:
    """Fetch requests with no successor; replacements hide their predecessor."""
    requests = db.exec(
        select(VolunteerRequest).where(
            VolunteerRequest.campus_event_team_id == event_team_id
        )
    ).all()
    replaced_ids = {
        request.replacing_id for request in requests if request.replacing_id
    }
    return [request for request in requests if request.id not in replaced_ids]


def _resolve_superseded_requests(
    db: DatabaseSession,
    event_team: CampusEventTeam,
    *,
    role_name: str | None,
) -> None:
    """Remove outstanding invitations once a role's accepted assignments fill it."""
    if role_name is None:
        return
    role = event_team.role_data.root.get(role_name)
    if role is None or len(role.scheduled_users) < role.count:
        return
    for request in _terminal_requests(db, event_team.id):
        if request.role_name == role_name and request.status == "pending":
            request.status = "resolved"
            db.add(request)


def _validate_role_capacity(
    db: DatabaseSession,
    event_team: CampusEventTeam,
    *,
    role_name: str | None,
) -> str | None:
    if role_name is None:
        return None
    role = event_team.role_data.root.get(role_name)
    if role is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="The selected role is not configured for this team.",
        )
    reserved = places_taken(event_team, role_name)
    if reserved >= role.count:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The selected role has no remaining openings.",
        )
    return role.emoji


def _validate_role_change_capacity(
    event_team: CampusEventTeam,
    assignment: CampusEventTeamVolunteer,
    *,
    role_name: str | None,
) -> None:
    if role_name is None:
        return
    role = event_team.role_data.root.get(role_name)
    if role is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="The selected role is not configured for this team.",
        )
    # A planner moving someone overrides unanswered invitations for the role, but
    # not an extra role held for someone who has to answer again.
    user_id = assignment.team_membership.church_membership.user_id
    taken = sum(item != user_id for item in role.scheduled_users) + sum(
        request.status == "pending" and role_name in request.secondary_role_names
        for request in event_team.volunteer_requests
    )
    if taken >= role.count:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The selected role has no remaining openings.",
        )


def _check_request(
    event_team: CampusEventTeam,
    payload: AssignVolunteerRequest,
    db: DatabaseSession,
    *,
    now: datetime,
) -> tuple[TeamMembership, list[SchedulingWarning], str | None]:
    """Everything that can refuse an invitation, without changing anything."""
    team_membership = _validate_membership(event_team, payload.team_membership_id, db)
    if any(
        assignment.team_membership_id == team_membership.id
        for assignment in event_team.volunteers
    ) or any(
        request.team_membership_id == team_membership.id and request.status == "pending"
        for request in _terminal_requests(db, event_team.id)
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    # A blocking requirement is not a click-through warning: it is resolved by
    # completing it, or by a reviewer recording an explicit waiver.
    blocked = unmet(db, team_membership, now=now, blocking=True)
    if blocked:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "requirements_unmet",
                "requirements": [
                    {"id": str(item.id), "kind": item.kind, "name": item.name}
                    for item in blocked
                ],
            },
        )
    conflicts = get_schedule_conflicts(db, event_team, team_membership)
    if conflicts and not payload.confirm_conflict:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "schedule_conflict",
                "conflicts": [
                    {
                        "eventId": str(conflict.event_id),
                        "eventTitle": conflict.event_title,
                        "teamName": conflict.team_name,
                        "startsAt": conflict.starts_at.isoformat(),
                        "endsAt": conflict.ends_at.isoformat(),
                    }
                    for conflict in conflicts
                ],
            },
        )
    warnings = assignment_warnings(
        db, event_team, team_membership, payload.role_name, now
    )
    if warnings and not payload.confirm_warnings:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "scheduling_warnings",
                "warnings": [
                    {
                        "kind": warning.code,
                        "message": warning.message,
                        "commitments": warning.commitments,
                    }
                    for warning in warnings
                ],
            },
        )
    role_emoji = _validate_role_capacity(db, event_team, role_name=payload.role_name)
    return team_membership, warnings, role_emoji


def _create_requests(
    rows: list[CampusEventTeam],
    payload: AssignVolunteerRequest,
    db: DatabaseSession,
    *,
    user_id: UUID,
    now: datetime,
    replacing: dict[UUID, UUID] | None = None,
) -> list[VolunteerRequest]:
    """One invitation across `rows`: all of it is allowed, or none of it."""
    checked = [(row, *_check_request(row, payload, db, now=now)) for row in rows]
    group = uuid7() if len(checked) > 1 else None
    created = []
    for row, team_membership, warnings, role_emoji in checked:
        confirm_session(row.session, row.event_ministry.event, now)
        request = VolunteerRequest(
            campus_event_team_id=row.id,
            team_membership_id=team_membership.id,
            role_name=payload.role_name,
            role_emoji=role_emoji or payload.role_emoji,
            replacing_id=(replacing or {}).get(row.id),
            invitation_group_id=group,
        )
        # Appended so the row does not look unasked later in this transaction.
        row.volunteer_requests.append(request)
        db.add(request)
        if warnings:
            db.flush()
            for warning in warnings:
                db.add(
                    AssignmentOverride(
                        volunteer_request_id=request.id,
                        kind=warning.code,
                        user_id=user_id,
                        reason=payload.override_reason,
                    )
                )
        created.append(request)
    return created


def _invitation_rows(
    event_team: CampusEventTeam, payload: AssignVolunteerRequest, now: datetime
) -> list[CampusEventTeam]:
    """The asked-for row, plus the rest of the shift that still needs this role."""
    return [
        row
        for row in shift_rows(event_team, now)
        if row.id == event_team.id
        or has_room(row, payload.role_name)
        and not any(
            item.team_membership_id == payload.team_membership_id
            for item in row.volunteers
        )
        and not any(
            item.team_membership_id == payload.team_membership_id
            and item.status == "pending"
            for item in row.volunteer_requests
        )
    ]


def _publish_requests(
    requests: list[VolunteerRequest], db: DatabaseSession
) -> list[VolunteerRequestResponse]:
    responses = []
    for request in requests:
        row = db.get(CampusEventTeam, request.campus_event_team_id)
        assert row is not None
        responses.append(
            publish(
                _request_response(request),
                recipients=church_member_user_ids(
                    db, row.event_ministry.event.church_id
                ),
                tags=("campus-events", "campus-event-planning"),
                targets=_request_sync_targets(request, row),
                session=db,
            )
        )
    return responses


def _group_requests(
    db: DatabaseSession, group: UUID | None, *statuses: str
) -> list[VolunteerRequest]:
    if group is None:
        return []
    return list(
        db.exec(
            select(VolunteerRequest).where(
                VolunteerRequest.invitation_group_id == group,
                col(VolunteerRequest.status).in_(statuses),
            )
        ).all()
    )


def _request_sync_targets(
    request: VolunteerRequest, event_team: CampusEventTeam
) -> tuple[SyncTarget, SyncTarget]:
    return (
        SyncTarget(
            "volunteer-requests",
            {"id": str(request.id), "campusEventTeamId": str(event_team.id)},
        ),
        SyncTarget(
            "campus-event-team-volunteer-requests",
            {"eventTeamId": str(event_team.id)},
        ),
    )


def _assignment_sync_targets(
    assignment: CampusEventTeamVolunteer,
    event_team: CampusEventTeam,
) -> tuple[SyncTarget, SyncTarget]:
    user_id = assignment.team_membership.church_membership.user_id
    return (
        SyncTarget(
            "volunteer-assignments",
            {
                "id": str(assignment.id),
                "campusEventTeamId": str(event_team.id),
            },
        ),
        SyncTarget(
            "my-volunteer-assignments",
            {"userId": str(user_id)},
        ),
    )


def _publish_volunteer_schedule_change(
    response: VolunteerAssignmentResponse,
    assignment: CampusEventTeamVolunteer,
    event_team: CampusEventTeam,
    db: DatabaseSession,
) -> None:
    publish(
        response,
        recipients=(assignment.team_membership.church_membership.user_id,),
        targets=_assignment_sync_targets(assignment, event_team),
        session=db,
    )


@router.post(
    "/{event_team_id}/volunteers",
    operation_id="assignCampusEventVolunteer",
    status_code=status.HTTP_201_CREATED,
)
@assign_team_volunteer_action.bind
def assign_volunteer(
    event_team_id: UUID,
    payload: AssignVolunteerRequest,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> VolunteerRequestResponse:
    """Create a pending roster request; acceptance creates the assignment."""
    response = request_volunteer(event_team_id, payload, db, user, now)
    db.commit()
    return response


def request_volunteer(
    event_team_id: UUID,
    payload: AssignVolunteerRequest,
    db: DatabaseSession,
    user: CurrentUser,
    now: datetime,
) -> VolunteerRequestResponse:
    """Validate and queue an invitation inside the caller's transaction."""
    event_team = _get_event_team(event_team_id, db, user)
    rows = _invitation_rows(event_team, payload, now)
    requests = _create_requests(rows, payload, db, user_id=user.id, now=now)
    db.flush()
    responses = _publish_requests(requests, db)
    extend_shifts(db, event_team.event_ministry.event, now)
    return next(
        item for item in responses if item.campus_event_team_id == event_team.id
    )


@router.post(
    "/{event_team_id}/volunteer-requests/{request_id}/replacement",
    operation_id="createVolunteerReplacement",
    status_code=status.HTTP_201_CREATED,
)
@create_team_volunteer_replacement_action.bind
def create_replacement(
    event_team_id: UUID,
    request_id: UUID,
    payload: AssignVolunteerRequest,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> VolunteerRequestResponse:
    event_team = _get_event_team(event_team_id, db, user)
    request = db.get(VolunteerRequest, request_id)
    if request is None or request.campus_event_team_id != event_team.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    if request.status not in {
        "rejected",
        "cancelled",
    }:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    if request.role_name != payload.role_name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Replacement requests must use the same role.",
        )
    if any(
        candidate.replacing_id == request.id
        for candidate in event_team.volunteer_requests
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    # A declined shift is replaced as a whole.
    replaced_ids = {
        item.replacing_id
        for item in db.exec(select(VolunteerRequest)).all()
        if item.replacing_id
    }
    declined = {request.campus_event_team_id: request.id} | {
        item.campus_event_team_id: item.id
        for item in _group_requests(
            db, request.invitation_group_id, "rejected", "cancelled"
        )
        if item.id not in replaced_ids and item.role_name == payload.role_name
    }
    rows = [event_team] + [
        row
        for row in _invitation_rows(event_team, payload, now)
        if row.id != event_team.id and row.id in declined
    ]
    try:
        successors = _create_requests(
            rows, payload, db, user_id=user.id, now=now, replacing=declined
        )
        db.flush()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from error
    response = _publish_requests(successors, db)[0]
    db.commit()
    return response


def _restore_extra_roles(
    event_team: CampusEventTeam,
    request: VolunteerRequest,
    assignment: CampusEventTeamVolunteer,
) -> None:
    """Give back what still fits. The rest is noted for the planner, so losing an
    extra role never blocks the acceptance."""
    role_data = event_team.role_data.model_copy(deep=True)
    user_id = request.team_membership.church_membership.user_id
    allowed = request.role_name is not None and rank(
        team_level(event_team.team)
    ) >= rank("team_roles")
    kept, dropped = [], []
    for name in request.secondary_role_names:
        role = role_data.root.get(name)
        if allowed and role and len(role.scheduled_users) < role.count:
            role.scheduled_users.append(user_id)
            kept.append(name)
        else:
            dropped.append(name)
    event_team.roles = role_data.model_dump(mode="json")
    assignment.secondary_role_names = kept
    assignment.dropped_role_names = dropped


def _accept(
    db: DatabaseSession,
    event_team: CampusEventTeam,
    request: VolunteerRequest,
    payload: VolunteerResponseInput | None,
) -> VolunteerAssignmentResponse:
    try:
        ancestors = request.rejected_ancestors(db)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(error),
        )
    team_membership = _validate_membership(event_team, request.team_membership_id, db)
    if any(
        assignment.team_membership_id == team_membership.id
        for assignment in event_team.volunteers
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    assignment = CampusEventTeamVolunteer(
        campus_event_team_id=event_team.id,
        team_membership_id=team_membership.id,
        role_name=request.role_name,
        role_emoji=request.role_emoji,
    )
    if request.role_name is not None:
        event_team.roles = assign_user_to_role(
            event_team.role_data,
            role_name=request.role_name,
            user_id=team_membership.church_membership.user_id,
        ).model_dump(mode="json")
    if request.secondary_role_names:
        _restore_extra_roles(event_team, request, assignment)
    _resolve_superseded_requests(db, event_team, role_name=request.role_name)
    request.status = "accepted"
    request.response_note = payload.note if payload else None
    for ancestor in ancestors:
        ancestor.status = "rejected_resolved"
        db.add(ancestor)
    db.add(event_team)
    db.add(request)
    db.add(assignment)
    db.flush()
    assignment_response = VolunteerAssignmentResponse(
        sync_recipient_ids=church_member_user_ids(
            db, event_team.event_ministry.event.church_id
        ),
        id=assignment.id,
        team_membership_id=assignment.team_membership_id,
        role_name=assignment.role_name,
        role_emoji=assignment.role_emoji,
        conflict_confirmed_at=assignment.conflict_confirmed_at,
        secondary_role_names=assignment.secondary_role_names,
    )
    _publish_volunteer_schedule_change(assignment_response, assignment, event_team, db)
    response = publish(
        assignment_response,
        tags=("campus-events", "campus-event-planning"),
        targets=(
            SyncTarget(
                "volunteer-requests",
                {
                    "id": str(request.id),
                    "campusEventTeamId": str(event_team.id),
                },
            ),
            SyncTarget(
                "campus-event-team-volunteer-requests",
                {"eventTeamId": str(event_team.id)},
            ),
        ),
        session=db,
    )
    return response


@router.post(
    "/{event_team_id}/volunteer-requests/{request_id}/accept",
    operation_id="acceptVolunteerRequest",
)
@accept_volunteer_request_action.bind
def accept_volunteer_request(
    event_team_id: UUID,
    request_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
    payload: VolunteerResponseInput | None = None,
) -> VolunteerAssignmentResponse:
    event_team = _get_event_team(event_team_id, db, user, action="volunteer.respond")
    request = db.get(VolunteerRequest, request_id)
    if (
        request is None
        or request.campus_event_team_id != event_team.id
        or request.status != "pending"
        or request not in _terminal_requests(db, event_team.id)
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    others = [
        item
        for item in _group_requests(db, request.invitation_group_id, "pending")
        if item.id != request.id and item in _terminal_requests(db, item.event_team.id)
    ]
    response = _accept(db, event_team, request, payload)
    for item in others:
        _accept(db, item.event_team, item, payload)
    db.commit()
    return response


def _decline(
    db: DatabaseSession,
    event_team: CampusEventTeam,
    request: VolunteerRequest,
    note: str | None,
) -> VolunteerRequestResponse:
    request.status = "rejected"
    request.response_note = note
    db.add(request)
    return publish(
        _request_response(request),
        recipients=church_member_user_ids(
            db, event_team.event_ministry.event.church_id
        ),
        tags=("campus-events", "campus-event-planning"),
        targets=_request_sync_targets(request, event_team),
        session=db,
    )


@router.post(
    "/{event_team_id}/volunteer-requests/{request_id}/decline",
    operation_id="declineVolunteerRequest",
)
@decline_volunteer_request_action.bind
def decline_volunteer_request(
    event_team_id: UUID,
    request_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
    payload: VolunteerResponseInput | None = None,
) -> VolunteerRequestResponse:
    event_team = _get_event_team(event_team_id, db, user, action="volunteer.respond")
    request = db.get(VolunteerRequest, request_id)
    if (
        request is None
        or request.campus_event_team_id != event_team.id
        or request.status != "pending"
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT)
    note = payload.note if payload else None
    response = _decline(db, event_team, request, note)
    # Someone who can only do part of a shift is unavailable for all of it.
    for item in _group_requests(db, request.invitation_group_id, "pending"):
        _decline(db, item.event_team, item, note)
    for item in _group_requests(db, request.invitation_group_id, "accepted"):
        assignment = _assignment_for(item)
        if assignment:
            _remove_assignment(
                item.event_team, assignment, db, cancelled_by_volunteer=True
            )
    db.commit()
    return response


@router.post(
    "/{event_team_id}/volunteers/role/{volunteer_id}",
    operation_id="changeCampusEventVolunteerRole",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
@change_team_volunteer_role_action.bind
def update_volunteer_role(
    event_team_id: UUID,
    volunteer_id: UUID,
    payload: UpdateVolunteerRoleRequest,
    db: DatabaseSession,
    user: CurrentUser,
) -> VolunteerAssignmentResponse:
    event_team = _get_event_team(event_team_id, db, user)
    assignment = db.get(CampusEventTeamVolunteer, volunteer_id)
    if assignment is None or assignment.campus_event_team_id != event_team.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    role_name = payload.role_name or None
    if event_team.roles:
        _validate_role_change_capacity(event_team, assignment, role_name=role_name)
        try:
            role_data = assign_user_to_role(
                event_team.role_data,
                role_name=role_name,
                user_id=assignment.team_membership.church_membership.user_id,
            )
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=str(error),
            ) from error
        event_team.roles = role_data.model_dump(mode="json")
        assignment.role_emoji = (
            role_data.root[role_name].emoji if role_name is not None else None
        )
    else:
        assignment.role_emoji = payload.role_emoji or None
    assignment.role_name = role_name
    assignment.secondary_role_names = []  # Changing the main role resets extras.
    assignment.dropped_role_names = []
    _resolve_superseded_requests(db, event_team, role_name=role_name)
    db.add(event_team)
    db.add(assignment)
    db.flush()
    assignment_response = VolunteerAssignmentResponse(
        sync_recipient_ids=church_member_user_ids(
            db, event_team.event_ministry.event.church_id
        ),
        id=assignment.id,
        team_membership_id=assignment.team_membership_id,
        role_name=assignment.role_name,
        role_emoji=assignment.role_emoji,
        conflict_confirmed_at=assignment.conflict_confirmed_at,
    )
    _publish_volunteer_schedule_change(assignment_response, assignment, event_team, db)
    response = publish(
        assignment_response,
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response


def _assignment_for(request: VolunteerRequest) -> CampusEventTeamVolunteer | None:
    return next(
        (
            item
            for item in request.event_team.volunteers
            if item.team_membership_id == request.team_membership_id
        ),
        None,
    )


def _drop_volunteer_assignment(
    event_team: CampusEventTeam,
    assignment: CampusEventTeamVolunteer,
    db: DatabaseSession,
    *,
    cancelled_by_volunteer: bool = False,
) -> VolunteerAssignmentResponse:
    """Remove someone, along with the rest of the shift they accepted."""
    groups = {
        item.invitation_group_id
        for item in event_team.volunteer_requests
        if item.team_membership_id == assignment.team_membership_id
        and item.status == "accepted"
    }
    others = [
        item
        for group in groups
        for item in _group_requests(db, group, "accepted", "pending")
        if item.campus_event_team_id != event_team.id
    ]
    response = _remove_assignment(
        event_team, assignment, db, cancelled_by_volunteer=cancelled_by_volunteer
    )
    for item in others:
        sibling = _assignment_for(item)
        if item.status == "pending":
            item.status = "resolved"
            db.add(item)
        elif sibling:
            _remove_assignment(
                item.event_team,
                sibling,
                db,
                cancelled_by_volunteer=cancelled_by_volunteer,
            )
    db.commit()
    return response


def _remove_assignment(
    event_team: CampusEventTeam,
    assignment: CampusEventTeamVolunteer,
    db: DatabaseSession,
    *,
    cancelled_by_volunteer: bool = False,
) -> VolunteerAssignmentResponse:
    if event_team.roles:
        event_team.roles = assign_user_to_role(
            event_team.role_data,
            role_name=None,
            user_id=assignment.team_membership.church_membership.user_id,
        ).model_dump(mode="json")
        db.add(event_team)
    accepted_request: VolunteerRequest | None = None
    if cancelled_by_volunteer:
        accepted_requests = db.exec(
            select(VolunteerRequest).where(
                VolunteerRequest.campus_event_team_id == event_team.id,
                VolunteerRequest.team_membership_id == assignment.team_membership_id,
                VolunteerRequest.role_name == assignment.role_name,
                VolunteerRequest.status == "accepted",
            )
        ).all()
        accepted_request = max(
            accepted_requests,
            key=lambda request: request.created_at,
            default=None,
        )
        if accepted_request is not None:
            accepted_request.status = "cancelled"
            db.add(accepted_request)
    assignment_response = VolunteerAssignmentResponse(
        sync_recipient_ids=church_member_user_ids(
            db, event_team.event_ministry.event.church_id
        ),
        id=assignment.id,
        team_membership_id=assignment.team_membership_id,
        role_name=assignment.role_name,
        role_emoji=assignment.role_emoji,
        conflict_confirmed_at=assignment.conflict_confirmed_at,
    )
    _publish_volunteer_schedule_change(assignment_response, assignment, event_team, db)
    if accepted_request is not None:
        publish(
            _request_response(accepted_request),
            recipients=church_member_user_ids(
                db, event_team.event_ministry.event.church_id
            ),
            tags=("campus-events", "campus-event-planning"),
            targets=_request_sync_targets(accepted_request, event_team),
            session=db,
        )

    response = publish(
        assignment_response,
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.delete(assignment)
    db.flush()
    return response


@router.post(
    "/{event_team_id}/volunteers/drop/{volunteer_id}",
    operation_id="dropCampusEventVolunteer",
    openapi_extra={"x-sync-tags": ["campus-events", "campus-event-planning"]},
)
@drop_team_volunteer_action.bind
def drop_volunteer(
    event_team_id: UUID,
    volunteer_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
) -> VolunteerAssignmentResponse:
    """Remove an accepted volunteer from the roster and role snapshot."""
    event_team = _get_event_team(event_team_id, db, user)
    assignment = db.get(CampusEventTeamVolunteer, volunteer_id)
    if assignment is None or assignment.campus_event_team_id != event_team.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return _drop_volunteer_assignment(event_team, assignment, db)


@router.post(
    "/{event_team_id}/volunteers/{volunteer_id}/cancel",
    operation_id="cancelMyVolunteerAssignment",
)
@cancel_volunteer_assignment_action.bind
def cancel_my_volunteer_assignment(
    event_team_id: UUID,
    volunteer_id: UUID,
    db: DatabaseSession,
    user: CurrentUser,
) -> VolunteerAssignmentResponse:
    """Allow a volunteer to remove their own accepted assignment."""
    event_team = _get_event_team(event_team_id, db, user, action=None)
    assignment = db.get(CampusEventTeamVolunteer, volunteer_id)
    if (
        assignment is None
        or assignment.campus_event_team_id != event_team.id
        or assignment.team_membership.church_membership.user_id != user.id
    ):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    membership = get_church_membership_or_404(
        event_team.event_ministry.event.church_id, user=user, db=db
    )
    require_action(
        membership,
        db,
        action="volunteer.respond",
        church_id=event_team.event_ministry.event.church_id,
        campus_id=event_team.event_ministry.event.campus_id,
        team_id=event_team.team_id,
    )
    return _drop_volunteer_assignment(
        event_team, assignment, db, cancelled_by_volunteer=True
    )


@router.post(
    "/volunteer-requests/respond",
    operation_id="respondToVolunteerRequests",
)
def respond_to_volunteer_requests(
    payload: BulkResponseInput,
    db: DatabaseSession,
    user: CurrentUser,
) -> BulkResponseResult:
    """Accept or decline every request in an invitation, reporting each outcome.

    Responses stay per role. This is the default "accept all / decline all" path;
    a volunteer who customizes calls the single-request routes instead.
    """
    answer = (
        accept_volunteer_request
        if payload.action == "accept"
        else (decline_volunteer_request)
    )
    note = VolunteerResponseInput(note=payload.note)
    succeeded: list[UUID] = []
    failed: list[UUID] = []
    for item in payload.responses:
        try:
            answer(item.event_team_id, item.request_id, db, user, note)
            succeeded.append(item.request_id)
        except HTTPException:
            db.rollback()
            request = db.get(VolunteerRequest, item.request_id)
            wanted = "accepted" if payload.action == "accept" else "rejected"
            if request and request.invitation_group_id and request.status == wanted:
                succeeded.append(item.request_id)
            else:
                failed.append(item.request_id)
    return BulkResponseResult(succeeded=succeeded, failed=failed)


@router.post(
    "/{event_team_id}/volunteers/{volunteer_id}/secondary-roles",
    operation_id="setVolunteerSecondaryRoles",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def set_volunteer_secondary_roles(
    event_team_id: UUID,
    volunteer_id: UUID,
    payload: SecondaryRolesInput,
    db: DatabaseSession,
    user: CurrentUser,
) -> VolunteerAssignmentResponse:
    """Let someone hold extra roles on their own team (the Team roles level).

    Below that level a person fills one role. The team lead decides whether the
    combination makes sense; cross-team combinations belong to Detailed.
    """
    event_team = _get_event_team(event_team_id, db, user)
    assignment = db.get(CampusEventTeamVolunteer, volunteer_id)
    if assignment is None or assignment.campus_event_team_id != event_team.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    if rank(team_level(event_team.team)) < rank("team_roles"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Raise this ministry to Team roles to assign secondary roles.",
        )
    try:
        role_data = set_secondary_roles(
            event_team.role_data,
            primary=assignment.role_name,
            secondary=payload.role_names,
            user_id=assignment.team_membership.church_membership.user_id,
            held={
                name: places_taken(
                    event_team, name, excluding=assignment.team_membership_id
                )
                for name in payload.role_names
            },
        )
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)
        ) from error
    event_team.roles = role_data.model_dump(mode="json")
    assignment.secondary_role_names = list(dict.fromkeys(payload.role_names))
    assignment.dropped_role_names = []
    db.add(event_team)
    db.add(assignment)
    db.flush()
    response = publish(
        VolunteerAssignmentResponse(
            sync_recipient_ids=church_member_user_ids(
                db, event_team.event_ministry.event.church_id
            ),
            id=assignment.id,
            team_membership_id=assignment.team_membership_id,
            role_name=assignment.role_name,
            role_emoji=assignment.role_emoji,
            conflict_confirmed_at=assignment.conflict_confirmed_at,
            secondary_role_names=assignment.secondary_role_names,
        ),
        tags=("campus-events", "campus-event-planning"),
        session=db,
    )
    db.commit()
    return response
