"""Seed full weekends: a sound check, several services, crews and reusable teams.

Dates come from the series' own weekly rule relative to now, so the committed
data never names one.
"""

from datetime import UTC, date, datetime, time, timedelta
from typing import Any
from uuid import UUID, uuid5

from sqlmodel import Session, col, select

from app.db.models import (
    Campus,
    CampusEvent,
    Church,
    Ministry,
    RecurringEvent,
    SessionTemplate,
    Team,
    TeamTemplate,
    TemplateSession,
    User,
)
from app.db.schemas import RoleTemplateData
from app.db.schemas.session_time import SessionTime
from app.scheduling.recurrence import Recurrence
from app.scheduling.roles import ensure_team_roles
from app.scheduling.session_teams import SeriesTeam, resolved


def _series_id(church: Church, data: dict[str, Any]) -> UUID:
    return uuid5(church.id, "series:" + data["title"])


def create_weekend(
    db: Session, church: Church, data: dict[str, Any], now: datetime
) -> None:
    """Create the series and its template, once."""
    series_id = _series_id(church, data)
    if db.get(RecurringEvent, series_id) is None:
        _create_series(db, church, data, series_id)
        _retire(db, church, data.get("replaces", {}), now)


def plan_weekend(
    db: Session, church: Church, data: dict[str, Any], now: datetime, *, planner: User
) -> None:
    """Keep the next date planned, with some of its people already invited."""
    series = db.get_one(RecurringEvent, _series_id(church, data))
    event = _plan_next_date(db, series, now) if series.is_active else None
    if event:
        _invite(db, series, event, data.get("invitations", []), planner, now)


def _retire(
    db: Session, church: Church, replaced: dict[str, list[str]], now: datetime
) -> None:
    """Stop the older seeded services a weekend took the place of.

    Runs once, on a database seeded before the weekend existed. Nothing is
    deleted: a series can be made active again.
    """
    for key in replaced.get("series", []):
        series = db.get(RecurringEvent, uuid5(church.id, "series:" + key))
        if series:
            series.is_active = False
            db.add(series)
    for title in replaced.get("events", []):
        event = db.get(CampusEvent, uuid5(church.id, "event:" + title))
        if event and event.starts_at > now:
            event.status = "cancelled"
            db.add(event)
    db.flush()


def _create_series(
    db: Session, church: Church, data: dict[str, Any], series_id: UUID
) -> RecurringEvent:
    campus = db.exec(
        select(Campus).where(
            Campus.church_id == church.id, Campus.name == data["campus"]
        )
    ).one()
    team_templates = {
        item["key"]: _team_template(db, church, item) for item in data["teamTemplates"]
    }
    db.flush()

    slot_ids = {
        slot["key"]: uuid5(series_id, "session:" + slot["key"])
        for slot in data["sessions"]
    }
    template = SessionTemplate(
        id=uuid5(series_id, "template"),
        church_id=church.id,
        name=data["title"],
        shifts=[
            {
                "id": str(uuid5(series_id, f"shift:{shift['name']}:{key}")),
                "name": shift["name"],
                "template_session_ids": [
                    str(slot_ids[slot]) for slot in shift["sessions"]
                ],
                "team_ids": [str(team_templates[key].team_id)],
            }
            for shift in data["shifts"]
            for key in shift["teams"]
        ],
    )
    for slot in data["sessions"]:
        described = slot["timing"]
        timing = SessionTime(
            day_offset=described.get("dayOffset", 0),
            starts_at=time.fromisoformat(described["startsAt"]),
            duration_minutes=described["durationMinutes"],
        )
        teams = [
            SeriesTeam(
                team_id=team_templates[key].team_id,
                template_id=team_templates[key].id,
                roles=RoleTemplateData({}),
            )
            for key in slot["teams"]
        ]
        template.sessions.append(
            TemplateSession(
                id=slot_ids[slot["key"]],
                name=slot["name"],
                is_public=slot.get("isPublic", False),
                timing=timing.model_dump(mode="json"),
                teams=[team.model_dump(mode="json") for team in resolved(db, teams)],
            )
        )
    db.add(template)
    db.flush()

    opening = template.opening.session_time
    series = RecurringEvent(
        id=series_id,
        campus_id=campus.id,
        title=data["title"],
        description=data["description"],
        starts_at=opening.starts_at,
        duration_minutes=opening.duration_minutes,
        start_date=date.fromisoformat(data["startDate"]),
        recurrence=Recurrence.model_validate(data["recurrence"]).model_dump(
            mode="json", exclude_none=True
        ),
        session_template_id=template.id,
    )
    db.add(series)
    db.flush()
    return series


def _team_template(db: Session, church: Church, item: dict[str, Any]) -> TeamTemplate:
    template_id = uuid5(church.id, "team-template:" + item["key"])
    saved = db.get(TeamTemplate, template_id)
    if saved:
        # Campuses share a setup, as they would in the app.
        return saved
    team = db.exec(
        select(Team)
        .join(Ministry)
        .where(Ministry.church_id == church.id, Team.name == item["team"])
    ).one()
    roles = ensure_team_roles(
        db, team.id, RoleTemplateData.model_validate(item["roles"])
    )
    template = TeamTemplate(
        id=template_id,
        church_id=church.id,
        team_id=team.id,
        name=item["name"],
        roles=roles.model_dump(mode="json"),
        notes=item.get("notes", []),
        call_time_offset_minutes=item.get("callTimeOffsetMinutes"),
    )
    db.add(template)
    return template


def _plan_next_date(
    db: Session, series: RecurringEvent, now: datetime
) -> CampusEvent | None:
    """Plan the next date, unless it already is."""
    # Imported lazily: the API module depends on models, not on seeding.
    from app.api.v1.events.campus.recurring import opening_teams, plan_date

    upcoming = db.exec(
        select(CampusEvent).where(
            CampusEvent.recurring_event_id == series.id,
            # Includes a date whose first service is over but not its last.
            col(CampusEvent.original_occurrence_at) >= now - timedelta(days=1),
        )
    ).first()
    if upcoming:
        return None
    campus = series.campus
    rule = Recurrence.model_validate(series.recurrence)
    origin = next(
        rule.occurrences(
            series.start_date,
            series.scheduled_start,
            campus.time_zone,
            now.astimezone(UTC),
        )
    )
    event = CampusEvent(
        church_id=campus.church_id,
        campus_id=campus.id,
        time_zone=campus.time_zone,
        title=series.title,
        description=series.description,
        starts_at=origin,
        ends_at=origin + timedelta(minutes=series.scheduled_duration or 60),
        recurring_event_id=series.id,
        series_revision=series.revision,
        original_occurrence_at=origin,
        status="published",
    )
    plan_date(db, series, event, opening_teams(db, series), now)
    return event


def _invite(
    db: Session,
    series: RecurringEvent,
    event: CampusEvent,
    invitations: list[dict[str, Any]],
    planner: User,
    now: datetime,
) -> None:
    """Send and answer invitations as people would, so whole crews are covered."""
    # Imported lazily: the API module depends on models, not on seeding.
    from app.api.v1.events.campus.teams.volunteers.post import (
        VolunteerResponseInput,
        accept_volunteer_request,
        assign_volunteer,
        create_replacement,
        decline_volunteer_request,
    )
    from app.api.v1.events.schemas import AssignVolunteerRequest

    sent: dict[tuple[UUID, str], UUID] = {}
    for item in invitations:
        row = next(
            row
            for session in event.sessions
            if session.template_session_id
            == uuid5(series.id, "session:" + item["session"])
            for row in session.campus_teams
            if row.team.name == item["team"]
        )
        member = next(
            member
            for member in row.team.memberships
            if member.church_membership.user.name == item["volunteer"]
        )
        payload = AssignVolunteerRequest(
            team_membership_id=member.id,
            role_name=item["role"],
            role_emoji=row.role_data.root[item["role"]].emoji,
            confirm_conflict=True,
            confirm_warnings=True,
        )
        if "replaces" in item:
            declined = sent[row.id, item["replaces"]]
            request = create_replacement(row.id, declined, payload, db, planner, now)
        else:
            request = assign_volunteer(row.id, payload, db, planner, now)
        sent[row.id, item["volunteer"]] = request.id
        if item["answer"] == "accepted":
            accept_volunteer_request(row.id, request.id, db, planner)
        elif item["answer"] == "declined":
            note = VolunteerResponseInput(note=item.get("note"))
            decline_volunteer_request(row.id, request.id, db, planner, note)
