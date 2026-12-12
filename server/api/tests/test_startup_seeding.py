import asyncio

import pytest
from sqlmodel import Session, select

import app.main as main
from app.config import settings
from app.db.engine import create_database_engine
from app.db.models import Church, ChurchMembership, User


def _run_lifespan(monkeypatch: pytest.MonkeyPatch, environment: str):
	engine = create_database_engine("sqlite://")
	monkeypatch.setattr(main, "engine", engine)
	monkeypatch.setattr(main, "maintain_seed_dates", lambda: None)
	monkeypatch.setattr(settings, "environment", environment)

	async def start_and_stop() -> None:
		async with main.lifespan(main.app):
			pass

	asyncio.run(start_and_stop())
	return engine


@pytest.mark.parametrize("environment", ["production", "staging", "test"])
def test_startup_outside_development_creates_no_seed_records(
	monkeypatch: pytest.MonkeyPatch, environment: str
) -> None:
	engine = _run_lifespan(monkeypatch, environment)

	with Session(engine) as db:
		assert db.exec(select(Church)).all() == []
		assert db.exec(select(User)).all() == []
		assert db.exec(select(ChurchMembership)).all() == []


def test_startup_in_development_seeds_demo_data(
	monkeypatch: pytest.MonkeyPatch,
) -> None:
	engine = _run_lifespan(monkeypatch, "development")

	with Session(engine) as db:
		assert db.exec(select(Church)).all() != []
