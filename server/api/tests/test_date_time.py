from datetime import UTC, datetime, timedelta, timezone

import pytest
from pydantic import ValidationError
from sqlalchemy import Column, MetaData, Table, create_engine, insert, select
from sqlalchemy.exc import StatementError

from app.db.utc_datetime import UTCDateTime
from app.schemas import (
    LocalDateTimeResolutionError,
    WallClockDateTime,
    ZonedDateTime,
    resolve_wall_clock,
    zoned_datetime,
)


def wall_clock(
    value: str,
    *,
    disambiguation: str | None = None,
) -> WallClockDateTime:
    return WallClockDateTime.model_validate(
        {"local": value, "disambiguation": disambiguation}
    )


def test_resolves_wall_clock_time_in_authoritative_zone() -> None:
    assert resolve_wall_clock(
        wall_clock("2026-12-20T09:00"), "America/Chicago"
    ) == datetime(2026, 12, 20, 15, tzinfo=UTC)
    assert resolve_wall_clock(
        wall_clock("2026-07-20T09:00"), "America/Chicago"
    ) == datetime(2026, 7, 20, 14, tzinfo=UTC)
    assert resolve_wall_clock(
        wall_clock("2026-12-20T09:00"), "Asia/Kathmandu"
    ) == datetime(2026, 12, 20, 3, 15, tzinfo=UTC)


def test_rejects_nonexistent_and_unresolved_ambiguous_times() -> None:
    with pytest.raises(LocalDateTimeResolutionError, match="does not exist"):
        resolve_wall_clock(
            wall_clock("2027-03-14T02:30"), "America/Chicago"
        )
    with pytest.raises(LocalDateTimeResolutionError, match="occurs twice"):
        resolve_wall_clock(
            wall_clock("2027-11-07T01:30"), "America/Chicago"
        )

    assert resolve_wall_clock(
        wall_clock("2027-11-07T01:30", disambiguation="earlier"),
        "America/Chicago",
    ) == datetime(2027, 11, 7, 6, 30, tzinfo=UTC)
    assert resolve_wall_clock(
        wall_clock("2027-11-07T01:30", disambiguation="later"),
        "America/Chicago",
    ) == datetime(2027, 11, 7, 7, 30, tzinfo=UTC)


def test_rejects_aware_wall_clock_values_and_invalid_zones() -> None:
    with pytest.raises(ValidationError):
        wall_clock("2026-12-20T09:00:00Z")
    with pytest.raises(ValueError, match="Unknown IANA timezone"):
        resolve_wall_clock(wall_clock("2026-12-20T09:00"), "Not/A_Zone")


def test_zoned_datetime_rejects_naive_values_and_normalizes_to_utc() -> None:
    zoned = ZonedDateTime(
        utc=datetime(
            2026,
            12,
            20,
            9,
            tzinfo=timezone(timedelta(hours=-6)),
        ),
        time_zone="America/Chicago",
    )

    assert zoned.utc == datetime(2026, 12, 20, 15, tzinfo=UTC)
    with pytest.raises(ValidationError):
        ZonedDateTime(
            utc=datetime(2026, 12, 20, 9),
            time_zone="America/Chicago",
        )
    with pytest.raises(ValueError, match="timezone-aware"):
        zoned_datetime(
            datetime(2026, 12, 20, 9),
            "America/Chicago",
        )


def test_utc_datetime_restores_awareness_after_sqlite_round_trip() -> None:
    engine = create_engine("sqlite://")
    metadata = MetaData()
    instants = Table(
        "instants",
        metadata,
        Column("value", UTCDateTime(), nullable=False),
    )
    metadata.create_all(engine)
    source = datetime(
        2026,
        12,
        20,
        9,
        tzinfo=timezone(timedelta(hours=-6)),
    )

    with engine.begin() as connection:
        connection.execute(insert(instants).values(value=source))
        result = connection.execute(select(instants.c.value)).scalar_one()

        assert result == datetime(2026, 12, 20, 15, tzinfo=UTC)
        with pytest.raises(StatementError, match="timezone-aware"):
            connection.execute(
                insert(instants).values(value=datetime(2026, 12, 20, 15))
            )
