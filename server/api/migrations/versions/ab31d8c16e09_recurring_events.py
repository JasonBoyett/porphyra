"""Replace weekly campus services with reusable event templates."""

from uuid import UUID

import sqlalchemy as sa
from alembic import op

revision = "ab31d8c16e09"
down_revision = "7d9f3a5b1c42"
branch_labels = None
depends_on = None

_DAYS = ("MO", "TU", "WE", "TH", "FR", "SA", "SU")


def _base():
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    ]


def upgrade() -> None:
    templates = op.create_table(
        "recurringevent",
        *_base(),
        sa.Column("campus_id", sa.Uuid(), sa.ForeignKey("campus.id"), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("starts_at", sa.Time(), nullable=False),
        sa.Column("duration_minutes", sa.Integer()),
        sa.Column("recurrence", sa.JSON(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        if_not_exists=True,
    )
    op.create_index(
        "ix_recurringevent_campus_id",
        "recurringevent",
        ["campus_id"],
        if_not_exists=True,
    )
    db = op.get_bind()
    old = sa.Table("recurringservice", sa.MetaData(), autoload_with=db)
    for row in db.execute(sa.select(old)).mappings():
        db.execute(
            templates.insert().values(
                id=UUID(str(row.id)),
                created_at=row.created_at,
                campus_id=UUID(str(row.campus_id)),
                title=row.name,
                description="",
                start_date=row.created_at.date(),
                starts_at=row.starts_at,
                duration_minutes=row.duration_minutes,
                recurrence={"freq": "WEEKLY", "byday": [_DAYS[row.weekday]]},
                is_active=True,
            )
        )
    op.drop_table("recurringservice")
    op.create_table(
        "recurringeventteam",
        *_base(),
        sa.Column(
            "recurring_event_id",
            sa.Uuid(),
            sa.ForeignKey("recurringevent.id"),
            nullable=False,
        ),
        sa.Column("team_id", sa.Uuid(), sa.ForeignKey("team.id"), nullable=False),
        sa.Column("call_time_offset_minutes", sa.Integer()),
        sa.Column("notes", sa.JSON(), nullable=False),
        sa.Column("roles", sa.JSON(), nullable=False),
        sa.UniqueConstraint("recurring_event_id", "team_id"),
        if_not_exists=True,
    )
    with op.batch_alter_table("campusevent") as batch:
        batch.add_column(sa.Column("recurring_event_id", sa.Uuid()))
        batch.add_column(
            sa.Column("original_occurrence_at", sa.DateTime(timezone=True))
        )
        batch.create_foreign_key(
            "fk_event_series", "recurringevent", ["recurring_event_id"], ["id"]
        )
        batch.create_unique_constraint(
            "uq_event_occurrence", ["recurring_event_id", "original_occurrence_at"]
        )
        batch.create_check_constraint(
            "ck_event_origin",
            "(recurring_event_id IS NULL) = (original_occurrence_at IS NULL)",
        )


def downgrade() -> None:
    db = op.get_bind()
    templates = sa.Table("recurringevent", sa.MetaData(), autoload_with=db)
    rows = db.execute(sa.select(templates)).mappings().all()
    for row in rows:
        rule = row.recurrence
        if (
            rule["freq"] != "WEEKLY"
            or rule.get("interval", 1) != 1
            or len(rule.get("byday", [])) != 1
            or rule.get("until")
            or rule.get("count")
        ):
            raise RuntimeError("Cannot downgrade non-weekly event schedules.")
    old = op.create_table(
        "recurringservice",
        *_base(),
        sa.Column("campus_id", sa.Uuid(), sa.ForeignKey("campus.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("weekday", sa.Integer(), nullable=False),
        sa.Column("starts_at", sa.Time(), nullable=False),
        sa.Column("duration_minutes", sa.Integer()),
        sa.UniqueConstraint("campus_id", "name", "weekday", "starts_at"),
    )
    for row in rows:
        db.execute(
            old.insert().values(
                id=UUID(str(row.id)),
                created_at=row.created_at,
                campus_id=UUID(str(row.campus_id)),
                name=row.title,
                weekday=_DAYS.index(row.recurrence["byday"][0]),
                starts_at=row.starts_at,
                duration_minutes=row.duration_minutes,
            )
        )
    with op.batch_alter_table("campusevent") as batch:
        batch.drop_constraint("ck_event_origin", type_="check")
        batch.drop_constraint("uq_event_occurrence", type_="unique")
        batch.drop_constraint("fk_event_series", type_="foreignkey")
        batch.drop_column("recurring_event_id")
        batch.drop_column("original_occurrence_at")
    op.drop_table("recurringeventteam")
    op.drop_table("recurringevent")
