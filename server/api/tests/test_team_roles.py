from uuid import UUID

from sqlmodel import Session, SQLModel, select

from app.db.engine import create_database_engine
from app.db.models import CampusEventTeam, RecurringEventTeam, Team, TeamRole
from app.db.schemas import RoleTemplateData
from app.scheduling.roles import (
    build_team_role_data,
    ensure_team_roles,
    same_requirements,
)
from app.seed.load import seed_database


def _requirements(**roles: int) -> RoleTemplateData:
    return RoleTemplateData.model_validate(
        {name: {"count": count} for name, count in roles.items()}
    )


def _seeded_team(db: Session) -> Team:
    seed_database(db)
    return db.exec(select(Team).order_by(Team.name)).first() or _missing()


def _missing() -> Team:
    raise AssertionError("The seed data should contain a team.")


def test_ensure_team_roles_reuses_library_roles_by_name_and_creates_new_ones() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    with Session(engine) as db:
        team = _seeded_team(db)
        first = ensure_team_roles(db, team.id, _requirements(Drums=1, Keys=2))
        again = ensure_team_roles(db, team.id, _requirements(Drums=3))

        assert first.root["Drums"].role_id is not None
        assert first.root["Drums"].role_id != first.root["Keys"].role_id
        # The same name resolves to the same library role.
        assert again.root["Drums"].role_id == first.root["Drums"].role_id
        library = db.exec(select(TeamRole).where(TeamRole.team_id == team.id)).all()
        assert sum(role.name == "Drums" for role in library) == 1


def test_a_renamed_event_role_keeps_its_library_identity() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    with Session(engine) as db:
        team = _seeded_team(db)
        original = ensure_team_roles(db, team.id, _requirements(Drums=1))
        drums = original.root["Drums"]

        renamed = RoleTemplateData.model_validate(
            {"Kit": {"count": 1, "roleId": str(drums.role_id)}}
        )
        linked = ensure_team_roles(db, team.id, renamed)

        assert linked.root["Kit"].role_id == drums.role_id
        # The event drifted; the library name is not rewritten.
        names = {
            role.name
            for role in db.exec(select(TeamRole).where(TeamRole.team_id == team.id))
        }
        assert "Kit" not in names


def test_a_role_id_from_another_team_is_not_trusted() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    with Session(engine) as db:
        seed_database(db)
        first, second = db.exec(select(Team).order_by(Team.name)).all()[:2]
        foreign = ensure_team_roles(db, second.id, _requirements(Drums=1))

        spoofed = RoleTemplateData.model_validate(
            {"Drums": {"count": 1, "roleId": str(foreign.root["Drums"].role_id)}}
        )
        linked = ensure_team_roles(db, first.id, spoofed)

        assert linked.root["Drums"].role_id != foreign.root["Drums"].role_id
        owner = db.get(TeamRole, linked.root["Drums"].role_id)
        assert owner is not None and owner.team_id == first.id


def test_role_ids_flow_into_event_snapshots_and_do_not_count_as_changes() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    with Session(engine) as db:
        team = _seeded_team(db)
        bare = _requirements(Drums=1)
        linked = ensure_team_roles(db, team.id, bare)

        snapshot = build_team_role_data(linked, [])

        assert snapshot.root["Drums"].role_id == linked.root["Drums"].role_id
        assert same_requirements(bare, linked)
        assert not same_requirements(bare, _requirements(Drums=2))


def test_seeded_roles_are_all_linked_to_the_team_library() -> None:
    engine = create_database_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    with Session(engine) as db:
        seed_database(db)
        seed_database(db)
        library = {role.id: role for role in db.exec(select(TeamRole)).all()}
        snapshots = [
            *db.exec(select(RecurringEventTeam)).all(),
            *db.exec(select(CampusEventTeam)).all(),
        ]

        assert library and snapshots
        for snapshot in snapshots:
            for name, role in RoleTemplateData.model_validate(
                snapshot.roles
            ).root.items():
                assert role.role_id is not None, name
                linked = library[UUID(str(role.role_id))]
                assert linked.team_id == snapshot.team_id
