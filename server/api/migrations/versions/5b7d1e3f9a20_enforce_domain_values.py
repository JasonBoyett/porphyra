"""Enforce portable campus type and event status values.

Revision ID: 5b7d1e3f9a20
Revises: 4f2c8a7d9e10
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "5b7d1e3f9a20"
down_revision: Union[str, Sequence[str], None] = "4f2c8a7d9e10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_campus_type = sa.Enum(
    "physical",
    "online",
    "administrative",
    "ministry_center",
    name="campus_type_values",
    native_enum=False,
    create_constraint=True,
)
_event_status = sa.Enum(
    "draft",
    "published",
    "cancelled",
    name="event_status_values",
    native_enum=False,
    create_constraint=True,
)


def upgrade() -> None:
    op.execute("UPDATE campus SET campus_type = lower(campus_type)")
    with op.batch_alter_table("campus") as batch:
        batch.alter_column(
            "campus_type",
            existing_type=sa.String(length=15),
            type_=_campus_type,
            existing_nullable=False,
            server_default="physical",
        )

    for table_name in ("campusevent", "churchevent"):
        with op.batch_alter_table(table_name) as batch:
            batch.alter_column(
                "status",
                existing_type=sa.String(length=9),
                type_=_event_status,
                existing_nullable=False,
                server_default="published",
            )


def downgrade() -> None:
    for table_name in ("churchevent", "campusevent"):
        with op.batch_alter_table(table_name) as batch:
            batch.alter_column(
                "status",
                existing_type=_event_status,
                type_=sa.String(length=9),
                existing_nullable=False,
                server_default="published",
            )

    with op.batch_alter_table("campus") as batch:
        batch.alter_column(
            "campus_type",
            existing_type=_campus_type,
            type_=sa.String(length=15),
            existing_nullable=False,
            server_default="physical",
        )
