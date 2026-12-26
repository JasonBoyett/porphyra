"""Add a second, more urgent planning reminder threshold."""

import sqlalchemy as sa
from alembic import op

revision = "c1f4d17db9ae"
down_revision = "bdf4168bc925"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "recurringevent",
        sa.Column("severe_days", sa.Integer(), nullable=False, server_default="3"),
    )
    op.execute(
        "UPDATE recurringevent SET severe_days = CASE WHEN reminder_days <= 1 "
        "THEN 0 ELSE reminder_days - 1 END WHERE reminder_days <= 3"
    )


def downgrade() -> None:
    op.drop_column("recurringevent", "severe_days")
