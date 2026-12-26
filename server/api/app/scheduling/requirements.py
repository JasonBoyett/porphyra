"""Joining requirements: what a person must complete before they can be scheduled.

Requirements are optional at every level. A team with none and an invitation with
none ask nothing. A *blocking* requirement that is unmet keeps someone off the
schedule, and unlike the other warnings it is not a click-through: the explicit
path is a recorded waiver by someone with permission.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlmodel import Session, col, select

from app.db.models import (
    Invitation,
    InvitationRequirement,
    MembershipRequirement,
    TeamMembership,
    TeamRequirement,
)
from app.schemas import RequirementKind


@dataclass(frozen=True)
class RequirementSpec:
    kind: RequirementKind
    name: str
    description: str = ""
    blocking: bool = True
    valid_for_days: int | None = None


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)


def is_met(requirement: MembershipRequirement, *, now: datetime) -> bool:
    """A waiver always counts; an approval counts until it lapses."""
    if requirement.status == "waived":
        return True
    if requirement.status != "approved":
        return False
    return requirement.expires_at is None or _aware(requirement.expires_at) > now


def unmet(
    db: Session,
    team_membership: TeamMembership,
    *,
    now: datetime,
    blocking: bool | None = None,
) -> list[MembershipRequirement]:
    """Return this person's requirements that are not currently met."""
    rows = db.exec(
        select(MembershipRequirement).where(
            MembershipRequirement.team_membership_id == team_membership.id
        )
    ).all()
    return [
        row
        for row in rows
        if not is_met(row, now=now) and (blocking is None or row.blocking == blocking)
    ]


def specs_for(
    db: Session, team_id: UUID, invitation: Invitation | None = None
) -> list[RequirementSpec]:
    """Standing team requirements plus any the invitation adds for this team."""
    specs: dict[tuple[str, str], RequirementSpec] = {}
    for item in db.exec(
        select(TeamRequirement).where(TeamRequirement.team_id == team_id)
    ):
        specs[(item.kind, item.name)] = RequirementSpec(
            item.kind, item.name, item.description, item.blocking, item.valid_for_days
        )
    if invitation is not None:
        for extra in db.exec(
            select(InvitationRequirement).where(
                InvitationRequirement.invitation_id == invitation.id,
                (col(InvitationRequirement.team_id).is_(None))
                | (col(InvitationRequirement.team_id) == team_id),
            )
        ):
            specs[(extra.kind, extra.name)] = RequirementSpec(
                extra.kind,
                extra.name,
                extra.description,
                extra.blocking,
                extra.valid_for_days,
            )
    return list(specs.values())


def materialize(
    db: Session,
    team_membership: TeamMembership,
    invitation: Invitation | None = None,
) -> list[MembershipRequirement]:
    """Create a pending row for each requirement the person does not have yet."""
    existing = {
        (row.kind, row.name)
        for row in db.exec(
            select(MembershipRequirement).where(
                MembershipRequirement.team_membership_id == team_membership.id
            )
        )
    }
    created: list[MembershipRequirement] = []
    for spec in specs_for(db, team_membership.team_id, invitation):
        if (spec.kind, spec.name) in existing:
            continue
        row = MembershipRequirement(
            team_membership_id=team_membership.id,
            kind=spec.kind,
            name=spec.name,
            description=spec.description,
            blocking=spec.blocking,
            valid_for_days=spec.valid_for_days,
        )
        db.add(row)
        created.append(row)
    db.flush()
    return created


def review(
    requirement: MembershipRequirement,
    *,
    decision: str,
    reviewer_id: UUID,
    note: str | None,
    now: datetime,
) -> None:
    """Record a reviewer's decision, starting the expiry clock on approval."""
    requirement.status = decision  # type: ignore[assignment]
    requirement.reviewed_at = now
    requirement.reviewed_by_user_id = reviewer_id
    requirement.note = note
    requirement.expires_at = (
        now + timedelta(days=requirement.valid_for_days)
        if decision == "approved" and requirement.valid_for_days
        else None
    )
