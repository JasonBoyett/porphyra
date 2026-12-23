"""Warnings a planner sees before requesting someone, all overridable.

Nothing here blocks an assignment. The level gate, role conflicts and unmet
requirements are reported so the planner can proceed knowingly; the existing
physical double-booking check stays separate.
"""

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from uuid import UUID

from sqlmodel import Session, select

from app.db.models import (
    CampusEventTeam,
    CampusEventTeamVolunteer,
    TeamMembership,
    TeamRole,
    VolunteerRequest,
)
from app.db.schemas import RoleTemplateData
from app.scheduling.requirements import unmet
from app.scheduling.role_conflicts import HeldRole, find_conflicts
from app.scheduling.rules import unmet_requirements
from app.schemas import OverrideKind


@dataclass
class SchedulingWarning:
    code: OverrideKind
    message: str
    commitments: list[str] = field(default_factory=list)


def _held_role(
    db: Session, event_team: CampusEventTeam, role_name: str | None
) -> HeldRole | None:
    if role_name is None:
        return None
    entry = RoleTemplateData.model_validate(event_team.roles).root.get(role_name)
    if entry is None or entry.role_id is None:
        return None
    role = db.get(TeamRole, entry.role_id)
    if role is None:
        return None
    event = event_team.event_ministry.event
    start, end = event_team.session.window(event)
    return HeldRole(
        event_id=event.id,
        role_id=role.id,
        level=event_team.team.ministry.scheduling_level,
        event_start=start,
        event_end=end or start + timedelta(hours=1),
        location=role.location,
        is_primary=role.is_primary,
        window_start_offset_minutes=role.window_start_offset_minutes,
        window_end_offset_minutes=role.window_end_offset_minutes,
    )


def _commitments(
    db: Session, *, user_id: UUID, church_id: UUID
) -> list[tuple[CampusEventTeam, str | None]]:
    held: list[tuple[CampusEventTeam, str | None]] = []
    for assignment in db.exec(select(CampusEventTeamVolunteer)).all():
        if assignment.team_membership.church_membership.user_id == user_id:
            held.append((assignment.event_team, assignment.role_name))
    for request in db.exec(
        select(VolunteerRequest).where(VolunteerRequest.status == "pending")
    ).all():
        if request.team_membership.church_membership.user_id == user_id:
            held.append((request.event_team, request.role_name))
    return [
        item for item in held if item[0].event_ministry.event.church_id == church_id
    ]


def assignment_warnings(
    db: Session,
    event_team: CampusEventTeam,
    team_membership: TeamMembership,
    role_name: str | None,
    now: datetime,
) -> list[SchedulingWarning]:
    """Return every warning a planner should acknowledge for this request."""
    user_id = team_membership.church_membership.user_id
    event = event_team.event_ministry.event
    warnings: list[SchedulingWarning] = []
    commitments = _commitments(db, user_id=user_id, church_id=event.church_id)
    session_start, _ = event_team.session.window(event)
    nearby = [
        f"{item.event_ministry.event.title} ({item.team.name})"
        for item, _ in commitments
        if abs(item.session.window(item.event_ministry.event)[0] - session_start)
        <= timedelta(days=1)
        and item.id != event_team.id
    ]

    optional = unmet(db, team_membership, now=now, blocking=False)
    if optional:
        warnings.append(
            SchedulingWarning(
                "requirement",
                "Not yet completed: " + ", ".join(item.name for item in optional),
            )
        )

    new_role = _held_role(db, event_team, role_name)
    if new_role is not None:
        others = [
            held
            for team, name in commitments
            if team.id != event_team.id or name != role_name
            if (held := _held_role(db, team, name)) is not None
        ]
        clashes = [
            pair for pair in find_conflicts([new_role, *others]) if new_role in pair
        ]
        if clashes:
            warnings.append(
                SchedulingWarning(
                    "role_conflict",
                    "This person's other roles cannot be combined with this one.",
                    nearby,
                )
            )
        if event.recurring_event_id and event.original_occurrence_at:
            from app.db.models import RecurringEvent

            series = db.get(RecurringEvent, event.recurring_event_id)
            if series is not None and unmet_requirements(
                db,
                series=series,
                role_id=new_role.role_id,  # pyright: ignore[reportArgumentType]
                occurrence_at=event.original_occurrence_at,
                user_id=user_id,
            ):
                warnings.append(
                    SchedulingWarning(
                        "rule_requirement",
                        "This role requires another assignment this person lacks.",
                    )
                )
    return warnings
