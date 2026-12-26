"""What happens to the people on a session when it moves or is deleted.

Past sessions are history: they are never deleted, and moving one does not
ask anybody to answer again.
"""

from datetime import datetime, timedelta

from sqlmodel import Session, col, select

from app.db.models import (
    AssignmentOverride,
    CampusEvent,
    CampusEventTeam,
    EventSession,
    VolunteerRequest,
)
from app.scheduling.event_sessions import keep_one_on_the_day, refresh_start
from app.scheduling.roles import assign_user_to_role
from app.sync.contracts import SyncTarget
from app.sync.model import SyncableApiModel
from app.sync.publish import publish


class _ScheduleChange(SyncableApiModel):
    """Carries no data; the sync tag tells a volunteer's app to refetch."""


def retime_session_teams(
    db: Session,
    session: EventSession,
    *,
    previous_start: datetime,
    delta: timedelta,
    now: datetime,
) -> None:
    """Shift call times and, for a future session, send fresh invitations.

    ``previous_start`` is where the session was before the move.
    """
    if not delta:
        return
    for team in session.campus_teams:
        if team.call_time is not None:
            team.call_time += delta
        if previous_start <= now:
            continue
        ask_again(db, team)
    db.flush()


def ask_again(db: Session, team: CampusEventTeam) -> None:
    """A changed time needs everyone, including the lead, to agree again."""
    team.confirmed_at = None
    team.confirmed_by_team_membership_id = None
    _reinvite(db, team)
    db.add(team)
    tell_volunteers(db, team)


def _reinvite(db: Session, team: CampusEventTeam) -> None:
    """Turn every acceptance back into an unanswered invitation."""
    for assignment in list(team.volunteers):
        membership = assignment.team_membership
        group = None
        for request in team.volunteer_requests:
            if (
                request.team_membership_id == assignment.team_membership_id
                and request.status == "accepted"
            ):
                group = request.invitation_group_id or group
                request.status = "resolved"
                db.add(request)
        if team.roles:
            team.roles = assign_user_to_role(
                team.role_data,
                role_name=None,
                user_id=membership.church_membership.user_id,
            ).model_dump(mode="json")
        team.volunteer_requests.append(
            VolunteerRequest(
                campus_event_team_id=team.id,
                team_membership_id=assignment.team_membership_id,
                team_membership=membership,
                role_name=assignment.role_name,
                role_emoji=assignment.role_emoji,
                secondary_role_names=list(assignment.secondary_role_names),
                invitation_group_id=group,
            )
        )
        team.volunteers.remove(assignment)


def tell_volunteers(db: Session, team: CampusEventTeam) -> None:
    """Refresh the schedules of people whose invitation or time changed."""
    memberships = [item.team_membership for item in team.volunteers] + [
        item.team_membership
        for item in team.volunteer_requests
        if item.status == "pending"
    ]
    for user_id in {item.church_membership.user_id for item in memberships}:
        publish(
            _ScheduleChange(sync_recipient_ids=[user_id]),
            targets=(
                SyncTarget("my-volunteer-assignments", {"userId": str(user_id)}),
                SyncTarget(
                    "campus-event-team-volunteer-requests",
                    {"eventTeamId": str(team.id)},
                ),
            ),
            session=db,
        )


def delete_team(db: Session, team: CampusEventTeam) -> None:
    """Take a team off a session, along with its invitations."""
    tell_volunteers(db, team)
    request_ids = [item.id for item in team.volunteer_requests]
    for override in db.exec(
        select(AssignmentOverride).where(
            col(AssignmentOverride.volunteer_request_id).in_(request_ids)
        )
    ).all():
        db.delete(override)
    # Break request chains before the rows they point at are deleted.
    for request in db.exec(
        select(VolunteerRequest).where(
            col(VolunteerRequest.derived_from_id).in_(request_ids)
            | col(VolunteerRequest.replacing_id).in_(request_ids)
        )
    ).all():
        request.derived_from_id = None
        request.replacing_id = None
        db.add(request)
    db.flush()
    ministry, session = team.event_ministry, team.session
    db.delete(team)
    db.flush()
    db.expire(ministry, ["teams"])
    db.expire(session, ["campus_teams"])


def delete_session(db: Session, event: CampusEvent, session: EventSession) -> None:
    """Remove a future session along with its teams and invitations."""
    keep_one_on_the_day(event, session)
    for team in list(session.campus_teams):
        delete_team(db, team)
    event.sessions.remove(session)
    refresh_start(event)
    db.flush()
