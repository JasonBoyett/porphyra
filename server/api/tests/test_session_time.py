"""Pure calendar conversions. No test here consults the clock."""

from datetime import UTC, date, datetime, time, timedelta

import pytest
from pydantic import ValidationError

from app.db.schemas import SessionTime
from app.schemas import LocalDateTimeResolutionError

ZONE = "America/Chicago"


def test_storage_shape_and_optional_end() -> None:
    timing = SessionTime.model_validate({"starts_at": "09:30"})
    assert timing.model_dump(mode="json") == {
        "day_offset": 0,
        "starts_at": "09:30:00",
        "duration_minutes": None,
    }
    assert timing.resolve(date(2028, 2, 29), ZONE) == (
        datetime(2028, 2, 29, 15, 30, tzinfo=UTC),
        None,
    )


@pytest.mark.parametrize(
    ("anchor", "friday", "tuesday"),
    [
        (date(2026, 3, 8), datetime(2026, 3, 7, 1), datetime(2026, 3, 11, 0)),
        (date(2026, 11, 1), datetime(2026, 10, 31, 0), datetime(2026, 11, 4, 1)),
    ],
)
def test_local_rehearsal_and_debrief_across_dst(anchor, friday, tuesday) -> None:
    for offset, expected in [(-2, friday), (2, tuesday)]:
        timing = SessionTime(day_offset=offset, starts_at=time(19), duration_minutes=90)
        start, end = timing.resolve(anchor, ZONE)
        assert start == expected.replace(tzinfo=UTC)
        assert end == start + timedelta(minutes=90)


def test_clock_gap_and_fold_and_elapsed_duration() -> None:
    with pytest.raises(LocalDateTimeResolutionError, match="does not exist"):
        SessionTime(starts_at=time(2, 30)).resolve(date(2026, 3, 8), ZONE)

    timing = SessionTime(starts_at=time(1, 30), duration_minutes=60)
    anchor = date(2026, 11, 1)
    with pytest.raises(LocalDateTimeResolutionError, match="occurs twice"):
        timing.resolve(anchor, ZONE)
    early, end = timing.resolve(anchor, ZONE, "earlier")
    late, _ = timing.resolve(anchor, ZONE, "later")
    assert late == end == early + timedelta(hours=1)


@pytest.mark.parametrize(
    "invalid",
    [
        {"starts_at": "12:00Z"},
        {"starts_at": "12:00+04:00"},
        {"duration_minutes": 0},
        {"duration_minutes": -60},
        {"day_offset": True},
        {"day_offset": 0.5},
        {"dayOffset": 2},
    ],
)
def test_invalid_stored_values_are_rejected(invalid) -> None:
    with pytest.raises(ValidationError):
        SessionTime.model_validate({"starts_at": "12:00", **invalid})
