"""Sessions added to a template wait for confirmation on saved dates."""

import sqlalchemy as sa
from alembic import op

revision = "b3d5a9c1e7f2"
down_revision = "fc912d7e45ba"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "eventsession",
        sa.Column(
            "is_pending", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
    )


def downgrade() -> None:
    with op.batch_alter_table("eventsession") as batch:
        batch.drop_column("is_pending")
