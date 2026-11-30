"""Add event publication status.

Revision ID: 4f2c8a7d9e10
Revises: a84f7c2d91e3
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "4f2c8a7d9e10"
down_revision: Union[str, Sequence[str], None] = "a84f7c2d91e3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "campusevent",
        sa.Column("status", sa.String(length=9), nullable=False, server_default="published"),
    )
    op.add_column(
        "churchevent",
        sa.Column("status", sa.String(length=9), nullable=False, server_default="published"),
    )


def downgrade() -> None:
    op.drop_column("churchevent", "status")
    op.drop_column("campusevent", "status")
