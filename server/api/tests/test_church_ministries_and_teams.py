from uuid import uuid4

import jwt
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


def _headers(subject: str) -> dict[str, str]:
    token = jwt.encode(
        {
            "aud": settings.auth_audience,
            "email": f"{subject}@example.com",
            "exp": 4_102_444_800,
            "iss": settings.auth_issuer,
            "name": subject,
            "sub": subject,
        },
        settings.auth_jwt_secret,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


def _create_church(client: TestClient, subject: str) -> str:
    response = client.post(
        "/api/v1/churches/",
        headers=_headers(subject),
        json={
            "idempotencyKey": str(uuid4()),
            "name": f"Ministries {uuid4()}",
            "campuses": [{"name": "Main"}],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_admin_creates_ministry_and_team_visible_on_dashboard() -> None:
    subject = f"ministry-admin-{uuid4()}"
    with TestClient(app) as client:
        church_id = _create_church(client, subject)
        ministry = client.post(
            f"/api/v1/churches/{church_id}/ministries",
            headers=_headers(subject),
            json={"name": "  Worship  "},
        )
        assert ministry.status_code == 201, ministry.text
        assert ministry.json()["name"] == "Worship"
        assert ministry.json()["teams"] == []

        team = client.post(
            f"/api/v1/churches/{church_id}/ministries/{ministry.json()['id']}/teams",
            headers=_headers(subject),
            json={"name": "Band"},
        )
        assert team.status_code == 201, team.text
        assert team.json()["name"] == "Band"

        dashboard = client.get("/api/v1/dashboard/", headers=_headers(subject))
    church = next(c for c in dashboard.json()["churches"] if c["id"] == church_id)
    assert church["ministries"] == [
        {
            "id": ministry.json()["id"],
            "name": "Worship",
            "schedulingLevel": "basic",
            "teams": [
                {"id": team.json()["id"], "name": "Band", "memberCount": 0}
            ],
        }
    ]


def test_duplicate_ministry_and_team_names_conflict() -> None:
    subject = f"ministry-duplicate-{uuid4()}"
    with TestClient(app) as client:
        church_id = _create_church(client, subject)
        ministry = client.post(
            f"/api/v1/churches/{church_id}/ministries",
            headers=_headers(subject),
            json={"name": "Kids"},
        ).json()
        duplicate_ministry = client.post(
            f"/api/v1/churches/{church_id}/ministries",
            headers=_headers(subject),
            json={"name": "kids"},
        )
        teams_url = f"/api/v1/churches/{church_id}/ministries/{ministry['id']}/teams"
        client.post(teams_url, headers=_headers(subject), json={"name": "Nursery"})
        duplicate_team = client.post(
            teams_url, headers=_headers(subject), json={"name": "NURSERY"}
        )
    assert duplicate_ministry.status_code == 409
    assert duplicate_team.status_code == 409


def test_blank_names_are_rejected() -> None:
    subject = f"ministry-blank-{uuid4()}"
    with TestClient(app) as client:
        church_id = _create_church(client, subject)
        response = client.post(
            f"/api/v1/churches/{church_id}/ministries",
            headers=_headers(subject),
            json={"name": "   "},
        )
    assert response.status_code == 422


def test_non_members_cannot_create_ministries_or_teams() -> None:
    owner = f"ministry-owner-{uuid4()}"
    outsider = f"ministry-outsider-{uuid4()}"
    with TestClient(app) as client:
        church_id = _create_church(client, owner)
        ministry = client.post(
            f"/api/v1/churches/{church_id}/ministries",
            headers=_headers(owner),
            json={"name": "Hospitality"},
        ).json()
        ministry_attempt = client.post(
            f"/api/v1/churches/{church_id}/ministries",
            headers=_headers(outsider),
            json={"name": "Intruders"},
        )
        team_attempt = client.post(
            f"/api/v1/churches/{church_id}/ministries/{ministry['id']}/teams",
            headers=_headers(outsider),
            json={"name": "Greeters"},
        )
    assert ministry_attempt.status_code == 404
    assert team_attempt.status_code == 404


def test_team_requires_ministry_in_same_church() -> None:
    subject = f"ministry-cross-church-{uuid4()}"
    with TestClient(app) as client:
        first_church = _create_church(client, subject)
        second_church = _create_church(client, subject)
        ministry = client.post(
            f"/api/v1/churches/{first_church}/ministries",
            headers=_headers(subject),
            json={"name": "Media"},
        ).json()
        response = client.post(
            f"/api/v1/churches/{second_church}/ministries/{ministry['id']}/teams",
            headers=_headers(subject),
            json={"name": "Cameras"},
        )
    assert response.status_code == 404
