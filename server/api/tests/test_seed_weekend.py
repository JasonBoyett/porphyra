from datetime import UTC, datetime

from sqlmodel import Session, SQLModel, select

from app.db.engine import create_database_engine
from app.db.models import CampusEvent, RecurringEvent, TeamTemplate, User
from app.seed.load import seed_database
from tests.standalone_services import seed_standalone_services


def _weekends(db: Session, title: str = "Weekend Services") -> list[CampusEvent]:
    return list(db.exec(select(CampusEvent).where(CampusEvent.title == title)))


def test_seeded_weekend_has_two_crews_and_shared_templates() -> None:
    # The clock is passed in, so these dates never go stale.
    now = datetime(2026, 12, 16, 12, tzinfo=UTC)
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            seed_database(db, now=now)
            seed_database(db, now=now)

            (event,) = _weekends(db)
            assert event.starts_at == datetime(2026, 12, 20, 15, 30, tzinfo=UTC)
            assert len(event.sessions) == 6
            bands = {
                session.name: [
                    row for row in session.campus_teams if row.team.name == "Band"
                ]
                for session in event.sessions
            }
            # Morning and evening each bring their own band to the sound check.
            assert len({row.shift_id for row in bands["Sound check"]}) == 2
            assert len(bands["Worship service"]) == 1
            # Both campuses share the band and kids setups.
            assert len(db.exec(select(TeamTemplate)).all()) == 5
            assert all(
                row.team_template_id and row.role_data.root
                for session in event.sessions
                for row in session.campus_teams
            )

            seed_database(db, now=datetime(2026, 12, 22, 12, tzinfo=UTC))
            assert len(_weekends(db)) == 2
    finally:
        engine.dispose()


def test_seeded_downtown_weekend_gathers_its_services_and_answers() -> None:
    now = datetime(2026, 12, 16, 12, tzinfo=UTC)
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            seed_database(db, now=now)
            seed_database(db, now=now)

            (event,) = _weekends(db, "Weekend Worship")
            assert sorted(
                ((item.name, item.window(event)[0]) for item in event.sessions),
                key=lambda item: item[1],
            ) == [
                ("Sound check", datetime(2026, 12, 19, 0, 30, tzinfo=UTC)),
                ("Sunrise service", datetime(2026, 12, 20, 14, tzinfo=UTC)),
                ("Worship service", datetime(2026, 12, 20, 16, tzinfo=UTC)),
                ("Worship service", datetime(2026, 12, 20, 18, tzinfo=UTC)),
            ]
            bands = [
                row
                for session in event.sessions
                for row in session.campus_teams
                if row.team.name == "Band" and session.name != "Sunrise service"
            ]
            # One answer covers the sound check and both services.
            assert len(bands) == 3
            for row in bands:
                assert [
                    item.team_membership.church_membership.user.name
                    for item in row.volunteers
                ] == ["Olivia Parker"]
                assert sorted(
                    (item.role_name, item.status) for item in row.volunteer_requests
                ) == [
                    ("Keys", "pending"),
                    ("Keys", "rejected"),
                    ("Sound", "pending"),
                    ("Worship leader", "accepted"),
                ]
            planner = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
            assert all(
                planner.id not in role.scheduled_users
                for session in event.sessions
                for row in session.campus_teams
                for role in row.role_data.root.values()
            )
    finally:
        engine.dispose()


def test_a_weekend_retires_the_separate_services_it_replaces_once() -> None:
    now = datetime(2026, 12, 16, 12, tzinfo=UTC)
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            seed_standalone_services(db, now=now)
            (service,) = _weekends(db, "Sunday Worship Service")
            soundcheck = db.exec(
                select(RecurringEvent).where(
                    RecurringEvent.title == "Friday soundcheck"
                )
            ).one()
            assert (service.status, soundcheck.is_active) == ("published", True)

            seed_database(db, now=now)
            assert (service.status, soundcheck.is_active) == ("cancelled", False)
            assert len(_weekends(db, "Weekend Worship")) == 1

            # Someone who brings the old series back keeps it.
            soundcheck.is_active = True
            db.add(soundcheck)
            db.commit()
            seed_database(db, now=now)
            assert soundcheck.is_active
    finally:
        engine.dispose()
