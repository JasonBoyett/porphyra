"""Sessions become equals, teams get templates, and shared sessions get crews."""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from alembic import op

revision = "b9e3c6a1f4d8"
down_revision = "a7d2e5f8c1b4"
branch_labels = None
depends_on = None

_SCOPES = ("campus", "church")
_DOORS = ("building_opens_offset_seconds", "public_doors_offset_seconds")


def upgrade() -> None:
    # Starting the API creates missing tables, so it can already be there.
    if not sa.inspect(op.get_bind()).has_table("teamtemplate"):
        _create_team_templates()

    with op.batch_alter_table("recurringeventteam") as batch:
        batch.add_column(sa.Column("template_id", sa.Uuid(), nullable=True))
        batch.create_foreign_key(
            "fk_recurringeventteam_template", "teamtemplate", ["template_id"], ["id"]
        )
    with op.batch_alter_table("campuseventteam") as batch:
        batch.add_column(sa.Column("shift_id", sa.Uuid(), nullable=True))
        batch.add_column(sa.Column("team_template_id", sa.Uuid(), nullable=True))
        batch.create_foreign_key(
            "fk_campuseventteam_template", "teamtemplate", ["team_template_id"], ["id"]
        )
        batch.drop_constraint("uq_campuseventteam_session", type_="unique")
        batch.create_unique_constraint(
            "uq_campuseventteam_session", ["session_id", "team_id", "shift_id"]
        )

    _begin_with_the_earliest()
    op.add_column(
        "eventsession",
        sa.Column(
            "follows_series", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
    )
    op.execute(
        "UPDATE eventsession SET follows_series = is_primary"
        " WHERE campus_event_id IN"
        " (SELECT id FROM campusevent WHERE recurring_event_id IS NOT NULL)"
    )
    for scope in _SCOPES:
        op.drop_index(f"uq_primary_session_{scope}", "eventsession")
    with op.batch_alter_table("eventsession") as batch:
        batch.drop_column("is_primary")
    with op.batch_alter_table("templatesession") as batch:
        batch.drop_column("is_primary")
    with op.batch_alter_table("team") as batch:
        batch.drop_column("scheduling_unit")


def _create_team_templates() -> None:
    op.create_table(
        "teamtemplate",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("church_id", sa.Uuid(), sa.ForeignKey("church.id"), nullable=False),
        sa.Column("team_id", sa.Uuid(), sa.ForeignKey("team.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("roles", sa.JSON(), nullable=False),
        sa.Column("notes", sa.JSON(), nullable=False),
        sa.Column("call_time_offset_minutes", sa.Integer(), nullable=True),
    )
    op.create_index("ix_teamtemplate_church_id", "teamtemplate", ["church_id"])
    op.create_index("ix_teamtemplate_team_id", "teamtemplate", ["team_id"])


def _utc(value: datetime) -> datetime:
    # Stored as UTC; some drivers return it without the zone.
    return value.replace(tzinfo=None) - (value.utcoffset() or timedelta())


def _begin_with_the_earliest() -> None:
    """Move an event's start to its first session that day. Doors stay put."""
    db = op.get_bind()
    sessions = sa.table(
        "eventsession",
        *(sa.column(f"{scope}_event_id", sa.Uuid()) for scope in _SCOPES),
        sa.column("is_pending", sa.Boolean()),
        sa.column("timing", sa.JSON()),
        sa.column("disambiguation", sa.String()),
        sa.column("local_day", sa.Date()),
    )
    rows = db.execute(sa.select(sessions)).mappings().all()
    for scope in _SCOPES:
        events = sa.table(
            f"{scope}event",
            sa.column("id", sa.Uuid()),
            sa.column("time_zone", sa.String()),
            sa.column("starts_at", sa.DateTime()),
            sa.column("ends_at", sa.DateTime()),
            *(sa.column(door, sa.Integer()) for door in _DOORS),
        )
        for event in db.execute(sa.select(events)).mappings().all():
            today = [
                _window(row, event["time_zone"])
                for row in rows
                if row[f"{scope}_event_id"] == event["id"]
                and not row["is_pending"]
                and row["timing"]["day_offset"] == 0
            ]
            if not today:
                continue
            start, end = min(today, key=lambda window: window[0])
            earlier = round((_utc(event["starts_at"]) - start).total_seconds())
            if earlier <= 0:
                continue
            db.execute(
                events.update()
                .where(events.c.id == event["id"])
                .values(
                    starts_at=start,
                    ends_at=end,
                    **{
                        door: event[door] + earlier
                        for door in _DOORS
                        if event[door] is not None
                    },
                )
            )


def _window(row: sa.RowMapping, zone: str) -> tuple[datetime, datetime | None]:
    timing = row["timing"]
    day: date = row["local_day"]
    local = datetime.combine(day, time.fromisoformat(timing["starts_at"]))
    fold = int(row["disambiguation"] == "later")
    start = _utc(local.replace(fold=fold, tzinfo=ZoneInfo(zone)))
    minutes = timing.get("duration_minutes")
    return start, start + timedelta(minutes=minutes) if minutes else None


def downgrade() -> None:
    db = op.get_bind()
    if db.execute(
        sa.text(
            "SELECT 1 FROM campuseventteam GROUP BY session_id, team_id"
            " HAVING COUNT(*) > 1"
        )
    ).first():
        raise RuntimeError("Leave one crew per team and session before downgrading.")
    op.add_column(
        "team",
        sa.Column(
            "scheduling_unit", sa.String(), nullable=False, server_default="session"
        ),
    )
    for table in ("eventsession", "templatesession"):
        op.add_column(
            table,
            sa.Column(
                "is_primary", sa.Boolean(), nullable=False, server_default=sa.false()
            ),
        )
    _mark_earliest("eventsession", ("campus_event_id", "church_event_id"))
    _mark_earliest("templatesession", ("template_id",))
    for scope in _SCOPES:
        op.create_index(
            f"uq_primary_session_{scope}",
            "eventsession",
            [f"{scope}_event_id"],
            unique=True,
            sqlite_where=sa.text("is_primary"),
            postgresql_where=sa.text("is_primary"),
        )
    with op.batch_alter_table("eventsession") as batch:
        batch.drop_column("follows_series")
    with op.batch_alter_table("campuseventteam") as batch:
        batch.drop_constraint("uq_campuseventteam_session", type_="unique")
        batch.drop_constraint("fk_campuseventteam_template", type_="foreignkey")
        batch.create_unique_constraint(
            "uq_campuseventteam_session", ["session_id", "team_id"]
        )
        batch.drop_column("team_template_id")
        batch.drop_column("shift_id")
    with op.batch_alter_table("recurringeventteam") as batch:
        batch.drop_constraint("fk_recurringeventteam_template", type_="foreignkey")
        batch.drop_column("template_id")
    op.drop_table("teamtemplate")


def _mark_earliest(table: str, parents: tuple[str, ...]) -> None:
    db = op.get_bind()
    pending = table == "eventsession"
    rows = sa.table(
        table,
        sa.column("id", sa.Uuid()),
        *(sa.column(parent, sa.Uuid()) for parent in parents),
        *([sa.column("is_pending", sa.Boolean())] if pending else []),
        sa.column("timing", sa.JSON()),
        sa.column("is_primary", sa.Boolean()),
    )
    first: dict[object, sa.RowMapping] = {}

    def order(row: sa.RowMapping) -> tuple[bool, str]:
        return pending and row["is_pending"], row["timing"]["starts_at"]

    for row in db.execute(sa.select(rows)).mappings():
        if row["timing"]["day_offset"]:
            continue
        parent = next(row[key] for key in parents if row[key] is not None)
        if parent not in first or order(row) < order(first[parent]):
            first[parent] = row
    for row in first.values():
        db.execute(rows.update().where(rows.c.id == row["id"]).values(is_primary=True))
