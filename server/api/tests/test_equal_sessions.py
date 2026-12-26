"""Sessions are equals: cloning, shared crews, and reusable team templates."""

from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.test_shifts import Shifts

TEMPLATES = "/api/v1/events/team-templates"


class Day(Shifts):
    def event_now(self) -> dict:
        return self.client.get(self.url, headers=self.headers).json()

    def clone(self, name: str, at: str, new_name: str):
        return self.post(
            f"{self.url}/sessions/{self.sessions()[name]['id']}/clone",
            {"localStart": at, "name": new_name, "blockName": "Morning"},
        )

    def delete(self, name: str):
        return self.post(f"{self.url}/sessions/{self.sessions()[name]['id']}/delete")

    def rows(self, name: str) -> list[dict]:
        session_id = self.sessions()[name]["id"]
        return [
            team
            for ministry in self.event_now()["ministries"]
            for team in ministry["teams"]
            if team["sessionId"] == session_id
        ]

    def blocks(self) -> dict[str, dict]:
        return {item["name"]: item for item in self.event_now()["shifts"]}

    def set_doors(self, minutes_before: int) -> None:
        event = self.event_now()
        local = datetime.fromisoformat(
            f"{self.day()}T{self.sessions()['Worship']['localStart']}"
        )
        result = self.client.patch(
            self.url,
            headers=self.headers,
            json={
                "campusId": event["campusId"],
                "title": event["title"],
                "startsAt": {"local": local.isoformat()},
                "publicDoorsAt": {
                    "local": (local - timedelta(minutes=minutes_before)).isoformat()
                },
            },
        )
        assert result.status_code == 200, result.text

    def day(self) -> str:
        return self.event_now()["startsAt"][:10]

    def save_setup(self, **changes) -> dict:
        body = {
            "teamId": self.team["id"],
            "name": "Full setup",
            "roles": {"Sound": {"count": 2, "emoji": None}},
            "notes": ["Bring a headset"],
            "callTimeOffsetMinutes": -60,
            **changes,
        }
        result = self.post(f"{TEMPLATES}/{self.church['id']}", body)
        assert result.status_code == 200, result.text
        return result.json()

    def add_team(self, names: list[str], template_id: str | None = None):
        sessions = self.sessions()
        return self.post(
            f"{self.url}/teams",
            {
                "teamId": self.team["id"],
                "templateId": template_id,
                "sessionIds": [sessions[name]["id"] for name in names],
            },
        )


@pytest.fixture
def day():
    with TestClient(app) as client:
        yield Day(client)


def instant(value: str) -> datetime:
    return datetime.fromisoformat(value)


def test_the_event_begins_with_its_earliest_session(day) -> None:
    day.set_doors(30)
    before = day.event_now()

    assert day.clone("Worship", "08:00", "Early").status_code == 200

    event = day.event_now()
    early = day.sessions()["Early"]
    assert event["startsAt"] == early["startsAt"] != before["startsAt"]
    # Friday's rehearsal is earlier still, but it is not on the day.
    assert instant(day.sessions()["Rehearsal"]["startsAt"]) < instant(event["startsAt"])
    doors = instant(event["startsAt"]) - instant(event["publicDoorsAt"])
    assert doors == timedelta(minutes=30)
    assert event["doorsMoved"] is True


def test_any_session_can_be_deleted_while_another_is_that_day(day) -> None:
    assert day.clone("Worship", "12:00", "Noon").status_code == 200

    assert day.delete("Worship").status_code == 200

    assert day.event_now()["startsAt"] == day.sessions()["Noon"]["startsAt"]
    refused = day.delete("Noon")
    assert refused.status_code == 409
    assert "only session that day" in refused.json()["detail"]


def test_the_only_session_that_day_cannot_move_to_another_day(day) -> None:
    worship = {**day.sessions()["Worship"], "dayOffset": 1}

    assert day.post(f"{day.url}/sessions", worship).status_code == 409


def test_a_clone_has_the_same_people(day) -> None:
    worship = day.serve("Worship")
    accepted = day.ask(worship)
    day.answer(worship, accepted["id"], "accept")

    assert day.clone("Worship", "12:00", "Noon").status_code == 200

    assert day.blocks()["Morning"]["sessionIds"] == [
        day.sessions()["Worship"]["id"],
        day.sessions()["Noon"]["id"],
    ]
    [noon] = day.rows("Noon")
    assert noon["roles"]["Sound"]["count"] == 2
    # They agreed to one session, so they are asked about the new one.
    [asked] = day.requests(noon["id"])
    assert asked["teamMembershipId"] == accepted["teamMembershipId"]
    # A later clone joins the same block instead of starting another.
    assert day.clone("Noon", "14:00", "Afternoon").status_code == 200
    assert len(day.blocks()) == 1
    assert len(day.blocks()["Morning"]["sessionIds"]) == 3


def test_a_shared_session_expects_a_crew_from_each_shift(day) -> None:
    day.clone("Worship", "17:00", "Evening")
    day.arrange()
    for name in ("Worship", "Evening", "Rehearsal"):
        day.serve(name, 1)

    arranged = day.arrange(["Worship", "Rehearsal"], ["Evening", "Rehearsal"])

    assert arranged.status_code == 200, arranged.text
    [worship], [evening] = day.rows("Worship"), day.rows("Evening")
    crews = day.rows("Rehearsal")
    assert len(crews) == 2
    assert {row["shiftId"] for row in crews} == {
        item["id"] for item in day.blocks().values()
    }
    # One guitarist each: both are expected, though each row has a single spot.
    day.ask(worship["id"], 0)
    day.ask(evening["id"], 1)
    asked = [day.requests(row["id"]) for row in day.rows("Rehearsal")]
    assert [len(item) for item in asked] == [1, 1]
    assert asked[0][0]["teamMembershipId"] != asked[1][0]["teamMembershipId"]


def test_someone_on_both_crews_does_not_conflict_with_themselves(day) -> None:
    day.clone("Worship", "17:00", "Evening")
    day.arrange()
    for name in ("Worship", "Evening", "Rehearsal"):
        day.serve(name, 1)
    day.arrange(["Worship", "Rehearsal"], ["Evening", "Rehearsal"])
    [worship], [evening] = day.rows("Worship"), day.rows("Evening")
    asked = day.ask(worship["id"])
    day.answer(worship["id"], asked["id"], "accept")

    eligible = day.scheduled_team(evening["id"])["eligibleVolunteers"]

    assert asked["teamMembershipId"] in {i["teamMembershipId"] for i in eligible}


def test_people_stay_with_their_crew_when_a_second_shift_joins(day) -> None:
    day.clone("Worship", "17:00", "Evening")
    day.arrange(["Evening", "Rehearsal"])
    for name in ("Worship", "Evening", "Rehearsal"):
        day.serve(name, 1)
    [evening] = day.rows("Evening")
    person = day.ask(evening["id"])["teamMembershipId"]

    day.arrange(["Worship", "Rehearsal"], ["Evening", "Rehearsal"])

    evening_shift = day.blocks()["Shift 1"]["id"]
    for row in day.rows("Rehearsal"):
        people = {item["teamMembershipId"] for item in day.requests(row["id"])}
        assert people == ({person} if row["shiftId"] == evening_shift else set())


def test_ending_a_shift_never_drops_people_silently(day) -> None:
    day.clone("Worship", "17:00", "Evening")
    day.arrange()
    for name in ("Worship", "Evening", "Rehearsal"):
        day.serve(name, 1)
    day.arrange(["Worship", "Rehearsal"], ["Evening", "Rehearsal"])
    day.ask(day.rows("Evening")[0]["id"], 0)

    # Nobody is on the morning crew, so only the evening one is left.
    assert day.arrange().status_code == 200

    [left] = day.rows("Rehearsal")
    assert left["shiftId"] is None
    assert len(day.requests(left["id"])) == 1


def test_a_crew_has_one_call_time_a_day(day) -> None:
    setup = day.save_setup()
    added = day.add_team(["Worship"], setup["id"])
    assert added.status_code == 200, added.text
    day.clone("Worship", "12:00", "Noon")

    [worship], [noon] = day.rows("Worship"), day.rows("Noon")

    assert worship["arrivesAt"] == noon["arrivesAt"] == worship["callTime"]
    called = instant(day.sessions()["Worship"]["startsAt"]) - timedelta(hours=1)
    assert instant(worship["arrivesAt"]) == called


def test_a_template_reaches_sessions_except_where_they_differ(day) -> None:
    setup = day.save_setup()
    day.clone("Worship", "12:00", "Noon")
    day.add_team(["Worship", "Noon"], setup["id"])
    [changed] = day.rows("Noon")
    kept = day.client.patch(
        f"/api/v1/events/campus/{changed['id']}/roles",
        headers=day.headers,
        json={"roles": {"Sound": {"count": 5, "emoji": None}}},
    )
    assert kept.status_code == 200, kept.text

    saved = day.save_setup(
        id=setup["id"],
        expectedRevision=setup["revision"],
        roles={"Sound": {"count": 3, "emoji": None}},
        notes=["Wear black"],
    )

    assert saved["upcomingCount"] == 2
    [worship], [noon] = day.rows("Worship"), day.rows("Noon")
    assert worship["roles"]["Sound"]["count"] == 3
    assert noon["roles"]["Sound"]["count"] == 5
    assert worship["notes"] == noon["notes"] == ["Wear black"]
    assert worship["teamTemplateId"] == setup["id"]


def test_a_day_template_points_at_the_team_template(day) -> None:
    setup = day.save_setup()
    team = {"teamId": day.team["id"], "templateId": setup["id"], "roles": {}}
    slots = [
        {**slot, "teams": [team] if slot["name"] == "Worship" else []}
        for slot in day.template["sessions"]
    ]
    assert day.save(sessions=slots, updateUpcoming=True).status_code == 200

    [worship] = day.rows("Worship")
    assert worship["roles"]["Sound"]["count"] == 2
    assert worship["teamTemplateId"] == setup["id"]
    day.save_setup(
        id=setup["id"],
        expectedRevision=setup["revision"],
        roles={"Sound": {"count": 4, "emoji": None}},
    )
    assert day.rows("Worship")[0]["roles"]["Sound"]["count"] == 4

    gone = day.post(f"{TEMPLATES}/{day.church['id']}/{setup['id']}/delete")

    assert gone.status_code == 200, gone.text
    [worship] = day.rows("Worship")
    assert worship["teamTemplateId"] is None
    assert worship["roles"]["Sound"]["count"] == 4
    schedule = day.client.get(
        f"/api/v1/events/recurring/{day.church['id']}", headers=day.headers
    ).json()
    template = next(
        item for item in schedule["templates"] if item["id"] == day.template["id"]
    )
    [frozen] = next(
        item["teams"] for item in template["sessions"] if item["name"] == "Worship"
    )
    assert frozen["templateId"] is None
    assert frozen["roles"]["Sound"]["count"] == 4


def test_a_stale_team_template_is_not_overwritten(day) -> None:
    setup = day.save_setup()
    body = {**setup, "expectedRevision": setup["revision"]}
    assert day.post(f"{TEMPLATES}/{day.church['id']}", body).status_code == 200

    assert day.post(f"{TEMPLATES}/{day.church['id']}", body).status_code == 409
