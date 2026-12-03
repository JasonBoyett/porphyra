from datetime import UTC, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AfterValidator, AwareDatetime, NaiveDatetime, field_validator

from app.schemas.base import ApiModel


def _validate_time_zone(value: str) -> str:
    try:
        ZoneInfo(value)
    except (ValueError, ZoneInfoNotFoundError) as error:
        raise ValueError(f"Unknown IANA timezone: {value}") from error
    return value


TimeZoneName = Annotated[str, AfterValidator(_validate_time_zone)]
LocalTimeDisambiguation = Literal["earlier", "later"]


class WallClockDateTime(ApiModel):
    """A local calendar value that has not yet been resolved to an instant."""

    local: NaiveDatetime
    disambiguation: LocalTimeDisambiguation | None = None


class ZonedDateTime(ApiModel):
    """A UTC instant paired with the authoritative IANA scheduling timezone."""

    utc: AwareDatetime
    time_zone: TimeZoneName

    @field_validator("utc")
    @classmethod
    def _normalize_utc(cls, value: datetime) -> datetime:
        return value.astimezone(UTC)


class LocalDateTimeResolutionError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def resolve_wall_clock(value: WallClockDateTime, time_zone: TimeZoneName) -> datetime:
    """Resolve a local calendar value, rejecting DST gaps and unresolved folds."""

    zone = ZoneInfo(_validate_time_zone(time_zone))
    candidates: list[datetime] = []
    for fold in (0, 1):
        candidate = value.local.replace(tzinfo=zone, fold=fold).astimezone(UTC)
        round_trip = candidate.astimezone(zone)
        if (
            round_trip.replace(tzinfo=None) == value.local
            and candidate not in candidates
        ):
            candidates.append(candidate)

    if not candidates:
        raise LocalDateTimeResolutionError(
            "nonexistent_local_time",
            f"{value.local.isoformat()} does not exist in {time_zone} "
            "because of a clock change.",
        )
    if len(candidates) == 1:
        return candidates[0]
    if value.disambiguation is None:
        raise LocalDateTimeResolutionError(
            "ambiguous_local_time",
            f"{value.local.isoformat()} occurs twice in {time_zone}; "
            "choose earlier or later.",
        )
    return min(candidates) if value.disambiguation == "earlier" else max(candidates)


def zoned_datetime(instant: datetime, time_zone: TimeZoneName) -> ZonedDateTime:
    if instant.tzinfo is None:
        raise ValueError("Zoned datetime instants must be timezone-aware.")
    return ZonedDateTime(utc=instant.astimezone(UTC), time_zone=time_zone)
