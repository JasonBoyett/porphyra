from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import UniqueConstraint

from app.db.field import typed_field
from app.db.models.base_model import DatabaseModel
from app.db.relationships import typed_relationship

if TYPE_CHECKING:
    from app.db.models.team import Team


class TeamRole(DatabaseModel, table=True):
    """A role a team can staff, with a stable id that event setups reference.

    Events and series keep their own role snapshots as JSON so a single event can
    drift (rename, change headcount, add a one-off role). Rules and staff link to
    this library row, never to the snapshot's display name.
    """

    __table_args__ = (UniqueConstraint("team_id", "name"),)

    team_id: UUID = typed_field(foreign_key="team.id", index=True)
    name: str
    emoji: str | None = typed_field(default=None, nullable=True)
    # Used only by Detailed ministries. A missing value means "no constraint".
    # Both offsets are minutes from the event's start; the end defaults to the
    # event's end, so setup crew is (-60, 0) and a stage role leaves both empty.
    location: str | None = typed_field(default=None, nullable=True)
    is_primary: bool | None = typed_field(default=None, nullable=True)
    window_start_offset_minutes: int | None = typed_field(default=None, nullable=True)
    window_end_offset_minutes: int | None = typed_field(default=None, nullable=True)
    team: "Team" = typed_relationship(back_populates="roles")
