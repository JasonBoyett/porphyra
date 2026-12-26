"""One team's usual setup, reused by any session that points at it."""

from uuid import UUID

from sqlalchemy import JSON

from app.db.field import typed_field
from app.db.models.base_model import DatabaseModel


class TeamTemplate(DatabaseModel, table=True):
    church_id: UUID = typed_field(foreign_key="church.id", index=True)
    team_id: UUID = typed_field(foreign_key="team.id", index=True)
    name: str
    revision: int = typed_field(default=1)
    roles: dict[str, dict[str, object]] = typed_field(
        default_factory=dict, sa_type=JSON
    )
    notes: list[str] = typed_field(default_factory=list, sa_type=JSON)
    call_time_offset_minutes: int | None = typed_field(default=None, nullable=True)
