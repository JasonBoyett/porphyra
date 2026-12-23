"""Set a per-series reminder window for upcoming unplanned dates."""

import sqlalchemy as sa
from alembic import op

revision = "bdf4168bc925"
down_revision = "ab31d8c16e09"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "recurringevent",
        sa.Column("reminder_days", sa.Integer(), nullable=False, server_default="7"),
    )


def downgrade() -> None:
    op.drop_column("recurringevent", "reminder_days")
