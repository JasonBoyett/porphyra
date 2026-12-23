from collections.abc import Sequence
from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import CheckConstraint, UniqueConstraint

from app.db.field import typed_field
from app.db.models.event_base import _EventBase, _EventTeamBase
from app.db.relationships import typed_relationship
from app.db.utc_datetime import UTCDateTime

if TYPE_CHECKING:
	from app.db.models.campus import Campus
	from app.db.models.campus_event_ministry import CampusEventMinistry
	from app.db.models.church import Church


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
	series_revision: int | None = typed_field(default=None, nullable=True)
	recurring_event_id: UUID | None = typed_field(
		default=None, foreign_key="recurringevent.id", nullable=True
	)
	original_occurrence_at: datetime | None = typed_field(
		default=None, sa_type=UTCDateTime(), nullable=True
	)
	campus_id: UUID = typed_field(foreign_key="campus.id")
	church: "Church" = typed_relationship(back_populates="campus_events")
	campus: "Campus" = typed_relationship(back_populates="events")
	ministries: list["CampusEventMinistry"] = typed_relationship(
		back_populates="event",
		sa_relationship_kwargs={"cascade": "all, delete-orphan"},
	)

	@property
	def _planned_teams(self) -> Sequence[_EventTeamBase]:
		return [team for ministry in self.ministries for team in ministry.teams]
