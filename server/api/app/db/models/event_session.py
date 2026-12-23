"""Concrete sessions use calendar-day offsets in their owning event's zone."""

from datetime import UTC, date, datetime, time
from typing import TYPE_CHECKING
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import JSON, CheckConstraint, Index, String, text

from app.db.field import typed_field
from app.db.models.base_model import DatabaseModel
from app.db.relationships import typed_relationship
from app.db.schemas.session_time import SessionTime
from app.schemas.date_time import LocalTimeDisambiguation

if TYPE_CHECKING:
    from app.db.models.campus_event import CampusEvent
    from app.db.models.campus_event_team import CampusEventTeam
    from app.db.models.church_event import ChurchEvent
    from app.db.models.church_event_team import ChurchEventTeam


class EventSession(DatabaseModel, table=True):
    __table_args__ = (
        CheckConstraint(
            "(campus_event_id IS NULL) <> (church_event_id IS NULL)",
            name="ck_session_one_event",
        ),
        *(
            Index(
                f"uq_primary_session_{scope}",
                f"{scope}_event_id",
                unique=True,
                sqlite_where=text("is_primary"),
                postgresql_where=text("is_primary"),
            )
            for scope in ("campus", "church")
        ),
    )
    campus_event_id: UUID | None = typed_field(
        default=None, nullable=True, foreign_key="campusevent.id", index=True
    )
    church_event_id: UUID | None = typed_field(
        default=None, nullable=True, foreign_key="churchevent.id", index=True
    )
    template_session_id: UUID | None = typed_field(
        default=None, nullable=True, foreign_key="templatesession.id"
    )
    # Where it came from. Unlike the link above, customizing keeps this, so shifts
    # still know which session it is.
    origin_template_session_id: UUID | None = typed_field(default=None, nullable=True)
    name: str
    is_public: bool = False
    is_primary: bool = False
    # Added to the template after this date was planned; awaits confirmation.
    is_pending: bool = False
    timing: dict[str, object] = typed_field(sa_type=JSON, nullable=False)
    disambiguation: LocalTimeDisambiguation | None = typed_field(
        default=None, nullable=True, sa_type=String
    )
    # Indexed calendar projection. The relative JSON remains authoritative.
    local_day: date = typed_field(index=True)
    campus_event: "CampusEvent" = typed_relationship(back_populates="sessions")
    church_event: "ChurchEvent" = typed_relationship(back_populates="sessions")
    campus_teams: list["CampusEventTeam"] = typed_relationship(back_populates="session")
    church_teams: list["ChurchEventTeam"] = typed_relationship(back_populates="session")

    @property
    def session_time(self) -> SessionTime:
        return SessionTime.model_validate(self.timing)

    def confirm_before(self, event: "CampusEvent | ChurchEvent") -> datetime | None:
        """A pending session that is still unconfirmed on its day does not happen."""
        if not self.is_pending:
            return None
        zone = ZoneInfo(event.time_zone)
        day = self.window(event)[0].astimezone(zone).date()
        return datetime.combine(day, time(), zone).astimezone(UTC)

    def has_lapsed(self, event: "CampusEvent | ChurchEvent", now: datetime) -> bool:
        cutoff = self.confirm_before(event)
        return cutoff is not None and now >= cutoff

    def window(
        self, event: "CampusEvent | ChurchEvent"
    ) -> tuple[datetime, datetime | None]:
        if self.is_primary:
            # Legacy starts and ends can have sub-minute precision.
            return event.starts_at, event.ends_at
        anchor = event.starts_at.astimezone(ZoneInfo(event.time_zone)).date()
        return self.session_time.resolve(anchor, event.time_zone, self.disambiguation)
