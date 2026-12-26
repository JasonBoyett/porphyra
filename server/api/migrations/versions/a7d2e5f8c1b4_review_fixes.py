"""Shift origin, extra roles through re-invitations, door times as offsets."""

from datetime import datetime, timedelta

import sqlalchemy as sa
from alembic import op

revision = "a7d2e5f8c1b4"
down_revision = "f6c1a9d4b7e2"
branch_labels = None
depends_on = None

_EVENTS = ("campusevent", "churchevent")
_DOORS = ("building_opens", "public_doors")


def upgrade() -> None:
    op.add_column(
        "eventsession",
        sa.Column("origin_template_session_id", sa.Uuid(), nullable=True),
    )
    op.execute("UPDATE eventsession SET origin_template_session_id=template_session_id")
    # A main session can also be traced through its date's template.
    op.execute(
        "UPDATE eventsession SET origin_template_session_id = ("
        " SELECT templatesession.id FROM campusevent"
        " JOIN templatesession"
        "   ON templatesession.template_id = campusevent.session_template_id"
        " WHERE campusevent.id = eventsession.campus_event_id"
        "   AND templatesession.is_primary)"
        " WHERE is_primary AND origin_template_session_id IS NULL"
    )
    for table, column in (
        ("volunteerrequest", "secondary_role_names"),
        ("campuseventteamvolunteer", "dropped_role_names"),
    ):
        op.add_column(
            table, sa.Column(column, sa.JSON(), nullable=False, server_default="[]")
        )
    for table in _EVENTS:
        for door in _DOORS:
            op.add_column(
                table, sa.Column(f"{door}_offset_seconds", sa.Integer(), nullable=True)
            )
        op.add_column(
            table,
            sa.Column(
                "doors_moved", sa.Boolean(), nullable=False, server_default=sa.false()
            ),
        )
        _convert(table)
        with op.batch_alter_table(table) as batch:
            for door in _DOORS:
                batch.drop_column(f"{door}_at")


def _convert(table: str) -> None:
    connection = op.get_bind()
    events = sa.table(
        table,
        sa.column("id", sa.Uuid()),
        sa.column("starts_at", sa.DateTime()),
        *(sa.column(f"{door}_at", sa.DateTime()) for door in _DOORS),
        *(sa.column(f"{door}_offset_seconds", sa.Integer()) for door in _DOORS),
    )
    for row in connection.execute(sa.select(events)).mappings().all():
        offsets = {
            f"{door}_offset_seconds": round(
                (_utc(row[f"{door}_at"]) - _utc(row["starts_at"])).total_seconds()
            )
            for door in _DOORS
            if row[f"{door}_at"] is not None
        }
        if offsets:
            connection.execute(
                events.update().where(events.c.id == row["id"]).values(**offsets)
            )


def _utc(value: datetime) -> datetime:
    # Stored as UTC; some drivers return it without the zone.
    return value.replace(tzinfo=None) - (value.utcoffset() or timedelta())


def downgrade() -> None:
    for table in _EVENTS:
        connection = op.get_bind()
        for door in _DOORS:
            column = sa.Column(f"{door}_at", sa.DateTime(timezone=True), nullable=True)
            op.add_column(table, column)
        events = sa.table(
            table,
            sa.column("id", sa.Uuid()),
            sa.column("starts_at", sa.DateTime()),
            *(sa.column(f"{door}_at", sa.DateTime()) for door in _DOORS),
            *(sa.column(f"{door}_offset_seconds", sa.Integer()) for door in _DOORS),
        )
        for row in connection.execute(sa.select(events)).mappings().all():
            values = {
                f"{door}_at": _utc(row["starts_at"])
                + timedelta(seconds=row[f"{door}_offset_seconds"])
                for door in _DOORS
                if row[f"{door}_offset_seconds"] is not None
            }
            if values:
                connection.execute(
                    events.update().where(events.c.id == row["id"]).values(**values)
                )
        with op.batch_alter_table(table) as batch:
            batch.drop_column("doors_moved")
            for door in _DOORS:
                batch.drop_column(f"{door}_offset_seconds")
    with op.batch_alter_table("campuseventteamvolunteer") as batch:
        batch.drop_column("dropped_role_names")
    with op.batch_alter_table("volunteerrequest") as batch:
        batch.drop_column("secondary_role_names")
    with op.batch_alter_table("eventsession") as batch:
        batch.drop_column("origin_template_session_id")
