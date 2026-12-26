"""Persisted session timing, independent of the HTTP representation."""

from datetime import date, datetime, time, timedelta

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.date_time import (
    LocalTimeDisambiguation,
    WallClockDateTime,
    resolve_wall_clock,
)


class SessionTime(BaseModel):
    """Local start relative to the event date, with an optional elapsed duration."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    day_offset: int = Field(default=0, strict=True)
    starts_at: time
    duration_minutes: int | None = Field(default=None, gt=0, strict=True)

    @field_validator("starts_at")
    @classmethod
    def _require_local_time(cls, value: time) -> time:
        if value.tzinfo is not None:
            raise ValueError("Use a local start time without a UTC offset.")
        return value

    def resolve(
        self,
        anchor_date: date,
        time_zone: str,
        disambiguation: LocalTimeDisambiguation | None = None,
    ) -> tuple[datetime, datetime | None]:
        """Apply calendar days before zone resolution and elapsed minutes after it."""
        try:
            local = datetime.combine(
                anchor_date + timedelta(days=self.day_offset), self.starts_at
            )
            start = resolve_wall_clock(
                WallClockDateTime(local=local, disambiguation=disambiguation), time_zone
            )
            end = (
                start + timedelta(minutes=self.duration_minutes)
                if self.duration_minutes is not None
                else None
            )
        except OverflowError as error:
            raise ValueError("Session time is outside the calendar range.") from error
        return start, end
