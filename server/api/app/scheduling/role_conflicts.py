"""Conflicts between the roles one person holds, for Detailed ministries only."""

from dataclasses import dataclass
from datetime import datetime, timedelta

from app.schemas import SchedulingLevel


@dataclass(frozen=True)
class HeldRole:
    """One role a person holds at one event, with what the library says about it."""

    event_id: object
    role_id: object
    level: SchedulingLevel
    event_start: datetime
    event_end: datetime
    location: str | None = None
    is_primary: bool | None = None
    window_start_offset_minutes: int | None = None
    window_end_offset_minutes: int | None = None

    @property
    def window(self) -> tuple[datetime, datetime]:
        start = self.event_start + timedelta(
            minutes=self.window_start_offset_minutes or 0
        )
        end = (
            self.event_start + timedelta(minutes=self.window_end_offset_minutes)
            if self.window_end_offset_minutes is not None
            else self.event_end
        )
        return start, end


def roles_conflict(first: HeldRole, second: HeldRole) -> bool:
    """Whether one person cannot hold both roles.

    Absence means no constraint: a conflict needs both roles to belong to
    Detailed ministries, to overlap in time, and either to describe different
    locations or to both be primary.
    """
    if first.level != "detailed" or second.level != "detailed":
        return False
    first_start, first_end = first.window
    second_start, second_end = second.window
    if first_end <= second_start or second_end <= first_start:
        return False
    if first.location and second.location and first.location != second.location:
        return True
    return bool(first.is_primary and second.is_primary)


def find_conflicts(roles: list[HeldRole]) -> list[tuple[HeldRole, HeldRole]]:
    return [
        (first, second)
        for index, first in enumerate(roles)
        for second in roles[index + 1 :]
        if roles_conflict(first, second)
    ]
