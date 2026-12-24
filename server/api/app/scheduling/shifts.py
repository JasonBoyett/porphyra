"""Which sessions one crew serves together.

Every session is filled on its own unless it is in a shift. A shift is a named
group of sessions that share the same people. It can name the teams it is for,
so two teams can divide the same services differently. A team uses the shifts
that name it, otherwise the unnamed ones.

A session can be in several shifts: Friday's sound check has both the morning
and the evening crew. Each crew then has its own row for the team, marked with
its shift. Planners see shifts as blocks and never need the word.
"""

from datetime import date, datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field
from sqlalchemy.orm import object_session

from app.db.models import CampusEvent, CampusEventTeam, SessionTemplate


class ShiftData(BaseModel):
    id: UUID
    name: str
    session_ids: list[UUID]
    team_ids: list[UUID] = Field(default_factory=list)


def event_shifts(event: CampusEvent) -> list[ShiftData]:
    """The date's own arrangement, otherwise its template's.

    A shift needs two sessions. With one left, that session stands alone.
    """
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
    kept = [
        shift.model_copy(
            update={"session_ids": [i for i in shift.session_ids if i in present]}
        )
        for shift in shifts
    ]
    return [shift for shift in kept if len(set(shift.session_ids)) > 1]


def team_rows(event: CampusEvent, team_id: UUID) -> list[CampusEventTeam]:
    return [
        row
        for ministry in event.ministries
        for row in ministry.teams
        if row.team_id == team_id
    ]


def crews_at(event: CampusEvent, team_id: UUID, session_id: UUID) -> list[ShiftData]:
    """The shifts whose crew for this team is expected at a session."""
    shifts = event_shifts(event)
    mine = [shift for shift in shifts if team_id in shift.team_ids] or [
        shift for shift in shifts if not shift.team_ids
    ]
    serves = {row.session_id for row in team_rows(event, team_id)}
    return [
        shift
        for shift in mine
        if session_id in shift.session_ids
        and any(i in serves for i in shift.session_ids if i != session_id)
    ]


def shift_of(row: CampusEventTeam) -> ShiftData | None:
    crews = crews_at(row.event_ministry.event, row.team_id, row.session_id)
    if row.shift_id is not None:
        return next((shift for shift in crews if shift.id == row.shift_id), None)
    return crews[0] if len(crews) == 1 else None


def shift_rows(
    row: CampusEventTeam, now: datetime | None = None
) -> list[CampusEventTeam]:
    """The event-team rows one invitation to `row` covers, earliest first.

    With `now`, other sessions that have started or are still unconfirmed are
    left out. The row being asked about is always included.
    """
    shift = shift_of(row)
    if shift is None:
        return [row]
    event = row.event_ministry.event
    rows = []
    for item in team_rows(event, row.team_id):
        if item.id != row.id:
            theirs = shift_of(item) if item.session_id in shift.session_ids else None
            if theirs is None or theirs.id != shift.id:
                continue
            if now is not None and (
                item.session.is_pending or item.session.window(event)[0] <= now
            ):
                continue
        rows.append(item)
    return sorted(rows, key=lambda item: item.session.window(event)[0])


def first_that_day(
    row: CampusEventTeam, team_membership_id: UUID | None = None
) -> CampusEventTeam:
    """The first session this crew serves on the same day.

    With a person, only sessions they are on, or are being asked about, count.
    """
    event = row.event_ministry.event
    zone = ZoneInfo(event.time_zone)

    def day(item: CampusEventTeam) -> date:
        return item.session.window(event)[0].astimezone(zone).date()

    def has_them(item: CampusEventTeam) -> bool:
        return any(
            held.team_membership_id == team_membership_id for held in item.volunteers
        ) or any(
            held.team_membership_id == team_membership_id and held.status == "pending"
            for held in item.volunteer_requests
        )

    return next(
        item
        for item in shift_rows(row)
        if day(item) == day(row)
        and (item.id == row.id or team_membership_id is None or has_them(item))
    )


def arrival(
    row: CampusEventTeam, team_membership_id: UUID | None = None
) -> datetime | None:
    """A crew has one call time a day: that of the first session it serves."""
    if shift_of(row) is None:
        return row.call_time
    first = first_that_day(row, team_membership_id)
    return first.call_time or first.session.window(row.event_ministry.event)[0]
