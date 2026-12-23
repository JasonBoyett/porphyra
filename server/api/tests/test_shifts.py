"""Teams scheduled by whole shift are invited, and answer, as one unit."""

from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.test_template_changes import Plan


class Shifts(Plan):
    """A published date with a rehearsal two days before worship."""

    def use_shifts(self) -> None:
        result = self.client.put(
            f"/api/v1/churches/{self.church['id']}/teams/{self.team['id']}/scheduling",
            headers=self.headers,
            json={"schedulingUnit": "shift"},
        )
        assert result.status_code == 200, result.text

    def serve(self, name: str, count: int = 2) -> str:
        event_team_id = self.schedule(self.sessions()[name])
        result = self.client.patch(
            f"/api/v1/events/campus/{event_team_id}/roles",
            headers=self.headers,
            json={"roles": {"Sound": {"count": count, "emoji": None}}},
        )
        assert result.status_code == 200, result.text
        return event_team_id

    def ask(self, event_team_id: str, person: int = 0) -> dict:
        people = self.scheduled_team(event_team_id)["eligibleVolunteers"]
        result = self.post(
            f"/api/v1/events/campus/{event_team_id}/volunteers",
            {
                "teamMembershipId": people[person]["teamMembershipId"],
                "roleName": "Sound",
                "confirmConflict": True,
                "confirmWarnings": True,
            },
        )
        assert result.status_code == 201, result.text
        return result.json()

    def answer(self, event_team_id: str, request_id: str, action: str):
        result = self.post(
            f"/api/v1/events/campus/{event_team_id}"
            f"/volunteer-requests/{request_id}/{action}"
        )
        assert result.status_code == 200, result.text

    def requests(self, event_team_id: str, status: str = "pending") -> list[dict]:
        return [
            item
            for item in self.scheduled_team(event_team_id)["volunteerRequests"]
            if item["status"] == status
        ]

    def people(self, event_team_id: str) -> list[dict]:
        return self.scheduled_team(event_team_id)["volunteers"]

    def arrange(self, *groups: list[str], team_ids: list[str] | None = None):
        sessions = self.sessions()
        return self.post(
            f"{self.url}/shifts",
            {
                "shifts": [
                    {
                        "name": f"Shift {index}",
                        "sessionIds": [sessions[name]["id"] for name in names],
                        "teamIds": team_ids or [],
                    }
                    for index, names in enumerate(groups)
                ]
            },
        )


@pytest.fixture
def shifts():
    with TestClient(app) as client:
        plan = Shifts(client)
        plan.use_shifts()
        try:
            yield plan
        finally:
            # API tests share one database.
            client.put(
                f"/api/v1/churches/{plan.church['id']}"
                f"/teams/{plan.team['id']}/scheduling",
                headers=plan.headers,
                json={"schedulingUnit": "session"},
            )


def test_one_invitation_covers_the_shift_and_is_accepted_together(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")

    asked = shifts.ask(worship)

    [first] = shifts.requests(worship)
    [second] = shifts.requests(rehearsal)
    assert first["invitationGroupId"] == second["invitationGroupId"] is not None
    shifts.answer(worship, asked["id"], "accept")
    assert len(shifts.people(worship)) == 1
    assert len(shifts.people(rehearsal)) == 1


def test_a_team_filled_by_session_is_asked_about_one_session(shifts) -> None:
    shifts.client.put(
        f"/api/v1/churches/{shifts.church['id']}/teams/{shifts.team['id']}/scheduling",
        headers=shifts.headers,
        json={"schedulingUnit": "session"},
    )
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")

    shifts.ask(worship)

    assert len(shifts.requests(worship)) == 1
    assert shifts.requests(rehearsal) == []


def test_declining_covers_the_whole_shift(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")
    shifts.ask(worship)
    [other] = shifts.requests(rehearsal)

    shifts.answer(rehearsal, other["id"], "decline")

    assert len(shifts.requests(worship, "rejected")) == 1
    assert len(shifts.requests(rehearsal, "rejected")) == 1


def test_sessions_in_different_shifts_are_invited_separately(shifts) -> None:
    assert shifts.arrange(["Worship"], ["Rehearsal"]).status_code == 200
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")

    shifts.ask(worship)

    assert shifts.requests(rehearsal) == []


def test_a_shift_naming_another_team_does_not_apply(shifts) -> None:
    other = "00000000-0000-7000-8000-000000000001"
    saved = shifts.arrange(["Worship"], ["Rehearsal"], team_ids=[other])
    assert saved.status_code == 200, saved.text
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")

    shifts.ask(worship)

    assert len(shifts.requests(rehearsal)) == 1


def test_a_full_session_is_left_out_of_the_next_invitation(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal", 1)
    shifts.ask(worship, 0)

    shifts.ask(worship, 1)

    assert len(shifts.requests(worship)) == 2
    assert len(shifts.requests(rehearsal)) == 1


def test_a_session_added_to_a_shift_is_asked_about_on_its_own(shifts) -> None:
    worship = shifts.serve("Worship")
    accepted = shifts.ask(worship)
    shifts.answer(worship, accepted["id"], "accept")

    rehearsal = shifts.serve("Rehearsal")

    assert len(shifts.people(worship)) == 1
    [extra] = shifts.requests(rehearsal)
    assert extra["teamMembershipId"] == accepted["teamMembershipId"]
    assert extra["invitationGroupId"] is None


def test_a_session_leaving_a_shift_is_answered_on_its_own(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")
    asked = shifts.ask(worship)

    assert shifts.arrange(["Worship"], ["Rehearsal"]).status_code == 200
    shifts.answer(worship, asked["id"], "accept")

    assert len(shifts.requests(rehearsal)) == 1


def test_removing_someone_removes_them_from_the_whole_shift(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")
    shifts.answer(worship, shifts.ask(worship)["id"], "accept")
    [assignment] = shifts.people(worship)

    removed = shifts.post(
        f"/api/v1/events/campus/{worship}/volunteers/drop/{assignment['assignmentId']}"
    )

    assert removed.status_code == 200, removed.text
    assert shifts.people(rehearsal) == []


def test_a_shift_has_one_arrival_for_each_day(shifts) -> None:
    worship = shifts.serve("Worship")
    shifts.serve("Rehearsal")
    people = shifts.scheduled_team(worship)["eligibleVolunteers"]
    me = next(
        index
        for index, person in enumerate(people)
        if person["email"] == "dev@a244.tech"
    )
    asked = shifts.ask(worship, me)

    mine = shifts.client.get(
        "/api/v1/events/campus/volunteer-requests", headers=shifts.headers
    ).json()

    calls = {
        item["sessionName"]: datetime.fromisoformat(item["callTime"])
        for item in mine
        if item["invitationGroupId"] == shifts.requests(worship)[0]["invitationGroupId"]
    }
    assert asked["id"] in {item["id"] for item in mine}
    rehearsal = datetime.fromisoformat(shifts.sessions()["Rehearsal"]["startsAt"])
    # Rehearsal is two days earlier, so worship keeps its own arrival.
    service = datetime.fromisoformat(shifts.sessions()["Worship"]["startsAt"])
    assert calls == {"Worship": service, "Rehearsal": rehearsal}


def test_a_declined_shift_is_replaced_as_a_whole(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")
    asked = shifts.ask(worship, 0)
    shifts.answer(worship, asked["id"], "decline")
    people = shifts.scheduled_team(worship)["eligibleVolunteers"]

    replaced = shifts.post(
        f"/api/v1/events/campus/{worship}/volunteer-requests/{asked['id']}/replacement",
        {
            "teamMembershipId": people[1]["teamMembershipId"],
            "roleName": "Sound",
            "confirmConflict": True,
            "confirmWarnings": True,
        },
    )

    assert replaced.status_code == 201, replaced.text
    [first], [second] = shifts.requests(worship), shifts.requests(rehearsal)
    assert first["invitationGroupId"] == second["invitationGroupId"] is not None


def test_accepting_every_item_of_a_shift_together_succeeds(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")
    shifts.ask(worship)
    items = [
        {"eventTeamId": team, "requestId": shifts.requests(team)[0]["id"]}
        for team in (worship, rehearsal)
    ]

    result = shifts.post(
        "/api/v1/events/campus/volunteer-requests/respond",
        {"action": "accept", "responses": items},
    )

    assert result.status_code == 200, result.text
    assert result.json()["failed"] == []
    assert len(result.json()["succeeded"]) == 2
    assert len(shifts.people(rehearsal)) == 1


def test_template_shifts_reach_the_dates_that_follow_it(shifts) -> None:
    result = shifts.save(
        shifts=[
            {"name": "Sunday", "sessionIndexes": [0]},
            {"name": "Friday", "sessionIndexes": [1]},
        ]
    )
    assert result.status_code == 200, result.text

    planned = shifts.client.get(shifts.url, headers=shifts.headers).json()

    assert planned["hasOwnShifts"] is False
    assert [item["name"] for item in planned["shifts"]] == ["Sunday", "Friday"]
    sessions = shifts.sessions()
    assert planned["shifts"][0]["sessionIds"] == [sessions["Worship"]["id"]]


def test_later_sessions_on_the_same_day_share_the_first_arrival(shifts) -> None:
    early = {"name": "Early", "localStart": "08:00"}
    shifts.save(sessions=[*shifts.template["sessions"], early])
    # A newly added session stays out of invitations until confirmed.
    added = shifts.sessions()["Early"]["id"]
    assert shifts.post(f"{shifts.url}/sessions/{added}/confirm").status_code == 200
    worship, first = shifts.serve("Worship"), shifts.serve("Early")
    people = shifts.scheduled_team(worship)["eligibleVolunteers"]
    me = next(
        index
        for index, person in enumerate(people)
        if person["email"] == "dev@a244.tech"
    )
    shifts.ask(worship, me)
    [invite] = shifts.requests(first)

    mine = shifts.client.get(
        "/api/v1/events/campus/volunteer-requests", headers=shifts.headers
    ).json()

    calls = {
        item["sessionName"]: datetime.fromisoformat(item["callTime"])
        for item in mine
        if item["invitationGroupId"] == invite["invitationGroupId"]
    }
    start = datetime.fromisoformat(shifts.sessions()["Early"]["startsAt"])
    assert calls == {"Early": start, "Worship": start}


def test_a_re_ask_says_what_declining_would_also_drop(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")
    shifts.answer(worship, shifts.ask(worship)["id"], "accept")

    moved = shifts.post(
        f"{shifts.url}/sessions",
        {**shifts.sessions()["Rehearsal"], "localStart": "18:00"},
    )

    assert moved.status_code == 200, moved.text
    [again] = shifts.requests(rehearsal)
    assert again["alsoOnSessionNames"] == ["Worship"]
