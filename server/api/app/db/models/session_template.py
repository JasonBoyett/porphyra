"""Reusable session definitions shared by a church's recurring schedules."""

from typing import TYPE_CHECKING, Any
from uuid import UUID

from sqlalchemy import JSON

from app.db.field import typed_field
from app.db.models.base_model import DatabaseModel
from app.db.models.opening import on_the_day
from app.db.relationships import typed_relationship
from app.db.schemas import SessionTime

if TYPE_CHECKING:
    from app.db.models.recurring_event import RecurringEvent


class SessionTemplate(DatabaseModel, table=True):
    church_id: UUID = typed_field(foreign_key="church.id", index=True)
    name: str
    revision: int = 1
    shifts: list[dict[str, Any]] = typed_field(default_factory=list, sa_type=JSON)
    sessions: list["TemplateSession"] = typed_relationship(
        back_populates="template", sa_relationship_kwargs={"lazy": "selectin"}
    )
    series: list["RecurringEvent"] = typed_relationship(
        back_populates="session_template"
    )

    @property
    def opening(self) -> "TemplateSession":
        """The earliest session on the day itself. A template always has one."""
        return on_the_day(self.sessions)[0]


class TemplateSession(DatabaseModel, table=True):
    template_id: UUID = typed_field(foreign_key="sessiontemplate.id", index=True)
    template: SessionTemplate = typed_relationship(back_populates="sessions")
    name: str
    is_public: bool = False
    timing: dict[str, object] = typed_field(sa_type=JSON, nullable=False)
    # Described here, saved onto a date only when that date is.
    teams: list[dict[str, object]] = typed_field(default_factory=list, sa_type=JSON)

    @property
    def session_time(self) -> SessionTime:
        return SessionTime.model_validate(self.timing)
