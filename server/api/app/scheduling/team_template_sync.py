"""Carry a team template's changes to the upcoming sessions that point at it.

A value someone changed on a date no longer matches the template, so it stays.
"""

from datetime import datetime

from sqlmodel import Session, select

from app.db.models import CampusEventTeam, TeamTemplate
from app.db.schemas import RoleTemplateData
from app.scheduling.roles import same_requirements
from app.scheduling.series_sync import replace_roles
from app.scheduling.session_changes import ask_again
from app.scheduling.session_teams import SeriesTeam, call_time
from app.scheduling.shift_changes import extend_shifts


def followers(
    db: Session, template: TeamTemplate, now: datetime
) -> list[CampusEventTeam]:
    rows = db.exec(
        select(CampusEventTeam).where(CampusEventTeam.team_template_id == template.id)
    ).all()
    return [
        row
        for row in rows
        if (event := row.event_ministry.event).status in {"draft", "published"}
        and row.session.window(event)[0] > now
    ]


def follow_team_template(
    db: Session,
    template: TeamTemplate,
    before: SeriesTeam,
    after: SeriesTeam,
    now: datetime,
) -> None:
    rows = followers(db, template, now)
    for row in rows:
        start, _ = row.session.window(row.event_ministry.event)
        if row.notes == before.notes:
            row.notes = list(after.notes)
        current = RoleTemplateData.model_validate(
            {
                name: {"emoji": role.emoji, "count": role.count}
                for name, role in row.role_data.root.items()
            }
        )
        if same_requirements(current, before.roles) and not same_requirements(
            before.roles, after.roles
        ):
            replace_roles(row, after.roles)
        if row.call_time == call_time(start, before) != call_time(start, after):
            row.call_time = call_time(start, after)
            ask_again(db, row)
        db.add(row)
    db.flush()
    events = {event.id: event for row in rows if (event := row.event_ministry.event)}
    for event in events.values():
        extend_shifts(db, event, now)
