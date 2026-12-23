"""Service groups, ministry scheduling levels, staff, role rules and overrides."""

import sqlalchemy as sa
from alembic import op

revision = "a7c4e19d3f60"
down_revision = "f3a9c1d27b58"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    inspector = sa.inspect(op.get_bind())
    return column in {item["name"] for item in inspector.get_columns(table)}


def _add(table: str, column: sa.Column) -> None:
    # SQLite DDL is not transactional, so tolerate a partially applied run.
    if not _has_column(table, column.name):
        op.add_column(table, column)


def _base() -> list[sa.Column]:
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    ]


def upgrade() -> None:
    _add(
        "ministry",
        sa.Column(
            "scheduling_level",
            sa.String(length=10),
            nullable=False,
            server_default="basic",
        ),
    )
    _add("recurringevent", sa.Column("group_id", sa.Uuid(), nullable=True))
    _add(
        "recurringevent",
        sa.Column("exempt_user_ids", sa.JSON(), nullable=False, server_default="[]"),
    )
    _add("volunteerrequest", sa.Column("response_note", sa.String(), nullable=True))
    _add("volunteerrequest", sa.Column("derived_from_id", sa.Uuid(), nullable=True))

    op.create_table(
        "servicegroup",
        *_base(),
        sa.Column("campus_id", sa.Uuid(), sa.ForeignKey("campus.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.UniqueConstraint("campus_id", "name"),
        if_not_exists=True,
    )
    op.create_table(
        "staffassignment",
        *_base(),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("user.id"), nullable=False),
        sa.Column("team_id", sa.Uuid(), sa.ForeignKey("team.id"), nullable=True),
        sa.Column(
            "ministry_id", sa.Uuid(), sa.ForeignKey("ministry.id"), nullable=True
        ),
        sa.CheckConstraint(
            "(team_id IS NULL) != (ministry_id IS NULL)",
            name="staff_assignment_one_scope",
        ),
        sa.UniqueConstraint("user_id", "team_id"),
        sa.UniqueConstraint("user_id", "ministry_id"),
        if_not_exists=True,
    )
    op.create_table(
        "staffassignmentrole",
        *_base(),
        sa.Column(
            "staff_assignment_id",
            sa.Uuid(),
            sa.ForeignKey("staffassignment.id"),
            nullable=False,
        ),
        sa.Column(
            "team_role_id", sa.Uuid(), sa.ForeignKey("teamrole.id"), nullable=False
        ),
        sa.UniqueConstraint("staff_assignment_id", "team_role_id"),
        if_not_exists=True,
    )
    op.create_table(
        "staffoptout",
        *_base(),
        sa.Column(
            "staff_assignment_id",
            sa.Uuid(),
            sa.ForeignKey("staffassignment.id"),
            nullable=False,
        ),
        sa.Column(
            "campus_event_id",
            sa.Uuid(),
            sa.ForeignKey("campusevent.id"),
            nullable=True,
        ),
        sa.Column(
            "recurring_event_id",
            sa.Uuid(),
            sa.ForeignKey("recurringevent.id"),
            nullable=True,
        ),
        sa.Column(
            "team_role_id", sa.Uuid(), sa.ForeignKey("teamrole.id"), nullable=True
        ),
        sa.Column("note", sa.String(), nullable=True),
        sa.CheckConstraint(
            "(campus_event_id IS NULL) != (recurring_event_id IS NULL)",
            name="staff_opt_out_one_scope",
        ),
        if_not_exists=True,
    )
    op.create_table(
        "rolerule",
        *_base(),
        sa.Column(
            "source_series_id",
            sa.Uuid(),
            sa.ForeignKey("recurringevent.id"),
            nullable=False,
        ),
        sa.Column(
            "source_role_id", sa.Uuid(), sa.ForeignKey("teamrole.id"), nullable=False
        ),
        sa.Column(
            "target_series_id",
            sa.Uuid(),
            sa.ForeignKey("recurringevent.id"),
            nullable=True,
        ),
        sa.Column(
            "target_group_id",
            sa.Uuid(),
            sa.ForeignKey("servicegroup.id"),
            nullable=True,
        ),
        sa.Column(
            "target_role_id", sa.Uuid(), sa.ForeignKey("teamrole.id"), nullable=False
        ),
        sa.Column("kind", sa.String(length=8), nullable=False),
        sa.Column("window_days", sa.Integer(), nullable=False, server_default="7"),
        sa.CheckConstraint(
            "(target_series_id IS NULL) != (target_group_id IS NULL)",
            name="role_rule_one_target",
        ),
        if_not_exists=True,
    )
    op.create_table(
        "assignmentoverride",
        *_base(),
        sa.Column(
            "volunteer_request_id",
            sa.Uuid(),
            sa.ForeignKey("volunteerrequest.id"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("user.id"), nullable=False),
        sa.Column("reason", sa.String(), nullable=True),
        if_not_exists=True,
    )
    for table, column in (
        ("recurringevent", "group_id"),
        ("staffassignment", "user_id"),
        ("staffassignment", "team_id"),
        ("staffassignment", "ministry_id"),
        ("staffoptout", "staff_assignment_id"),
        ("staffoptout", "campus_event_id"),
        ("staffoptout", "recurring_event_id"),
        ("rolerule", "source_series_id"),
        ("servicegroup", "campus_id"),
        ("assignmentoverride", "volunteer_request_id"),
    ):
        op.create_index(
            f"ix_{table}_{column}", table, [column], if_not_exists=True
        )


def downgrade() -> None:
    for table in (
        "assignmentoverride",
        "rolerule",
        "staffoptout",
        "staffassignmentrole",
        "staffassignment",
        "servicegroup",
    ):
        op.drop_table(table)
    op.drop_column("volunteerrequest", "derived_from_id")
    op.drop_column("volunteerrequest", "response_note")
    op.drop_column("recurringevent", "exempt_user_ids")
    op.drop_column("recurringevent", "group_id")
    op.drop_column("ministry", "scheduling_level")
