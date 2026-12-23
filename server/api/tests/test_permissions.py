from sqlmodel import Session, SQLModel

from app.db.engine import create_database_engine
from app.db.models import (
    Campus,
    Church,
    ChurchMembership,
    ChurchRole,
    ChurchRoleAssignment,
    ChurchRolePermission,
    Ministry,
    Team,
    User,
)
from app.permissions import action_is_permitted, can_view_events


def test_campus_role_permissions_do_not_cross_campuses() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            church = Church(name="Scope Test Church")
            user = User(
                auth_id="scope-test",
                email="scope@test.example",
                name="Scope Test",
            )
            db.add_all([church, user])
            db.flush()
            austin = Campus(church_id=church.id, name="Austin")
            okc = Campus(church_id=church.id, name="OKC")
            ministry = Ministry(church_id=church.id, name="Worship")
            db.add_all([austin, okc, ministry])
            db.flush()
            team = Team(ministry_id=ministry.id, name="Band")
            membership = ChurchMembership(user_id=user.id, church_id=church.id)
            role = ChurchRole(church_id=church.id, name="Austin planner")
            db.add_all([team, membership, role])
            db.flush()
            db.add_all([
                ChurchRolePermission(
                    church_role_id=role.id,
                    permission="schedule.manage",
                ),
                ChurchRoleAssignment(
                    church_membership_id=membership.id,
                    church_role_id=role.id,
                    campus_id=austin.id,
                ),
            ])
            db.commit()

            assert action_is_permitted(
                membership,
                db,
                action="schedule.manage",
                church_id=church.id,
                campus_id=austin.id,
                team_id=team.id,
            )
            assert not action_is_permitted(
                membership,
                db,
                action="schedule.manage",
                church_id=church.id,
                campus_id=okc.id,
                team_id=team.id,
            )
    finally:
        engine.dispose()


def test_managing_events_implies_viewing_them() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            church = Church(name="View Test Church")
            db.add(church)
            db.flush()
            campus = Campus(church_id=church.id, name="Austin")
            db.add(campus)
            db.flush()
            people = {}
            for permission in ("events.view", "events.manage", "schedule.manage"):
                user = User(
                    auth_id=permission,
                    email=f"{permission}@test.example",
                    name=permission,
                )
                db.add(user)
                db.flush()
                membership = ChurchMembership(user_id=user.id, church_id=church.id)
                role = ChurchRole(church_id=church.id, name=permission)
                db.add_all([membership, role])
                db.flush()
                db.add_all([
                    ChurchRolePermission(
                        church_role_id=role.id, permission=permission
                    ),
                    ChurchRoleAssignment(
                        church_membership_id=membership.id,
                        church_role_id=role.id,
                        campus_id=campus.id,
                    ),
                ])
                people[permission] = membership
            db.commit()

            def can_view(permission: str) -> bool:
                return can_view_events(
                    people[permission], db, church_id=church.id, campus_id=campus.id
                )

            assert can_view("events.view")
            assert can_view("events.manage")
            assert not can_view("schedule.manage")
    finally:
        engine.dispose()
