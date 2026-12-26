from datetime import UTC, datetime
from uuid import UUID

import pytest
from fastapi import HTTPException
from sqlmodel import Session, SQLModel, select

from app.api.v1.churches.routes import (
    create_campus,
    create_ministry,
    create_team,
    delete_ministry,
    delete_team,
    get_team,
    rename_ministry,
    rename_team,
)
from app.api.v1.churches.schemas import (
    CreateCampusRequest,
    CreateMinistryRequest,
    CreateTeamRequest,
    RenameRequest,
)
from app.api.v1.dashboard.get import get_dashboard
from app.db.engine import create_database_engine
from app.db.models import Campus, Church, Ministry, Team, User
from app.seed.load import seed_database


def _now() -> datetime:
    return datetime.now(UTC)


def _db() -> Session:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    db = Session(engine)
    seed_database(db)
    return db


def _setup(db: Session) -> tuple[User, Church]:
    admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
    church = db.exec(select(Church).where(Church.name == "Grace Harbor Church")).one()
    return admin, church


def test_a_campus_can_be_added_later_and_names_must_stay_unique() -> None:
    with _db() as db:
        admin, church = _setup(db)
        before = len(church.campuses)

        created = create_campus(
            church.id,
            CreateCampusRequest(name="Northside", time_zone="America/Denver"),
            db,
            admin,
            now=_now(),
        )

        assert created.name == "Northside"
        assert created.location.time_zone == "America/Denver"
        db.refresh(church)
        assert len(church.campuses) == before + 1
        with pytest.raises(HTTPException) as duplicate:
            create_campus(
                church.id, CreateCampusRequest(name="northside"), db, admin, now=_now()
            )
        assert duplicate.value.status_code == 409


def test_ministries_and_teams_can_be_renamed_without_colliding() -> None:
    with _db() as db:
        admin, church = _setup(db)
        music = db.exec(select(Ministry).where(Ministry.name == "Music")).one()
        band = db.exec(select(Team).where(Team.name == "Band")).one()

        assert (
            rename_ministry(
                church.id, music.id, RenameRequest(name="Worship Arts"), db, admin
            ).name
            == "Worship Arts"
        )
        with pytest.raises(HTTPException) as clash:
            rename_ministry(church.id, music.id, RenameRequest(name="kids"), db, admin)
        assert clash.value.status_code == 409

        assert (
            rename_team(
                church.id, band.id, RenameRequest(name="Live Band"), db, admin
            ).name
            == "Live Band"
        )
        with pytest.raises(HTTPException) as team_clash:
            rename_team(church.id, band.id, RenameRequest(name="choir"), db, admin)
        assert team_clash.value.status_code == 409


def test_teams_and_ministries_in_use_cannot_be_deleted_but_empty_ones_can() -> None:
    with _db() as db:
        admin, church = _setup(db)
        music = db.exec(select(Ministry).where(Ministry.name == "Music")).one()
        band = db.exec(select(Team).where(Team.name == "Band")).one()

        with pytest.raises(HTTPException) as busy_team:
            delete_team(church.id, band.id, db, admin)
        assert busy_team.value.status_code == 409
        detail = busy_team.value.detail
        assert detail["code"] == "team_in_use"  # type: ignore[index]
        assert detail["members"] > 0 and detail["series"] > 0  # type: ignore[index]

        with pytest.raises(HTTPException) as busy_ministry:
            delete_ministry(church.id, music.id, db, admin)
        assert busy_ministry.value.detail["code"] == "ministry_in_use"  # type: ignore[index]

        fresh = create_ministry(
            church.id, CreateMinistryRequest(name="Media"), db, admin
        )
        team = create_team(
            church.id, fresh.id, CreateTeamRequest(name="Livestream"), db, admin
        )
        # A new ministry that has a team is still in use until the team goes.
        with pytest.raises(HTTPException):
            delete_ministry(church.id, fresh.id, db, admin)
        delete_team(church.id, team.id, db, admin)
        delete_ministry(church.id, fresh.id, db, admin)
        assert db.get(Ministry, fresh.id) is None


def test_a_team_page_lists_members_and_what_the_team_is_attached_to() -> None:
    with _db() as db:
        admin, church = _setup(db)
        toddlers = db.exec(select(Team).where(Team.name == "Toddlers")).one()

        detail = get_team(church.id, toddlers.id, db, admin, now=_now())

        assert (detail.name, detail.ministry_name) == ("Toddlers", "Kids")
        assert len(detail.members) == 9
        assert detail.requirement_count == 1
        # Xavier's background check is still open, so he is flagged.
        flagged = {m.name for m in detail.members if m.requirements_unmet}
        assert flagged == {"Xavier Young"}
        assert detail.planned_event_count > 0

        with pytest.raises(HTTPException) as unknown:
            get_team(church.id, UUID(int=1), db, admin, now=_now())
        assert unknown.value.status_code == 404


def test_the_dashboard_carries_what_the_overview_pages_need() -> None:
    with _db() as db:
        admin, church = _setup(db)

        dashboard = get_dashboard(admin, db)

        mine = next(item for item in dashboard.churches if item.name == church.name)
        assert sum(1 for campus in mine.campuses if campus.is_primary) == 1
        assert {campus.campus_type for campus in mine.campuses} >= {"physical"}
        team = next(
            team
            for ministry in mine.ministries
            for team in ministry.teams
            if team.name == "Toddlers"
        )
        assert team.member_count == 9
        assert db.exec(select(Campus)).all()
