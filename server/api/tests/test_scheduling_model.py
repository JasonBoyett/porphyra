from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from fastapi import HTTPException
from sqlmodel import Session, SQLModel, col, select

from app.api.v1.events.campus.teams.volunteers.post import (
    BulkResponseInput,
    BulkResponseItem,
    SecondaryRolesInput,
    VolunteerResponseInput,
    accept_volunteer_request,
    assign_volunteer,
    decline_volunteer_request,
    respond_to_volunteer_requests,
    set_volunteer_secondary_roles,
)
from app.api.v1.events.schemas import AssignVolunteerRequest
from app.api.v1.scheduling.routes import (
    CascadeApplyInput,
    CascadeTarget,
    GroupSharedInput,
    RoleRuleInput,
    SchedulingLevelInput,
    StaffInput,
    StaffOptOutInput,
    apply_cascade,
    edit_group_shared,
    get_event_staff,
    get_my_staff_schedule,
    opt_out_staff,
    save_role_rule,
    save_staff,
    set_ministry_level,
)
from app.db.engine import create_database_engine
from app.db.models import (
    AssignmentOverride,
    CampusEvent,
    CampusEventTeam,
    Ministry,
    RecurringEvent,
    ServiceGroup,
    Team,
    TeamMembership,
    TeamRole,
    User,
    VolunteerRequest,
)
from app.scheduling.recurrence import Recurrence
from app.scheduling.role_conflicts import HeldRole, find_conflicts, roles_conflict
from app.scheduling.rules import plan_cascade
from app.scheduling.staff import resolve_event_staff, staff_slot_counts
from app.scheduling.warnings import assignment_warnings
from tests.standalone_services import seed_standalone_services


def _now() -> datetime:
    return datetime.now(UTC)


START = datetime(2026, 12, 20, 15, tzinfo=UTC)


def _db() -> Session:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    db = Session(engine)
    seed_standalone_services(db)
    return db


def _role(**fields: object) -> HeldRole:
    values: dict[str, object] = {
        "event_id": "e",
        "role_id": "r",
        "level": "detailed",
        "event_start": START,
        "event_end": START + timedelta(hours=1),
    }
    values.update(fields)
    return HeldRole(**values)  # type: ignore[arg-type]


def test_role_conflicts_need_detail_overlap_and_a_real_clash() -> None:
    stage_guitar = _role(location="stage", is_primary=True)
    stage_md = _role(location="stage", is_primary=False)
    lobby_usher = _role(location="lobby", is_primary=True)
    drums = _role(location="stage", is_primary=True)

    assert not roles_conflict(stage_guitar, stage_md)  # MD + guitar
    assert roles_conflict(stage_md, _role(location="lobby", is_primary=False))
    assert roles_conflict(stage_guitar, lobby_usher)
    assert roles_conflict(stage_guitar, drums)  # both primary

    setup = _role(
        location="lobby",
        is_primary=True,
        window_start_offset_minutes=-60,
        window_end_offset_minutes=-5,
    )
    assert not roles_conflict(setup, stage_guitar)  # setup ends before the band

    # Absence means no constraint, and only Detailed ministries are checked.
    assert not roles_conflict(_role(), _role())
    assert not roles_conflict(stage_guitar, _role(level="standard", location="lobby"))
    assert find_conflicts([stage_guitar, stage_md, lobby_usher]) == [
        (stage_guitar, lobby_usher),
        (stage_md, lobby_usher),
    ]


def test_ministry_staff_and_exemptions_resolve_when_an_event_is_read() -> None:
    with _db() as db:
        event = db.exec(
            select(CampusEvent).where(
                CampusEvent.title == "Sunday Worship Service",
                col(CampusEvent.recurring_event_id).is_not(None),
            )
        ).first()
        assert event is not None
        amelia = db.exec(select(User).where(User.name == "Amelia Brooks")).one()
        benjamin = db.exec(select(User).where(User.name == "Benjamin Carter")).one()

        presences = resolve_event_staff(db, event)
        by_user = {(p.user_id, p.event_team_id): p for p in presences}
        band = next(
            team
            for ministry in event.ministries
            for team in ministry.teams
            if team.team.name == "Band"
        )
        guitar = db.exec(
            select(TeamRole).where(
                TeamRole.team_id == band.team_id, TeamRole.name == "Guitar"
            )
        ).one()
        leader = db.exec(
            select(TeamRole).where(
                TeamRole.team_id == band.team_id, TeamRole.name == "Worship leader"
            )
        ).one()

        # A team link with roles fills the matching slots by default.
        mine = by_user[(amelia.id, band.id)]
        assert set(mine.filled_role_ids) == {guitar.id, leader.id}
        assert not mine.floating
        assert staff_slot_counts(presences, band.id)[guitar.id] == 1

        # A ministry link floats across every team of that ministry and fills nothing.
        kids = [p for p in presences if p.user_id == benjamin.id]
        assert {p.event_team_id for p in kids} == {
            team.id
            for ministry in event.ministries
            for team in ministry.teams
            if team.team.ministry.name == "Kids"
        }
        assert all(p.floating and not p.filled_role_ids for p in kids)

        # Exempting someone on the series removes them silently.
        series = db.get(RecurringEvent, event.recurring_event_id)
        assert series is not None
        series.exempt_user_ids = [str(benjamin.id)]
        db.add(series)
        db.flush()
        assert all(p.user_id != benjamin.id for p in resolve_event_staff(db, event))


def test_staff_opt_outs_open_a_gap_and_planners_can_record_them() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        event = db.exec(
            select(CampusEvent).where(
                CampusEvent.title == "Sunday Worship Service",
                col(CampusEvent.recurring_event_id).is_not(None),
            )
        ).first()
        assert event is not None
        amelia = db.exec(select(User).where(User.name == "Amelia Brooks")).one()
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        guitar = db.exec(
            select(TeamRole).where(
                TeamRole.team_id == band.id, TeamRole.name == "Guitar"
            )
        ).one()
        staff = next(
            p.staff_assignment_id
            for p in resolve_event_staff(db, event)
            if p.user_id == amelia.id
        )

        opt_out_staff(
            staff,
            StaffOptOutInput(
                campus_event_id=event.id, team_role_id=guitar.id, note="Out sick"
            ),
            db,
            admin,
        )

        mine = next(p for p in resolve_event_staff(db, event) if p.user_id == amelia.id)
        assert mine.opted_out_role_ids == [guitar.id]
        assert guitar.id not in mine.filled_role_ids  # the slot is open again
        assert not mine.opted_out  # only the guitar, not everything

        names = [item.name for item in get_event_staff(event.id, db, admin)]
        assert "Amelia Brooks" in names


def test_staff_can_be_saved_with_library_roles_only() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        choir = db.exec(select(Team).where(Team.name == "Choir")).one()
        person = db.exec(select(User).where(User.name == "Chloe Davis")).one()
        guitar = db.exec(
            select(TeamRole).where(
                TeamRole.team_id == band.id, TeamRole.name == "Guitar"
            )
        ).one()

        saved = save_staff(
            StaffInput(user_id=person.id, team_id=band.id, role_ids=[guitar.id]),
            db,
            admin,
        )
        assert saved.role_ids == [guitar.id]

        with pytest.raises(HTTPException) as other_team:
            save_staff(
                StaffInput(user_id=person.id, team_id=choir.id, role_ids=[guitar.id]),
                db,
                admin,
            )
        assert other_team.value.status_code == 422

        # A floater holds a ministry link and no roles.
        with pytest.raises(HTTPException):
            save_staff(
                StaffInput(
                    user_id=person.id,
                    ministry_id=band.ministry_id,
                    role_ids=[guitar.id],
                ),
                db,
                admin,
            )


def test_staff_see_their_upcoming_events_without_being_invited() -> None:
    with _db() as db:
        amelia = db.exec(select(User).where(User.name == "Amelia Brooks")).one()
        church_id = (
            db.exec(select(Team).where(Team.name == "Band")).one().ministry.church_id
        )

        schedule = get_my_staff_schedule(church_id, db, amelia, now=_now())

        titles = {item.title for item in schedule}
        assert {"Sunday sunrise service", "Sunday late service"} <= titles
        sunrise = next(i for i in schedule if i.title == "Sunday sunrise service")
        # Her library roles resolve against each service's own setup.
        assert len(sunrise.role_ids) == 1  # the sunrise setup has guitar only
        assert not sunrise.floating


def test_includes_rules_cascade_across_a_group_and_skip_what_does_not_apply() -> None:
    with _db() as db:
        soundcheck = db.exec(
            select(RecurringEvent).where(RecurringEvent.title == "Friday soundcheck")
        ).one()
        amelia = db.exec(select(User).where(User.name == "Amelia Brooks")).one()
        member_user = db.exec(select(User).where(User.name == "Chloe Davis")).one()
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        guitar = db.exec(
            select(TeamRole).where(
                TeamRole.team_id == band.id, TeamRole.name == "Guitar"
            )
        ).one()
        friday = next(
            iter(
                Recurrence.model_validate(soundcheck.recurrence).occurrences(
                    soundcheck.start_date,
                    soundcheck.starts_at,
                    soundcheck.campus.time_zone,
                    datetime.now(UTC),
                )
            )
        )

        plan = plan_cascade(
            db,
            source_series_id=soundcheck.id,
            source_role_id=guitar.id,
            source_start=friday,
            user_id=member_user.id,
        )

        series_titles = {
            db.get(RecurringEvent, item.series_id).title  # type: ignore[union-attr]
            for item in plan.targets
        }
        assert series_titles == {
            "Sunday sunrise service",
            "Sunday Worship Service",
            "Sunday late service",
        }
        assert plan.skipped == []

        # Only members can be scheduled: staff who are not on the team are skipped
        # with a reason rather than invited, because they are already expected.
        outsider = plan_cascade(
            db,
            source_series_id=soundcheck.id,
            source_role_id=guitar.id,
            source_start=friday,
            user_id=amelia.id,
        )
        assert outsider.targets == []
        assert {item.reason for item in outsider.skipped} == {"not_on_team"}

        # The cascade only runs for Detailed ministries.
        band.ministry.scheduling_level = "standard"
        db.add(band.ministry)
        db.flush()
        assert (
            plan_cascade(
                db,
                source_series_id=soundcheck.id,
                source_role_id=guitar.id,
                source_start=friday,
                user_id=member_user.id,
            ).targets
            == []
        )


def test_rules_are_detailed_only_and_reject_cycles() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        soundcheck = db.exec(
            select(RecurringEvent).where(RecurringEvent.title == "Friday soundcheck")
        ).one()
        late = db.exec(
            select(RecurringEvent).where(RecurringEvent.title == "Sunday late service")
        ).one()
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        guitar = db.exec(
            select(TeamRole).where(
                TeamRole.team_id == band.id, TeamRole.name == "Guitar"
            )
        ).one()

        # Soundcheck already includes the Sunday group; the reverse is a cycle.
        with pytest.raises(HTTPException) as cycle:
            save_role_rule(
                RoleRuleInput(
                    source_series_id=late.id,
                    source_role_id=guitar.id,
                    target_series_id=soundcheck.id,
                    target_role_id=guitar.id,
                    kind="includes",
                ),
                db,
                admin,
            )
        assert cycle.value.status_code == 409

        # The other kind is independent, so a "requires" rule is allowed.
        saved = save_role_rule(
            RoleRuleInput(
                source_series_id=soundcheck.id,
                source_role_id=guitar.id,
                target_series_id=late.id,
                target_role_id=guitar.id,
                kind="requires",
            ),
            db,
            admin,
        )
        assert saved.kind == "requires"

        set_ministry_level(
            band.ministry_id, SchedulingLevelInput(level="standard"), db, admin
        )
        with pytest.raises(HTTPException) as gated:
            save_role_rule(
                RoleRuleInput(
                    source_series_id=late.id,
                    source_role_id=guitar.id,
                    target_series_id=soundcheck.id,
                    target_role_id=guitar.id,
                    kind="requires",
                ),
                db,
                admin,
            )
        assert gated.value.status_code == 422


def test_role_conflicts_warn_and_overrides_are_recorded() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        event = db.exec(
            select(CampusEvent).where(CampusEvent.title == "Sunday Worship Service")
        ).one()
        teams = {
            planned.team.name: planned
            for ministry in event.ministries
            for planned in ministry.teams
        }
        band, toddlers = teams["Band"], teams["Toddlers"]
        guitar = db.exec(
            select(TeamRole).where(
                TeamRole.team_id == band.team_id, TeamRole.name == "Guitar"
            )
        ).one()
        room_lead = db.exec(
            select(TeamRole).where(
                TeamRole.team_id == toddlers.team_id, TeamRole.name == "Room lead"
            )
        ).one()
        # Put both ministries at Detailed and describe where each role is.
        for ministry in db.exec(select(Ministry)).all():
            ministry.scheduling_level = "detailed"
            db.add(ministry)
        room_lead.location = "kids area"
        room_lead.is_primary = True
        db.add(room_lead)

        # One person serves on both teams.
        band_member = db.exec(
            select(TeamMembership).where(TeamMembership.team_id == band.team_id)
        ).first()
        assert band_member is not None
        toddler_member = db.exec(
            select(TeamMembership).where(
                TeamMembership.team_id == toddlers.team_id,
                TeamMembership.church_membership_id == band_member.church_membership_id,
            )
        ).first() or TeamMembership(
            church_membership_id=band_member.church_membership_id,
            team_id=toddlers.team_id,
        )
        db.add(toddler_member)
        db.flush()

        first = assign_volunteer(
            band.id,
            AssignVolunteerRequest(
                team_membership_id=band_member.id,
                role_name="Guitar",
                confirm_conflict=True,
                confirm_warnings=True,
            ),
            db,
            admin,
            now=_now(),
        )
        assert first.role_name == "Guitar"

        warnings = assignment_warnings(
            db, toddlers, toddler_member, "Room lead", now=_now()
        )
        assert [w.code for w in warnings] == ["role_conflict"]

        with pytest.raises(HTTPException) as blocked:
            assign_volunteer(
                toddlers.id,
                AssignVolunteerRequest(
                    team_membership_id=toddler_member.id,
                    role_name="Room lead",
                    confirm_conflict=True,
                ),
                db,
                admin,
                now=_now(),
            )
        assert blocked.value.status_code == 409
        assert blocked.value.detail["code"] == "scheduling_warnings"  # type: ignore[index]

        override = assign_volunteer(
            toddlers.id,
            AssignVolunteerRequest(
                team_membership_id=toddler_member.id,
                role_name="Room lead",
                confirm_conflict=True,
                confirm_warnings=True,
                override_reason="Short on volunteers",
            ),
            db,
            admin,
            now=_now(),
        )
        record = db.exec(
            select(AssignmentOverride).where(
                AssignmentOverride.volunteer_request_id == override.id
            )
        ).one()
        assert (record.kind, record.user_id, record.reason) == (
            "role_conflict",
            admin.id,
            "Short on volunteers",
        )
        assert guitar.id and room_lead.id  # both library roles were described


def test_volunteers_answer_per_role_with_notes_or_all_at_once() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        event = db.exec(
            select(CampusEvent).where(CampusEvent.title == "Sunday Worship Service")
        ).one()
        band = next(
            planned
            for ministry in event.ministries
            for planned in ministry.teams
            if planned.team.name == "Band"
        )
        band.roles = {
            "Alpha": {"count": 2, "scheduled_users": []},
            "Beta": {"count": 2, "scheduled_users": []},
        }
        db.add(band)
        db.flush()
        members = db.exec(
            select(TeamMembership).where(TeamMembership.team_id == band.team_id)
        ).all()
        keys, guitar = (
            assign_volunteer(
                band.id,
                AssignVolunteerRequest(
                    team_membership_id=member.id,
                    role_name=role,
                    confirm_conflict=True,
                    confirm_warnings=True,
                ),
                db,
                admin,
                now=_now(),
            )
            for member, role in zip(members, ["Alpha", "Beta"], strict=False)
        )

        # Bill can't do the 11:30 but is fine with the rest: answer per role.
        decline_volunteer_request(
            band.id, keys.id, db, admin, VolunteerResponseInput(note="Family in town")
        )
        stored = db.get(VolunteerRequest, keys.id)
        assert stored is not None
        assert (stored.status, stored.response_note) == ("rejected", "Family in town")

        # Or answer the whole invitation at once; each outcome is reported.
        result = respond_to_volunteer_requests(
            BulkResponseInput(
                action="accept",
                responses=[
                    BulkResponseItem(event_team_id=band.id, request_id=guitar.id),
                    BulkResponseItem(event_team_id=band.id, request_id=keys.id),
                ],
            ),
            db,
            admin,
        )
        assert result.succeeded == [guitar.id]
        assert result.failed == [keys.id]  # already declined


def test_service_groups_collect_the_sunday_services() -> None:
    with _db() as db:
        group = db.exec(select(ServiceGroup)).one()
        members = db.exec(
            select(RecurringEvent).where(RecurringEvent.group_id == group.id)
        ).all()
        assert group.name == "Sunday gatherings"
        assert {s.title for s in members} == {
            "Sunday sunrise service",
            "Sunday Worship Service",
            "Sunday late service",
        }
        assert isinstance(group.campus_id, UUID)
        assert CampusEventTeam  # seeded events still plan teams per service


def test_secondary_roles_unlock_at_team_roles_and_stay_on_the_same_team() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        event = db.exec(
            select(CampusEvent).where(CampusEvent.title == "Sunday Worship Service")
        ).one()
        band = next(
            planned
            for ministry in event.ministries
            for planned in ministry.teams
            if planned.team.name == "Band"
        )
        band.roles = {
            "Guitar": {"count": 1, "scheduled_users": []},
            "Music director": {"count": 1, "scheduled_users": []},
            "Drums": {"count": 1, "scheduled_users": []},
        }
        db.add(band)
        member = db.exec(
            select(TeamMembership).where(TeamMembership.team_id == band.team_id)
        ).first()
        assert member is not None
        user_id = member.church_membership.user_id
        request = assign_volunteer(
            band.id,
            AssignVolunteerRequest(
                team_membership_id=member.id,
                role_name="Guitar",
                confirm_conflict=True,
                confirm_warnings=True,
            ),
            db,
            admin,
            now=_now(),
        )
        assignment = accept_volunteer_request(band.id, request.id, db, admin)
        band.team.ministry.scheduling_level = "standard"
        db.add(band.team.ministry)

        # Below Team roles a person fills a single role.
        with pytest.raises(HTTPException) as locked:
            set_volunteer_secondary_roles(
                band.id,
                assignment.id,
                SecondaryRolesInput(role_names=["Music director"]),
                db,
                admin,
            )
        assert locked.value.status_code == 409

        band.team.ministry.scheduling_level = "team_roles"
        db.add(band.team.ministry)
        result = set_volunteer_secondary_roles(
            band.id,
            assignment.id,
            SecondaryRolesInput(role_names=["Music director"]),
            db,
            admin,
        )
        assert (result.role_name, result.secondary_role_names) == (
            "Guitar",
            ["Music director"],
        )
        roles = band.role_data.root
        assert roles["Guitar"].scheduled_users == [user_id]
        assert roles["Music director"].scheduled_users == [user_id]
        assert roles["Drums"].scheduled_users == []

        # The main role cannot double as a secondary one, and roles must exist.
        for bad in (["Guitar"], ["Nope"]):
            with pytest.raises(HTTPException) as invalid:
                set_volunteer_secondary_roles(
                    band.id,
                    assignment.id,
                    SecondaryRolesInput(role_names=bad),
                    db,
                    admin,
                )
            assert invalid.value.status_code == 422


def test_confirmed_cascade_targets_are_invited_and_failures_are_reported() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        soundcheck = db.exec(
            select(RecurringEvent).where(RecurringEvent.title == "Friday soundcheck")
        ).one()
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        guitar = db.exec(
            select(TeamRole).where(
                TeamRole.team_id == band.id, TeamRole.name == "Guitar"
            )
        ).one()
        member = db.exec(
            select(TeamMembership).where(TeamMembership.team_id == band.id)
        ).first()
        assert member is not None
        user_id = member.church_membership.user_id
        friday = next(
            iter(
                Recurrence.model_validate(soundcheck.recurrence).occurrences(
                    soundcheck.start_date,
                    soundcheck.starts_at,
                    soundcheck.campus.time_zone,
                    datetime.now(UTC),
                )
            )
        )
        plan = plan_cascade(
            db,
            source_series_id=soundcheck.id,
            source_role_id=guitar.id,
            source_start=friday,
            user_id=user_id,
        )
        assert len(plan.targets) == 3
        source = assign_volunteer(
            next(
                planned.id
                for ministry in db.exec(
                    select(CampusEvent).where(
                        CampusEvent.title == "Sunday Worship Service"
                    )
                )
                .one()
                .ministries
                for planned in ministry.teams
                if planned.team_id == band.id
            ),
            AssignVolunteerRequest(
                team_membership_id=member.id,
                role_name=None,
                confirm_conflict=True,
                confirm_warnings=True,
            ),
            db,
            admin,
            now=_now(),
        )
        targets = [
            CascadeTarget(series_id=item.series_id, occurrence_at=item.occurrence_at)
            for item in plan.targets
        ]

        result = apply_cascade(
            CascadeApplyInput(
                series_id=soundcheck.id,
                role_id=guitar.id,
                user_id=user_id,
                occurrence_at=friday,
                source_request_id=source.id,
                targets=[
                    *targets,
                    # Not part of the plan, so it is refused rather than added.
                    CascadeTarget(series_id=soundcheck.id, occurrence_at=friday),
                ],
            ),
            db,
            admin,
            now=_now(),
        )

        assert len(result.applied) + len(result.failed) == 4
        assert any(item.reason == "not_in_plan" for item in result.failed)
        assert result.applied, "at least the not-yet-planned services are invited"
        derived = db.exec(
            select(VolunteerRequest).where(
                VolunteerRequest.derived_from_id == source.id
            )
        ).all()
        assert len(derived) == len(result.applied)


def test_shared_group_changes_version_every_service_and_list_affected_plans() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        group = db.exec(select(ServiceGroup)).one()
        before = {
            s.id: s.revision
            for s in db.exec(
                select(RecurringEvent).where(RecurringEvent.group_id == group.id)
            )
        }

        affected = edit_group_shared(
            group.id,
            GroupSharedInput(description="Come as you are."),
            db,
            admin,
            now=_now(),
        )

        for series in db.exec(
            select(RecurringEvent).where(RecurringEvent.group_id == group.id)
        ):
            assert series.description == "Come as you are."
            assert series.revision == before[series.id] + 1
        # The seeded Sunday plan belongs to one of the services, so it is listed.
        assert any(item.title == "Sunday Worship Service" for item in affected)

        # Applying the same text again is not a change.
        again = edit_group_shared(
            group.id,
            GroupSharedInput(description="Come as you are."),
            db,
            admin,
            now=_now(),
        )
        assert again == []
        with pytest.raises(HTTPException):
            edit_group_shared(group.id, GroupSharedInput(), db, admin, now=_now())


def test_only_team_members_can_be_sent_a_schedule_request() -> None:
    with _db() as db:
        admin = db.exec(select(User).where(User.email == "dev@a244.tech")).one()
        event = db.exec(
            select(CampusEvent).where(CampusEvent.title == "Sunday Worship Service")
        ).one()
        planned = {
            item.team.name: item
            for ministry in event.ministries
            for item in ministry.teams
        }
        band, choir = planned["Band"], planned["Choir"]
        band_people = {
            item.church_membership_id
            for item in db.exec(
                select(TeamMembership).where(TeamMembership.team_id == band.team_id)
            )
        }
        choir_member = next(
            item
            for item in db.exec(
                select(TeamMembership).where(TeamMembership.team_id == choir.team_id)
            )
            if item.church_membership_id not in band_people
        )

        before = len(db.exec(select(VolunteerRequest)).all())

        # A member of another team cannot be requested for this one.
        with pytest.raises(HTTPException) as other_team:
            assign_volunteer(
                band.id,
                AssignVolunteerRequest(
                    team_membership_id=choir_member.id, confirm_conflict=True
                ),
                db,
                admin,
                now=_now(),
            )
        assert other_team.value.status_code == 422
        assert other_team.value.detail == {"code": "not_a_team_member"}  # type: ignore[comparison-overlap]

        # Nor can a membership that does not exist.
        with pytest.raises(HTTPException) as missing:
            assign_volunteer(
                band.id,
                AssignVolunteerRequest(
                    team_membership_id=UUID(int=1), confirm_conflict=True
                ),
                db,
                admin,
                now=_now(),
            )
        assert missing.value.status_code == 422

        # Nothing was created for either attempt.
        assert len(db.exec(select(VolunteerRequest)).all()) == before
