from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlmodel import Session, SQLModel, col, select

from app.db.engine import create_database_engine
from app.db.models import CampusEvent, CampusEventTeam, Team
from app.seed.load import load_seed_data
from app.seed.schedule import resolve_seed_event_times
from tests.standalone_services import seed_standalone_services

CHICAGO = ZoneInfo("America/Chicago")
SUNDAY_SERVICE = {"cron": "0 10 * * SUN", "durationMinutes": 75}


def test_next_occurrence_is_in_campus_local_time() -> None:
	# Wednesday 2026-12-09, 12:00 UTC.
	now = datetime(2026, 12, 9, 12, tzinfo=UTC)

	times = resolve_seed_event_times(
		{**SUNDAY_SERVICE, "occurrence": 0}, "America/Chicago", now
	)

	assert times.starts_at == datetime(2026, 12, 13, 10, tzinfo=CHICAGO)
	assert times.ends_at - times.starts_at == timedelta(minutes=75)


def test_negative_occurrence_is_the_one_before_the_next() -> None:
	now = datetime(2026, 12, 9, 12, tzinfo=UTC)

	times = resolve_seed_event_times(
		{**SUNDAY_SERVICE, "occurrence": -1}, "America/Chicago", now
	)

	assert times.starts_at == datetime(2026, 12, 6, 10, tzinfo=CHICAGO)


def test_local_start_time_holds_across_daylight_saving() -> None:
	# Daylight saving starts in Chicago on 2026-03-08.
	now = datetime(2026, 3, 4, 12, tzinfo=UTC)

	before = resolve_seed_event_times(
		{**SUNDAY_SERVICE, "occurrence": -1}, "America/Chicago", now
	)
	after = resolve_seed_event_times(
		{**SUNDAY_SERVICE, "occurrence": 0}, "America/Chicago", now
	)

	assert before.starts_at.astimezone(UTC).hour == 16
	assert after.starts_at.astimezone(UTC).hour == 15
	assert before.starts_at.astimezone(CHICAGO).hour == 10
	assert after.starts_at.astimezone(CHICAGO).hour == 10


def test_call_time_is_an_offset_from_the_start() -> None:
	now = datetime(2026, 12, 9, 12, tzinfo=UTC)
	times = resolve_seed_event_times(SUNDAY_SERVICE, "America/Chicago", now)

	assert times.call_time(-90) == datetime(2026, 12, 13, 8, 30, tzinfo=CHICAGO)
	assert times.call_time(None) is None


def test_every_seed_event_schedule_resolves() -> None:
	for church in load_seed_data()["churches"]:
		for event in church.get("campusEvents", []):
			resolve_seed_event_times(event["schedule"], "UTC")


def test_reseeding_rolls_existing_events_forward_without_duplicates() -> None:
	engine = create_database_engine("sqlite://")
	SQLModel.metadata.create_all(engine)
	first_seed = datetime(2026, 12, 9, 12, tzinfo=UTC)
	week_later = first_seed + timedelta(weeks=1)

	with Session(engine) as db:
		seed_standalone_services(db, now=first_seed)
		seed_standalone_services(db, now=week_later)

		events = {
			event.title: event for event in db.exec(select(CampusEvent)).all()
		}
		band = db.exec(
			select(CampusEventTeam).join(Team).where(
					Team.name == "Band",
					col(CampusEventTeam.team_template_id).is_(None),
				)
		).one()

	assert set(events) == {
		"Sunday Worship Service",
		"Last Sunday's Worship Service",
		"Weekend Services",
	}
	upcoming = events["Sunday Worship Service"]
	previous = events["Last Sunday's Worship Service"]
	assert as_utc(upcoming.starts_at) == datetime(2026, 12, 20, 16, tzinfo=UTC)
	assert as_utc(previous.starts_at) == datetime(2026, 12, 13, 16, tzinfo=UTC)
	assert band.call_time is not None
	assert as_utc(band.call_time) == datetime(2026, 12, 20, 14, 30, tzinfo=UTC)


def as_utc(stored: datetime) -> datetime:
	# SQLite drops tzinfo; stored values are naive UTC.
	return stored.replace(tzinfo=UTC)
