from datetime import date, time
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import JSON, UniqueConstraint

from app.db.field import typed_field
from app.db.models.base_model import DatabaseModel
from app.db.relationships import typed_relationship

if TYPE_CHECKING:
    from app.db.models.campus import Campus
    from app.db.models.session_template import SessionTemplate


class RecurringEvent(DatabaseModel, table=True):
    session_template_id: UUID | None = typed_field(
        default=None, nullable=True, foreign_key="sessiontemplate.id"
    )
    session_template: "SessionTemplate" = typed_relationship(
        back_populates="series", sa_relationship_kwargs={"lazy": "selectin"}
    )

    @property
    def scheduled_start(self) -> time:
        if self.session_template is None:
            return self.starts_at
        return self.session_template.opening.session_time.starts_at

    @property
    def scheduled_duration(self) -> int | None:
        if self.session_template is None:
            return self.duration_minutes
        return self.session_template.opening.session_time.duration_minutes

    revision: int = typed_field(default=1)
    # Set when this campus follows a pattern the church owns.
    church_series_id: UUID | None = typed_field(
        default=None, nullable=True, foreign_key="churchseries.id"
    )
    # This campus chose a different template from the church pattern it follows.
    has_own_template: bool = typed_field(default=False)
    # One gathering for the whole church, hosted at this campus.
    is_church_wide: bool = typed_field(default=False)
    campus_id: UUID = typed_field(foreign_key="campus.id", index=True)
    title: str
    description: str = typed_field(default="")
    start_date: date
    starts_at: time
    duration_minutes: int | None = typed_field(default=None, nullable=True)
    recurrence: dict[str, object] = typed_field(sa_type=JSON)
    is_active: bool = typed_field(default=True)
    reminder_days: int = typed_field(default=7)
    severe_days: int = typed_field(default=3)
    visibility_days: int = typed_field(default=30)
    group_id: UUID | None = typed_field(
        default=None, foreign_key="servicegroup.id", nullable=True, index=True
    )
    # Staff who are not expected at this series. Not a response: nobody is told.
    exempt_user_ids: list[str] = typed_field(default_factory=list, sa_type=JSON)
    campus: "Campus" = typed_relationship(back_populates="recurring_events")
    teams: list["RecurringEventTeam"] = typed_relationship(
        back_populates="series",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )


class RecurringEventRevision(DatabaseModel, table=True):
    """Immutable prior template, used to sync even after skipped revisions."""

    __table_args__ = (UniqueConstraint("recurring_event_id", "revision"),)
    recurring_event_id: UUID = typed_field(foreign_key="recurringevent.id")
    revision: int
    template: dict[str, object] = typed_field(sa_type=JSON)


class RecurringEventTeam(DatabaseModel, table=True):
    __table_args__ = (UniqueConstraint("recurring_event_id", "team_id"),)

    recurring_event_id: UUID = typed_field(foreign_key="recurringevent.id")
    team_id: UUID = typed_field(foreign_key="team.id")
    template_id: UUID | None = typed_field(
        default=None, nullable=True, foreign_key="teamtemplate.id"
    )
    call_time_offset_minutes: int | None = typed_field(default=None, nullable=True)
    notes: list[str] = typed_field(default_factory=list, sa_type=JSON)
    roles: dict[str, dict[str, object]] = typed_field(
        default_factory=dict, sa_type=JSON
    )
    series: RecurringEvent = typed_relationship(back_populates="teams")
