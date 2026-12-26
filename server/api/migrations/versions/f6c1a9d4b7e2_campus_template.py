"""A campus can choose its own template while following a church series."""

import sqlalchemy as sa
from alembic import op

revision = "f6c1a9d4b7e2"
down_revision = "e5b9c3d7a2f0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "recurringevent",
        sa.Column(
            "has_own_template", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
    )


def downgrade() -> None:
    with op.batch_alter_table("recurringevent") as batch:
        batch.drop_column("has_own_template")
