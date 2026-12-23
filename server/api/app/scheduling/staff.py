"""Staff presence, resolved when an event is read.

Staff are opt-out. Nothing is stored for a staff member being expected; the only
stored facts are links (who staffs what), series exemptions (who is not expected)
and opt-outs (who cannot make it).
"""

from dataclasses import dataclass, field
from uuid import UUID

from sqlmodel import Session, col, select

from app.db.models import (
    CampusEvent,
    CampusEventTeam,
    RecurringEvent,
    StaffAssignment,
    StaffAssignmentRole,
    StaffOptOut,
)
from app.db.schemas import RoleTemplateData


@dataclass
class StaffPresence:
    """One staff member's expected presence at one event team."""

    user_id: UUID
    event_team_id: UUID
    staff_assignment_id: UUID
    # Library roles whose slots this person fills by default at this event.
    filled_role_ids: list[UUID] = field(default_factory=list)
    # Roles they would fill but have opted out of for this event or series.
    opted_out_role_ids: list[UUID] = field(default_factory=list)
    # True when they are present as staff but fill no specific slot.
    floating: bool = False
    # True when the whole assignment is opted out.
    opted_out: bool = False


def _event_team_role_ids(event_team: CampusEventTeam) -> set[UUID]:
    roles = RoleTemplateData.model_validate(event_team.roles)
    return {role.role_id for role in roles.root.values() if role.role_id is not None}


def resolve_event_staff(db: Session, event: CampusEvent) -> list[StaffPresence]:
    """Return every staff member expected at the event's teams."""
    series = (
        db.get(RecurringEvent, event.recurring_event_id)
        if event.recurring_event_id
        else None
    )
    exempt = {UUID(item) for item in (series.exempt_user_ids if series else [])}
    event_teams = [team for ministry in event.ministries for team in ministry.teams]
    team_ids = {team.team_id for team in event_teams}
    ministry_ids = {ministry.ministry_id for ministry in event.ministries}
    if not event_teams:
        return []

    assignments = db.exec(
        select(StaffAssignment).where(
            col(StaffAssignment.team_id).in_(team_ids)
            | col(StaffAssignment.ministry_id).in_(ministry_ids)
        )
    ).all()
    assignment_ids = [assignment.id for assignment in assignments]
    role_links: dict[UUID, set[UUID]] = {}
    for link in db.exec(
        select(StaffAssignmentRole).where(
            col(StaffAssignmentRole.staff_assignment_id).in_(assignment_ids)
        )
    ):
        role_links.setdefault(link.staff_assignment_id, set()).add(link.team_role_id)
    scope = col(StaffOptOut.campus_event_id) == event.id
    if event.recurring_event_id:
        scope = scope | (
            col(StaffOptOut.recurring_event_id) == event.recurring_event_id
        )
    opt_outs = db.exec(
        select(StaffOptOut).where(
            col(StaffOptOut.staff_assignment_id).in_(assignment_ids), scope
        )
    ).all()

    presences: list[StaffPresence] = []
    for assignment in assignments:
        if assignment.user_id in exempt:
            continue
        mine = [item for item in opt_outs if item.staff_assignment_id == assignment.id]
        whole = any(item.team_role_id is None for item in mine)
        out_roles = {item.team_role_id for item in mine if item.team_role_id}
        for event_team in event_teams:
            team_id = assignment.team_id
            if team_id is not None and team_id != event_team.team_id:
                continue
            if (
                assignment.ministry_id is not None
                and assignment.ministry_id != event_team.event_ministry.ministry_id
            ):
                continue
            wanted = role_links.get(assignment.id, set())
            available = _event_team_role_ids(event_team)
            applicable = wanted & available
            presence = StaffPresence(
                user_id=assignment.user_id,
                event_team_id=event_team.id,
                staff_assignment_id=assignment.id,
                opted_out=whole,
                floating=not wanted,
            )
            if wanted and not applicable:
                continue  # Their roles are not part of this event's setup.
            for role_id in sorted(applicable, key=str):
                if whole or role_id in out_roles:
                    presence.opted_out_role_ids.append(role_id)
                else:
                    presence.filled_role_ids.append(role_id)
            presences.append(presence)
    return presences


def staff_slot_counts(
    presences: list[StaffPresence], event_team_id: UUID
) -> dict[UUID, int]:
    """How many slots of each library role staff fill by default on an event team."""
    counts: dict[UUID, int] = {}
    for presence in presences:
        if presence.event_team_id != event_team_id:
            continue
        for role_id in presence.filled_role_ids:
            counts[role_id] = counts.get(role_id, 0) + 1
    return counts
