"""Apply only changes since the plan's own revision, retaining its roster."""

from collections import Counter
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlmodel import Session

from app.db.models import (
    CampusEvent,
    CampusEventMinistry,
    CampusEventTeam,
    RecurringEvent,
    Team,
)
from app.db.schemas import RoleTemplateData
from app.scheduling.conflicts import get_schedule_conflicts
from app.scheduling.event_sessions import refresh_start, resolved_fold
from app.scheduling.recurrence import Recurrence
from app.scheduling.roles import (
    RoleAssignment,
    build_team_role_data,
    same_requirements,
)
from app.scheduling.session_changes import retime_session_teams
from app.scheduling.session_teams import SeriesTeam, resolved

if TYPE_CHECKING:
    from app.api.v1.events.campus.recurring import SeriesFields


def replace_roles(team: CampusEventTeam, requirements: RoleTemplateData) -> bool:
    """Swap the role requirements, unless that would push someone out."""
    assigned = [
        RoleAssignment(
            role_name=v.role_name,
            user_id=v.team_membership.church_membership.user_id,
            extra=v.secondary_role_names,
        )
        for v in team.volunteers
    ]
    occupied = Counter(a.role_name for a in assigned if a.role_name)
    occupied.update(
        r.role_name
        for r in team.volunteer_requests
        if r.status == "pending" and r.role_name
    )
    occupied.update(
        name
        for v in team.volunteers
        for name in v.secondary_role_names
    )
    occupied.update(
        name
        for r in team.volunteer_requests
        if r.status == "pending"
        for name in r.secondary_role_names
    )
    for name, count in occupied.items():
        if name not in requirements.root or count > requirements.root[name].count:
            return False
    team.roles = build_team_role_data(requirements, assigned).model_dump(mode="json")
    return True


def sync_plan(
    db: Session,
    event: CampusEvent,
    series: RecurringEvent,
    old: "SeriesFields",
    now: datetime,
) -> None:
    origin = event.original_occurrence_at
    if not origin or event.campus_id != series.campus_id:
        raise HTTPException(409, "Review the event location first.")
    zone = ZoneInfo(series.campus.time_zone)
    day = origin.astimezone(zone).date()
    rule = Recurrence.model_validate(series.recurrence)
    midnight = datetime.combine(day, datetime.min.time(), zone).astimezone(UTC)
    target = next(
        rule.occurrences(
            series.start_date, series.scheduled_start, series.campus.time_zone, midnight
        ),
        None,
    )
    if target is None or target.astimezone(zone).date() != day:
        raise HTTPException(
            409, "This date no longer occurs in the series. Edit it manually."
        )

    # The series describes the session it created. A planner may have deleted it.
    session = next((item for item in event.sessions if item.follows_series), None)
    if old.title != series.title:
        for item in event.sessions:
            if item.name == event.title:
                item.name = series.title
        event.title = series.title
    if old.description != series.description:
        event.description = series.description
    # Linking a template never implicitly retimes a previously saved plan.
    independent = not (series.session_template_id or event.session_template_id)
    shift = timedelta()
    if session and independent:
        previous_start, _ = session.window(event)
        timing = session.session_time
        if old.starts_at != series.starts_at:
            if target <= now:
                raise HTTPException(409, "The new time has passed.")
            local = target.astimezone(ZoneInfo(event.time_zone))
            timing = timing.model_copy(update={"starts_at": local.time()})
            session.disambiguation = resolved_fold(local)
        if old.duration_minutes != series.duration_minutes:
            timing = timing.model_copy(
                update={"duration_minutes": series.duration_minutes}
            )
        session.timing = timing.model_dump(mode="json")
        try:
            shift = session.window(event)[0] - previous_start
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        refresh_start(event)
        retime_session_teams(
            db, session, previous_start=previous_start, delta=shift, now=now
        )
    if session is None:
        return

    before = {item.team_id: item for item in old.teams}
    current = {
        item.team_id: item
        for item in resolved(
            db,
            [
                SeriesTeam.model_validate(item, from_attributes=True)
                for item in series.teams
            ],
        )
    }
    ministries = {m.ministry_id: m for m in event.ministries}
    existing = {
        t.team_id: t
        for m in ministries.values()
        for t in m.teams
        if t.session_id == session.id
    }
    removed = before.keys() - current.keys()
    for team_id, team in existing.items():
        if team_id in removed:
            if team.volunteers or team.volunteer_requests:
                raise HTTPException(
                    409, "Review the team's volunteers before removing it."
                )
            db.delete(team)

    for team_id, default in current.items():
        prior = before.get(team_id)
        snapshot = existing.get(team_id)
        if snapshot is None:
            if prior is not None:
                continue  # The planner removed this team on this date only.
            team_model = Team.get_or_404(db, team_id)
            if team_model.ministry.church_id != event.church_id:
                raise HTTPException(409, "Team is unavailable.")
            ministry_id = team_model.ministry_id
            if ministry_id not in ministries:
                ministries[ministry_id] = CampusEventMinistry(
                    campus_event_id=event.id, ministry_id=ministry_id
                )
                db.add(ministries[ministry_id])
            snapshot = CampusEventTeam(
                session_id=session.id,
                campus_event_ministry_id=ministries[ministry_id].id,
                team_id=team_id,
            )
            db.add(snapshot)
        if prior and prior.template_id and prior.template_id == default.template_id:
            continue  # The team template carries its own changes.
        snapshot.team_template_id = default.template_id
        if not prior or prior.notes != default.notes:
            snapshot.notes = list(default.notes)
        if (
            not prior
            or prior.call_time_offset_minutes != default.call_time_offset_minutes
        ):
            offset = default.call_time_offset_minutes
            snapshot.call_time = (
                session.window(event)[0] + timedelta(minutes=offset)
                if offset is not None
                else None
            )
        requirements = RoleTemplateData.model_validate(default.roles)
        if not prior or not same_requirements(prior.roles, requirements):
            if not replace_roles(snapshot, requirements):
                raise HTTPException(409, "Review assigned roles before synchronizing.")

    db.flush()
    for ministry in ministries.values():
        db.expire(ministry, ["teams"])
        if not ministry.teams and any(
            t.team_id in removed and t.campus_event_ministry_id == ministry.id
            for t in existing.values()
        ):
            db.delete(ministry)
            continue
        for team in ministry.teams:
            if not (
                shift
                or old.duration_minutes != series.duration_minutes
                or team.team_id in before
                and team.team_id in current
                and before[team.team_id].call_time_offset_minutes
                != current[team.team_id].call_time_offset_minutes
            ):
                continue
            people = [v.team_membership for v in team.volunteers]
            people.extend(
                r.team_membership
                for r in team.volunteer_requests
                if r.status == "pending"
            )
            if any(get_schedule_conflicts(db, team, person) for person in people):
                raise HTTPException(409, "This change creates a scheduling conflict.")
