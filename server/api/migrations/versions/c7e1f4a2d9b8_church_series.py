"""Let the church own a recurrence, or hold one gathering for everyone."""

import sqlalchemy as sa
from alembic import op

revision = "c7e1f4a2d9b8"
down_revision = "b3d5a9c1e7f2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A running development server creates new tables on reload.
    if not sa.inspect(op.get_bind()).has_table("churchseries"):
        op.create_table(
            "churchseries",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column(
                "church_id", sa.Uuid(), sa.ForeignKey("church.id"), nullable=False
            ),
            sa.Column("revision", sa.Integer(), nullable=False),
            sa.Column(
                "session_template_id", sa.Uuid(), sa.ForeignKey("sessiontemplate.id")
            ),
            sa.Column("definition", sa.JSON(), nullable=False),
        )
        op.create_index("ix_churchseries_church_id", "churchseries", ["church_id"])
    with op.batch_alter_table("recurringevent") as batch:
        batch.add_column(sa.Column("church_series_id", sa.Uuid(), nullable=True))
        batch.add_column(
            sa.Column(
                "is_church_wide",
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
            )
        )
        batch.create_foreign_key(
            "fk_recurringevent_church_series",
            "churchseries",
            ["church_series_id"],
            ["id"],
        )
    op.add_column(
        "campusevent",
        sa.Column(
            "is_church_wide", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
    )


def downgrade() -> None:
    with op.batch_alter_table("campusevent") as batch:
        batch.drop_column("is_church_wide")
    with op.batch_alter_table("recurringevent") as batch:
        batch.drop_constraint("fk_recurringevent_church_series", type_="foreignkey")
        batch.drop_column("church_series_id")
        batch.drop_column("is_church_wide")
    op.drop_table("churchseries")
