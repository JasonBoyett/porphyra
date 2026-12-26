"""A recurring pattern the church sets once and every campus follows."""

from uuid import UUID

from sqlalchemy import JSON

from app.db.field import typed_field
from app.db.models.base_model import DatabaseModel


class ChurchSeries(DatabaseModel, table=True):
    church_id: UUID = typed_field(foreign_key="church.id", index=True)
    revision: int = typed_field(default=1)
    session_template_id: UUID | None = typed_field(
        default=None, nullable=True, foreign_key="sessiontemplate.id"
    )
    definition: dict[str, object] = typed_field(sa_type=JSON)
