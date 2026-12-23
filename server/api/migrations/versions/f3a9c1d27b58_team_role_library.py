"""Add the team role library and link existing role snapshots to it."""

from datetime import UTC, datetime
from uuid import UUID, uuid7

import sqlalchemy as sa
from alembic import op

revision = "f3a9c1d27b58"
down_revision = "e59b4ff0c261"
branch_labels = None
depends_on = None

# Every table whose JSON `roles` snapshot names roles for a team.
SNAPSHOT_TABLES = ("recurringeventteam", "campuseventteam", "churcheventteam")


def upgrade() -> None:
    op.create_table(
        "teamrole",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("team_id", sa.Uuid(), sa.ForeignKey("team.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("emoji", sa.String(), nullable=True),
        sa.Column("location", sa.String(), nullable=True),
        sa.Column("is_primary", sa.Boolean(), nullable=True),
        sa.Column("window_start_offset_minutes", sa.Integer(), nullable=True),
        sa.Column("window_end_offset_minutes", sa.Integer(), nullable=True),
        sa.UniqueConstraint("team_id", "name"),
        if_not_exists=True,
    )
    op.create_index("ix_teamrole_team_id", "teamrole", ["team_id"], if_not_exists=True)
    _backfill(op.get_bind())


def _backfill(bind: sa.Connection) -> None:
    """Create a library role for every named role and stamp its id on snapshots.

    Safe to repeat: existing library rows are reused and stamped ids are kept.
    """
    team_role = sa.table(
        "teamrole",
        sa.column("id", sa.Uuid()),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("team_id", sa.Uuid()),
        sa.column("name", sa.String()),
        sa.column("emoji", sa.String()),
    )
    known: dict[tuple[UUID, str], UUID] = {
        (row.team_id, row.name): row.id
        for row in bind.execute(
            sa.select(team_role.c.id, team_role.c.team_id, team_role.c.name)
        )
    }
    for table_name in SNAPSHOT_TABLES:
        table = sa.table(
            table_name,
            sa.column("id", sa.Uuid()),
            sa.column("team_id", sa.Uuid()),
            sa.column("roles", sa.JSON()),
        )
        for row in bind.execute(sa.select(table.c.id, table.c.team_id, table.c.roles)):
            roles = row.roles or {}
            changed = False
            for name, role in roles.items():
                if role.get("role_id"):
                    continue
                key = (row.team_id, name)
                if key not in known:
                    known[key] = uuid7()
                    bind.execute(
                        team_role.insert().values(
                            id=known[key],
                            created_at=datetime.now(UTC),
                            team_id=row.team_id,
                            name=name,
                            emoji=role.get("emoji"),
                        )
                    )
                role["role_id"] = str(known[key])
                changed = True
            if changed:
                bind.execute(
                    table.update().where(table.c.id == row.id).values(roles=roles)
                )


def downgrade() -> None:
    # Snapshot ids are ignored by older code, so only the library is removed.
    op.drop_index("ix_teamrole_team_id", table_name="teamrole")
    op.drop_table("teamrole")
