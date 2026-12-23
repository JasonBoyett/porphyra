"""Exercise the migration against the previous Alembic schema, without ORM defaults."""

from datetime import datetime
from pathlib import Path
from uuid import uuid4

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config

from app.config import settings
from app.db.engine import create_database_engine


def test_migration_keeps_teams_assignments_and_responses(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    url = f"sqlite:///{tmp_path / 'sessions.sqlite3'}"
    monkeypatch.setattr(settings, "database_url", url)
    config = Config()
    config.set_main_option(
        "script_location", str(Path(__file__).parents[1] / "migrations")
    )
    command.upgrade(config, "fa04de315c82")
    engine = create_database_engine(url)
    # Pure historical input, a UTC instant in the second Chicago 01:30 hour.
    start = datetime(2027, 11, 7, 7, 30)
    call = start.replace(hour=6)

    with engine.begin() as db:
        tables = sa.MetaData()
        tables.reflect(db)

        def insert(table: str, **fields: object) -> str:
            key = uuid4().hex
            db.execute(
                tables.tables[table].insert().values(id=key, created_at=start, **fields)
            )
            return key

        church = insert("church", name="Grace", description="")
        campus = insert("campus", name="Main", church_id=church)
        ministry = insert("ministry", name="Worship", church_id=church)
        team = insert("team", name="Band", ministry_id=ministry)
        user = insert("user", name="Alex", email="alex@example.org", auth_id="alex")
        member = insert("churchmembership", user_id=user, church_id=church)
        person = insert(
            "teammembership", church_membership_id=member, team_id=team, notes=[]
        )
        fields = dict(
            church_id=church,
            title="Gathering",
            description="",
            starts_at=start,
            time_zone="America/Chicago",
        )
        insert("churchevent", **fields)
        event = insert(
            "campusevent",
            **fields,
            campus_id=campus,
            ends_at=start.replace(hour=9, minute=0),
        )
        plan = insert(
            "campuseventministry", campus_event_id=event, ministry_id=ministry
        )
        roster = insert(
            "campuseventteam",
            campus_event_ministry_id=plan,
            team_id=team,
            notes=[],
            call_time=call,
        )
        assignment = insert(
            "campuseventteamvolunteer",
            campus_event_team_id=roster,
            team_membership_id=person,
        )
        request = insert(
            "volunteerrequest",
            campus_event_team_id=roster,
            team_membership_id=person,
            status="accepted",
        )

    command.upgrade(config, "f8c1a2e6d493")
    with engine.connect() as db:
        assert db.exec_driver_sql("PRAGMA foreign_key_check").all() == []
        sessions = sa.Table("eventsession", sa.MetaData(), autoload_with=db)
        rows = db.execute(sa.select(sessions)).mappings().all()
        assert len(rows) == 2
        assert all(row["is_primary"] and not row["is_public"] for row in rows)
        primary = next(row for row in rows if row["campus_event_id"] == event)
        assert primary["disambiguation"] == "later"
        assert primary["timing"] == {
            "starts_at": "01:30:00",
            "duration_minutes": 90,
            "day_offset": 0,
        }
        other = next(row for row in rows if row["church_event_id"])
        assert other["timing"]["duration_minutes"] is None
        team_row = sa.Table("campuseventteam", sa.MetaData(), autoload_with=db)
        migrated = db.execute(sa.select(team_row)).mappings().one()
        assert migrated["id"] == roster and migrated["call_time"] == call
        assert migrated["session_id"] == primary["id"]
        assert (
            db.exec_driver_sql("SELECT id FROM campuseventteamvolunteer").scalar_one()
            == assignment
        )
        assert db.exec_driver_sql("SELECT id, status FROM volunteerrequest").one() == (
            request,
            "accepted",
        )
    engine.dispose()
