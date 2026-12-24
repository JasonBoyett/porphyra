from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from sqlmodel import Session, select

from app.db.models import CampusEventTeam, CampusEventTeamVolunteer, TeamMembership
from app.scheduling.shifts import first_that_day, shift_rows


@dataclass(frozen=True)
class ScheduleConflict:
	event_id: UUID
	event_title: str
	team_name: str
	starts_at: datetime
	ends_at: datetime


def _assignment_window(event_team: CampusEventTeam) -> tuple[datetime, datetime]:
	event = event_team.event_ministry.event
	start, end = event_team.session.window(event)
	# A crew arrives once, so later sessions that day begin when they begin.
	arrives = first_that_day(event_team).id == event_team.id
	return (event_team.call_time if arrives else None) or start, end or start


def get_schedule_conflicts(
	db: Session,
	event_team: CampusEventTeam,
	team_membership: TeamMembership,
) -> list[ScheduleConflict]:
	"""Return overlapping commitments for this person, excluding the target team."""
	starts_at, ends_at = _assignment_window(event_team)
	user_id = team_membership.church_membership.user_id
	assignments = db.exec(select(CampusEventTeamVolunteer)).all()
	conflicts: list[ScheduleConflict] = []
	same_shift = {row.id for row in shift_rows(event_team)}
	for assignment in assignments:
		if assignment.event_team.id in same_shift:
			continue
		# Two crews of one team share a session. Someone can be on both.
		if (
			assignment.event_team.session_id == event_team.session_id
			and assignment.event_team.team_id == event_team.team_id
		):
			continue
		if assignment.team_membership.church_membership.user_id != user_id:
			continue
		assigned_team = assignment.event_team
		assigned_starts_at, assigned_ends_at = _assignment_window(assigned_team)
		if starts_at < assigned_ends_at and assigned_starts_at < ends_at:
			assigned_event = assigned_team.event_ministry.event
			conflicts.append(
				ScheduleConflict(
					event_id=assigned_event.id,
					event_title=assigned_event.title,
					team_name=assigned_team.team.name,
					starts_at=assigned_starts_at,
					ends_at=assigned_ends_at,
				)
			)
	return conflicts
