"""Patterns the church sets for every campus, and gatherings shared by all."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app

RECURRING = "/api/v1/events/recurring"


def _headers() -> dict[str, str]:
    token = jwt.encode(
        {
            "aud": settings.auth_audience,
            "email": "dev@a244.tech",
            "exp": 4_102_444_800,
            "iss": settings.auth_issuer,
            "name": "Development User",
            "sub": "development:dev@a244.tech",
        },
        settings.auth_jwt_secret,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        test_client.headers.update(_headers())
        yield test_client


def _church(client: TestClient) -> dict:
    return client.get("/api/v1/dashboard").json()["churches"][0]


def _fields(title: str) -> dict:
    day = datetime.now(UTC).date() + timedelta(days=7)
    return {
        "title": title,
        "startDate": day.isoformat(),
        "startsAt": "10:00",
        "teams": [],
        "recurrence": {"freq": "WEEKLY", "interval": 1},
    }


def _following(client: TestClient, church_id: str, series_id: str) -> list[dict]:
    schedule = client.get(f"{RECURRING}/{church_id}").json()
    return [item for item in schedule["series"] if item["churchSeriesId"] == series_id]


def test_a_church_series_reaches_every_campus_and_stays_linked(client) -> None:
    church = _church(client)
    url = f"{RECURRING}/church/{church['id']}"
    created = client.post(url, json=_fields("Sunday service"))
    assert created.status_code == 200, created.text
    series = created.json()

    copies = _following(client, church["id"], series["id"])
    assert {item["campusId"] for item in copies} == {
        campus["id"] for campus in church["campuses"]
    }

    edit = {
        **_fields("Sunday gathering"),
        "id": series["id"],
        "expectedRevision": series["revision"],
    }
    assert client.post(url, json=edit).status_code == 200
    assert client.post(url, json=edit).status_code == 409
    copies = _following(client, church["id"], series["id"])
    assert {item["title"] for item in copies} == {"Sunday gathering"}
    assert {item["revision"] for item in copies} == {2}

    local = client.patch(
        f"{RECURRING}/{copies[0]['id']}",
        json={
            **_fields("Our own thing"),
            "campusId": copies[0]["campusId"],
            "expectedRevision": copies[0]["revision"],
        },
    )
    assert local.status_code == 409, local.text


def test_a_new_campus_follows_the_church_series(client) -> None:
    church = _church(client)
    series = client.post(
        f"{RECURRING}/church/{church['id']}", json=_fields("Prayer night")
    ).json()

    campus = client.post(
        f"/api/v1/churches/{church['id']}/campuses",
        json={"name": "Lakeside", "campusType": "online", "timeZone": "UTC"},
    )

    assert campus.status_code == 201, campus.text
    copies = _following(client, church["id"], series["id"])
    assert campus.json()["id"] in {item["campusId"] for item in copies}


def test_a_shared_gathering_is_one_date_for_the_whole_church(client) -> None:
    church = _church(client)
    host = church["campuses"][0]["id"]
    created = client.post(
        f"{RECURRING}/",
        json={**_fields("Church picnic"), "campusId": host, "isChurchWide": True},
    )
    assert created.status_code == 200, created.text
    start = datetime.now(UTC)
    calendar = client.get(
        f"/api/v1/events/calendar/{church['id']}",
        params={
            "range_start": start.isoformat(),
            "range_end": (start + timedelta(days=10)).isoformat(),
        },
    ).json()

    [date] = [
        item for item in calendar["openDates"] if item["title"] == "Church picnic"
    ]
    assert date["isChurchWide"] is True

    saved = client.post(
        f"{RECURRING}/{created.json()['id']}/occurrences",
        json={"status": "published", "originalOccurrenceAt": date["startsAt"]},
    )
    assert saved.status_code == 201, saved.text
    [listed] = [
        item
        for item in client.get("/api/v1/events/campus/").json()
        if item["id"] == saved.json()["id"]
    ]
    assert listed["isChurchWide"] is True

    # Tests share a database, and everyone would otherwise keep seeing this.
    series = created.json()
    stopped = client.patch(
        f"{RECURRING}/{series['id']}",
        json={
            **_fields("Church picnic"),
            "campusId": host,
            "isChurchWide": True,
            "isActive": False,
            "expectedRevision": series["revision"],
        },
    )
    assert stopped.status_code == 200, stopped.text


def test_a_campus_can_keep_its_own_template(client) -> None:
    church = _church(client)
    templates = "/api/v1/events/session-templates"
    early = client.post(
        f"{templates}/{church['id']}",
        json={"name": "Early", "sessions": [{"name": "Early", "localStart": "08:00"}]},
    ).json()
    url = f"{RECURRING}/church/{church['id']}"
    series = client.post(url, json=_fields("Communion")).json()
    client.post(
        f"/api/v1/churches/{church['id']}/campuses",
        json={"name": "Hillside", "campusType": "online", "timeZone": "UTC"},
    )
    first, second = _following(client, church["id"], series["id"])[:2]

    chosen = client.put(
        f"{templates}/series/{first['id']}", json={"templateId": early["id"]}
    )
    assert chosen.status_code == 200, chosen.text

    edited = client.post(
        url,
        json={
            **_fields("Holy communion"),
            "id": series["id"],
            "expectedRevision": series["revision"],
        },
    )
    assert edited.status_code == 200, edited.text
    copies = {
        item["id"]: item for item in _following(client, church["id"], series["id"])
    }
    assert copies[first["id"]]["startsAt"] == "08:00:00"
    assert copies[first["id"]]["hasOwnTemplate"] is True
    assert copies[first["id"]]["title"] == "Holy communion"
    assert copies[second["id"]]["startsAt"] == "10:00:00"

    back = client.put(f"{templates}/series/{first['id']}", json={"templateId": None})
    assert back.status_code == 200, back.text
    copy = next(
        item
        for item in _following(client, church["id"], series["id"])
        if item["id"] == first["id"]
    )
    assert copy["hasOwnTemplate"] is False
    assert copy["startsAt"] == "10:00:00"


def test_a_church_series_takes_its_times_from_its_template(client) -> None:
    church = _church(client)
    template = client.post(
        f"/api/v1/events/session-templates/{church['id']}",
        json={"name": "Vigil", "sessions": [{"name": "Vigil", "localStart": "21:00"}]},
    ).json()

    created = client.post(
        f"{RECURRING}/church/{church['id']}",
        json={**_fields("Vigil"), "sessionTemplateId": template["id"]},
    )

    assert created.status_code == 200, created.text
    copies = _following(client, church["id"], created.json()["id"])
    assert {item["startsAt"] for item in copies} == {"21:00:00"}
