"""Limit how far ahead projected dates appear in Planning."""

import sqlalchemy as sa
from alembic import op

revision = "d4e17bb20d39"
down_revision = "c1f4d17db9ae"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "recurringevent",
        sa.Column("visibility_days", sa.Integer(), nullable=False, server_default="30"),
    )
    op.execute(
        "UPDATE recurringevent SET visibility_days = reminder_days "
        "WHERE reminder_days > visibility_days"
    )


def downgrade() -> None:
    op.drop_column("recurringevent", "visibility_days")
