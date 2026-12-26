from collections.abc import Iterator
from datetime import UTC, date, datetime, time
from typing import Annotated, Literal, Self
from zoneinfo import ZoneInfo

from dateutil import rrule
from pydantic import Field, model_validator

from app.schemas import ApiModel

WEEKDAYS = ("MO", "TU", "WE", "TH", "FR", "SA", "SU")
_FREQUENCIES: dict[str, Literal[0, 1, 2, 3]] = {
    "DAILY": rrule.DAILY,
    "WEEKLY": rrule.WEEKLY,
    "MONTHLY": rrule.MONTHLY,
    "YEARLY": rrule.YEARLY,
}
Day = Annotated[str, Field(pattern=r"^(-?[1-5])?(MO|TU|WE|TH|FR|SA|SU)$")]


class Recurrence(ApiModel):
    """The supported RFC 5545 subset. Dates are inclusive campus-local dates."""

    freq: Literal["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]
    interval: int = Field(default=1, ge=1, le=100)
    byday: list[Day] = Field(default_factory=list, max_length=35)
    count: int | None = Field(default=None, ge=1, le=10000)
    until: date | None = None

    @model_validator(mode="after")
    def validate_pattern(self) -> Self:
        if self.count and self.until:
            raise ValueError("Choose either an end date or an occurrence count.")
        if self.byday and self.freq not in ("WEEKLY", "MONTHLY"):
            raise ValueError("Weekdays are supported for weekly and monthly rules.")
        if self.freq == "WEEKLY" and any(len(day) != 2 for day in self.byday):
            raise ValueError("Only monthly rules support weekday positions.")
        return self

    def occurrences(
        self, start_date: date, starts_at: time, time_zone: str, after: datetime
    ) -> Iterator[datetime]:
        zone = ZoneInfo(time_zone)
        days = [
            rrule.weekday(WEEKDAYS.index(day[-2:]), int(day[:-2]) if day[:-2] else None)
            for day in self.byday
        ]
        schedule = rrule.rrule(
            _FREQUENCIES[self.freq],
            dtstart=datetime.combine(start_date, starts_at),
            interval=self.interval,
            byweekday=days or None,
            wkst=rrule.MO,
            until=datetime.combine(self.until, time.max) if self.until else None,
        )
        # Skip nonexistent wall times and choose the first fold on fall-back days.
        seen = 0
        for local in schedule:
            instant = local.replace(tzinfo=zone).astimezone(UTC)
            if instant.astimezone(zone).replace(tzinfo=None) != local:
                continue
            seen += 1
            if self.count and seen > self.count:
                break
            if instant >= after:
                yield instant
