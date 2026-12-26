from collections.abc import Sequence
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, UniqueConstraint

from app.db.field import typed_field
from app.db.models.event_base import _EventBase, _EventTeamBase
from app.db.models.opening import on_the_day
from app.db.relationships import typed_relationship
from app.db.utc_datetime import UTCDateTime

if TYPE_CHECKING:
    from app.db.models.campus import Campus
    from app.db.models.campus_event_ministry import CampusEventMinistry
    from app.db.models.church import Church
    from app.db.models.event_session import EventSession


class CampusEvent(_EventBase, table=True):
    __table_args__ = (
        UniqueConstraint(
            "recurring_event_id", "original_occurrence_at", name="uq_event_occurrence"
        ),
        CheckConstraint(
            "(recurring_event_id IS NULL) = (original_occurrence_at IS NULL)",
            name="ck_event_origin",
        ),
    )
    # None follows the template's shifts; a list is this date's own arrangement.
    shifts: list[dict[str, Any]] | None = typed_field(
        default=None, nullable=True, sa_type=JSON
    )
    session_template_id: UUID | None = typed_field(
        default=None, nullable=True, foreign_key="sessiontemplate.id"
    )
    is_church_wide: bool = typed_field(default=False)
    series_revision: int | None = typed_field(default=None, nullable=True)
    recurring_event_id: UUID | None = typed_field(
        default=None, foreign_key="recurringevent.id", nullable=True
    )
    original_occurrence_at: datetime | None = typed_field(
        default=None, sa_type=UTCDateTime(), nullable=True
    )
    campus_id: UUID = typed_field(foreign_key="campus.id")
    sessions: list["EventSession"] = typed_relationship(
        back_populates="campus_event",
        sa_relationship_kwargs={"cascade": "all, delete-orphan", "lazy": "selectin"},
    )

    @property
    def opening_session(self) -> "EventSession":
        """The earliest session on the event's date. The event begins with it.

        One that still awaits confirmation does not open the day.
        """
        today = on_the_day(self.sessions)
        return next((item for item in today if not item.is_pending), today[0])

    church: "Church" = typed_relationship(back_populates="campus_events")
    campus: "Campus" = typed_relationship(back_populates="events")
    ministries: list["CampusEventMinistry"] = typed_relationship(
        back_populates="event",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )

    def has_ended(self, now: datetime) -> bool:
        if not super().has_ended(now):
            return False
        for item in self.sessions:
            if not item.has_lapsed(self, now):
                start, end = item.window(self)
                cutoff = (
                    end + timedelta(hours=1) if end else start + timedelta(hours=24)
                )
                if cutoff >= now:
                    return False
        return True

    @property
    def _planned_teams(self) -> Sequence[_EventTeamBase]:
        return [
            team
            for ministry in self.ministries
            for team in ministry.teams
            if not team.session.is_pending
        ]
