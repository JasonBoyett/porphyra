"""Joining requirements: team standards, invitation extras, per-person progress."""

import sqlalchemy as sa
from alembic import op

revision = "c3e9a7d4b8f1"
down_revision = "b2d8f5a31c97"
branch_labels = None
depends_on = None


def _base() -> list[sa.Column]:
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    ]


def _requirement_columns() -> list[sa.Column]:
    return [
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=False, server_default=""),
        sa.Column("blocking", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("valid_for_days", sa.Integer(), nullable=True),
    ]


def upgrade() -> None:
    op.create_table(
        "teamrequirement",
        *_base(),
        sa.Column("team_id", sa.Uuid(), sa.ForeignKey("team.id"), nullable=False),
        *_requirement_columns(),
        sa.UniqueConstraint("team_id", "kind", "name"),
        if_not_exists=True,
    )
    op.create_table(
        "invitationrequirement",
        *_base(),
        sa.Column(
            "invitation_id",
            sa.Uuid(),
            sa.ForeignKey("invitation.id"),
            nullable=False,
        ),
        sa.Column("team_id", sa.Uuid(), sa.ForeignKey("team.id"), nullable=True),
        *_requirement_columns(),
        sa.UniqueConstraint("invitation_id", "team_id", "kind", "name"),
        if_not_exists=True,
    )
    op.create_table(
        "membershiprequirement",
        *_base(),
        sa.Column(
            "team_membership_id",
            sa.Uuid(),
            sa.ForeignKey("teammembership.id"),
            nullable=False,
        ),
        *_requirement_columns(),
        sa.Column("status", sa.String(length=9), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "reviewed_by_user_id", sa.Uuid(), sa.ForeignKey("user.id"), nullable=True
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("note", sa.String(), nullable=True),
        sa.UniqueConstraint("team_membership_id", "kind", "name"),
        if_not_exists=True,
    )
    for table, column in (
        ("teamrequirement", "team_id"),
        ("invitationrequirement", "invitation_id"),
        ("membershiprequirement", "team_membership_id"),
    ):
        op.create_index(f"ix_{table}_{column}", table, [column], if_not_exists=True)


def downgrade() -> None:
    for table in ("membershiprequirement", "invitationrequirement", "teamrequirement"):
        op.drop_table(table)
