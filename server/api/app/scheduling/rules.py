"""Role rules: what assigning one role implies or requires elsewhere.

Only rules whose source role belongs to a Detailed ministry are evaluated. Both
helpers return information for a planner to act on; neither blocks an assignment.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal
from uuid import UUID

from sqlmodel import Session, select

from app.db.models import (
    CampusEvent,
    ChurchMembership,
    RecurringEvent,
    RoleRule,
    Team,
    TeamMembership,
    TeamRole,
)
from app.db.schemas import RoleTemplateData
from app.scheduling.recurrence import Recurrence

SkipReason = Literal["not_applicable", "not_on_team"]


@dataclass(frozen=True)
class PlannedAssignment:
    series_id: UUID
    occurrence_at: datetime
    role_id: UUID


@dataclass(frozen=True)
class SkippedAssignment:
    series_id: UUID
    occurrence_at: datetime
    role_id: UUID
    reason: SkipReason


@dataclass
class CascadePlan:
    """What assigning a person to a role would add, for a planner to confirm."""

    targets: list[PlannedAssignment]
    skipped: list[SkippedAssignment]


def _role_is_detailed(db: Session, role_id: UUID) -> bool:
    role = db.get(TeamRole, role_id)
    return role is not None and role.team.ministry.scheduling_level == "detailed"


def _is_team_member(db: Session, user_id: UUID, team: Team) -> bool:
    return (
        db.exec(
            select(TeamMembership)
            .join(ChurchMembership)
            .where(
                TeamMembership.team_id == team.id,
                ChurchMembership.user_id == user_id,
            )
        ).first()
        is not None
    )


def _target_series(db: Session, rule: RoleRule) -> list[RecurringEvent]:
    if rule.target_series_id:
        series = db.get(RecurringEvent, rule.target_series_id)
        return [series] if series and series.is_active else []
    return list(
        db.exec(
            select(RecurringEvent).where(
                RecurringEvent.group_id == rule.target_group_id,
                RecurringEvent.is_active.is_(True),  # pyright: ignore[reportAttributeAccessIssue]
            )
        )
    )


def _series_has_role(series: RecurringEvent, role_id: UUID) -> bool:
    return any(
        role.role_id == role_id
        for team in series.teams
        for role in RoleTemplateData.model_validate(team.roles).root.values()
    )


def plan_cascade(
    db: Session,
    *,
    source_series_id: UUID,
    source_role_id: UUID,
    source_start: datetime,
    user_id: UUID,
) -> CascadePlan:
    """List the target assignments an "includes" rule would add for this person."""
    plan = CascadePlan(targets=[], skipped=[])
    if not _role_is_detailed(db, source_role_id):
        return plan
    rules = db.exec(
        select(RoleRule).where(
            RoleRule.source_series_id == source_series_id,
            RoleRule.source_role_id == source_role_id,
            RoleRule.kind == "includes",
        )
    ).all()
    for rule in rules:
        end = source_start + timedelta(days=rule.window_days)
        target_role = db.get(TeamRole, rule.target_role_id)
        if target_role is None:
            continue
        for series in _target_series(db, rule):
            recurrence = Recurrence.model_validate(series.recurrence)
            zone = series.campus.time_zone
            for occurrence in recurrence.occurrences(
                series.start_date, series.scheduled_start, zone, source_start
            ):
                if occurrence > end:
                    break
                if not _series_has_role(series, rule.target_role_id):
                    plan.skipped.append(
                        SkippedAssignment(
                            series.id, occurrence, rule.target_role_id, "not_applicable"
                        )
                    )
                elif not _is_team_member(db, user_id, target_role.team):
                    # Only members can be scheduled; invite them to the team first.
                    plan.skipped.append(
                        SkippedAssignment(
                            series.id, occurrence, rule.target_role_id, "not_on_team"
                        )
                    )
                else:
                    plan.targets.append(
                        PlannedAssignment(series.id, occurrence, rule.target_role_id)
                    )
    return plan


def unmet_requirements(
    db: Session,
    *,
    series: RecurringEvent,
    role_id: UUID,
    occurrence_at: datetime,
    user_id: UUID,
) -> list[RoleRule]:
    """Return the "requires" rules a person would break by taking this role."""
    if not _role_is_detailed(db, role_id):
        return []
    rules = [
        rule
        for rule in db.exec(
            select(RoleRule).where(
                RoleRule.kind == "requires", RoleRule.target_role_id == role_id
            )
        )
        if rule.target_series_id == series.id
        or (rule.target_group_id and rule.target_group_id == series.group_id)
    ]
    unmet = []
    for rule in rules:
        start = occurrence_at - timedelta(days=rule.window_days)
        if not _holds_role(
            db,
            user_id=user_id,
            series_id=rule.source_series_id,
            role_id=rule.source_role_id,
            start=start,
            end=occurrence_at,
        ):
            unmet.append(rule)
    return unmet


def _holds_role(
    db: Session,
    *,
    user_id: UUID,
    series_id: UUID,
    role_id: UUID,
    start: datetime,
    end: datetime,
) -> bool:
    events = db.exec(
        select(CampusEvent).where(
            CampusEvent.recurring_event_id == series_id,
            CampusEvent.starts_at >= start,
            CampusEvent.starts_at <= end,
            CampusEvent.status != "cancelled",
        )
    ).all()
    for event in events:
        for ministry in event.ministries:
            for event_team in ministry.teams:
                roles = RoleTemplateData.model_validate(event_team.roles).root
                names = {n for n, r in roles.items() if r.role_id == role_id}
                for assignment in event_team.volunteers:
                    if (
                        assignment.role_name in names
                        and assignment.team_membership.church_membership.user_id
                        == user_id
                    ):
                        return True
    return False
