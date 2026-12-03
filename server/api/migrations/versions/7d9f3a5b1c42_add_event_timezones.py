"""Add authoritative event timezones.

Revision ID: 7d9f3a5b1c42
Revises: 6c8e2f4a0b31
"""

from typing import Sequence, Union
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import sqlalchemy as sa
from alembic import op

revision: str = "7d9f3a5b1c42"
down_revision: Union[str, Sequence[str], None] = "6c8e2f4a0b31"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    connection = op.get_bind()
    church_event_count = connection.execute(
        sa.text("SELECT count(*) FROM churchevent")
    ).scalar_one()
    if church_event_count:
        raise RuntimeError(
            "Existing church-wide events require an explicit audited timezone before "
            "this migration can run; no campus timezone will be guessed."
        )

    campus_time_zones = connection.execute(
        sa.text("SELECT DISTINCT time_zone FROM campus")
    ).scalars()
    for time_zone in campus_time_zones:
        try:
            ZoneInfo(time_zone)
        except (TypeError, ValueError, ZoneInfoNotFoundError) as error:
            raise RuntimeError(
                f"Existing campus timezone requires correction: {time_zone!r}."
            ) from error

    op.add_column("campusevent", sa.Column("time_zone", sa.String(), nullable=True))
    op.add_column("churchevent", sa.Column("time_zone", sa.String(), nullable=True))
    op.execute(
        "UPDATE campusevent SET time_zone = "
        "(SELECT campus.time_zone FROM campus WHERE campus.id = campusevent.campus_id)"
    )

    missing_campus_zones = connection.execute(
        sa.text("SELECT count(*) FROM campusevent WHERE time_zone IS NULL")
    ).scalar_one()
    if missing_campus_zones:
        raise RuntimeError("Every existing campus event must resolve to a campus timezone.")

    for table_name in ("campusevent", "churchevent"):
        with op.batch_alter_table(table_name) as batch:
            batch.alter_column(
                "time_zone",
                existing_type=sa.String(),
                nullable=False,
            )


def downgrade() -> None:
    for table_name in ("churchevent", "campusevent"):
        with op.batch_alter_table(table_name) as batch:
            batch.drop_column("time_zone")
