from datetime import datetime

from fastapi import HTTPException, status

from app.schemas import (
    LocalDateTimeResolutionError,
    TimeZoneName,
    WallClockDateTime,
    resolve_wall_clock,
)


def resolve_wall_clock_or_422(
    value: WallClockDateTime,
    time_zone: TimeZoneName,
) -> datetime:
    try:
        return resolve_wall_clock(value, time_zone)
    except LocalDateTimeResolutionError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={"code": error.code, "message": str(error)},
        ) from error


def resolve_event_range_or_422(
    starts_at: WallClockDateTime,
    ends_at: WallClockDateTime | None,
    time_zone: TimeZoneName,
) -> tuple[datetime, datetime | None]:
    starts_at_utc = resolve_wall_clock_or_422(starts_at, time_zone)
    ends_at_utc = (
        None if ends_at is None else resolve_wall_clock_or_422(ends_at, time_zone)
    )
    if ends_at_utc is not None and ends_at_utc < starts_at_utc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "code": "end_before_start",
                "message": "The event end must not be before its start.",
            },
        )
    return starts_at_utc, ends_at_utc


def resolve_optional_time_or_422(
    value: WallClockDateTime | None, time_zone: TimeZoneName
) -> datetime | None:
    return None if value is None else resolve_wall_clock_or_422(value, time_zone)
