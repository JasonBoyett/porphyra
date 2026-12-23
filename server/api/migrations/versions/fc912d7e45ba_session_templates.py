"""Keep template, occurrence and individual session links independent."""

import sqlalchemy as sa
from alembic import op

revision = "fc912d7e45ba"
down_revision = "f8c1a2e6d493"
branch_labels = None
depends_on = None

_LINKS = (
    ("recurringevent", "session_template_id", "sessiontemplate"),
    ("campusevent", "session_template_id", "sessiontemplate"),
    ("eventsession", "template_session_id", "templatesession"),
)


def _base():
    return (
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
    )


def upgrade() -> None:
    op.create_table(
        "sessiontemplate",
        *_base(),
        sa.Column("church_id", sa.Uuid(), sa.ForeignKey("church.id"), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
    )
    op.create_index("ix_sessiontemplate_church_id", "sessiontemplate", ["church_id"])
    op.create_table(
        "templatesession",
        *_base(),
        sa.Column(
            "template_id",
            sa.Uuid(),
            sa.ForeignKey("sessiontemplate.id"),
            nullable=False,
        ),
        sa.Column("timing", sa.JSON(), nullable=False),
        sa.Column("is_public", sa.Boolean(), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False),
    )
    op.create_index(
        "ix_templatesession_template_id", "templatesession", ["template_id"]
    )
    for table, field, target in _LINKS:
        with op.batch_alter_table(table) as batch:
            batch.add_column(sa.Column(field, sa.Uuid(), nullable=True))
            batch.create_foreign_key(f"fk_{table}_{field}", target, [field], ["id"])


def downgrade() -> None:
    for table, field, _ in reversed(_LINKS):
        with op.batch_alter_table(table) as batch:
            batch.drop_constraint(f"fk_{table}_{field}", type_="foreignkey")
            batch.drop_column(field)
    op.drop_table("templatesession")
    op.drop_table("sessiontemplate")
