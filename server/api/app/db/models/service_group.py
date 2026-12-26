from uuid import UUID

from sqlalchemy import UniqueConstraint

from app.db.field import typed_field
from app.db.models.base_model import DatabaseModel


class ServiceGroup(DatabaseModel, table=True):
    """Display and bulk-edit grouping for series, such as "Sunday gatherings".

    A group carries no scheduling logic. Each service remains its own series so
    staffing, reminders, cancellation and sync stay per service.
    """

    __table_args__ = (UniqueConstraint("campus_id", "name"),)

    campus_id: UUID = typed_field(foreign_key="campus.id", index=True)
    name: str
