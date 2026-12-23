"""Teams that templates and series describe, and their saved counterparts.

A template or series only *describes* teams. Rows are created when a date is
saved, so nothing has to be kept in step for dates nobody has touched.
"""

from collections.abc import Sequence
from datetime import datetime, timedelta
from uuid import UUID

from fastapi import HTTPException
from pydantic import Field
from sqlmodel import Session

from app.db.models import (
    CampusEvent,
    CampusEventMinistry,
    CampusEventTeam,
    EventSession,
    Team,
)
from app.db.schemas import RoleTemplateData
from app.scheduling.roles import build_team_role_data, ensure_team_roles
from app.schemas import ApiModel


class SeriesTeam(ApiModel):
    team_id: UUID
    roles: RoleTemplateData
    notes: list[str] = Field(default_factory=list)
    call_time_offset_minutes: int | None = Field(default=None, ge=-10080, le=10080)


def validate_teams(
    items: Sequence[SeriesTeam], church_id: UUID, db: Session
) -> dict[UUID, Team]:
    teams: dict[UUID, Team] = {}
    for item in items:
        team = db.get(Team, item.team_id)
        if not team or team.ministry.church_id != church_id or team.id in teams:
            raise HTTPException(422, "Invalid or duplicate team.")
        teams[team.id] = team
    return teams


def link_roles(items: Sequence[SeriesTeam], db: Session) -> None:
    """Attach each team's library role ids so comparisons ignore display drift."""
    for item in items:
        item.roles = ensure_team_roles(db, item.team_id, item.roles)


def with_defaults(
    primary: Sequence[SeriesTeam], fallback: Sequence[SeriesTeam]
) -> list[SeriesTeam]:
    """Join two lists of teams. The first wins when both name a team."""
    named = {item.team_id for item in primary}
    return [*primary, *(item for item in fallback if item.team_id not in named)]


def call_time(start: datetime, item: SeriesTeam) -> datetime | None:
    offset = item.call_time_offset_minutes
    return start + timedelta(minutes=offset) if offset is not None else None


def add_session_teams(
    db: Session,
    event: CampusEvent,
    session: EventSession,
    items: Sequence[SeriesTeam],
) -> dict[UUID, CampusEventTeam]:
    """Save the described teams onto one session of a saved date."""
    teams = validate_teams(items, event.church_id, db)
    ministries = {item.ministry_id: item for item in event.ministries}
    start, _ = session.window(event)
    added: dict[UUID, CampusEventTeam] = {}
    for item in items:
        team = teams[item.team_id]
        if team.ministry_id not in ministries:
            ministry = CampusEventMinistry(
                campus_event_id=event.id, ministry_id=team.ministry_id
            )
            event.ministries.append(ministry)
            db.add(ministry)
            db.flush()
            ministries[team.ministry_id] = ministry
        row = CampusEventTeam(
            session_id=session.id,
            session=session,
            campus_event_ministry_id=ministries[team.ministry_id].id,
            event_ministry=ministries[team.ministry_id],
            team_id=team.id,
            roles=build_team_role_data(item.roles, []).model_dump(mode="json"),
            notes=item.notes,
            call_time=call_time(start, item),
        )
        db.add(row)
        added[team.id] = row
    db.flush()
    return added
