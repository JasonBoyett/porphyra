from uuid import UUID

from sqlalchemy import CheckConstraint, UniqueConstraint

from app.db.field import typed_field
from app.db.models.base_model import DatabaseModel


class StaffAssignment(DatabaseModel, table=True):
    """A staff member who is expected at a team's or ministry's events.

    Staff are opt-out: they appear on every matching event without an invitation.
    A team link may carry roles that fill matching slots; a ministry link has no
    roles and makes the person floating staff across the ministry's teams.
    """

    __table_args__ = (
        CheckConstraint(
            "(team_id IS NULL) != (ministry_id IS NULL)",
            name="staff_assignment_one_scope",
        ),
        UniqueConstraint("user_id", "team_id"),
        UniqueConstraint("user_id", "ministry_id"),
    )

    user_id: UUID = typed_field(foreign_key="user.id", index=True)
    team_id: UUID | None = typed_field(
        default=None, foreign_key="team.id", nullable=True, index=True
    )
    ministry_id: UUID | None = typed_field(
        default=None, foreign_key="ministry.id", nullable=True, index=True
    )


class StaffAssignmentRole(DatabaseModel, table=True):
    """A library role a team-scoped staff member fills by default."""

    __table_args__ = (UniqueConstraint("staff_assignment_id", "team_role_id"),)

    staff_assignment_id: UUID = typed_field(foreign_key="staffassignment.id")
    team_role_id: UUID = typed_field(foreign_key="teamrole.id")


class StaffOptOut(DatabaseModel, table=True):
    """A staff member declining an event (or a whole series), for one role or all.

    Presence is resolved on read, so an opt-out is the only stored fact.
    """

    __table_args__ = (
        CheckConstraint(
            "(campus_event_id IS NULL) != (recurring_event_id IS NULL)",
            name="staff_opt_out_one_scope",
        ),
    )

    staff_assignment_id: UUID = typed_field(
        foreign_key="staffassignment.id", index=True
    )
    campus_event_id: UUID | None = typed_field(
        default=None, foreign_key="campusevent.id", nullable=True, index=True
    )
    recurring_event_id: UUID | None = typed_field(
        default=None, foreign_key="recurringevent.id", nullable=True, index=True
    )
    team_role_id: UUID | None = typed_field(
        default=None, foreign_key="teamrole.id", nullable=True
    )
    note: str | None = typed_field(default=None, nullable=True)
