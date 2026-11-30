"""Enforce portable volunteer request status values.

Revision ID: 6c8e2f4a0b31
Revises: 5b7d1e3f9a20
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "6c8e2f4a0b31"
down_revision: Union[str, Sequence[str], None] = "5b7d1e3f9a20"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_volunteer_request_status = sa.Enum(
    "pending",
    "accepted",
    "rejected",
    "cancelled",
    "dropped",
    "rejected_resolved",
    "resolved",
    name="volunteer_request_status_values",
    native_enum=False,
    create_constraint=True,
)


def upgrade() -> None:
    op.execute("UPDATE volunteerrequest SET status = lower(status)")
    with op.batch_alter_table("volunteerrequest") as batch:
        batch.alter_column(
            "status",
            existing_type=sa.String(),
            type_=_volunteer_request_status,
            existing_nullable=False,
            server_default="pending",
        )


def downgrade() -> None:
    with op.batch_alter_table("volunteerrequest") as batch:
        batch.alter_column(
            "status",
            existing_type=_volunteer_request_status,
            type_=sa.String(),
            existing_nullable=False,
            server_default=None,
        )
