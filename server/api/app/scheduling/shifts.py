"""Which sessions a team serves as one unit.

A shift is a named group of sessions. A shift can name the teams it is for, so
the band and the sound team can divide the same services differently. A team
uses the shifts that name it, otherwise the unnamed ones. With neither, all of
an event's sessions are one shift. This only matters to teams scheduled by
whole shift.
"""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field
from sqlalchemy.orm import object_session

from app.db.models import CampusEvent, CampusEventTeam, SessionTemplate


class ShiftData(BaseModel):
    id: UUID
    name: str
    session_ids: list[UUID]
    team_ids: list[UUID] = Field(default_factory=list)


def event_shifts(event: CampusEvent) -> list[ShiftData]:
    """The date's own arrangement, otherwise its template's."""
    present = {session.id for session in event.sessions}
    if event.shifts is not None:
        shifts = [ShiftData.model_validate(item) for item in event.shifts]
    else:
        db = object_session(event)
        template = (
            db.get(SessionTemplate, event.session_template_id)
            if db and event.session_template_id
            else None
        )
        by_slot = {
            str(session.origin_template_session_id): session.id
            for session in event.sessions
        }
        shifts = [
            ShiftData(
                id=item["id"],
                name=item["name"],
                session_ids=[
                    by_slot[slot]
                    for slot in item["template_session_ids"]
                    if slot in by_slot
                ],
                team_ids=item["team_ids"],
            )
            for item in (template.shifts if template else [])
        ]
    return [
        shift.model_copy(
            update={"session_ids": [i for i in shift.session_ids if i in present]}
        )
        for shift in shifts
    ]


def unit_session_ids(event: CampusEvent, team_id: UUID, session_id: UUID) -> set[UUID]:
    shifts = event_shifts(event)
    mine = [shift for shift in shifts if team_id in shift.team_ids] or [
        shift for shift in shifts if not shift.team_ids
    ]
    if not mine:
        return {session.id for session in event.sessions}
    for shift in mine:
        if session_id in shift.session_ids:
            return set(shift.session_ids)
    return {session_id}


def shift_rows(
    row: CampusEventTeam, now: datetime | None = None
) -> list[CampusEventTeam]:
    """The event-team rows one invitation to `row` covers, earliest first.

    With `now`, other sessions that have started or are still unconfirmed are
    left out. The row being asked about is always included.
    """
    if row.team.scheduling_unit != "shift":
        return [row]
    event = row.event_ministry.event
    unit = unit_session_ids(event, row.team_id, row.session_id)
    rows = [
        item
        for ministry in event.ministries
        for item in ministry.teams
        if item.team_id == row.team_id
        and item.session_id in unit
        and (
            item.id == row.id
            or now is None
            or not item.session.is_pending
            and item.session.window(event)[0] > now
        )
    ]
    return sorted(rows, key=lambda item: item.session.window(event)[0])
