"""Teams that templates and series describe, and their saved counterparts.

A template or series only *describes* teams. Rows are created when a date is
saved, so nothing has to be kept in step for dates nobody has touched.
"""

from collections.abc import Sequence
from datetime import datetime, timedelta
from typing import Any, cast
from uuid import UUID

from fastapi import HTTPException
from pydantic import Field
from sqlmodel import Session, select

from app.db.models import (
    CampusEvent,
    CampusEventMinistry,
    CampusEventTeam,
    ChurchSeries,
    EventSession,
    SessionTemplate,
    Team,
    TeamTemplate,
    TemplateSession,
)
from app.db.schemas import RoleTemplateData
from app.scheduling.roles import build_team_role_data, ensure_team_roles
from app.schemas import ApiModel


class SeriesTeam(ApiModel):
    team_id: UUID
    # The team template it follows. Its values then replace the ones below.
    template_id: UUID | None = None
    # Which of the team's crews this is for, where two of them share a session.
    # Without one, it is for every crew of the team there.
    shift_id: UUID | None = None
    roles: RoleTemplateData
    notes: list[str] = Field(default_factory=list)
    call_time_offset_minutes: int | None = Field(default=None, ge=-10080, le=10080)


def validate_teams(
    items: Sequence[SeriesTeam], church_id: UUID, db: Session
) -> dict[UUID, Team]:
    teams: dict[UUID, Team] = {}
    seen: set[tuple[UUID, UUID | None]] = set()
    for item in items:
        team = db.get(Team, item.team_id)
        key = (item.team_id, item.shift_id)
        if not team or team.ministry.church_id != church_id or key in seen:
            raise HTTPException(422, "Invalid or duplicate team.")
        seen.add(key)
        teams[team.id] = team
        if item.template_id:
            template = db.get(TeamTemplate, item.template_id)
            if template and template.team_id != team.id:
                raise HTTPException(422, "That template is for another team.")
            if template is None:
                item.template_id = None
    return teams


def resolved(db: Session, items: Sequence[SeriesTeam]) -> list[SeriesTeam]:
    """Read each team through the template it points at, as it is now."""
    found = []
    for item in items:
        template = db.get(TeamTemplate, item.template_id) if item.template_id else None
        if template:
            item = from_template(template).model_copy(
                update={"shift_id": item.shift_id}
            )
        found.append(item)
    return found


def from_template(template: TeamTemplate) -> SeriesTeam:
    return SeriesTeam(
        team_id=template.team_id,
        template_id=template.id,
        roles=RoleTemplateData.model_validate(template.roles),
        notes=list(template.notes),
        call_time_offset_minutes=template.call_time_offset_minutes,
    )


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


def freeze_template(db: Session, church_id: UUID, setup: SeriesTeam) -> None:
    """Before a team template goes, write its setup wherever it was pointed at."""
    frozen = setup.model_copy(update={"template_id": None}).model_dump(mode="json")

    def without(teams: Sequence[Any]) -> list[Any]:
        return [
            {**frozen, "shift_id": team.get("shift_id")}
            if SeriesTeam.model_validate(team).template_id == setup.template_id
            else team
            for team in teams
        ]

    for slot in db.exec(
        select(TemplateSession)
        .join(SessionTemplate)
        .where(SessionTemplate.church_id == church_id)
    ).all():
        slot.teams = without(slot.teams)
        db.add(slot)
    for series in db.exec(
        select(ChurchSeries).where(ChurchSeries.church_id == church_id)
    ).all():
        teams = cast(list[Any], series.definition.get("teams", []))
        series.definition = {**series.definition, "teams": without(teams)}
        db.add(series)


def crew_setup(
    db: Session, session: EventSession, team_id: UUID, shift_id: UUID
) -> SeriesTeam | None:
    """What the session's template describes for one particular crew."""
    slot_id = session.template_session_id
    slot = db.get(TemplateSession, slot_id) if slot_id else None
    described = [SeriesTeam.model_validate(team) for team in slot.teams] if slot else []
    own = [
        item
        for item in described
        if item.team_id == team_id and item.shift_id == shift_id
    ]
    return next(iter(resolved(db, own)), None)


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
    items = resolved(db, items)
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
            team=team,
            shift_id=item.shift_id,
            team_template_id=item.template_id,
            roles=build_team_role_data(item.roles, []).model_dump(mode="json"),
            notes=item.notes,
            call_time=call_time(start, item),
        )
        db.add(row)
        added.setdefault(team.id, row)
    db.flush()
    return added
