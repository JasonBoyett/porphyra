from datetime import UTC, datetime, timedelta
from uuid import UUID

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


def _future(*, days: int, hour: int = 15) -> datetime:
    """Return a UTC instant several days from now at a fixed hour of the day.

    Events listed by the API exclude ended events, so tests must not hardcode
    calendar dates that will eventually be in the past.
    """
    day = datetime.now(UTC).date() + timedelta(days=days)
    return datetime(day.year, day.month, day.day, hour, tzinfo=UTC)


def test_schedule_a_campus_event_team() -> None:
    starts_at = _future(days=7).isoformat()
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


def test_only_unplanned_dates_inside_the_reminder_window_alert_planners() -> None:
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        url = "/api/v1/events/recurring"
        body = {
            "campusId": church["campuses"][0]["id"],
            "title": "Planning reminder test",
            "startDate": (datetime.now(UTC).date() + timedelta(days=4)).isoformat(),
            "startsAt": "12:00",
            "recurrence": {"freq": "WEEKLY"},
            "teams": [],
        }
        series = client.post(f"{url}/", headers=headers, json=body).json()
        assert series["reminderDays"] == 7
        assert series["severeDays"] == 3
        assert series["urgency"] == "warning"
        assert series["needsCustomization"] is True
        for window in (0, 2, 7):
            updated = client.post(
                f"{url}/",
                headers=headers,
                json={**body, "id": series["id"], "reminderDays": window},
            ).json()
            assert updated["needsCustomization"] is (window == 7)
        severe = client.post(
            f"{url}/",
            headers=headers,
            json={**body, "id": series["id"], "severeDays": 5},
        ).json()
        assert severe["urgency"] == "severe"
        invalid = client.post(
            f"{url}/",
            headers=headers,
            json={**body, "id": series["id"], "severeDays": 7},
        )
        assert invalid.status_code == 422
        result = client.post(
            f"{url}/{series['id']}/occurrences",
            headers=headers,
            json={"originalOccurrenceAt": series["upcoming"][0], "status": "draft"},
        )
        assert result.status_code == 201
        schedule = client.get(f"{url}/{church['id']}", headers=headers).json()
        saved = next(s for s in schedule["series"] if s["id"] == series["id"])
        assert saved["upcoming"][0] == series["upcoming"][1]
        assert saved["needsCustomization"] is False
        assert saved["urgency"] is None


def test_editing_a_series_versions_it_and_lets_planners_sync_plans() -> None:
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        url = "/api/v1/events/recurring"
        body = {
            "campusId": church["campuses"][0]["id"],
            "title": "Versioned gathering",
            "description": "Original",
            "startDate": (datetime.now(UTC).date() + timedelta(days=10)).isoformat(),
            "startsAt": "12:00",
            "durationMinutes": 60,
            "recurrence": {"freq": "WEEKLY"},
            "teams": [],
        }
        series = client.post(f"{url}/", headers=headers, json=body).json()
        assert series["revision"] == 1
        origin = series["upcoming"][0]
        plan = client.post(
            f"{url}/{series['id']}/occurrences",
            headers=headers,
            json={"originalOccurrenceAt": origin, "status": "draft"},
        )
        assert plan.status_code == 201
        event = plan.json()
        assert event["seriesRevision"] == 1

        # Display-only settings do not version the template or touch plans.
        quiet = client.patch(
            f"{url}/{series['id']}",
            headers=headers,
            json={**body, "reminderDays": 9, "expectedRevision": 1},
        )
        assert quiet.status_code == 200
        assert quiet.json() == []

        changed = {**body, "startsAt": "13:00", "description": "Updated"}
        edited = client.patch(
            f"{url}/{series['id']}",
            headers=headers,
            json={**changed, "expectedRevision": 1},
        )
        assert edited.status_code == 200, edited.text
        assert [item["id"] for item in edited.json()] == [event["id"]]
        assert edited.json()[0]["seriesRevision"] == 1

        stale = client.patch(
            f"{url}/{series['id']}",
            headers=headers,
            json={**changed, "expectedRevision": 1},
        )
        assert stale.status_code == 409
        schedule = client.get(f"{url}/{church['id']}", headers=headers).json()
        current = next(s for s in schedule["series"] if s["id"] == series["id"])
        assert current["revision"] == 2
        # The planned date is not resurrected as a projected date at the new time.
        assert all(d[:10] != origin[:10] for d in current["upcoming"][:1])

        sync_url = f"{url}/{series['id']}/events/{event['id']}/sync"
        assert (
            client.post(
                sync_url, headers=headers, json={"expectedRevision": 1}
            ).status_code
            == 409
        )
        synced = client.post(sync_url, headers=headers, json={"expectedRevision": 2})
        assert synced.status_code == 200, synced.text
        assert synced.json()["seriesRevision"] == 2
        assert synced.json()["startsAt"] != event["startsAt"]
        with Session(engine) as db:
            saved = db.get(CampusEvent, UUID(event["id"]))
            assert saved is not None
            assert saved.description == "Updated"


def test_series_roles_link_to_the_team_library_without_versioning_noise() -> None:
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        team = church["ministries"][0]["teams"][0]
        url = "/api/v1/events/recurring"
        body = {
            "campusId": church["campuses"][0]["id"],
            "title": "Role library gathering",
            "startDate": (datetime.now(UTC).date() + timedelta(days=10)).isoformat(),
            "startsAt": "12:00",
            "recurrence": {"freq": "WEEKLY"},
            "teams": [{"teamId": team["id"], "roles": {"Lead": {"count": 1}}}],
        }
        series = client.post(f"{url}/", headers=headers, json=body).json()
        role_id = series["teams"][0]["roles"]["Lead"]["roleId"]
        assert role_id is not None

        # Saving the same template is not a change, even though the stored roles
        # now carry a library id the client never sent.
        same = client.patch(
            f"{url}/{series['id']}",
            headers=headers,
            json={**body, "expectedRevision": 1},
        )
        assert same.status_code == 200, same.text
        schedule = client.get(f"{url}/{church['id']}", headers=headers).json()
        current = next(s for s in schedule["series"] if s["id"] == series["id"])
        assert current["revision"] == 1
        assert current["teams"][0]["roles"]["Lead"]["roleId"] == role_id

        # Changing a headcount is a real change and keeps the role's identity.
        body["teams"][0]["roles"]["Lead"]["count"] = 2
        changed = client.patch(
            f"{url}/{series['id']}",
            headers=headers,
            json={**body, "expectedRevision": 1},
        )
        assert changed.status_code == 200, changed.text
        schedule = client.get(f"{url}/{church['id']}", headers=headers).json()
        current = next(s for s in schedule["series"] if s["id"] == series["id"])
        assert current["revision"] == 2
        assert current["teams"][0]["roles"]["Lead"]["roleId"] == role_id


def test_recurring_occurrences_are_virtual_until_saved(set_now) -> None:
    set_now(datetime(2040, 1, 1, tzinfo=UTC))
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        url = "/api/v1/events/recurring"
        listing = f"{url}/{church['id']}"
        schedule = client.get(listing, headers=headers).json()
        source = next(s for s in schedule["series"] if s["title"] == "Choir rehearsal")
        body = {
            "campusId": source["campusId"],
            "title": "First Thursday practice",
            "startDate": "2040-01-01",
            "startsAt": "18:30",
            "durationMinutes": 90,
            "recurrence": {"freq": "MONTHLY", "byday": ["1TH"], "count": 4},
            "teams": source["teams"],
        }
        created = client.post(f"{url}/", headers=headers, json=body)
        assert created.status_code == 200, created.text
        series = created.json()
        assert series["visibilityDays"] == 30
        assert series["upcoming"] == ["2040-01-06T00:30:00Z"]
        assert series["nextVisibilityAt"] == "2040-01-04T00:30:00Z"
        body["id"] = series["id"]
        invalid = client.post(
            f"{url}/", headers=headers, json={**body, "visibilityDays": 5}
        )
        assert invalid.status_code == 422
        body["visibilityDays"] = 120
        series = client.post(f"{url}/", headers=headers, json=body).json()
        assert series["nextVisibilityAt"] is None
        dates = series["upcoming"]
        assert len(dates) == 4
        assert dates[0] == "2040-01-06T00:30:00Z"
        assert dates[3] == "2040-04-05T23:30:00Z"
        endpoint = f"{url}/{series['id']}/occurrences"
        with Session(engine) as db:
            assert not db.exec(
                select(CampusEvent).where(
                    CampusEvent.recurring_event_id == UUID(series["id"])
                )
            ).all()

        def save(origin, **changes):
            return client.post(
                endpoint,
                headers=headers,
                json={
                    "originalOccurrenceAt": origin,
                    "status": "draft",
                    **changes,
                },
            )

        assert save("2040-02-01T00:30:00Z").status_code == 422
        moved = save(dates[0], startsAt={"local": "2040-01-04T18:30"})
        assert moved.status_code == 201, moved.text
        event = moved.json()
        assert event["recurringEventId"] == series["id"]
        assert event["originalOccurrenceAt"] == dates[0]
        assert event["startsAt"] != dates[0]
        assert save(dates[0]).status_code == 409
        assert save(dates[1], status="cancelled").status_code == 201

        team_id = source["teams"][0]["teamId"]
        volunteer = next(v for v in schedule["volunteers"] if v["teamId"] == team_id)
        invitation = {"teamMembershipId": volunteer["teamMembershipId"]}
        assert (
            save(
                dates[2],
                status="published",
                invitation={
                    **invitation,
                    "roleName": "Invalid role",
                },
            ).status_code
            == 422
        )
        invited = save(
            dates[2],
            status="published",
            invitation={
                **invitation,
                "roleName": "Singer",
            },
        )
        assert invited.status_code == 201, invited.text
        changed = client.post(
            f"{url}/",
            headers=headers,
            json={
                **body,
                "id": series["id"],
                "teams": [],
            },
        )
        assert changed.json()["upcoming"] == dates[3:]
        with Session(engine) as db:
            saved = db.get(CampusEvent, UUID(invited.json()["id"]))
            assert saved is not None
            team = saved.ministries[0].teams[0]
            assert team.role_data.root["Singer"].count == 6
            assert team.call_time == saved.starts_at - timedelta(minutes=15)
            assert team.volunteer_requests[0].role_name == "Singer"


def test_create_and_publish_campus_event_draft() -> None:
    starts_at = _future(days=8).isoformat()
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
    starts_at = _future(days=9).isoformat()
    with TestClient(app) as client:
        planner_headers = _headers()
        church = client.get("/api/v1/dashboard", headers=planner_headers).json()[
            "churches"
        ][0]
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


def test_campus_event_list_keeps_in_flight_events_and_excludes_finished_events(
    set_now,
) -> None:
    # The injected clock is far from today, so only the injected instant decides
    # which events have ended.
    now = datetime(2035, 3, 14, 12, tzinfo=UTC)
    set_now(now)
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
    # Seeded events are dated from the real clock, not the injected one.
    assert "Last Sunday's Worship Service" not in titles
    with Session(engine) as db:
        previous_event = db.exec(
            select(CampusEvent).where(
                CampusEvent.title == "Last Sunday's Worship Service"
            )
        ).one()
        assert previous_event.has_ended(datetime.now(UTC)) is True


def test_event_doors_are_independent_optional_local_times(set_now) -> None:
    set_now(datetime(2026, 3, 1, tzinfo=UTC))
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        url = "/api/v1/events/campus/"
        details = {
            "campusId": church["campuses"][0]["id"],
            "title": "Early rehearsal",
            "timeZone": "America/Chicago",
            "startsAt": {"local": "2026-03-08T07:00"},
        }
        created = client.post(
            url,
            headers=headers,
            json={
                **details,
                "churchId": church["id"],
                "buildingOpensAt": {"local": "2026-03-08T08:00"},
                "publicDoorsAt": {"local": "2026-03-08T09:30"},
            },
        )
        assert created.status_code == 201, created.text
        event_url = url + created.json()["id"]
        updated = client.patch(event_url, headers=headers, json=details)
        assert updated.status_code == 200, updated.text
        assert updated.json()["buildingOpensAt"] == "2026-03-08T13:00:00Z"
        assert updated.json()["publicDoorsAt"] == "2026-03-08T14:30:00Z"

        invalid = client.patch(
            event_url,
            headers=headers,
            json={
                **details,
                "buildingOpensAt": None,
                "publicDoorsAt": {"local": "2026-03-08T02:30"},
            },
        )
        assert invalid.status_code == 422
        planning = client.get(event_url, headers=headers).json()
        assert planning["buildingOpensAt"] == "2026-03-08T13:00:00Z"
        assert planning["publicDoorsAt"] == "2026-03-08T14:30:00Z"
        cleared = client.patch(
            event_url, headers=headers, json={**details, "publicDoorsAt": None}
        )
        assert cleared.json()["publicDoorsAt"] is None
        assert cleared.json()["buildingOpensAt"] == planning["buildingOpensAt"]


def test_event_sessions_move_with_the_event_and_cross_calendar_windows(set_now) -> None:
    set_now(datetime(2027, 3, 1, tzinfo=UTC))
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        details = {
            "churchId": church["id"],
            "campusId": church["campuses"][0]["id"],
            "title": "Sessions test weekend",
            "timeZone": "America/Chicago",
            "startsAt": {"local": "2027-03-14T10:00"},
            "endsAt": {"local": "2027-03-14T11:30"},
        }
        event = client.post(
            "/api/v1/events/campus/", headers=headers, json=details
        ).json()
        url = f"/api/v1/events/campus/{event['id']}"
        (primary,) = event["sessions"]
        assert primary["isPrimary"] and not primary["isPublic"]
        assert primary["dayOffset"] == 0 and primary["durationMinutes"] == 90

        def save(**changes):
            return client.post(f"{url}/sessions", headers=headers, json=changes)

        def in_window(day):
            result = client.get(
                f"/api/v1/events/calendar/{church['id']}",
                headers=headers,
                params={
                    "range_start": f"{day}T00:00:00Z",
                    "range_end": f"{day}T23:59:59Z",
                },
            )
            assert result.status_code == 200, result.text
            return any(item["id"] == event["id"] for item in result.json()["planned"])

        assert not in_window("2027-03-13")
        rehearsal = {
            "name": "Sound check",
            "dayOffset": -2,
            "localStart": "19:00",
            "durationMinutes": 60,
        }
        added = save(**rehearsal)
        assert added.status_code == 200, added.text
        sound, main = added.json()["sessions"]
        assert sound["startsAt"] == "2027-03-13T01:00:00Z"
        assert sound["endsAt"] == "2027-03-13T02:00:00Z"
        assert main == primary
        assert in_window("2027-03-13")
        assert save(name="Missing hour", localStart="02:30").status_code == 422
        assert (
            save(name="Other", localStart="10:00", id=church["id"]).status_code == 404
        )
        assert (
            save(name="Postmortem", localStart="11:00", dayOffset=2).status_code == 200
        )
        moved = client.patch(
            url,
            headers=headers,
            json={
                **details,
                "startsAt": {"local": "2027-03-21T10:00"},
                "endsAt": {"local": "2027-03-21T11:30"},
            },
        )
        assert moved.status_code == 200, moved.text
        before, main, after = moved.json()["sessions"]
        assert before["id"] == sound["id"]
        assert before["startsAt"] == "2027-03-20T00:00:00Z"
        assert after["startsAt"] == "2027-03-23T16:00:00Z"
        assert not in_window("2027-03-13")
        assert in_window("2027-03-20")
        edited = save(
            **{**rehearsal, "id": sound["id"], "localStart": "19:15", "isPublic": True}
        )
        updated = edited.json()["sessions"][0]
        assert updated["endsAt"] == "2027-03-20T01:15:00Z"
        assert updated["isPublic"] is True
        set_now(datetime(2027, 3, 22, tzinfo=UTC))
        assert in_window("2027-03-23")


def test_each_session_can_schedule_the_same_team_once(set_now) -> None:
    set_now(datetime(2027, 1, 1, tzinfo=UTC))
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        ministry = church["ministries"][0]
        team_id = ministry["teams"][0]["id"]
        event = client.post(
            "/api/v1/events/campus/",
            headers=headers,
            json={
                "churchId": church["id"],
                "campusId": church["campuses"][0]["id"],
                "title": "Two services",
                "timeZone": "UTC",
                "startsAt": {"local": "2027-01-10T09:30"},
                "endsAt": {"local": "2027-01-10T11:00"},
            },
        ).json()
        url = f"/api/v1/events/campus/{event['id']}"
        result = client.post(
            f"{url}/sessions",
            headers=headers,
            json={"name": "Noon", "localStart": "12:00", "durationMinutes": 90},
        )
        first, second = result.json()["sessions"]
        planned = client.post(
            f"{url}/ministries", headers=headers, json={"ministryId": ministry["id"]}
        ).json()
        endpoint = f"/api/v1/events/campus/ministries/{planned['id']}/teams"

        def schedule(session_id):
            return client.post(
                endpoint,
                headers=headers,
                json={"teamId": team_id, "sessionId": session_id},
            )

        assert schedule(church["id"]).status_code == 422
        assert schedule(first["id"]).status_code == 201
        assert schedule(second["id"]).status_code == 201
        assert schedule(second["id"]).status_code == 409
        teams = client.get(url, headers=headers).json()["ministries"][0]["teams"]
        assert {team["sessionId"] for team in teams} == {first["id"], second["id"]}


def test_renaming_the_primary_session_preserves_the_selected_fold(set_now) -> None:
    set_now(datetime(2027, 11, 1, tzinfo=UTC))
    with TestClient(app) as client:
        headers = _headers()
        church = client.get("/api/v1/dashboard", headers=headers).json()["churches"][0]
        event = client.post(
            "/api/v1/events/campus/",
            headers=headers,
            json={
                "churchId": church["id"],
                "campusId": church["campuses"][0]["id"],
                "title": "Overnight service",
                "timeZone": "America/Chicago",
                "startsAt": {"local": "2027-11-07T01:30", "disambiguation": "later"},
            },
        ).json()
        primary = event["sessions"][0]
        assert primary["disambiguation"] == "later"
        renamed = client.post(
            f"/api/v1/events/campus/{event['id']}/sessions",
            headers=headers,
            json={"id": primary["id"], "name": "Night watch", "localStart": "01:30"},
        )
        assert renamed.status_code == 200, renamed.text
        assert renamed.json()["sessions"][0]["startsAt"] == "2027-11-07T07:30:00Z"
