from uuid import UUID

from sqlalchemy import CheckConstraint

from app.db.field import typed_field
from app.db.literal_enum import sql_enum_from_literal_list
from app.db.models.base_model import DatabaseModel
from app.schemas import RuleKind


class RoleRule(DatabaseModel, table=True):
    """A directional link between library roles of two series or a group.

    "includes": assigning the source role offers the target role as well.
    "requires": a target assignment is expected to have the source one.
    """

    __table_args__ = (
        CheckConstraint(
            "(target_series_id IS NULL) != (target_group_id IS NULL)",
            name="role_rule_one_target",
        ),
    )

    source_series_id: UUID = typed_field(foreign_key="recurringevent.id", index=True)
    source_role_id: UUID = typed_field(foreign_key="teamrole.id")
    target_series_id: UUID | None = typed_field(
        default=None, foreign_key="recurringevent.id", nullable=True
    )
    target_group_id: UUID | None = typed_field(
        default=None, foreign_key="servicegroup.id", nullable=True
    )
    target_role_id: UUID = typed_field(foreign_key="teamrole.id")
    kind: RuleKind = typed_field(
        sa_type=sql_enum_from_literal_list(RuleKind, name="role_rule_kind_values"),
        nullable=False,
    )
    window_days: int = typed_field(default=7)
