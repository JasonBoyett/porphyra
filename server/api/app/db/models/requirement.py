from datetime import datetime
from uuid import UUID

from sqlalchemy import DateTime, UniqueConstraint

from app.db.field import typed_field
from app.db.literal_enum import sql_enum_from_literal_list
from app.db.models.base_model import DatabaseModel
from app.schemas import RequirementKind, RequirementStatus


def _kind_column(name: str) -> object:
    return sql_enum_from_literal_list(RequirementKind, name=name)


class TeamRequirement(DatabaseModel, table=True):
    """Something everyone joining a team must complete, such as a background check.

    Optional: a team with no requirements asks nothing of anyone.
    """

    __table_args__ = (UniqueConstraint("team_id", "kind", "name"),)

    team_id: UUID = typed_field(foreign_key="team.id", index=True)
    kind: RequirementKind = typed_field(
        sa_type=_kind_column("team_requirement_kind_values"), nullable=False
    )
    name: str
    description: str = typed_field(default="")
    # A blocking requirement keeps someone off the schedule until it is met.
    blocking: bool = typed_field(default=True)
    # Background checks lapse; leave empty for a requirement that never expires.
    valid_for_days: int | None = typed_field(default=None, nullable=True)


class InvitationRequirement(DatabaseModel, table=True):
    """An extra requirement attached to one invitation, on top of the team's."""

    __table_args__ = (UniqueConstraint("invitation_id", "team_id", "kind", "name"),)

    invitation_id: UUID = typed_field(foreign_key="invitation.id", index=True)
    # Empty means it applies to every team on the invitation.
    team_id: UUID | None = typed_field(
        default=None, foreign_key="team.id", nullable=True
    )
    kind: RequirementKind = typed_field(
        sa_type=_kind_column("invitation_requirement_kind_values"), nullable=False
    )
    name: str
    description: str = typed_field(default="")
    blocking: bool = typed_field(default=True)
    valid_for_days: int | None = typed_field(default=None, nullable=True)


class MembershipRequirement(DatabaseModel, table=True):
    """One person's progress on one requirement for one team."""

    __table_args__ = (UniqueConstraint("team_membership_id", "kind", "name"),)

    team_membership_id: UUID = typed_field(foreign_key="teammembership.id", index=True)
    kind: RequirementKind = typed_field(
        sa_type=_kind_column("membership_requirement_kind_values"), nullable=False
    )
    name: str
    description: str = typed_field(default="")
    blocking: bool = typed_field(default=True)
    valid_for_days: int | None = typed_field(default=None, nullable=True)
    status: RequirementStatus = typed_field(
        default="pending",
        sa_type=sql_enum_from_literal_list(
            RequirementStatus, name="membership_requirement_status_values"
        ),
        nullable=False,
    )
    submitted_at: datetime | None = typed_field(
        default=None, sa_type=DateTime(timezone=True), nullable=True
    )
    reviewed_at: datetime | None = typed_field(
        default=None, sa_type=DateTime(timezone=True), nullable=True
    )
    reviewed_by_user_id: UUID | None = typed_field(
        default=None, foreign_key="user.id", nullable=True
    )
    expires_at: datetime | None = typed_field(
        default=None, sa_type=DateTime(timezone=True), nullable=True
    )
    note: str | None = typed_field(default=None, nullable=True)
