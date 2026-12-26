"""Sessions in one shift share a crew, who are invited and answer as one."""

from datetime import datetime
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.test_template_changes import Plan


class Shifts(Plan):
    """A published date with a rehearsal two days before worship."""

    crews: tuple[str, str]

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

    def saved_event(self) -> dict:
        response = self.client.get(self.url, headers=self.headers)
        assert response.status_code == 200, response.text
        return response.json()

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
        assert plan.arrange(["Worship", "Rehearsal"]).status_code == 200
        yield plan


def test_one_invitation_covers_the_shift_and_is_accepted_together(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")

    asked = shifts.ask(worship)

    [first] = shifts.requests(worship)
    [second] = shifts.requests(rehearsal)
    assert first["invitationGroupId"] == second["invitationGroupId"] is not None
    shifts.answer(worship, asked["id"], "accept")
    assert len(shifts.people(worship)) == 1
    assert len(shifts.people(rehearsal)) == 1


def test_sessions_stand_alone_unless_they_share_a_shift(shifts) -> None:
    assert shifts.arrange().status_code == 200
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

    assert shifts.requests(rehearsal) == []


def test_a_full_session_is_left_out_of_the_next_invitation(shifts) -> None:
    # Set up while each has its own crew: a crew's edits reach all its sessions.
    assert shifts.arrange().status_code == 200
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal", 1)
    assert shifts.arrange(["Worship", "Rehearsal"]).status_code == 200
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
    follow = shifts.post(f"{shifts.url}/shifts", {"shifts": None})
    assert follow.status_code == 200, follow.text
    result = shifts.save(
        shifts=[
            {"name": "Weekend", "sessionIndexes": [0, 1]},
            {"name": "Alone", "sessionIndexes": [0]},
        ]
    )
    assert result.status_code == 200, result.text

    planned = shifts.client.get(shifts.url, headers=shifts.headers).json()

    assert planned["hasOwnShifts"] is False
    # One session on its own is not a shift.
    assert [item["name"] for item in planned["shifts"]] == ["Weekend"]
    sessions = shifts.sessions()
    assert set(planned["shifts"][0]["sessionIds"]) == {
        sessions["Worship"]["id"],
        sessions["Rehearsal"]["id"],
    }


def test_later_sessions_on_the_same_day_share_the_first_arrival(shifts) -> None:
    early = {"name": "Early", "localStart": "08:00"}
    shifts.save(sessions=[*shifts.template["sessions"], early])
    # A newly added session stays out of invitations until confirmed.
    added = shifts.sessions()["Early"]["id"]
    assert shifts.post(f"{shifts.url}/sessions/{added}/confirm").status_code == 200
    assert shifts.arrange(["Early", "Worship", "Rehearsal"]).status_code == 200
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


def test_an_empty_session_joining_a_shift_gets_its_teams_and_people(shifts) -> None:
    assert shifts.arrange().status_code == 200
    worship = shifts.serve("Worship")
    asked = shifts.ask(worship)
    shifts.answer(worship, asked["id"], "accept")
    assert shifts.sessions()["Rehearsal"]["id"] not in team_sessions(shifts)

    assert shifts.arrange(["Worship", "Rehearsal"]).status_code == 200

    [rehearsal] = team_sessions(shifts)[shifts.sessions()["Rehearsal"]["id"]]
    assert rehearsal["roles"]["Sound"]["count"] == 2
    [extra] = shifts.requests(rehearsal["id"])
    assert extra["teamMembershipId"] == asked["teamMembershipId"]


def test_teams_can_be_copied_from_another_session_without_its_people(shifts) -> None:
    assert shifts.arrange().status_code == 200
    worship = shifts.serve("Worship")
    shifts.ask(worship)
    ids = {name: item["id"] for name, item in shifts.sessions().items()}
    body = {"fromSessionId": ids["Worship"], "sessionIds": [ids["Rehearsal"]]}

    copied = shifts.post(f"{shifts.url}/teams/copy", body)

    assert copied.status_code == 200, copied.text
    [rehearsal] = team_sessions(shifts)[ids["Rehearsal"]]
    assert rehearsal["roles"]["Sound"]["count"] == 2
    assert len(shifts.requests(worship)) == 1
    assert shifts.requests(rehearsal["id"]) == []
    assert shifts.post(f"{shifts.url}/teams/copy", body).status_code == 409


def test_a_session_already_in_a_shift_can_stay_without_teams(shifts) -> None:
    shifts.serve("Worship")

    [shift] = shifts.saved_event()["shifts"]
    renamed = shifts.post(
        f"{shifts.url}/shifts", {"shifts": [{**shift, "name": "New"}]}
    )

    assert renamed.status_code == 200, renamed.text
    assert shifts.sessions()["Rehearsal"]["id"] not in team_sessions(shifts)


def team_sessions(plan: Shifts) -> dict[str, list[dict]]:
    found: dict[str, list[dict]] = {}
    for ministry in plan.saved_event()["ministries"]:
        for team in ministry["teams"]:
            found.setdefault(team["sessionId"], []).append(team)
    return found


def shift_of_team(plan: Shifts, team_id: str) -> list[dict]:
    return [
        item for item in plan.saved_event()["shifts"] if item["teamIds"] == [team_id]
    ]


def set_shift(plan: Shifts, event_team_id: str, *names: str):
    sessions = plan.sessions()
    return plan.post(
        f"{plan.url}/teams/{event_team_id}/shift",
        {"name": "Evening", "sessionIds": [sessions[name]["id"] for name in names]},
    )


def test_a_team_sets_its_own_shift_and_is_added_where_it_is_missing(shifts) -> None:
    assert shifts.arrange().status_code == 200
    worship = shifts.serve("Worship")
    asked = shifts.ask(worship)
    shifts.answer(worship, asked["id"], "accept")

    saved = set_shift(shifts, worship, "Worship", "Rehearsal")

    assert saved.status_code == 200, saved.text
    [rehearsal] = team_sessions(shifts)[shifts.sessions()["Rehearsal"]["id"]]
    [extra] = shifts.requests(rehearsal["id"])
    assert extra["teamMembershipId"] == asked["teamMembershipId"]

    alone = set_shift(shifts, worship, "Worship")

    assert alone.status_code == 200, alone.text
    assert shifts.saved_event()["shifts"] == []
    # The team stays where the crew left, with its people chosen separately.
    assert len(team_sessions(shifts)) == 2


def test_changing_one_teams_shift_leaves_another_teams_alone(shifts) -> None:
    teams = [team for item in shifts.church["ministries"] for team in item["teams"]]
    other = next(team for team in teams if team["id"] != shifts.team["id"])
    sessions = shifts.sessions()
    added = shifts.post(
        f"{shifts.url}/teams",
        {
            "teamId": other["id"],
            "sessionIds": [item["id"] for item in sessions.values()],
        },
    )
    assert added.status_code == 200, added.text
    worship, _ = shifts.serve("Worship"), shifts.serve("Rehearsal")

    assert set_shift(shifts, worship, "Worship").status_code == 200

    assert shift_of_team(shifts, shifts.team["id"]) == []
    [kept] = shift_of_team(shifts, other["id"])
    assert set(kept["sessionIds"]) == {item["id"] for item in sessions.values()}


def test_a_shift_keeps_the_session_it_was_opened_from(shifts) -> None:
    worship = shifts.serve("Worship")

    assert set_shift(shifts, worship, "Rehearsal").status_code == 422


def change_roles(plan: Shifts, event_team_id: str, roles: dict[str, int], **more):
    return plan.client.patch(
        f"/api/v1/events/campus/{event_team_id}/roles",
        headers=plan.headers,
        json={
            "roles": {name: {"count": n, "emoji": None} for name, n in roles.items()},
            **more,
        },
    )


def role_counts(plan: Shifts, event_team_id: str) -> dict[str, int]:
    roles = plan.scheduled_team(event_team_id)["roles"]
    return {name: role["count"] for name, role in roles.items()}


def test_changing_a_crews_roles_reaches_every_session_it_serves(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")
    wanted = {"Sound": 2, "Acoustic guitar": 1}

    assert change_roles(shifts, worship, wanted).status_code == 200

    assert role_counts(shifts, worship) == wanted
    assert role_counts(shifts, rehearsal) == wanted


def test_sessions_with_separate_crews_keep_their_own_roles(shifts) -> None:
    assert shifts.arrange().status_code == 200
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")

    assert change_roles(shifts, worship, {"Sound": 2, "Keys": 1}).status_code == 200

    assert role_counts(shifts, rehearsal) == {"Sound": 2}


def test_a_role_only_one_session_needs_survives_a_crew_change(shifts) -> None:
    assert shifts.arrange().status_code == 200
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")
    different = {"Sound": 1, "Runner": 1}
    assert change_roles(shifts, rehearsal, different).status_code == 200
    joined = set_shift(shifts, worship, "Worship", "Rehearsal")
    assert joined.status_code == 200, joined.text

    assert change_roles(shifts, worship, {"Sound": 2, "Keys": 1}).status_code == 200

    # Only the new role is carried over: the rest was not part of this change.
    assert role_counts(shifts, rehearsal) == {**different, "Keys": 1}


def test_renaming_a_role_asks_its_volunteer_once_for_the_whole_shift(shifts) -> None:
    worship, rehearsal = shifts.serve("Worship"), shifts.serve("Rehearsal")
    shifts.answer(worship, shifts.ask(worship)["id"], "accept")
    [person] = shifts.people(worship)
    assert len(shifts.people(rehearsal)) == 1

    unanswered = change_roles(shifts, worship, {"Mixing": 2})
    assert unanswered.status_code == 422
    assert role_counts(shifts, rehearsal) == {"Sound": 2}

    choice = {
        "assignmentId": person["assignmentId"],
        "action": "reassign",
        "roleName": "Mixing",
    }
    renamed = change_roles(shifts, worship, {"Mixing": 2}, affectedVolunteers=[choice])
    assert renamed.status_code == 200, renamed.text

    [asked], [also] = shifts.requests(worship), shifts.requests(rehearsal)
    assert (asked["roleName"], also["roleName"]) == ("Mixing", "Mixing")
    shifts.answer(worship, asked["id"], "accept")
    assert len(shifts.people(rehearsal)) == 1


def test_a_call_time_set_at_a_later_session_moves_the_days_arrival(shifts) -> None:
    shifts.add_noon()
    sessions = shifts.sessions()
    assert shifts.arrange(["Worship", "Noon"]).status_code == 200
    worship, noon = shifts.serve("Worship"), shifts.serve("Noon")
    day = sessions["Worship"]["startsAt"][:10]

    saved = change_roles(shifts, noon, {"Sound": 2}, callTime={"local": f"{day}T08:30"})

    assert saved.status_code == 200, saved.text
    first, later = shifts.scheduled_team(worship), shifts.scheduled_team(noon)
    assert first["callTime"] is not None
    assert first["arrivesAt"] == later["arrivesAt"] == first["callTime"]
    assert later["callTime"] is None


def crew_template(
    plan: Shifts, evening: str = "Sound", morning: str = "Keys", **changes
):
    """Two crews of one team that meet at rehearsal, each with its own roles."""
    morning_id, evening_id = plan.crews
    team_id = plan.team["id"]

    def setup(role: str, shift_id: str | None = None) -> dict:
        return {
            "teamId": team_id,
            "shiftId": shift_id,
            "roles": {role: {"count": 1, "emoji": None}},
        }

    saved = {item["name"]: item.get("id") for item in plan.template["sessions"]}
    return plan.save(
        sessions=[
            {
                "id": saved.get("Rehearsal"),
                "name": "Rehearsal",
                "localStart": "19:00",
                "dayOffset": -2,
                "teams": [setup(morning, morning_id), setup(evening, evening_id)],
            },
            {
                "id": saved.get("Worship"),
                "name": "Worship",
                "localStart": "10:00",
                "teams": [setup(morning)],
            },
            {
                "id": saved.get("Late"),
                "name": "Late",
                "localStart": "18:00",
                "teams": [setup(evening)],
            },
        ],
        shifts=[
            {
                "id": shift_id,
                "name": name,
                "sessionIndexes": [0, index],
                "teamIds": [team_id],
            }
            for shift_id, name, index in (
                (morning_id, "Morning", 1),
                (evening_id, "Evening", 2),
            )
        ],
        **changes,
    )


@pytest.fixture
def two_crews(shifts):
    follow = shifts.post(f"{shifts.url}/shifts", {"shifts": None})
    assert follow.status_code == 200, follow.text
    shifts.crews = (str(uuid4()), str(uuid4()))
    result = crew_template(shifts, updateUpcoming=True)
    assert result.status_code == 200, result.text
    return shifts


def crew_roles(plan: Shifts, session: str) -> dict[str, list[str]]:
    rows = team_sessions(plan)[plan.sessions()[session]["id"]]
    return {row["shiftId"]: sorted(row["roles"]) for row in rows}


def test_two_crews_keep_their_own_roles_where_they_meet(two_crews) -> None:
    morning, evening = two_crews.crews

    [rehearsal] = [
        item for item in two_crews.template["sessions"] if item["name"] == "Rehearsal"
    ]
    assert [item["shiftId"] for item in rehearsal["teams"]] == [morning, evening]
    assert crew_roles(two_crews, "Rehearsal") == {
        morning: ["Keys"],
        evening: ["Sound"],
    }


def test_a_template_change_reaches_only_that_crew(two_crews) -> None:
    morning, evening = two_crews.crews

    result = crew_template(two_crews, "Drums", updateUpcoming=True)

    assert result.status_code == 200, result.text
    assert crew_roles(two_crews, "Rehearsal") == {
        morning: ["Keys"],
        evening: ["Drums"],
    }


def test_a_date_with_its_own_crews_still_follows_the_template(two_crews) -> None:
    # Sets this date's own arrangement: the same crews under new ids, and a third.
    names = {"Early Birds": "Worship", "Evening": "Late"}
    sessions = two_crews.sessions()
    arranged = two_crews.post(
        f"{two_crews.url}/shifts",
        {
            "shifts": [
                {
                    "name": name,
                    "sessionIds": [sessions["Rehearsal"]["id"], sessions[other]["id"]],
                    "teamIds": [two_crews.team["id"]],
                }
                for name, other in names.items()
            ]
            + [
                {
                    "name": "Extra",
                    "sessionIds": [sessions["Worship"]["id"], sessions["Late"]["id"]],
                    "teamIds": [two_crews.team["id"]],
                }
            ]
        },
    )
    assert arranged.status_code == 200, arranged.text
    before = {item["name"]: item["id"] for item in two_crews.saved_event()["shifts"]}
    assert before["Evening"] != two_crews.crews[1]

    result = crew_template(two_crews, "Drums", updateUpcoming=True)

    assert result.status_code == 200, result.text
    assert crew_roles(two_crews, "Rehearsal") == {
        before["Early Birds"]: ["Keys"],
        before["Evening"]: ["Drums"],
    }
    assert crew_roles(two_crews, "Late") == {
        before["Evening"]: ["Drums"],
        # An added crew is set up alike at both, and the template leaves it be.
        before["Extra"]: ["Keys"],
    }

    # The renamed crew is the only one left to be the template's morning crew.
    changed = crew_template(two_crews, "Drums", "Organ", updateUpcoming=True)
    assert changed.status_code == 200, changed.text
    assert crew_roles(two_crews, "Rehearsal")[before["Early Birds"]] == ["Organ"]


def test_a_new_date_starts_with_a_team_for_each_crew(two_crews) -> None:
    upcoming = two_crews.client.get(
        f"/api/v1/events/recurring/{two_crews.church['id']}", headers=two_crews.headers
    ).json()["series"]
    series = next(
        item
        for item in upcoming
        if item["sessionTemplateId"] == two_crews.template["id"]
    )
    event = two_crews.post(
        f"/api/v1/events/recurring/{series['id']}/occurrences",
        {"status": "published", "originalOccurrenceAt": series["upcoming"][0]},
    ).json()
    two_crews.url = f"/api/v1/events/campus/{event['id']}"

    morning, evening = two_crews.crews
    assert crew_roles(two_crews, "Rehearsal") == {
        morning: ["Keys"],
        evening: ["Sound"],
    }


def test_a_crews_setup_needs_that_crew_to_serve_there(two_crews) -> None:
    sessions = [dict(item) for item in two_crews.template["sessions"]]
    late = next(item for item in sessions if item["name"] == "Late")
    late["teams"] = [{**late["teams"][0], "shiftId": two_crews.crews[0]}]

    assert two_crews.save(sessions=sessions).status_code == 422


def test_a_crew_joining_another_crews_session_brings_its_own_roles(two_crews) -> None:
    [worship] = team_sessions(two_crews)[two_crews.sessions()["Worship"]["id"]]

    joined = set_shift(two_crews, worship["id"], "Worship", "Rehearsal", "Late")

    assert joined.status_code == 200, joined.text
    assert sorted(crew_roles(two_crews, "Late").values()) == [["Keys"], ["Sound"]]


def test_a_crew_leaving_another_crews_session_takes_its_people(two_crews) -> None:
    [worship] = team_sessions(two_crews)[two_crews.sessions()["Worship"]["id"]]
    joined = set_shift(two_crews, worship["id"], "Worship", "Rehearsal", "Late")
    assert joined.status_code == 200, joined.text
    late = two_crews.sessions()["Late"]["id"]
    person = two_crews.scheduled_team(worship["id"])["eligibleVolunteers"][0]
    asked = two_crews.post(
        f"/api/v1/events/campus/{worship['id']}/volunteers",
        {
            "teamMembershipId": person["teamMembershipId"],
            "roleName": "Keys",
            "confirmConflict": True,
            "confirmWarnings": True,
        },
    )
    assert asked.status_code == 201, asked.text
    assert len(team_sessions(two_crews)[late]) == 2

    left = set_shift(two_crews, worship["id"], "Worship", "Rehearsal")

    assert left.status_code == 200, left.text
    # No nameless team stays behind beside the evening crew.
    [evening] = team_sessions(two_crews)[late]
    assert list(evening["roles"]) == ["Sound"]
    assert evening["volunteerRequests"] == []
    # They are still asked about the sessions their crew kept.
    assert len(two_crews.requests(worship["id"])) == 1
