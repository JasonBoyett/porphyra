"""Version recurring templates and mark existing plans as revision one."""

import sqlalchemy as sa
from alembic import op

revision = "e59b4ff0c261"
down_revision = "d4e17bb20d39"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    inspector = sa.inspect(op.get_bind())
    return column in {item["name"] for item in inspector.get_columns(table)}


def upgrade() -> None:
    # SQLite DDL is not transactional, so tolerate a partially applied run.
    if not _has_column("recurringevent", "revision"):
        op.add_column(
            "recurringevent",
            sa.Column("revision", sa.Integer(), nullable=False, server_default="1"),
        )
    if not _has_column("campusevent", "series_revision"):
        op.add_column("campusevent", sa.Column("series_revision", sa.Integer()))
    op.execute(
        "UPDATE campusevent SET series_revision = 1 "
        "WHERE recurring_event_id IS NOT NULL AND series_revision IS NULL"
    )
    op.create_table(
        "recurringeventrevision",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "recurring_event_id",
            sa.Uuid(),
            sa.ForeignKey("recurringevent.id"),
            nullable=False,
        ),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("template", sa.JSON(), nullable=False),
        sa.UniqueConstraint("recurring_event_id", "revision"),
        if_not_exists=True,
    )


def downgrade() -> None:
    op.drop_table("recurringeventrevision")
    op.drop_column("campusevent", "series_revision")
    op.drop_column("recurringevent", "revision")
