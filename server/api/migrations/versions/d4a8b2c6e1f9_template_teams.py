"""Template sessions describe the teams and roles that serve them."""

import sqlalchemy as sa
from alembic import op

revision = "d4a8b2c6e1f9"
down_revision = "c7e1f4a2d9b8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "templatesession",
        sa.Column("teams", sa.JSON(), nullable=False, server_default="[]"),
    )


def downgrade() -> None:
    with op.batch_alter_table("templatesession") as batch:
        batch.drop_column("teams")
