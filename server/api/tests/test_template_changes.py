"""How template edits reach dates that were already saved."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app

BASE = "/api/v1/events/session-templates"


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


class Plan:
    """A template, a linked series and one saved date a few weeks out."""

    def __init__(self, client: TestClient) -> None:
        self.client = client
        self.headers = _headers()
        dashboard = client.get("/api/v1/dashboard", headers=self.headers).json()
        self.church = dashboard["churches"][0]
        self.ministry = self.church["ministries"][0]
        self.team = self.ministry["teams"][0]
        created = self.post(
            f"{BASE}/{self.church['id']}",
            {
                "name": "Programme",
                "sessions": [
                    {"name": "Worship", "localStart": "10:00"},
                    {"name": "Rehearsal", "localStart": "19:00", "dayOffset": -2},
                ],
            },
        )
        self.template = created.json()
        day = datetime.now(UTC).date() + timedelta(days=21)
        series = self.post(
            "/api/v1/events/recurring/",
            {
                "campusId": self.church["campuses"][0]["id"],
                "title": "Weekend",
                "teams": [],
                "startsAt": "08:00",
                "startDate": day.isoformat(),
                "recurrence": {"freq": "WEEKLY", "count": 2},
            },
        ).json()
        linked = client.put(
            f"{BASE}/series/{series['id']}",
            headers=self.headers,
            json={"templateId": self.template["id"]},
        )
        assert linked.status_code == 200, linked.text
        upcoming = client.get(
            f"/api/v1/events/recurring/{self.church['id']}", headers=self.headers
        ).json()
        origin = next(
            item for item in upcoming["series"] if item["id"] == series["id"]
        )["upcoming"][0]
        self.event = self.post(
            f"/api/v1/events/recurring/{series['id']}/occurrences",
            {"status": "published", "originalOccurrenceAt": origin},
        ).json()
        self.url = f"/api/v1/events/campus/{self.event['id']}"

    def post(self, url: str, body: dict | None = None):
        return self.client.post(url, headers=self.headers, json=body)

    def save(self, **changes):
        body = {
            **self.template,
            "expectedRevision": self.template["revision"],
            **changes,
        }
        result = self.post(f"{BASE}/{self.church['id']}", body)
        if result.status_code == 200:
            self.template = result.json()
        return result

    def slot(self, name: str) -> dict:
        return next(item for item in self.template["sessions"] if item["name"] == name)

    def sessions(self) -> dict[str, dict]:
        result = self.client.get(self.url, headers=self.headers).json()
        return {item["name"]: item for item in result["sessions"]}

    def add_noon(self) -> None:
        noon = {"name": "Noon", "localStart": "12:00"}
        result = self.save(sessions=[*self.template["sessions"], noon])
        assert result.status_code == 200, result.text

    def schedule(self, session: dict) -> str:
        """Put the team on a session and return its event-team id."""
        planned = self.client.get(self.url, headers=self.headers).json()
        ministry_id = next(
            (
                item["id"]
                for item in planned["ministries"]
                if item["ministryId"] == self.ministry["id"]
            ),
            None,
        )
        if ministry_id is None:
            ministry_id = self.post(
                f"{self.url}/ministries", {"ministryId": self.ministry["id"]}
            ).json()["id"]
        result = self.post(
            f"/api/v1/events/campus/ministries/{ministry_id}/teams",
            {"teamId": self.team["id"], "sessionId": session["id"]},
        )
        assert result.status_code == 201, result.text
        return result.json()["id"]

    def scheduled_team(self, event_team_id: str) -> dict:
        planned = self.client.get(self.url, headers=self.headers).json()
        return next(
            team
            for ministry in planned["ministries"]
            for team in ministry["teams"]
            if team["id"] == event_team_id
        )

    def invite(self, event_team_id: str):
        team = self.scheduled_team(event_team_id)
        return self.post(
            f"/api/v1/events/campus/{event_team_id}/volunteers",
            {
                "teamMembershipId": team["eligibleVolunteers"][0]["teamMembershipId"],
                "confirmConflict": True,
                "confirmWarnings": True,
            },
        )

    def usage(self) -> list[dict]:
        return self.client.get(
            f"{BASE}/{self.church['id']}/{self.template['id']}/usage",
            headers=self.headers,
        ).json()


@pytest.fixture
def plan():
    with TestClient(app) as client:
        yield Plan(client)


def test_an_added_session_waits_for_confirmation_on_saved_dates(plan) -> None:
    plan.add_noon()
    noon = plan.sessions()["Noon"]
    assert noon["isPending"] is True
    assert noon["confirmBefore"] is not None

    confirmed = plan.post(f"{plan.url}/sessions/{noon['id']}/confirm")

    assert confirmed.status_code == 200, confirmed.text
    assert plan.sessions()["Noon"]["isPending"] is False


def test_inviting_someone_confirms_a_pending_session(plan) -> None:
    plan.add_noon()
    team = plan.schedule(plan.sessions()["Noon"])
    assert plan.sessions()["Noon"]["isPending"] is True

    invited = plan.invite(team)

    assert invited.status_code == 201, invited.text
    assert plan.sessions()["Noon"]["isPending"] is False


def test_a_session_still_pending_on_its_day_does_not_happen(plan, set_now) -> None:
    plan.add_noon()
    noon = plan.sessions()["Noon"]
    set_now(datetime.fromisoformat(noon["confirmBefore"]))

    result = plan.post(f"{plan.url}/sessions/{noon['id']}/confirm")

    assert result.status_code == 409, result.text


def test_a_removed_session_stays_removed_after_later_edits(plan) -> None:
    worship = plan.slot("Worship")
    removed = plan.save(sessions=[worship])
    assert removed.status_code == 200, removed.text
    # Kept on the saved date, but no longer following anything.
    assert plan.sessions()["Rehearsal"]["templateSessionId"] is None

    plan.save(
        sessions=[{**plan.slot("Worship"), "name": "Gathering"}], updateUpcoming=True
    )

    assert set(plan.sessions()) == {"Gathering", "Rehearsal"}


def test_edits_reach_linked_sessions_only_when_asked(plan) -> None:
    worship, rehearsal = plan.slot("Worship"), plan.slot("Rehearsal")
    later = {**worship, "localStart": "10:15"}
    before = plan.sessions()["Worship"]["startsAt"]

    assert plan.save(sessions=[later, rehearsal]).status_code == 200
    assert plan.sessions()["Worship"]["startsAt"] == before

    moved = {**later, "localStart": "10:30"}
    assert (
        plan.save(sessions=[moved, rehearsal], updateUpcoming=True).status_code == 200
    )
    assert plan.sessions()["Worship"]["localStart"] == "10:30:00"


def test_edits_leave_customized_sessions_alone(plan) -> None:
    worship, rehearsal = plan.slot("Worship"), plan.slot("Rehearsal")
    own = plan.sessions()["Rehearsal"]
    plan.post(f"{plan.url}/sessions", {**own, "name": "Dress rehearsal"})

    plan.save(
        sessions=[worship, {**rehearsal, "localStart": "18:00"}], updateUpcoming=True
    )

    assert plan.sessions()["Dress rehearsal"]["localStart"] == "19:00:00"


def test_a_detached_date_gets_no_new_sessions(plan) -> None:
    assert plan.post(f"{plan.url}/detach-template").status_code == 200

    plan.add_noon()

    assert "Noon" not in plan.sessions()


def test_removing_a_session_with_people_has_to_be_deliberate(plan) -> None:
    worship = plan.slot("Worship")
    rehearsal = plan.sessions()["Rehearsal"]
    team = plan.schedule(rehearsal)
    assert plan.invite(team).status_code == 201
    [usage] = [item for item in plan.usage() if item["sessionId"] == rehearsal["id"]]
    assert usage["hasPeople"] is True

    implied = plan.save(sessions=[worship], removeSessionIds=[rehearsal["id"]])
    assert implied.status_code == 409, implied.text
    assert "Rehearsal" in plan.sessions()

    named = plan.save(sessions=[worship], cancelScheduledSessionIds=[rehearsal["id"]])
    assert named.status_code == 200, named.text
    assert "Rehearsal" not in plan.sessions()


def test_moving_a_session_sends_accepted_volunteers_a_fresh_invite(plan) -> None:
    rehearsal = plan.sessions()["Rehearsal"]
    team_id = plan.schedule(rehearsal)
    request = plan.invite(team_id).json()
    accepted = plan.post(
        f"/api/v1/events/campus/{team_id}/volunteer-requests/{request['id']}/accept"
    )
    assert accepted.status_code == 200, accepted.text
    assert len(plan.scheduled_team(team_id)["volunteers"]) == 1

    moved = plan.post(f"{plan.url}/sessions", {**rehearsal, "localStart": "18:00"})

    assert moved.status_code == 200, moved.text
    team = plan.scheduled_team(team_id)
    assert team["volunteers"] == []
    [fresh] = [
        item for item in team["volunteerRequests"] if item["status"] == "pending"
    ]
    assert fresh["id"] != request["id"]
    assert fresh["teamMembershipId"] == request["teamMembershipId"]


def test_a_future_session_can_be_deleted_with_its_invitations(plan) -> None:
    rehearsal = plan.sessions()["Rehearsal"]
    assert plan.invite(plan.schedule(rehearsal)).status_code == 201

    deleted = plan.post(f"{plan.url}/sessions/{rehearsal['id']}/delete")

    assert deleted.status_code == 200, deleted.text
    assert set(plan.sessions()) == {"Worship"}


def test_a_past_session_cannot_be_deleted(plan, set_now) -> None:
    rehearsal = plan.sessions()["Rehearsal"]
    set_now(datetime.fromisoformat(rehearsal["startsAt"]))

    result = plan.post(f"{plan.url}/sessions/{rehearsal['id']}/delete")

    assert result.status_code == 409, result.text
    assert "Rehearsal" in plan.sessions()


def _serving(plan, count: int = 2) -> list[dict]:
    return [
        {
            "teamId": plan.team["id"],
            "callTimeOffsetMinutes": -30,
            "roles": {"Sound": {"count": count, "emoji": None}},
        }
    ]


def _teams_on(plan, session: dict) -> list[dict]:
    planned = plan.client.get(plan.url, headers=plan.headers).json()
    return [
        team
        for ministry in planned["ministries"]
        for team in ministry["teams"]
        if team["sessionId"] == session["id"]
    ]


def test_template_teams_are_saved_with_each_session_of_a_date(plan) -> None:
    worship, rehearsal = plan.slot("Worship"), plan.slot("Rehearsal")
    plan.save(
        sessions=[
            {**worship, "teams": _serving(plan)},
            {**rehearsal, "teams": _serving(plan, 1)},
        ]
    )
    series = plan.client.get(
        f"/api/v1/events/recurring/{plan.church['id']}", headers=plan.headers
    ).json()["series"]
    linked = next(
        item for item in series if item["id"] == plan.event["recurringEventId"]
    )
    saved = plan.post(
        f"/api/v1/events/recurring/{linked['id']}/occurrences",
        {"status": "draft", "originalOccurrenceAt": linked["upcoming"][0]},
    )
    assert saved.status_code == 201, saved.text
    plan.url = f"/api/v1/events/campus/{saved.json()['id']}"

    sessions = plan.sessions()
    [main] = _teams_on(plan, sessions["Worship"])
    [early] = _teams_on(plan, sessions["Rehearsal"])
    assert main["roles"]["Sound"]["count"] == 2
    assert early["roles"]["Sound"]["count"] == 1
    call = datetime.fromisoformat(early["callTime"])
    start = datetime.fromisoformat(sessions["Rehearsal"]["startsAt"])
    assert start - call == timedelta(minutes=30)


def test_a_pending_session_brings_its_template_teams(plan) -> None:
    noon = {"name": "Noon", "localStart": "12:00", "teams": _serving(plan)}

    plan.save(sessions=[*plan.template["sessions"], noon])

    [team] = _teams_on(plan, plan.sessions()["Noon"])
    assert team["roles"]["Sound"]["count"] == 2


def test_removing_a_template_team_keeps_one_with_people_on_it(plan) -> None:
    worship, rehearsal = plan.slot("Worship"), plan.slot("Rehearsal")
    plan.save(
        sessions=[worship, {**rehearsal, "teams": _serving(plan)}],
        updateUpcoming=True,
    )
    [team] = _teams_on(plan, plan.sessions()["Rehearsal"])
    assert plan.invite(team["id"]).status_code == 201

    plan.save(
        sessions=[worship, {**plan.slot("Rehearsal"), "teams": []}],
        updateUpcoming=True,
    )

    assert [item["id"] for item in _teams_on(plan, plan.sessions()["Rehearsal"])] == [
        team["id"]
    ]
