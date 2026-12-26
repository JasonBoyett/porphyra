"""A Grace Harbor whose Sunday services and soundcheck are separate series.

The demo folds these into one weekend. Tests of service groups, role rules and
single-session events keep this simpler schedule, which the web mocks share.
"""

import json
from datetime import datetime
from pathlib import Path

from sqlmodel import Session

from app.seed.load import load_seed_data, seed_database

FIXTURE = Path(__file__).parent / "fixtures" / "standalone_services.json"


def seed_standalone_services(db: Session, *, now: datetime | None = None) -> None:
    data = load_seed_data()
    church = next(c for c in data["churches"] if c["name"] == "Grace Harbor Church")
    church.update(json.loads(FIXTURE.read_text()))
    seed_database(db, now=now, data=data)
