"""Shifts, how each team is scheduled, and invitations answered together."""

import sqlalchemy as sa
from alembic import op

revision = "e5b9c3d7a2f0"
down_revision = "d4a8b2c6e1f9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "team",
        sa.Column(
            "scheduling_unit", sa.String(), nullable=False, server_default="session"
        ),
    )
    op.add_column(
        "volunteerrequest",
        sa.Column("invitation_group_id", sa.Uuid(), nullable=True),
    )
    op.create_index(
        "ix_volunteerrequest_invitation_group_id",
        "volunteerrequest",
        ["invitation_group_id"],
    )
    op.add_column(
        "sessiontemplate",
        sa.Column("shifts", sa.JSON(), nullable=False, server_default="[]"),
    )
    op.add_column("campusevent", sa.Column("shifts", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("campusevent") as batch:
        batch.drop_column("shifts")
    with op.batch_alter_table("sessiontemplate") as batch:
        batch.drop_column("shifts")
    op.drop_index("ix_volunteerrequest_invitation_group_id", "volunteerrequest")
    with op.batch_alter_table("volunteerrequest") as batch:
        batch.drop_column("invitation_group_id")
    with op.batch_alter_table("team") as batch:
        batch.drop_column("scheduling_unit")
