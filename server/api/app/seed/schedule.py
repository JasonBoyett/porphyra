"""Resolve cron-scheduled seed events into concrete dates relative to now.

Seed events describe *when* they happen rather than storing fixed timestamps, so
the committed seed file never goes stale and never needs rewriting.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from pydantic_extra_types.cron import CronStr


@dataclass(frozen=True)
class SeedEventTimes:
    starts_at: datetime
    ends_at: datetime

    def call_time(self, offset_minutes: int | None) -> datetime | None:
        if offset_minutes is None:
            return None
        return self.starts_at + timedelta(minutes=offset_minutes)


def resolve_seed_event_times(
    schedule: dict[str, Any], time_zone: str, now: datetime | None = None
) -> SeedEventTimes:
    """Pick one occurrence of a seed event's cron schedule.

    The cron expression is evaluated in the campus's local wall-clock time, so a
    10:00 service stays at 10:00 across daylight saving changes. `occurrence`
    counts from the next occurrence after `now`: 0 is the next one, -1 the one
    before it, 1 the one after it.
    """
    cron = CronStr(schedule["cron"])
    occurrence: int = schedule.get("occurrence", 0)
    local_now = (now or datetime.now(UTC)).astimezone(ZoneInfo(time_zone))

    starts_at: datetime = cron.schedule(start_date=local_now).next()
    for _ in range(abs(occurrence)):
        seeker = cron.schedule(start_date=starts_at)
        starts_at = seeker.next() if occurrence > 0 else seeker.prev()

    duration = timedelta(minutes=schedule["durationMinutes"])
    return SeedEventTimes(starts_at=starts_at, ends_at=starts_at + duration)
