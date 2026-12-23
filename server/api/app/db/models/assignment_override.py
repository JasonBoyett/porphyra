from uuid import UUID

from app.db.field import typed_field
from app.db.literal_enum import sql_enum_from_literal_list
from app.db.models.base_model import DatabaseModel
from app.schemas import OverrideKind


class AssignmentOverride(DatabaseModel, table=True):
    """A planner knowingly proceeding past a warning: who, when and why."""

    volunteer_request_id: UUID = typed_field(
        foreign_key="volunteerrequest.id", index=True
    )
    kind: OverrideKind = typed_field(
        sa_type=sql_enum_from_literal_list(
            OverrideKind, name="assignment_override_kind_values"
        ),
        nullable=False,
    )
    user_id: UUID = typed_field(foreign_key="user.id")
    reason: str | None = typed_field(default=None, nullable=True)
