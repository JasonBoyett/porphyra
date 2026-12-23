from datetime import UTC, datetime

from sqlmodel import Session, SQLModel, select

from app.api.v1.churches.routes import create_campus
from app.api.v1.churches.schemas import CreateCampusRequest
from app.api.v1.dashboard.get import get_dashboard
from app.db.engine import create_database_engine
from app.db.models import Church, User
from app.seed.load import seed_database


def _now() -> datetime:
    return datetime.now(UTC)


def _db() -> Session:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    db = Session(engine)
    seed_database(db)
    return db


def _campuses(db: Session, admin: User, church: Church):
    return next(
        item for item in get_dashboard(admin, db).churches if item.id == church.id
    ).campuses


def test_every_campus_gets_a_distinct_stable_generated_image() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        church = db.exec(
            select(Church).where(Church.name == "Grace Harbor Church")
        ).one()

        urls = [campus.avatar_url for campus in _campuses(db, admin, church)]

        assert len(urls) > 1 and len(set(urls)) == len(urls)
        assert all(url.startswith("https://api.dicebear.com/") for url in urls)
        assert all("/landscape/" in url for url in urls)
        assert urls == [campus.avatar_url for campus in _campuses(db, admin, church)]


def test_a_new_campus_gets_its_own_generated_image_and_keeps_it_on_rename() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        church = db.exec(
            select(Church).where(Church.name == "Grace Harbor Church")
        ).one()

        created = create_campus(
            church.id,
            CreateCampusRequest(name="Northside"),
            db,
            admin,
            now=_now(),
        )

        assert created.avatar_url.startswith("https://api.dicebear.com/")
        assert created.avatar_url == next(
            campus.avatar_url
            for campus in _campuses(db, admin, church)
            if campus.id == created.id
        )
