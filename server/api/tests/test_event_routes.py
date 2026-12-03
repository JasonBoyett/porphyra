from datetime import UTC, datetime, timedelta

import jwt
from fastapi.testclient import TestClient
from sqlmodel import Session, select

from app.config import settings
from app.db.engine import engine
from app.db.models import CampusEvent
from app.main import app


def _headers(
    subject: str = "development:dev@a244.tech",
    *,
    email: str = "dev@a244.tech",
    name: str = "Development User",
) -> dict[str, str]:
    token = jwt.encode(
        {
            "aud": settings.auth_audience,
            "email": email,
            "exp": 4_102_444_800,
            "iss": settings.auth_issuer,
            "name": name,
            "sub": subject,
        },
        settings.auth_jwt_secret,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


def _wall_clock(value: str) -> dict[str, str]:
    instant = datetime.fromisoformat(value).astimezone(UTC).replace(tzinfo=None)
    return {"local": instant.isoformat()}


def test_schedule_a_campus_event_team() -> None:
    starts_at = datetime(2026, 12, 20, 15, tzinfo=UTC).isoformat()
    with TestClient(app) as client:
        headers = _headers()
        dashboard = client.get("/api/v1/dashboard", headers=headers).json()
        church = dashboard["churches"][0]
        ministry = church["ministries"][0]
        team = ministry["teams"][0]

        event_response = client.post(
            "/api/v1/events/campus/",
            headers=headers,
            json={
                "churchId": church["id"],
                "campusId": church["campuses"][0]["id"],
                "title": "Christmas Gathering",
                "timeZone": "UTC",
                "startsAt": _wall_clock(starts_at),
            },
        )
        assert event_response.status_code == 201
        event = event_response.json()
        assert event["isStaffed"] is False

        ministry_response = client.post(
            f"/api/v1/events/campus/{event['id']}/ministries",
            headers=headers,
            json={"ministryId": ministry["id"]},
        )
        assert ministry_response.status_code == 201

        team_response = client.post(
            f"/api/v1/events/campus/ministries/{ministry_response.json()['id']}/teams",
            headers=headers,
            json={
                "teamId": team["id"],
                "callTime": _wall_clock(starts_at),
                "notes": ["Meet in the green room."],
            },
        )
        assert team_response.status_code == 201
        assert team_response.json()["notes"] == ["Meet in the green room."]
        assert team_response.json()["confirmedAt"] is None


def test_create_and_publish_campus_event_draft() -> None:
    starts_at = datetime(2026, 12, 21, 15, tzinfo=UTC).isoformat()
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]

        draft_response = client.post(
            "/api/v1/events/campus/drafts",
            headers=headers,
            json={
                "churchId": church["id"],
                "campusId": church["campuses"][0]["id"],
                "title": "Draft Christmas Gathering",
                "timeZone": "UTC",
                "startsAt": _wall_clock(starts_at),
            },
        )
        assert draft_response.status_code == 201
        draft = draft_response.json()
        assert draft["status"] == "draft"

        ministry = church["ministries"][0]
        team = ministry["teams"][0]
        structure_response = client.put(
            f"/api/v1/events/campus/drafts/{draft['id']}/structure",
            headers=headers,
            json={
                "ministries": [
                    {
                        "ministryId": ministry["id"],
                        "teamIds": [team["id"]],
                    }
                ]
            },
        )
        assert structure_response.status_code == 200

        planning = client.get(
            f"/api/v1/events/campus/{draft['id']}", headers=headers
        ).json()
        assert planning["ministries"][0]["ministryId"] == ministry["id"]
        assert planning["ministries"][0]["teams"][0]["teamId"] == team["id"]

        event_team = planning["ministries"][0]["teams"][0]
        volunteer_response = client.post(
            f"/api/v1/events/campus/{event_team['id']}/volunteers",
            headers=headers,
            json={
                "teamMembershipId": event_team["eligibleVolunteers"][0][
                    "teamMembershipId"
                ]
            },
        )
        assert volunteer_response.status_code == 409

        details_response = client.patch(
            f"/api/v1/events/campus/drafts/{draft['id']}",
            headers=headers,
            json={
                "campusId": church["campuses"][0]["id"],
                "title": "Updated Draft Christmas Gathering",
                "description": "Updated while still a draft.",
                "startsAt": _wall_clock(starts_at),
                "endsAt": None,
            },
        )
        assert details_response.status_code == 200
        assert details_response.json()["id"] == draft["id"]
        assert details_response.json()["title"] == "Updated Draft Christmas Gathering"

        events = client.get("/api/v1/events/campus/", headers=headers).json()
        assert any(event["id"] == draft["id"] for event in events)

        publish_response = client.post(
            f"/api/v1/events/campus/{draft['id']}/publish",
            headers=headers,
        )
        assert publish_response.status_code == 200
        assert publish_response.json()["id"] == draft["id"]
        assert publish_response.json()["status"] == "published"

        update_response = client.patch(
            f"/api/v1/events/campus/{draft['id']}",
            headers=headers,
            json={
                "campusId": church["campuses"][0]["id"],
                "title": "Edited Published Christmas Gathering",
                "description": "Updated after publication.",
                "startsAt": _wall_clock(starts_at),
                "endsAt": None,
            },
        )
        assert update_response.status_code == 200
        assert update_response.json()["title"] == (
            "Edited Published Christmas Gathering"
        )
        assert update_response.json()["status"] == "published"


def test_draft_visibility_requires_event_management_permission() -> None:
    starts_at = datetime(2026, 12, 22, 15, tzinfo=UTC).isoformat()
    with TestClient(app) as client:
        planner_headers = _headers()
        church = client.get(
            "/api/v1/dashboard", headers=planner_headers
        ).json()["churches"][0]
        draft_response = client.post(
            "/api/v1/events/campus/drafts",
            headers=planner_headers,
            json={
                "churchId": church["id"],
                "campusId": church["campuses"][0]["id"],
                "title": "Planner-only Draft",
                "timeZone": "UTC",
                "startsAt": _wall_clock(starts_at),
            },
        )
        assert draft_response.status_code == 201
        draft = draft_response.json()

        volunteer_headers = _headers(
            "seed:grace-harbor-church:chloe-davis",
            email="chloe-davis@grace-harbor-church.test",
            name="Chloe Davis",
        )
        volunteer_events = client.get(
            "/api/v1/events/campus/", headers=volunteer_headers
        )
        assert volunteer_events.status_code == 200
        assert all(event["id"] != draft["id"] for event in volunteer_events.json())

        planning_response = client.get(
            f"/api/v1/events/campus/{draft['id']}", headers=volunteer_headers
        )
        assert planning_response.status_code == 403

        update_response = client.patch(
            f"/api/v1/events/campus/drafts/{draft['id']}",
            headers=volunteer_headers,
            json={
                "campusId": church["campuses"][0]["id"],
                "title": "Unauthorized edit",
                "startsAt": _wall_clock(starts_at),
            },
        )
        assert update_response.status_code == 403

        publish_response = client.post(
            f"/api/v1/events/campus/{draft['id']}/publish",
            headers=volunteer_headers,
        )
        assert publish_response.status_code == 403


def test_campus_event_list_keeps_in_flight_events_and_excludes_finished_events() -> (
    None
):
    now = datetime.now(UTC)
    with TestClient(app) as client:
        headers = _headers()
        dashboard = client.get("/api/v1/dashboard", headers=headers).json()
        church = dashboard["churches"][0]
        campus = church["campuses"][0]
        in_flight_title = f"In-flight event {now.isoformat()}"
        grace_period_title = f"Grace-period event {now.isoformat()}"
        finished_title = f"Finished event {now.isoformat()}"

        response = client.post(
            "/api/v1/events/campus/",
            headers=headers,
            json={
                "churchId": church["id"],
                "campusId": campus["id"],
                "title": in_flight_title,
                "timeZone": "UTC",
                "startsAt": _wall_clock((now - timedelta(hours=12)).isoformat()),
            },
        )
        assert response.status_code == 201
        for title, ended_at in (
            (grace_period_title, now - timedelta(minutes=30)),
            (finished_title, now - timedelta(hours=2)),
        ):
            response = client.post(
                "/api/v1/events/campus/",
                headers=headers,
                json={
                    "churchId": church["id"],
                    "campusId": campus["id"],
                    "title": title,
                    "timeZone": "UTC",
                    "startsAt": _wall_clock(
                        (ended_at - timedelta(hours=1)).isoformat()
                    ),
                    "endsAt": _wall_clock(ended_at.isoformat()),
                },
            )
            assert response.status_code == 201

        events = client.get("/api/v1/events/campus/", headers=headers).json()
        titles = {event["title"] for event in events}

    assert in_flight_title in titles
    assert grace_period_title in titles
    assert finished_title not in titles
    assert "Last Sunday's Worship Service" not in titles
    with Session(engine) as db:
        previous_event = db.exec(
            select(CampusEvent).where(
                CampusEvent.title == "Last Sunday's Worship Service"
            )
        ).one()
        assert previous_event.has_ended is True
