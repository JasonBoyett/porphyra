from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException
from sqlmodel import Session, SQLModel, select

from app.api.v1.events.campus.teams.volunteers.post import assign_volunteer
from app.api.v1.events.schemas import AssignVolunteerRequest
from app.api.v1.invitations.routes import create_invitation, redeem_invitation
from app.api.v1.invitations.schemas import (
    CreateInvitationRequest,
    InvitationRequirementInput,
    RedeemInvitationRequest,
)
from app.api.v1.scheduling.routes import (
    RequirementReview,
    RequirementSubmission,
    TeamRequirementInput,
    list_membership_requirements,
    list_my_requirements,
    remove_team_requirement,
    review_requirement,
    save_team_requirement,
    submit_requirement,
)
from app.db.engine import create_database_engine
from app.db.models import (
    AssignmentOverride,
    CampusEvent,
    ChurchMembership,
    MembershipRequirement,
    Team,
    TeamMembership,
    TeamRequirement,
    User,
)
from app.scheduling.requirements import is_met, unmet
from app.scheduling.warnings import assignment_warnings
from tests.standalone_services import seed_standalone_services


def _now() -> datetime:
    return datetime.now(UTC)


def _db() -> Session:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    db = Session(engine)
    seed_standalone_services(db)
    return db


def _admin(db: Session) -> User:
    return db.exec(select(User).where(User.email == "dev@a244.tech")).one()


def _newcomer(db: Session, name: str) -> User:
    person = User(
        auth_id=f"test:{name.lower()}", email=f"{name.lower()}@test.test", name=name
    )
    db.add(person)
    db.flush()
    return person


def _join(
    db: Session,
    team: Team,
    person: User,
    *,
    requirements: list[InvitationRequirementInput] | None = None,
) -> tuple[TeamMembership, int]:
    """Invite someone to a team and redeem it, as a new member would."""
    admin = _admin(db)
    created = create_invitation(
        CreateInvitationRequest(
            church_id=team.ministry.church_id,
            team_ids=[team.id],
            requirements=requirements or [],
        ),
        db,
        admin,
        now=_now(),
    )
    redeemed = redeem_invitation(
        RedeemInvitationRequest(token=created.token),
        db,
        person,
        now=_now(),
    )
    member = db.exec(
        select(TeamMembership)
        .join(ChurchMembership)
        .where(
            TeamMembership.team_id == team.id,
            ChurchMembership.user_id == person.id,
        )
    ).one()
    return member, redeemed.pending_requirements


def _band_event_team(db: Session):
    event = db.exec(
        select(CampusEvent).where(CampusEvent.title == "Sunday Worship Service")
    ).one()
    return next(
        planned
        for ministry in event.ministries
        for planned in ministry.teams
        if planned.team.name == "Band"
    )


def test_invitations_carry_team_requirements_and_optional_extras() -> None:
    with _db() as db:
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        choir = db.exec(select(Team).where(Team.name == "Choir")).one()

        member, pending = _join(
            db,
            band,
            _newcomer(db, "Jordan"),
            requirements=[
                InvitationRequirementInput(
                    kind="training", name="Safety walkthrough", blocking=False
                )
            ],
        )

        # The team's standing audition plus the invitation's own extra.
        assert pending == 2
        rows = {row.name: row for row in unmet(db, member, now=_now())}
        assert set(rows) == {"Audition", "Safety walkthrough"}
        assert rows["Audition"].blocking and not rows["Safety walkthrough"].blocking

        # A team with no requirements, and no extras, asks nothing.
        _, none = _join(db, choir, _newcomer(db, "Casey"))
        assert none == 0


def test_invitation_requirements_must_target_invited_teams() -> None:
    with _db() as db:
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        choir = db.exec(select(Team).where(Team.name == "Choir")).one()
        with pytest.raises(HTTPException) as refused:
            create_invitation(
                CreateInvitationRequest(
                    church_id=band.ministry.church_id,
                    team_ids=[band.id],
                    requirements=[
                        InvitationRequirementInput(
                            kind="audition", name="Audition", team_id=choir.id
                        )
                    ],
                ),
                db,
                _admin(db),
                now=_now(),
            )
        assert refused.value.status_code == 422


def test_unmet_blocking_requirements_stop_a_request_until_met_or_waived() -> None:
    with _db() as db:
        admin = _admin(db)
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        event_team = _band_event_team(db)
        person = _newcomer(db, "Jordan")
        member, _ = _join(db, band, person)
        invite = AssignVolunteerRequest(
            team_membership_id=member.id,
            confirm_conflict=True,
            confirm_warnings=True,  # warnings are click-through; requirements are not
        )

        with pytest.raises(HTTPException) as blocked:
            assign_volunteer(event_team.id, invite, db, admin, now=_now())
        assert blocked.value.status_code == 409
        assert blocked.value.detail["code"] == "requirements_unmet"  # type: ignore[index]

        # The person says they did it; that alone does not clear them.
        audition = unmet(db, member, now=_now())[0]
        submitted = submit_requirement(
            audition.id,
            RequirementSubmission(note="Played on Sunday"),
            db,
            person,
            now=_now(),
        )
        assert submitted.status == "submitted" and not submitted.is_met
        with pytest.raises(HTTPException):
            assign_volunteer(event_team.id, invite, db, admin, now=_now())

        # Nobody reviews their own requirement, and only the person submits it.
        with pytest.raises(HTTPException) as own:
            review_requirement(
                audition.id,
                RequirementReview(decision="approved"),
                db,
                person,
                now=_now(),
            )
        assert own.value.status_code == 403

        # A rejection keeps them blocked; the reviewer is recorded either way.
        rejected = review_requirement(
            audition.id,
            RequirementReview(decision="rejected", note="Retry"),
            db,
            admin,
            now=_now(),
        )
        assert not rejected.is_met
        with pytest.raises(HTTPException):
            assign_volunteer(event_team.id, invite, db, admin, now=_now())

        approved = review_requirement(
            audition.id,
            RequirementReview(decision="approved"),
            db,
            admin,
            now=_now(),
        )
        assert approved.is_met
        stored = db.get(MembershipRequirement, audition.id)
        assert stored is not None and stored.reviewed_by_user_id == admin.id
        accepted = assign_volunteer(event_team.id, invite, db, admin, now=_now())
        assert accepted.status == "pending"


def test_a_waiver_is_an_explicit_recorded_path_around_a_blocking_requirement() -> None:
    with _db() as db:
        admin = _admin(db)
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        member, _ = _join(db, band, _newcomer(db, "Jordan"))
        row = unmet(db, member, now=_now())[0]

        waived = review_requirement(
            row.id,
            RequirementReview(decision="waived", note="Known to the team"),
            db,
            admin,
            now=_now(),
        )

        assert waived.is_met and waived.status == "waived"
        stored = db.get(MembershipRequirement, row.id)
        assert stored is not None
        assert (stored.reviewed_by_user_id, stored.note) == (
            admin.id,
            "Known to the team",
        )
        assert unmet(db, member, now=_now()) == []


def test_approvals_lapse_when_the_requirement_expires() -> None:
    with _db() as db:
        admin = _admin(db)
        toddlers = db.exec(select(Team).where(Team.name == "Toddlers")).one()
        member, _ = _join(db, toddlers, _newcomer(db, "Jordan"))
        check = unmet(db, member, now=_now())[0]
        assert (check.kind, check.valid_for_days) == ("background_check", 730)

        review_requirement(
            check.id, RequirementReview(decision="approved"), db, admin, now=_now()
        )
        stored = db.get(MembershipRequirement, check.id)
        assert stored is not None and stored.expires_at is not None
        assert is_met(stored, now=_now())
        expires = stored.expires_at.replace(tzinfo=stored.expires_at.tzinfo or UTC)
        assert expires > datetime.now(UTC) + timedelta(days=700)

        # Two years on, the same approval no longer counts.
        stored.expires_at = datetime.now(UTC) - timedelta(days=1)
        db.add(stored)
        db.flush()
        assert not is_met(stored, now=_now())
        assert [row.id for row in unmet(db, member, now=_now())] == [check.id]


def test_non_blocking_requirements_warn_and_the_override_is_recorded() -> None:
    with _db() as db:
        admin = _admin(db)
        band = db.exec(select(Team).where(Team.name == "Band")).one()
        event_team = _band_event_team(db)
        save_team_requirement(
            band.id,
            TeamRequirementInput(kind="training", name="Sound basics", blocking=False),
            db,
            admin,
        )
        member, _ = _join(db, band, _newcomer(db, "Jordan"))
        # Clear the audition so only the non-blocking one is open.
        review_requirement(
            next(r for r in unmet(db, member, now=_now()) if r.name == "Audition").id,
            RequirementReview(decision="waived"),
            db,
            admin,
            now=_now(),
        )

        warnings = assignment_warnings(db, event_team, member, None, now=_now())
        assert [w.code for w in warnings] == ["requirement"]
        assert "Sound basics" in warnings[0].message

        with pytest.raises(HTTPException) as unconfirmed:
            assign_volunteer(
                event_team.id,
                AssignVolunteerRequest(
                    team_membership_id=member.id, confirm_conflict=True
                ),
                db,
                admin,
                now=_now(),
            )
        assert unconfirmed.value.detail["code"] == "scheduling_warnings"  # type: ignore[index]

        request = assign_volunteer(
            event_team.id,
            AssignVolunteerRequest(
                team_membership_id=member.id,
                confirm_conflict=True,
                confirm_warnings=True,
                override_reason="Will finish this week",
            ),
            db,
            admin,
            now=_now(),
        )
        record = db.exec(
            select(AssignmentOverride).where(
                AssignmentOverride.volunteer_request_id == request.id
            )
        ).one()
        assert (record.kind, record.reason) == ("requirement", "Will finish this week")


def test_new_team_requirements_do_not_reach_back_unless_asked() -> None:
    with _db() as db:
        admin = _admin(db)
        choir = db.exec(select(Team).where(Team.name == "Choir")).one()
        members = db.exec(
            select(TeamMembership).where(TeamMembership.team_id == choir.id)
        ).all()
        assert members

        save_team_requirement(
            choir.id,
            TeamRequirementInput(kind="audition", name="Choir audition"),
            db,
            admin,
        )
        assert all(
            unmet(db, member, now=_now()) == [] for member in members
        )  # not retroactive

        save_team_requirement(
            choir.id,
            TeamRequirementInput(
                kind="audition", name="Choir audition", apply_to_existing=True
            ),
            db,
            admin,
        )
        assert all(len(unmet(db, member, now=_now())) == 1 for member in members)

        # Removing the requirement frees anyone still waiting on it.
        standing = db.exec(
            select(TeamRequirement).where(TeamRequirement.team_id == choir.id)
        ).one()
        remove_team_requirement(standing.id, db, admin)
        assert all(unmet(db, member, now=_now()) == [] for member in members)


def test_people_and_reviewers_see_the_requirements_that_matter_to_them() -> None:
    with _db() as db:
        admin = _admin(db)
        toddlers = db.exec(select(Team).where(Team.name == "Toddlers")).one()
        church_id = toddlers.ministry.church_id
        xavier = db.exec(select(User).where(User.name == "Xavier Young")).one()

        mine = list_my_requirements(church_id, db, xavier, now=_now())
        assert [(r.name, r.status, r.is_met) for r in mine] == [
            ("Background check", "pending", False)
        ]

        queue = list_membership_requirements(toddlers.id, db, admin, now=_now())
        by_person = {row.person_name: row for row in queue}
        assert by_person["Xavier Young"].status == "pending"
        # Everyone already serving was cleared when requirements began.
        assert by_person["Benjamin Carter"].is_met
        assert not by_person["Xavier Young"].is_met
