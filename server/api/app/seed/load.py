import json
from datetime import UTC, date, datetime, time
from pathlib import Path
from typing import Any, TypedDict
from uuid import uuid5

from sqlalchemy import or_
from sqlmodel import Session, col, select

from app.db.models import (
    Campus,
    CampusEvent,
    CampusEventMinistry,
    CampusEventTeam,
    CampusEventTeamVolunteer,
    Church,
    ChurchMembership,
    ChurchRole,
    ChurchRoleAssignment,
    ChurchRolePermission,
    Ministry,
    MinistryLeadership,
    RecurringEvent,
    RecurringEventRevision,
    RecurringEventTeam,
    RoleRule,
    ServiceGroup,
    StaffAssignment,
    StaffAssignmentRole,
    Team,
    TeamMembership,
    TeamRequirement,
    TeamRole,
    User,
    VolunteerRequest,
)
from app.db.schemas import RoleTemplateData
from app.permissions import ALL_PERMISSIONS
from app.scheduling.event_sessions import sync_event_sessions
from app.scheduling.recurrence import Recurrence
from app.scheduling.requirements import materialize, review
from app.scheduling.roles import (
    RoleAssignment,
    build_team_role_data,
    ensure_team_roles,
)
from app.seed.schedule import resolve_seed_event_times
from app.seed.weekend import create_weekend, plan_weekend


def load_seed_data() -> dict[str, Any]:
    path = Path(__file__).with_name("data.json")
    return json.loads(path.read_text())


class _CampusLocationFields(TypedDict):
    address_line_1: str | None
    address_line_2: str | None
    city: str | None
    region: str | None
    postal_code: str | None
    country_code: str | None
    time_zone: str


def _campus_location_fields(campus_data: dict[str, Any]) -> _CampusLocationFields:
    location = campus_data["location"]
    return {
        "address_line_1": location.get("addressLine1"),
        "address_line_2": location.get("addressLine2"),
        "city": location.get("city"),
        "region": location.get("region"),
        "postal_code": location.get("postalCode"),
        "country_code": location.get("countryCode"),
        "time_zone": location["timeZone"],
    }


def _seed_revisions(
    db: Session, series: RecurringEvent, template: dict[str, Any], now: datetime
) -> None:
    """Advance a seeded series, keeping the prior template so plans can sync."""
    # Imported lazily: the API module depends on models, not on seeding.
    from app.api.v1.events.campus.recurring import SeriesFields, _response

    target = template.get("revision", 1)
    if target <= series.revision:
        return
    current = SeriesFields.model_validate(_response(series, db, now).model_dump())
    snapshot = current.model_dump(mode="json")
    snapshot.update(template.get("previousChanges", {}))
    for number in range(series.revision, target):
        exists = db.exec(
            select(RecurringEventRevision).where(
                RecurringEventRevision.recurring_event_id == series.id,
                RecurringEventRevision.revision == number,
            )
        ).first()
        if exists is None:
            db.add(
                RecurringEventRevision(
                    recurring_event_id=series.id, revision=number, template=snapshot
                )
            )
    series.revision = target


def _seed_scheduling(
    db: Session,
    church: Church,
    church_data: dict[str, Any],
    series_by_key: dict[str, RecurringEvent],
) -> None:
    """Seed groups, staff, role attributes and rules so every state is visible."""

    def team_named(name: str) -> Team:
        return db.exec(
            select(Team)
            .join(Ministry)
            .where(Ministry.church_id == church.id, Team.name == name)
        ).one()

    def role_named(team_name: str, role_name: str) -> TeamRole:
        return db.exec(
            select(TeamRole).where(
                TeamRole.team_id == team_named(team_name).id,
                TeamRole.name == role_name,
            )
        ).one()

    groups: dict[str, ServiceGroup] = {}
    for item in church_data.get("serviceGroups", []):
        campus = db.exec(
            select(Campus).where(
                Campus.church_id == church.id, Campus.name == item["campus"]
            )
        ).one()
        group = db.exec(
            select(ServiceGroup).where(
                ServiceGroup.campus_id == campus.id, ServiceGroup.name == item["name"]
            )
        ).first() or ServiceGroup(campus_id=campus.id, name=item["name"])
        db.add(group)
        db.flush()
        groups[item["key"]] = group

    for template in church_data.get("recurringEvents", []):
        series = series_by_key[template["key"]]
        if "group" in template:
            series.group_id = groups[template["group"]].id
        series.exempt_user_ids = [
            str(db.exec(select(User).where(User.name == name)).one().id)
            for name in template.get("exemptStaff", [])
        ]
        db.add(series)
    db.flush()

    for team_name, roles in church_data.get("roleAttributes", {}).items():
        for role_name, attributes in roles.items():
            role = role_named(team_name, role_name)
            role.location = attributes.get("location")
            role.is_primary = attributes.get("isPrimary")
            db.add(role)

    for item in church_data.get("staff", []):
        person = db.exec(select(User).where(User.name == item["user"])).one()
        team = team_named(item["team"]) if "team" in item else None
        ministry = (
            db.exec(
                select(Ministry).where(
                    Ministry.church_id == church.id, Ministry.name == item["ministry"]
                )
            ).one()
            if "ministry" in item
            else None
        )
        staff = db.exec(
            select(StaffAssignment).where(
                StaffAssignment.user_id == person.id,
                col(StaffAssignment.team_id) == (team.id if team else None),
                col(StaffAssignment.ministry_id) == (ministry.id if ministry else None),
            )
        ).first() or StaffAssignment(
            user_id=person.id,
            team_id=team.id if team else None,
            ministry_id=ministry.id if ministry else None,
        )
        db.add(staff)
        db.flush()
        for role_name in item.get("roles", []):
            role = role_named(item["team"], role_name)
            if (
                db.exec(
                    select(StaffAssignmentRole).where(
                        StaffAssignmentRole.staff_assignment_id == staff.id,
                        StaffAssignmentRole.team_role_id == role.id,
                    )
                ).first()
                is None
            ):
                db.add(
                    StaffAssignmentRole(
                        staff_assignment_id=staff.id, team_role_id=role.id
                    )
                )

    for item in church_data.get("roleRules", []):
        source = series_by_key[item["sourceSeries"]]
        source_role = role_named(item["sourceTeam"], item["sourceRole"])
        target_role = role_named(item["targetTeam"], item["targetRole"])
        group = groups[item["targetGroup"]]
        exists = db.exec(
            select(RoleRule).where(
                RoleRule.source_series_id == source.id,
                RoleRule.source_role_id == source_role.id,
                RoleRule.target_group_id == group.id,
                RoleRule.target_role_id == target_role.id,
            )
        ).first()
        if exists is None:
            db.add(
                RoleRule(
                    source_series_id=source.id,
                    source_role_id=source_role.id,
                    target_group_id=group.id,
                    target_role_id=target_role.id,
                    kind=item["kind"],
                    window_days=item.get("windowDays", 7),
                )
            )
    db.flush()


def _seed_requirements(
    db: Session, church: Church, church_data: dict[str, Any], now: datetime
) -> None:
    """Seed joining requirements, clearing current members except a few examples."""
    specs = church_data.get("teamRequirements", [])
    if not specs:
        return
    reviewer = db.exec(
        select(User).where(User.name == church_data["requirementReviewer"])
    ).one()
    progress = {
        (item["user"], item["team"], item["name"]): item["status"]
        for item in church_data.get("requirementProgress", [])
    }
    for spec in specs:
        team = db.exec(
            select(Team)
            .join(Ministry)
            .where(Ministry.church_id == church.id, Team.name == spec["team"])
        ).one()
        requirement = db.exec(
            select(TeamRequirement).where(
                TeamRequirement.team_id == team.id,
                TeamRequirement.kind == spec["kind"],
                TeamRequirement.name == spec["name"],
            )
        ).first() or TeamRequirement(
            team_id=team.id, kind=spec["kind"], name=spec["name"]
        )
        requirement.description = spec.get("description", "")
        requirement.valid_for_days = spec.get("validForDays")
        db.add(requirement)
        db.flush()
        for member in db.exec(
            select(TeamMembership).where(TeamMembership.team_id == team.id)
        ).all():
            person = member.church_membership.user
            for row in materialize(db, member):
                state = progress.get((person.name, team.name, row.name))
                if state == "submitted":
                    row.status = "submitted"
                    row.submitted_at = now
                elif state is None:
                    review(
                        row,
                        decision="approved",
                        reviewer_id=reviewer.id,
                        note="Cleared before requirements were tracked.",
                        now=now,
                    )
                db.add(row)
    db.flush()


def seed_database(
    db: Session, *, now: datetime | None = None, data: dict[str, Any] | None = None
) -> None:
    """Create the development data set without duplicating existing records.

    Event dates are resolved from each seed event's cron schedule relative to
    `now`, so re-seeding rolls existing seed events forward to current dates.
    Tests may pass their own `data` in place of the committed demo.
    """
    now = now or datetime.now(UTC)
    data = data or load_seed_data()
    development_user = data["developmentUser"]
    user = db.exec(
        select(User).where(
            or_(
                User.auth_id == development_user["authId"],
                User.email == development_user["email"],
            )
        )
    ).one_or_none()
    if user is None:
        user = User(
            auth_id=development_user["authId"],
            email=development_user["email"],
            name=development_user["name"],
        )
        db.add(user)
        db.flush()
    else:
        user.auth_id = development_user["authId"]
        user.name = development_user["name"]

    for church_data in data["churches"]:
        church = db.exec(
            select(Church).where(Church.name == church_data["name"])
        ).one_or_none()
        if church is None:
            church = Church(
                name=church_data["name"],
                description=church_data["description"],
                campuses=[
                    Campus(
                        name=campus_data["name"],
                        campus_type=campus_data["type"].lower(),
                        **_campus_location_fields(campus_data),
                    )
                    for campus_data in church_data["campuses"]
                ],
            )
            db.add(church)
            db.flush()
        else:
            church.description = church_data["description"]

        membership = db.exec(
            select(ChurchMembership).where(
                ChurchMembership.user_id == user.id,
                ChurchMembership.church_id == church.id,
            )
        ).one_or_none()
        if membership is None:
            membership = ChurchMembership(user_id=user.id, church_id=church.id)
            db.add(membership)
            db.flush()

        # Every church begins with a top-level administrator. Future role-management
        # screens may add custom roles but must preserve at least one such assignment.
        assignment_table = ChurchRoleAssignment.__table__  # pyright: ignore[reportAttributeAccessIssue]
        administrator = db.exec(
            select(ChurchRole).where(
                ChurchRole.church_id == church.id,
                ChurchRole.name == "Administrator",
            )
        ).one_or_none()
        if administrator is None:
            administrator = ChurchRole(
                church_id=church.id,
                name="Administrator",
                is_administrator=True,
            )
            db.add(administrator)
            db.flush()
        if (
            db.exec(
                select(ChurchRoleAssignment).where(
                    ChurchRoleAssignment.church_membership_id == membership.id,
                    ChurchRoleAssignment.church_role_id == administrator.id,
                    assignment_table.c.campus_id.is_(None),
                )
            ).one_or_none()
            is None
        ):
            db.add(
                ChurchRoleAssignment(
                    church_membership_id=membership.id,
                    church_role_id=administrator.id,
                )
            )

        for campus_data in church_data["campuses"]:
            campus = db.exec(
                select(Campus).where(
                    Campus.church_id == church.id,
                    Campus.name == campus_data["name"],
                )
            ).one_or_none()
            if campus is None:
                campus = Campus(
                    church_id=church.id,
                    name=campus_data["name"],
                    campus_type=campus_data["type"].lower(),
                    **_campus_location_fields(campus_data),
                )
                db.add(campus)
            else:
                campus.campus_type = campus_data["type"].lower()
                for field_name, value in _campus_location_fields(campus_data).items():
                    setattr(campus, field_name, value)

            db.flush()

        db.flush()
        primary_campus_name = church_data.get("primaryCampus")
        church.primary_campus_id = (
            db.exec(
                select(Campus.id).where(
                    Campus.church_id == church.id,
                    Campus.name == primary_campus_name,
                )
            ).one()
            if primary_campus_name is not None
            else None
        )

        for ministry_data in church_data["ministries"]:
            ministry = db.exec(
                select(Ministry).where(
                    Ministry.church_id == church.id,
                    Ministry.name == ministry_data["name"],
                )
            ).one_or_none()
            if ministry is None:
                ministry = Ministry(church_id=church.id, name=ministry_data["name"])
                db.add(ministry)
                db.flush()
            ministry.scheduling_level = ministry_data.get("schedulingLevel", "basic")

            leadership = db.exec(
                select(MinistryLeadership).where(
                    MinistryLeadership.church_membership_id == membership.id,
                    MinistryLeadership.ministry_id == ministry.id,
                )
            ).one_or_none()
            if leadership is None:
                db.add(
                    MinistryLeadership(
                        church_membership_id=membership.id,
                        ministry_id=ministry.id,
                    )
                )

            for team_name in ministry_data["teams"]:
                team = db.exec(
                    select(Team).where(
                        Team.ministry_id == ministry.id,
                        Team.name == team_name,
                    )
                ).one_or_none()
                if team is None:
                    team = Team(ministry_id=ministry.id, name=team_name)
                    db.add(team)
                    db.flush()

                team_membership = db.exec(
                    select(TeamMembership).where(
                        TeamMembership.church_membership_id == membership.id,
                        TeamMembership.team_id == team.id,
                    )
                ).one_or_none()
                if team_membership is None:
                    db.add(
                        TeamMembership(
                            church_membership_id=membership.id,
                            team_id=team.id,
                            notes=[],
                        )
                    )

        church_slug = "-".join(church.name.lower().split())
        church_teams = db.exec(
            select(Team)
            .join(Ministry)
            .where(Ministry.church_id == church.id)
            .order_by(Ministry.name, Team.name)
        ).all()
        for index, volunteer_name in enumerate(church_data.get("volunteers", [])):
            volunteer_slug = "-".join(volunteer_name.lower().split())
            volunteer_auth_id = f"seed:{church_slug}:{volunteer_slug}"
            volunteer_email = f"{volunteer_slug}@{church_slug}.test"
            volunteer = db.exec(
                select(User).where(User.auth_id == volunteer_auth_id)
            ).one_or_none()
            if volunteer is None:
                volunteer = User(
                    auth_id=volunteer_auth_id,
                    email=volunteer_email,
                    name=volunteer_name,
                )
                db.add(volunteer)
                db.flush()

            volunteer_membership = db.exec(
                select(ChurchMembership).where(
                    ChurchMembership.user_id == volunteer.id,
                    ChurchMembership.church_id == church.id,
                )
            ).one_or_none()
            if volunteer_membership is None:
                volunteer_membership = ChurchMembership(
                    user_id=volunteer.id,
                    church_id=church.id,
                )
                db.add(volunteer_membership)
                db.flush()

            team_indexes = [index % len(church_teams)]
            if index % 5 == 0 and len(church_teams) > 1:
                team_indexes.append((index + 1) % len(church_teams))
            for team_index in team_indexes:
                team = church_teams[team_index]
                team_membership = db.exec(
                    select(TeamMembership).where(
                        TeamMembership.church_membership_id == volunteer_membership.id,
                        TeamMembership.team_id == team.id,
                    )
                ).one_or_none()
                if team_membership is None:
                    db.add(
                        TeamMembership(
                            church_membership_id=volunteer_membership.id,
                            team_id=team.id,
                            notes=[],
                        )
                    )

        for role_data in church_data.get("roles", []):
            role = db.exec(
                select(ChurchRole).where(
                    ChurchRole.church_id == church.id,
                    ChurchRole.name == role_data["name"],
                )
            ).one_or_none()
            if role is None:
                role = ChurchRole(
                    church_id=church.id,
                    name=role_data["name"],
                    is_administrator=role_data.get("isAdministrator", False),
                )
                db.add(role)
                db.flush()
            for permission in role_data.get("permissions", []):
                if permission not in ALL_PERMISSIONS:
                    raise ValueError(f"Unknown seed permission: {permission}")
                existing_permission = db.exec(
                    select(ChurchRolePermission).where(
                        ChurchRolePermission.church_role_id == role.id,
                        ChurchRolePermission.permission == permission,
                    )
                ).one_or_none()
                if existing_permission is None:
                    db.add(
                        ChurchRolePermission(
                            church_role_id=role.id,
                            permission=permission,
                        )
                    )
            for assignment_data in role_data.get("assignments", []):
                assigned_user = db.exec(
                    select(User).where(User.name == assignment_data["member"])
                ).one()
                assigned_membership = db.exec(
                    select(ChurchMembership).where(
                        ChurchMembership.user_id == assigned_user.id,
                        ChurchMembership.church_id == church.id,
                    )
                ).one()
                campus = db.exec(
                    select(Campus).where(
                        Campus.church_id == church.id,
                        Campus.name == assignment_data["campus"],
                    )
                ).one()
                team_name = assignment_data.get("team")
                team = (
                    db.exec(
                        select(Team)
                        .join(Ministry)
                        .where(
                            Ministry.church_id == church.id,
                            Team.name == team_name,
                        )
                    ).one()
                    if team_name is not None
                    else None
                )
                existing_assignment = db.exec(
                    select(ChurchRoleAssignment).where(
                        ChurchRoleAssignment.church_membership_id
                        == assigned_membership.id,
                        ChurchRoleAssignment.church_role_id == role.id,
                        ChurchRoleAssignment.campus_id == campus.id,
                        ChurchRoleAssignment.team_id == (team.id if team else None),
                    )
                ).one_or_none()
                if existing_assignment is None:
                    db.add(
                        ChurchRoleAssignment(
                            church_membership_id=assigned_membership.id,
                            church_role_id=role.id,
                            campus_id=campus.id,
                            team_id=team.id if team else None,
                        )
                    )

        series_by_key = {}
        for template in church_data.get("recurringEvents", []):
            campus = db.exec(
                select(Campus).where(
                    Campus.church_id == church.id, Campus.name == template["campus"]
                )
            ).one()
            template_id = uuid5(church.id, "series:" + template["key"])
            series = db.get(RecurringEvent, template_id)
            if series is not None:
                series_by_key[template["key"]] = series
                continue
            series = db.exec(
                select(RecurringEvent).where(
                    RecurringEvent.campus_id == campus.id,
                    RecurringEvent.title == template["title"],
                )
            ).first()
            if series is None:
                series = RecurringEvent(
                    id=template_id,
                    campus_id=campus.id,
                    title=template["title"],
                    starts_at=time.fromisoformat(template["startsAt"]),
                    start_date=date.fromisoformat(template["startDate"]),
                )
            series.description = template.get("description", "")
            series.starts_at = time.fromisoformat(template["startsAt"])
            series.start_date = date.fromisoformat(template["startDate"])
            series.duration_minutes = template["durationMinutes"]
            series.reminder_days = template.get("reminderDays", 7)
            series.severe_days = template.get("severeDays", 3)
            series.visibility_days = template.get("visibilityDays", 30)
            series.recurrence = Recurrence.model_validate(
                template["recurrence"]
            ).model_dump(mode="json", exclude_none=True)
            db.add(series)
            db.flush()
            series_by_key[template["key"]] = series
            for item in template["teams"]:
                team = db.exec(
                    select(Team)
                    .join(Ministry)
                    .where(
                        Ministry.church_id == church.id,
                        Ministry.name == item["ministry"],
                        Team.name == item["name"],
                    )
                ).one()
                default = db.exec(
                    select(RecurringEventTeam).where(
                        RecurringEventTeam.recurring_event_id == series.id,
                        RecurringEventTeam.team_id == team.id,
                    )
                ).one_or_none()
                if default is None:
                    default = RecurringEventTeam(
                        recurring_event_id=series.id, team_id=team.id
                    )
                default.roles = ensure_team_roles(
                    db, team.id, RoleTemplateData.model_validate(item["roles"])
                ).model_dump(mode="json")
                default.notes = item.get("notes", [])
                default.call_time_offset_minutes = item.get("callTimeOffsetMinutes")
                db.add(default)

        for template in church_data.get("recurringEvents", []):
            _seed_revisions(db, series_by_key[template["key"]], template, now)
        db.flush()
        weekends = church_data.get("weekends", [])
        # Staff and requirements refer to roles the weekends bring.
        for weekend in weekends:
            create_weekend(db, church, weekend, now)
        _seed_scheduling(db, church, church_data, series_by_key)
        _seed_requirements(db, church, church_data, now)

        for weekend in weekends:
            plan_weekend(db, church, weekend, now, planner=user)

        # Release both rolling fixtures' slots before moving either fixture. Last
        # Sunday's slot can be the very same instant as the old upcoming fixture.
        fixtures = {}
        for event_data in church_data.get("campusEvents", []):
            fixture_id = uuid5(church.id, "event:" + event_data["title"])
            fixture = db.get(CampusEvent, fixture_id)
            if fixture is None:
                fixture = db.exec(
                    select(CampusEvent)
                    .join(Campus)
                    .where(
                        Campus.church_id == church.id,
                        Campus.name == event_data["campus"],
                        CampusEvent.title == event_data["title"],
                        col(CampusEvent.recurring_event_id).is_(None),
                    )
                ).first()
            if fixture:
                fixture.recurring_event_id = None
                fixture.series_revision = None
                fixture.original_occurrence_at = None
            fixtures[fixture_id] = fixture
        db.flush()

        for event_data in church_data.get("campusEvents", []):
            campus = db.exec(
                select(Campus).where(
                    Campus.church_id == church.id,
                    Campus.name == event_data["campus"],
                )
            ).one()
            event_times = resolve_seed_event_times(
                event_data["schedule"], campus.time_zone, now
            )
            series = (
                series_by_key[event_data["seriesKey"]]
                if "seriesKey" in event_data
                else None
            )
            fixture_id = uuid5(church.id, "event:" + event_data["title"])
            event = fixtures[fixture_id]
            if (
                series
                and db.exec(
                    select(CampusEvent).where(
                        CampusEvent.recurring_event_id == series.id,
                        CampusEvent.original_occurrence_at == event_times.starts_at,
                    )
                ).first()
            ):
                # A planner has already customized or cancelled this date.
                if event:
                    event.status = "cancelled"
                continue
            if event is None:
                event = CampusEvent(
                    id=fixture_id,
                    church_id=church.id,
                    campus_id=campus.id,
                    title=event_data["title"],
                    description=event_data["description"],
                    time_zone=campus.time_zone,
                    starts_at=event_times.starts_at,
                    ends_at=event_times.ends_at,
                )
                db.add(event)
                db.flush()
            else:
                event.status = "published"
                event.description = event_data["description"]
                event.time_zone = campus.time_zone
                event.starts_at = event_times.starts_at
                event.ends_at = event_times.ends_at

            sync_event_sessions(event)
            if series:
                event.recurring_event_id = series.id
                event.series_revision = 1
                event.original_occurrence_at = event_times.starts_at

            for event_ministry_data in event_data["ministries"]:
                ministry = db.exec(
                    select(Ministry).where(
                        Ministry.church_id == church.id,
                        Ministry.name == event_ministry_data["name"],
                    )
                ).one()
                event_ministry = db.exec(
                    select(CampusEventMinistry).where(
                        CampusEventMinistry.campus_event_id == event.id,
                        CampusEventMinistry.ministry_id == ministry.id,
                    )
                ).one_or_none()
                if event_ministry is None:
                    event_ministry = CampusEventMinistry(
                        campus_event_id=event.id,
                        ministry_id=ministry.id,
                    )
                    db.add(event_ministry)
                    db.flush()

                for event_team_data in event_ministry_data["teams"]:
                    role_requirements = RoleTemplateData.model_validate(
                        event_team_data.get("roles", {})
                    )
                    team = db.exec(
                        select(Team).where(
                            Team.ministry_id == ministry.id,
                            Team.name == event_team_data["name"],
                        )
                    ).one()
                    role_requirements = ensure_team_roles(
                        db, team.id, role_requirements
                    )
                    event_team = db.exec(
                        select(CampusEventTeam).where(
                            CampusEventTeam.campus_event_ministry_id
                            == event_ministry.id,
                            CampusEventTeam.team_id == team.id,
                            CampusEventTeam.session_id == event.opening_session.id,
                        )
                    ).one_or_none()
                    call_time = event_times.call_time(
                        event_team_data["callTimeOffsetMinutes"]
                    )
                    if event_team is None:
                        event_team = CampusEventTeam(
                            session_id=event.opening_session.id,
                            campus_event_ministry_id=event_ministry.id,
                            team_id=team.id,
                            call_time=call_time,
                            notes=event_team_data["notes"],
                        )
                        db.add(event_team)
                        db.flush()
                    else:
                        event_team.call_time = call_time
                        event_team.notes = event_team_data["notes"]

                    if event_team_data.get("assignDevelopmentUser", False):
                        event_team_membership = db.exec(
                            select(TeamMembership).where(
                                TeamMembership.church_membership_id == membership.id,
                                TeamMembership.team_id == team.id,
                            )
                        ).one()
                        assignment = db.exec(
                            select(CampusEventTeamVolunteer).where(
                                CampusEventTeamVolunteer.campus_event_team_id
                                == event_team.id,
                                CampusEventTeamVolunteer.team_membership_id
                                == event_team_membership.id,
                            )
                        ).one_or_none()
                        if assignment is None:
                            assignment = CampusEventTeamVolunteer(
                                campus_event_team_id=event_team.id,
                                team_membership_id=event_team_membership.id,
                            )
                            db.add(assignment)
                        role_name = event_team_data.get("assignDevelopmentUserRole")
                        if role_name is not None:
                            assignment.role_name = role_name
                            assignment.role_emoji = role_requirements.root[
                                role_name
                            ].emoji

                    requests_by_seed_id: dict[str, VolunteerRequest] = {}
                    for request_data in event_team_data.get("volunteerRequests", []):
                        volunteer = db.exec(
                            select(User).where(User.name == request_data["volunteer"])
                        ).one()
                        request_membership = db.exec(
                            select(TeamMembership).where(
                                TeamMembership.church_membership_id
                                == volunteer.memberships[0].id,
                                TeamMembership.team_id == team.id,
                            )
                        ).one()
                        role_name = request_data["role"]
                        replaces = request_data.get("replaces")
                        if replaces is None:
                            request_query = select(VolunteerRequest).where(
                                VolunteerRequest.campus_event_team_id == event_team.id,
                                VolunteerRequest.team_membership_id
                                == request_membership.id,
                                VolunteerRequest.role_name == role_name,
                                VolunteerRequest.status == request_data["status"],
                                VolunteerRequest.replacing_id == None,  # noqa: E711
                            )
                        else:
                            request_query = select(VolunteerRequest).where(
                                VolunteerRequest.replacing_id
                                == requests_by_seed_id[replaces].id
                            )
                        request = db.exec(request_query).first()
                        if request is None:
                            request = VolunteerRequest(
                                campus_event_team_id=event_team.id,
                                team_membership_id=request_membership.id,
                                role_name=role_name,
                                role_emoji=role_requirements.root[role_name].emoji,
                                status=request_data["status"],
                                replacing_id=(
                                    requests_by_seed_id[replaces].id
                                    if replaces is not None
                                    else None
                                ),
                            )
                            db.add(request)
                            db.flush()
                        requests_by_seed_id[request_data["id"]] = request

                    db.flush()
                    event_team.roles = build_team_role_data(
                        role_requirements,
                        [
                            RoleAssignment(
                                role_name=assignment.role_name,
                                user_id=assignment.team_membership.church_membership.user_id,
                            )
                            for assignment in event_team.volunteers
                        ],
                    ).model_dump(mode="json")
                    seed_requests = db.exec(
                        select(VolunteerRequest).where(
                            VolunteerRequest.campus_event_team_id == event_team.id
                        )
                    ).all()
                    replaced_request_ids = {
                        request.replacing_id
                        for request in seed_requests
                        if request.replacing_id is not None
                    }
                    for request in seed_requests:
                        role = (
                            event_team.role_data.root[request.role_name]
                            if request.role_name is not None
                            else None
                        )
                        if (
                            request.id not in replaced_request_ids
                            and request.status == "pending"
                            and role is not None
                            and len(role.scheduled_users) >= role.count
                        ):
                            request.status = "resolved"
                            db.add(request)

    db.commit()
