"""Let a volunteer hold extra roles on their own team (Team roles level)."""

import sqlalchemy as sa
from alembic import op

revision = "b2d8f5a31c97"
down_revision = "a7c4e19d3f60"
branch_labels = None
depends_on = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    table = "campuseventteamvolunteer"
    columns = {item["name"] for item in inspector.get_columns(table)}
    # SQLite DDL is not transactional, so tolerate a partially applied run.
    if "secondary_role_names" not in columns:
        op.add_column(
            "campuseventteamvolunteer",
            sa.Column(
                "secondary_role_names",
                sa.JSON(),
                nullable=False,
                server_default="[]",
            ),
        )


def downgrade() -> None:
    op.drop_column("campuseventteamvolunteer", "secondary_role_names")
