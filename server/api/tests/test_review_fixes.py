"""Shifts survive customizing, extra roles survive re-inviting, doors move."""

from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.test_shifts import Shifts


@pytest.fixture
def plan():
    with TestClient(app) as client:
        item = Shifts(client)
        item.use_shifts()
        try:
            yield item
        finally:
            # API tests share one database.
            client.put(
                f"/api/v1/churches/{item.church['id']}"
                f"/teams/{item.team['id']}/scheduling",
                headers=item.headers,
                json={"schedulingUnit": "session"},
            )


def _invite_covers_both(plan) -> None:
    worship, rehearsal = plan.sessions().values()
    first, second = plan.serve(worship["name"]), plan.serve(rehearsal["name"])
    plan.ask(first)
    assert len(plan.requests(second)) == 1


@pytest.mark.parametrize("name", ["Worship", "Rehearsal"])
def test_a_customized_session_stays_in_its_shift(plan, name) -> None:
    plan.save(shifts=[{"name": "Weekend", "sessionIndexes": [0, 1]}])
    session = plan.sessions()[name]

    renamed = plan.post(f"{plan.url}/sessions", {**session, "name": "Special"})

    assert renamed.status_code == 200, renamed.text
    assert plan.sessions()["Special"]["templateSessionId"] is None
    _invite_covers_both(plan)


def _with_two_roles(plan) -> tuple[str, dict]:
    """Someone accepted on Rehearsal as Sound, also holding the only MD spot."""
    event_team = plan.schedule(plan.sessions()["Rehearsal"])
    roles = {name: {"count": 1, "emoji": None} for name in ("Sound", "MD")}
    plan.client.patch(
        f"/api/v1/events/campus/{event_team}/roles",
        headers=plan.headers,
        json={"roles": roles},
    )
    plan.answer(event_team, plan.ask(event_team)["id"], "accept")
    [person] = plan.people(event_team)
    extra = plan.post(
        f"/api/v1/events/campus/{event_team}"
        f"/volunteers/{person['assignmentId']}/secondary-roles",
        {"roleNames": ["MD"]},
    )
    assert extra.status_code == 200, extra.text
    return event_team, person


@pytest.fixture
def team_roles(plan):
    url = f"/api/v1/scheduling/ministries/{plan.ministry['id']}/level"
    before = plan.ministry.get("schedulingLevel", "basic")
    result = plan.client.patch(url, headers=plan.headers, json={"level": "team_roles"})
    assert result.status_code == 200, result.text
    yield plan
    plan.client.patch(url, headers=plan.headers, json={"level": before})


def test_extra_roles_are_held_and_restored_when_a_session_moves(team_roles) -> None:
    plan = team_roles
    event_team, person = _with_two_roles(plan)
    rehearsal = plan.sessions()["Rehearsal"]

    plan.post(f"{plan.url}/sessions", {**rehearsal, "localStart": "18:00"})

    [again] = plan.requests(event_team)
    assert again["secondaryRoleNames"] == ["MD"]
    assert plan.scheduled_team(event_team)["roles"]["MD"]["pendingCount"] == 1
    others = plan.scheduled_team(event_team)["eligibleVolunteers"]
    taken = plan.post(
        f"/api/v1/events/campus/{event_team}/volunteers",
        {
            "teamMembershipId": next(
                item["teamMembershipId"]
                for item in others
                if item["teamMembershipId"] != person["teamMembershipId"]
            ),
            "roleName": "MD",
            "confirmConflict": True,
            "confirmWarnings": True,
        },
    )
    assert taken.status_code == 409, taken.text

    plan.answer(event_team, again["id"], "accept")

    [back] = plan.people(event_team)
    assert back["secondaryRoleNames"] == ["MD"]
    assert back["droppedRoleNames"] == []
    roles = plan.scheduled_team(event_team)["roles"]
    assert roles["MD"]["scheduledUsers"] == [back["userId"]]


def test_editing_role_counts_keeps_extra_roles(team_roles) -> None:
    plan = team_roles
    event_team, person = _with_two_roles(plan)

    edited = plan.client.patch(
        f"/api/v1/events/campus/{event_team}/roles",
        headers=plan.headers,
        json={
            "roles": {
                "Sound": {"count": 2, "emoji": None},
                "MD": {"count": 1, "emoji": None},
            }
        },
    )

    assert edited.status_code == 200, edited.text
    roles = plan.scheduled_team(event_team)["roles"]
    assert roles["MD"]["scheduledUsers"] == [person["userId"]]


def _doors(plan) -> tuple[datetime, bool]:
    event = plan.client.get(plan.url, headers=plan.headers).json()
    return datetime.fromisoformat(event["publicDoorsAt"]), event["doorsMoved"]


def test_doors_move_with_the_service_and_say_so(plan) -> None:
    worship, rehearsal = plan.template["sessions"]
    event = plan.client.get(plan.url, headers=plan.headers).json()
    start = datetime.fromisoformat(event["startsAt"])
    zone_start = plan.sessions()["Worship"]["localStart"]
    assert zone_start == "10:00:00"
    local_day = start.date().isoformat()
    set_doors = plan.client.patch(
        plan.url,
        headers=plan.headers,
        json={
            "campusId": event["campusId"],
            "title": event["title"],
            "description": event["description"],
            "startsAt": {"local": f"{local_day}T10:00:00"},
            "publicDoorsAt": {"local": f"{local_day}T09:30:00"},
        },
    )
    assert set_doors.status_code == 200, set_doors.text
    before, moved = _doors(plan)
    assert moved is False

    plan.save(
        sessions=[{**worship, "localStart": "08:00"}, rehearsal], updateUpcoming=True
    )

    after, moved = _doors(plan)
    new_start = datetime.fromisoformat(plan.sessions()["Worship"]["startsAt"])
    assert new_start - after == timedelta(minutes=30)
    assert after != before
    assert moved is True
    seen = plan.post(f"{plan.url}/door-times/acknowledge")
    assert seen.status_code == 200, seen.text
    assert _doors(plan)[1] is False
