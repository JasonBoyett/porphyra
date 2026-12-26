from datetime import UTC, datetime, timedelta

import jwt
from fastapi.testclient import TestClient

from app.config import settings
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


def _seeded(slug: str, name: str) -> dict[str, str]:
    return _headers(
        f"seed:grace-harbor-church:{slug}",
        email=f"{slug}@grace-harbor-church.test",
        name=name,
    )


def _window(days: int = 30, *, offset: int = 0) -> dict[str, str]:
    start = datetime.now(UTC) + timedelta(days=offset)
    return {
        "range_start": start.isoformat(),
        "range_end": (start + timedelta(days=days)).isoformat(),
    }


def _calendar(client: TestClient, headers: dict[str, str], **window: str) -> dict:
    church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
    response = client.get(
        f"/api/v1/events/calendar/{church['id']}",
        headers=headers,
        params=window or _window(),
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_a_planner_sees_open_dates_with_urgency_and_manageable_campuses() -> None:
    with TestClient(app) as client:
        calendar = _calendar(client, _headers())

        assert calendar["manageableCampusIds"]
        assert calendar["openDates"]
        assert {item["urgency"] for item in calendar["openDates"]} >= {"warning"}
        starts = [item["startsAt"] for item in calendar["openDates"]]
        assert starts == sorted(starts)


def test_open_dates_ignore_the_series_visibility_window() -> None:
    with TestClient(app) as client:
        calendar = _calendar(client, _headers(), **_window(30, offset=60))

        assert calendar["openDates"]
        assert {item["urgency"] for item in calendar["openDates"]} == {None}
        horizon = datetime.now(UTC) + timedelta(days=60)
        assert all(
            datetime.fromisoformat(item["startsAt"]) >= horizon
            for item in calendar["openDates"]
        )


def test_a_viewer_sees_open_dates_for_their_campus_without_alerts() -> None:
    with TestClient(app) as client:
        planner = _calendar(client, _headers())
        viewer = _calendar(client, _seeded("elijah-foster", "Elijah Foster"))

        assert viewer["manageableCampusIds"] == []
        assert viewer["openDates"]
        assert {item["urgency"] for item in viewer["openDates"]} == {None}
        viewer_campuses = {item["campusId"] for item in viewer["openDates"]}
        planner_campuses = {item["campusId"] for item in planner["openDates"]}
        assert viewer_campuses < planner_campuses
        assert len(viewer_campuses) == 1


def test_a_member_without_event_access_sees_no_open_dates() -> None:
    with TestClient(app) as client:
        member = _calendar(client, _seeded("chloe-davis", "Chloe Davis"))

        assert member["openDates"] == []
        assert member["manageableCampusIds"] == []


def test_a_planned_date_leaves_the_open_dates_and_drafts_stay_with_planners() -> None:
    with TestClient(app) as client:
        headers = _headers()
        window = _window(14, offset=400)
        before = _calendar(client, headers, **window)
        # Elijah may view Downtown, so only its being a draft can hide it.
        target = next(
            item
            for item in before["openDates"]
            if item["campusName"] == "Downtown" and item["originalOccurrenceAt"]
        )
        origin = target["originalOccurrenceAt"]

        created = client.post(
            f"/api/v1/events/recurring/{target['seriesId']}/occurrences",
            headers=headers,
            json={"originalOccurrenceAt": origin, "status": "draft"},
        )
        assert created.status_code == 201

        after = _calendar(client, headers, **window)
        remaining = {
            (item["seriesId"], item["originalOccurrenceAt"])
            for item in after["openDates"]
        }
        assert (target["seriesId"], origin) not in remaining
        assert created.json()["id"] in {item["id"] for item in after["planned"]}

        viewer = _calendar(client, _seeded("elijah-foster", "Elijah Foster"), **window)
        assert created.json()["id"] not in {item["id"] for item in viewer["planned"]}


def test_the_calendar_rejects_ranges_that_are_backwards_or_too_long() -> None:
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        url = f"/api/v1/events/calendar/{church['id']}"
        now = datetime.now(UTC)

        backwards = client.get(
            url,
            headers=headers,
            params={
                "range_start": now.isoformat(),
                "range_end": (now - timedelta(days=1)).isoformat(),
            },
        )
        too_long = client.get(url, headers=headers, params=_window(400))

        assert backwards.status_code == 422
        assert too_long.status_code == 422


def test_open_date_urgency_is_a_function_of_the_injected_now(set_now) -> None:
    # An absolute date far from today: only the injected clock can explain the
    # urgency, and the real clock never enters into it.
    start = datetime(2035, 6, 1, 12, tzinfo=UTC)
    set_now(start)
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        team = church["ministries"][0]["teams"][0]
        created = client.post(
            "/api/v1/events/recurring/",
            headers=headers,
            json={
                "campusId": church["campuses"][0]["id"],
                "title": "Injected clock gathering",
                "startDate": "2035-06-20",
                "startsAt": "12:00",
                "recurrence": {"freq": "WEEKLY", "count": 1},
                "reminderDays": 10,
                "severeDays": 3,
                "visibilityDays": 30,
                "teams": [{"teamId": team["id"], "roles": {"Lead": {"count": 1}}}],
            },
        )
        assert created.status_code == 200, created.text
        series_id = created.json()["id"]

        def ours(now: datetime) -> list[dict]:
            set_now(now)
            window = {
                "range_start": (now - timedelta(days=1)).isoformat(),
                "range_end": (now + timedelta(days=60)).isoformat(),
            }
            found = _calendar(client, headers, **window)["openDates"]
            return [item for item in found if item["seriesId"] == series_id]

        far = ours(start)
        assert len(far) == 1
        assert far[0]["urgency"] is None
        occurrence = datetime.fromisoformat(far[0]["startsAt"])

        assert ours(occurrence - timedelta(days=9))[0]["urgency"] == "warning"
        assert ours(occurrence - timedelta(days=2))[0]["urgency"] == "severe"
        assert ours(occurrence - timedelta(days=11))[0]["urgency"] is None


def test_linked_sessions_project_across_campuses_and_snapshot_once(set_now) -> None:
    set_now(datetime(2030, 1, 1, tzinfo=UTC))
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        church_id = church["id"]
        base = "/api/v1/events/session-templates"
        recurring = "/api/v1/events/recurring"
        endpoint = f"{base}/{church_id}"
        body = {
            "name": "Sunday programme",
            "sessions": [
                {"name": "Worship", "localStart": "10:00", "isPublic": True},
                {"name": "Rehearsal", "localStart": "19:00", "dayOffset": -2},
                {"name": "Review", "localStart": "13:00", "dayOffset": 2},
            ],
        }
        created = client.post(endpoint, headers=headers, json=body)
        assert created.status_code == 200, created.text
        template = created.json()
        series_ids = []
        for campus in church["campuses"][:2]:
            result = client.post(
                f"{recurring}/",
                headers=headers,
                json={
                    "campusId": campus["id"],
                    "title": "Weekend",
                    "teams": [],
                    "startsAt": "08:00",
                    "startDate": "2030-01-06",
                    "recurrence": {"freq": "WEEKLY", "count": 3},
                },
            )
            series_id = result.json()["id"]
            series_ids.append(series_id)
            linked = client.put(
                f"{base}/series/{series_id}",
                headers=headers,
                json={"templateId": template["id"]},
            )
            assert linked.status_code == 200, linked.text
        assert len(series_ids) == 2

        def dates():
            result = _calendar(
                client,
                headers,
                range_start="2030-01-04T00:00:00Z",
                range_end="2030-01-05T23:59:59Z",
            )
            return [
                item for item in result["openDates"] if item["seriesId"] in series_ids
            ]

        rehearsals = dates()
        assert len(rehearsals) == 2
        first = rehearsals[0]
        assert first["sessionName"] == "Rehearsal"
        assert first["originalOccurrenceAt"] != first["startsAt"]
        saved = client.post(
            f"{recurring}/{first['seriesId']}/occurrences",
            headers=headers,
            json={
                "status": "draft",
                "originalOccurrenceAt": first["originalOccurrenceAt"],
            },
        )
        assert saved.status_code == 201, saved.text
        event = saved.json()
        assert event["sessionTemplateId"] == template["id"]
        assert [item["name"] for item in event["sessions"]] == [
            "Rehearsal",
            "Worship",
            "Review",
        ]
        assert all(item["templateSessionId"] for item in event["sessions"])
        assert len(dates()) == 1
        rehearsal = next(
            item for item in template["sessions"] if item["name"] == "Rehearsal"
        )
        rehearsal["name"] = "Band practice"
        edit = {**template, "expectedRevision": template["revision"]}
        updated = client.post(endpoint, headers=headers, json=edit)
        assert updated.status_code == 200, updated.text
        assert client.post(endpoint, headers=headers, json=edit).status_code == 409
        assert dates()[0]["sessionName"] == "Band practice"
        url = f"/api/v1/events/campus/{event['id']}"
        assert client.get(url, headers=headers).json()["sessions"] == event["sessions"]
        changed = client.post(
            f"{url}/sessions",
            headers=headers,
            json={**event["sessions"][0], "name": "One-off rehearsal"},
        ).json()
        assert changed["sessionTemplateId"] == template["id"]
        assert changed["sessions"][0]["templateSessionId"] is None
        assert changed["sessions"][1]["templateSessionId"] is not None
