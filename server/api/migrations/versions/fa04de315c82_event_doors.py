"""Keep building access and public admission separate from team call times."""

import sqlalchemy as sa
from alembic import op

revision = "fa04de315c82"
down_revision = "c3e9a7d4b8f1"
branch_labels = None
depends_on = None

_TABLES = ("campusevent", "churchevent")
_FIELDS = ("building_opens_at", "public_doors_at")


def upgrade() -> None:
    for table in _TABLES:
        for field in _FIELDS:
            op.add_column(table, sa.Column(field, sa.DateTime(timezone=True)))


def downgrade() -> None:
    for table in _TABLES:
        for field in _FIELDS:
            op.drop_column(table, field)
