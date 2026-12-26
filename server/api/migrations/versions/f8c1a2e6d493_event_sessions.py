"""Give existing events an internal session without replacing any team or roster."""

from datetime import UTC, datetime, timedelta
from uuid import uuid7
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from alembic import op

revision = "f8c1a2e6d493"
down_revision = "fa04de315c82"
branch_labels = None
depends_on = None

_SCOPES = ("campus", "church")
_NAMING = {"uq": "uq_%(table_name)s_%(column_0_name)s"}


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def _backfill(scope: str, sessions: sa.Table) -> None:
    db = op.get_bind()
    events = sa.table(
        f"{scope}event",
        sa.column("id", sa.Uuid()),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("title", sa.String()),
        sa.column("time_zone", sa.String()),
        sa.column("starts_at", sa.DateTime(timezone=True)),
        sa.column("ends_at", sa.DateTime(timezone=True)),
    )
    for event in db.execute(sa.select(events)).mappings():
        start = _utc(event["starts_at"])
        local = start.astimezone(ZoneInfo(event["time_zone"]))
        choice = None
        if local.replace(fold=0).utcoffset() != local.replace(fold=1).utcoffset():
            choice = "later" if local.fold else "earlier"
        duration = None
        if event["ends_at"] is not None:
            duration = (_utc(event["ends_at"]) - start) // timedelta(minutes=1) or None
        db.execute(
            sessions.insert().values(
                {
                    "id": uuid7(),
                    "created_at": event["created_at"],
                    f"{scope}_event_id": event["id"],
                    "name": event["title"],
                    "is_public": False,
                    "is_primary": True,
                    "disambiguation": choice,
                    "local_day": local.date(),
                    "timing": {
                        "day_offset": 0,
                        "starts_at": local.time().isoformat(),
                        "duration_minutes": duration,
                    },
                }
            )
        )

    table = f"{scope}eventteam"
    parent = f"{scope}_event_ministry_id"
    op.add_column(table, sa.Column("session_id", sa.Uuid(), nullable=True))
    op.execute(
        sa.text(f"""
        UPDATE {table} SET session_id = (
            SELECT s.id FROM eventsession AS s
            JOIN {scope}eventministry AS m ON m.{scope}_event_id = s.{scope}_event_id
            WHERE m.id = {table}.{parent} AND s.is_primary
        )
    """)
    )
    constraint = next(
        uq
        for uq in sa.inspect(db).get_unique_constraints(table)
        if uq["column_names"] == [parent, "team_id"]
    )
    with op.batch_alter_table(table, naming_convention=_NAMING) as batch:
        batch.drop_constraint(
            constraint["name"] or f"uq_{table}_{parent}", type_="unique"
        )
        batch.alter_column("session_id", existing_type=sa.Uuid(), nullable=False)
        batch.create_foreign_key(
            f"fk_{table}_session", "eventsession", ["session_id"], ["id"]
        )
        batch.create_unique_constraint(f"uq_{table}_session", ["session_id", "team_id"])


def upgrade() -> None:
    sessions = op.create_table(
        "eventsession",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("campus_event_id", sa.Uuid(), sa.ForeignKey("campusevent.id")),
        sa.Column("church_event_id", sa.Uuid(), sa.ForeignKey("churchevent.id")),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("is_public", sa.Boolean(), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False),
        sa.Column("timing", sa.JSON(), nullable=False),
        sa.Column("disambiguation", sa.String()),
        sa.Column("local_day", sa.Date(), nullable=False),
        sa.CheckConstraint(
            "(campus_event_id IS NULL) <> (church_event_id IS NULL)",
            name="ck_session_one_event",
        ),
    )
    op.create_index("ix_eventsession_local_day", "eventsession", ["local_day"])
    for scope in _SCOPES:
        key = f"{scope}_event_id"
        op.create_index(f"ix_eventsession_{key}", "eventsession", [key])
        op.create_index(
            f"uq_primary_session_{scope}",
            "eventsession",
            [key],
            unique=True,
            sqlite_where=sa.text("is_primary"),
            postgresql_where=sa.text("is_primary"),
        )
        _backfill(scope, sessions)


def downgrade() -> None:
    if (
        op.get_bind()
        .execute(sa.text("SELECT 1 FROM eventsession WHERE NOT is_primary"))
        .first()
    ):
        raise RuntimeError("Resolve additional event sessions before downgrading.")
    for scope in _SCOPES:
        table = f"{scope}eventteam"
        parent = f"{scope}_event_ministry_id"
        with op.batch_alter_table(table) as batch:
            batch.drop_constraint(f"fk_{table}_session", type_="foreignkey")
            batch.drop_constraint(f"uq_{table}_session", type_="unique")
            batch.create_unique_constraint(f"uq_{table}_{parent}", [parent, "team_id"])
            batch.drop_column("session_id")
    op.drop_table("eventsession")
