from datetime import UTC, datetime

from sqlmodel import Session, SQLModel, select

from app.db.engine import create_database_engine
from app.db.models import CampusEvent, TeamTemplate
from app.seed.load import seed_database


def _weekends(db: Session) -> list[CampusEvent]:
    return list(
        db.exec(select(CampusEvent).where(CampusEvent.title == "Weekend Services"))
    )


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
            assert len(db.exec(select(TeamTemplate)).all()) == 3
            assert all(
                row.team_template_id and row.role_data.root
                for session in event.sessions
                for row in session.campus_teams
            )

            seed_database(db, now=datetime(2026, 12, 22, 12, tzinfo=UTC))
            assert len(_weekends(db)) == 2
    finally:
        engine.dispose()
