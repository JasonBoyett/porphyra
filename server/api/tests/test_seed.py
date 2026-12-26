from typing import get_args
from zoneinfo import ZoneInfo

from sqlmodel import Session, SQLModel, col, select

from app.db.engine import create_database_engine
from app.db.models import (
    Campus,
    CampusEvent,
    Church,
    ChurchMembership,
    RecurringEvent,
    User,
)
from app.permissions import action_is_permitted
from app.schemas import CampusType
from app.seed.load import load_seed_data, seed_database


def test_seeded_campuses_keep_their_locations() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            seed_database(db)
            campuses = {campus.name: campus for campus in db.exec(select(Campus)).all()}
            online = campuses["Grace Harbor Online"]
            international = campuses["Harbor Ministry Centre"]
            assert online.address_line_1 is None
            assert online.city is None
            assert online.region is None
            assert online.postal_code is None
            assert online.country_code is None
            assert international.country_code == "CA"
            assert international.time_zone == "America/Toronto"
            assert all(ZoneInfo(campus.time_zone) for campus in campuses.values())
    finally:
        SQLModel.metadata.drop_all(engine)
        engine.dispose()


def test_seed_data_covers_church_and_campus_onboarding_shapes() -> None:
    data = load_seed_data()
    churches = {church["name"]: church for church in data["churches"]}

    grace = churches["Grace Harbor Church"]
    riverstone = churches["Riverstone Community Church"]
    new_mercies = churches["New Mercies Fellowship"]

    assert grace["primaryCampus"] == "Downtown"
    assert len(grace["campuses"]) > 1
    assert len(riverstone["campuses"]) == 1
    assert len(new_mercies["campuses"]) == 2
    assert {campus["type"] for campus in grace["campuses"]} == {
        "PHYSICAL",
        "ONLINE",
        "ADMINISTRATIVE",
        "MINISTRY_CENTER",
    }
    assert {campus["type"] for campus in new_mercies["campuses"]} == {"ONLINE"}
    assert new_mercies["primaryCampus"] == "New Mercies Online"

    online = next(campus for campus in grace["campuses"] if campus["type"] == "ONLINE")
    international = next(
        campus
        for campus in grace["campuses"]
        if campus["name"] == "Harbor Ministry Centre"
    )
    assert set(online["location"]) == {"timeZone"}
    assert international["location"]["countryCode"] == "CA"
    assert international["location"]["timeZone"] == "America/Toronto"

    for church in data["churches"]:
        assert church["recurringEvents"]
        for item in church["recurringEvents"]:
            assert item["campus"] in {c["name"] for c in church["campuses"]}


def test_seed_persists_campus_types_and_primary_campuses_idempotently() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            seed_database(db)
            seed_database(db)
            churches = db.exec(select(Church)).all()
            campuses = db.exec(select(Campus)).all()
            campuses_by_name = {campus.name: campus for campus in campuses}

            assert {campus.campus_type for campus in campuses} == set(
                get_args(CampusType)
            )
            for church in churches:
                assert church.primary_campus_id is not None
                assert (
                    campuses_by_name[
                        next(
                            item["primaryCampus"]
                            for item in load_seed_data()["churches"]
                            if item["name"] == church.name
                        )
                    ].id
                    == church.primary_campus_id
                )

            services = db.exec(select(RecurringEvent)).all()
            assert len(services) == 9
            assert any(s.recurrence["byday"] == ["1TH"] for s in services)
            assert any(s.recurrence["interval"] == 2 for s in services)
            assert all(s.teams or s.session_template_id for s in services)
            versioned = [s for s in services if s.revision > 1]
            assert versioned
            stale = db.exec(
                select(CampusEvent).where(
                    col(CampusEvent.recurring_event_id).is_not(None)
                )
            ).all()
            # Seeded plans lag the series so the sync review is visible in development.
            assert any(
                e.series_revision is not None
                and any(
                    e.recurring_event_id == s.id and e.series_revision < s.revision
                    for s in versioned
                )
                for e in stale
            )
    finally:
        SQLModel.metadata.drop_all(engine)
        engine.dispose()


def test_each_seeded_church_has_a_full_volunteer_roster() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            seed_database(db)
            churches = db.exec(select(Church)).all()

            assert len(churches) == 3
            for church in churches:
                memberships = db.exec(
                    select(ChurchMembership).where(
                        ChurchMembership.church_id == church.id
                    )
                ).all()
                assert len(memberships) == 25
    finally:
        SQLModel.metadata.drop_all(engine)
        engine.dispose()


def test_seeded_roles_exercise_church_campus_and_team_scopes() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            seed_database(db)
            church = db.exec(
                select(Church).where(Church.name == "Grace Harbor Church")
            ).one()
            downtown = next(
                campus for campus in church.campuses if campus.name == "Downtown"
            )
            eastside = next(
                campus for campus in church.campuses if campus.name == "Eastside"
            )
            amelia = db.exec(select(User).where(User.name == "Amelia Brooks")).one()
            membership = db.exec(
                select(ChurchMembership).where(
                    ChurchMembership.user_id == amelia.id,
                    ChurchMembership.church_id == church.id,
                )
            ).one()

            assert action_is_permitted(
                membership,
                db,
                action="schedule.manage",
                church_id=church.id,
                campus_id=downtown.id,
            )
            assert not action_is_permitted(
                membership,
                db,
                action="schedule.manage",
                church_id=church.id,
                campus_id=eastside.id,
            )
    finally:
        SQLModel.metadata.drop_all(engine)
        engine.dispose()
