from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import JSON

from app.db.field import typed_field
from app.db.literal_enum import sql_enum_from_literal_list
from app.db.models.base_model import DatabaseModel
from app.db.schemas import TeamRoleData
from app.db.utc_datetime import UTCDateTime
from app.schemas import EventStatus, TimeZoneName


class _EventTeamBase(DatabaseModel):
	"""Private shared fields and readiness behavior for an event-specific team."""

	team_id: UUID = typed_field(foreign_key="team.id")
	call_time: datetime | None = typed_field(
		default=None,
		sa_type=UTCDateTime(),
		nullable=True,
	)
	notes: list[str] = typed_field(default_factory=list, sa_type=JSON, nullable=False)
	roles: dict[str, dict[str, object]] = typed_field(
		default_factory=dict,
		sa_type=JSON,
		nullable=False,
	)
	confirmed_at: datetime | None = typed_field(
		default=None,
		sa_type=UTCDateTime(),
		nullable=True,
	)
	confirmed_by_team_membership_id: UUID | None = typed_field(
		default=None,
		foreign_key="teammembership.id",
		nullable=True,
	)

	@property
	def is_schedule_confirmed(self) -> bool:
		return self.confirmed_at is not None

	@property
	def role_data(self) -> TeamRoleData:
		return TeamRoleData.model_validate(self.roles)

	@property
	def is_fully_staffed(self) -> bool:
		return self.role_data.is_staffed


class _EventBase(DatabaseModel):
	"""Private shared fields and readiness behavior for concrete event scopes."""

	church_id: UUID = typed_field(foreign_key="church.id")
	title: str
	description: str = typed_field(default="")
	time_zone: TimeZoneName
	starts_at: datetime = typed_field(sa_type=UTCDateTime())
	ends_at: datetime | None = typed_field(
		default=None,
		sa_type=UTCDateTime(),
		nullable=True,
	)
	building_opens_at: datetime | None = typed_field(
		default=None, sa_type=UTCDateTime(), nullable=True
	)
	public_doors_at: datetime | None = typed_field(
		default=None, sa_type=UTCDateTime(), nullable=True
	)
	status: EventStatus = typed_field(
		default="published",
		sa_type=sql_enum_from_literal_list(
			EventStatus,
			name="event_status_values",
		),
		nullable=False,
	)

	def has_ended(self, now: datetime) -> bool:
		"""Return whether the event's editable viewing window has closed."""
		available_until = (
			self.ends_at + timedelta(hours=1)
			if self.ends_at is not None
			else self.starts_at + timedelta(hours=24)
		)
		if available_until.tzinfo is None:
			available_until = available_until.replace(tzinfo=UTC)
		return available_until < now

	@property
	def _planned_teams(self) -> Sequence[_EventTeamBase]:
		raise NotImplementedError

	@property
	def teams_needing_confirmation(self) -> list[_EventTeamBase]:
		return [team for team in self._planned_teams if not team.is_schedule_confirmed]

	@property
	def is_staffed(self) -> bool:
		return bool(self._planned_teams) and not self.teams_needing_confirmation

	@property
	def is_fully_staffed(self) -> bool:
		return bool(self._planned_teams) and all(
			team.is_fully_staffed for team in self._planned_teams
		)
