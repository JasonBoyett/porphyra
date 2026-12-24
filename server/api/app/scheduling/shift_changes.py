"""Keep whole-shift commitments in step when a shift's sessions change."""

from datetime import datetime, timedelta
from uuid import UUID, uuid7

from sqlmodel import Session

from app.db.models import CampusEvent, CampusEventTeam, EventSession, VolunteerRequest
from app.scheduling.roles import build_team_role_data, places_taken
from app.scheduling.session_changes import delete_team, tell_volunteers
from app.scheduling.session_teams import call_time, crew_setup
from app.scheduling.shifts import (
    ShiftData,
    crews_at,
    event_shifts,
    shift_of,
    shift_rows,
    team_rows,
)


def has_room(row: CampusEventTeam, role_name: str | None) -> bool:
    if role_name is None:
        return True
    role = row.role_data.root.get(role_name)
    if role is None:
        return False
    return places_taken(row, role_name) < role.count


def _people(row: CampusEventTeam) -> set[UUID]:
    return {item.team_membership_id for item in row.volunteers} | {
        item.team_membership_id
        for item in row.volunteer_requests
        if item.status == "pending"
    }


def copy_team(
    db: Session,
    row: CampusEventTeam,
    session: EventSession,
    moved: timedelta = timedelta(),
    shift_id: UUID | None = None,
) -> CampusEventTeam:
    """The same team and setup, with nobody on it yet."""
    crew = CampusEventTeam(
        session_id=session.id,
        session=session,
        campus_event_ministry_id=row.campus_event_ministry_id,
        event_ministry=row.event_ministry,
        team_id=row.team_id,
        team=row.team,
        shift_id=shift_id,
        team_template_id=row.team_template_id,
        call_time=row.call_time + moved if row.call_time else None,
        notes=list(row.notes),
        roles={
            name: {**role, "scheduled_users": []} for name, role in row.roles.items()
        },
    )
    db.add(crew)
    return crew


def split_by_team(event: CampusEvent) -> list[ShiftData]:
    """Give each team its own copy of a shift that was made for several.

    One team can then change its shift without moving anybody else's.
    """
    shifts = event_shifts(event)
    teams: dict[UUID, list[CampusEventTeam]] = {}
    for ministry in event.ministries:
        for row in ministry.teams:
            teams.setdefault(row.team_id, []).append(row)
    # A team can be named before it is planned anywhere.
    own = [
        shift
        for shift in shifts
        if shift.team_ids and not teams.keys() & shift.team_ids
    ]
    for team_id, rows in teams.items():
        serves = {row.session_id for row in rows}
        named = [shift for shift in shifts if team_id in shift.team_ids]
        for shift in named or [item for item in shifts if not item.team_ids]:
            session_ids = [i for i in shift.session_ids if i in serves]
            if len(session_ids) < 2:
                continue
            is_already_own = shift.team_ids == [team_id]
            copy = ShiftData(
                id=shift.id if is_already_own else uuid7(),
                name=shift.name,
                session_ids=session_ids,
                team_ids=[team_id],
            )
            for row in rows:
                if row.shift_id == shift.id:
                    row.shift_id = copy.id
            own.append(copy)
    return own


def set_team_shift(
    db: Session,
    row: CampusEventTeam,
    session_ids: set[UUID],
    name: str,
    now: datetime,
) -> None:
    """Choose which sessions one team's crew serves together.

    The team is added wherever it is missing. A session the crew leaves keeps
    the team, whose people there are then chosen separately. Where another of its
    crews still serves, this one goes, along with its people's invitations there.
    """
    event = row.event_ministry.event
    event.shifts = [item.model_dump(mode="json") for item in split_by_team(event)]
    current = shift_of(row)
    shifts = event_shifts(event)
    kept = [item for item in shifts if current is None or item.id != current.id]
    if len(session_ids) > 1:
        ordered = [item.id for item in event.sessions if item.id in session_ids]
        kept.append(
            ShiftData(
                id=current.id if current else uuid7(),
                name=name,
                session_ids=ordered,
                team_ids=[row.team_id],
            )
        )
    serves = {item.session_id for item in team_rows(event, row.team_id)}
    for session in event.sessions:
        if session.id in session_ids - serves:
            moved = session.window(event)[0] - row.session.window(event)[0]
            copy_team(db, row, session, moved)
    event.shifts = [item.model_dump(mode="json") for item in kept]
    db.add(event)
    if current:
        _leave_other_crews(db, event, row, current.id, session_ids, now)
    arrange_shifts(db, event, now)


def _leave_other_crews(
    db: Session,
    event: CampusEvent,
    row: CampusEventTeam,
    shift_id: UUID,
    session_ids: set[UUID],
    now: datetime,
) -> None:
    db.flush()
    rows = team_rows(event, row.team_id)
    for item in rows:
        others = [
            other
            for other in rows
            if other.session_id == item.session_id and other.shift_id != shift_id
        ]
        if (
            item.shift_id == shift_id
            and item.session_id not in session_ids
            and others
            and item.session.window(event)[0] > now
        ):
            delete_team(db, item)


def bring_crews(db: Session, event: CampusEvent, before: list[ShiftData]) -> None:
    """Give a session with no teams those of the shift it has just joined.

    A session that already has teams keeps them: a sound check needs only the band.
    """
    earlier = {shift.id: set(shift.session_ids) for shift in before}
    sessions = {session.id: session for session in event.sessions}
    empty = {i for i, session in sessions.items() if not session.campus_teams}
    copied: set[tuple[UUID, UUID]] = set()
    for shift in event_shifts(event):
        # The session with the most teams is the best guide to each one's setup.
        others = sorted(
            (sessions[i] for i in set(shift.session_ids) - empty),
            key=lambda session: (-len(session.campus_teams), session.window(event)[0]),
        )
        sources = [
            row
            for session in others
            for row in session.campus_teams
            if row.shift_id in {None, shift.id}
            and (not shift.team_ids or row.team_id in shift.team_ids)
        ]
        joined = set(shift.session_ids) & empty - earlier.get(shift.id, set())
        for session_id in joined:
            session = sessions[session_id]
            for row in sources:
                if (session_id, row.team_id) in copied:
                    continue
                copied.add((session_id, row.team_id))
                moved = session.window(event)[0] - row.session.window(event)[0]
                copy_team(db, row, session, moved)
    db.flush()


def _match_crews(db: Session, event: CampusEvent, rows: list[CampusEventTeam]) -> None:
    """Give one team at one session a row for each crew expected there."""
    wanted = [
        shift.id for shift in crews_at(event, rows[0].team_id, rows[0].session_id)
    ]
    if len(wanted) < 2 and len(rows) == 1:
        rows[0].shift_id = None
        return
    mates = {
        shift_id: {
            person
            for other in team_rows(event, rows[0].team_id)
            if other.session_id != rows[0].session_id
            and (shift := shift_of(other)) is not None
            and shift.id == shift_id
            for person in _people(other)
        }
        for shift_id in wanted
    }
    missing = [i for i in wanted if all(row.shift_id != i for row in rows)]
    spare = [row for row in rows if row.shift_id not in wanted]
    while missing and spare:
        # Keep people with the crew they already serve with.
        shift_id, row = max(
            ((i, item) for i in missing for item in spare),
            key=lambda pair: len(mates[pair[0]] & _people(pair[1])),
        )
        row.shift_id = shift_id
        missing.remove(shift_id)
        spare.remove(row)
    for shift_id in missing:
        # Set up like the rest of its own crew, not like the crew it meets here.
        source = next(
            (
                other
                for other in team_rows(event, rows[0].team_id)
                if other.session_id != rows[0].session_id
                and (shift := shift_of(other)) is not None
                and shift.id == shift_id
            ),
            rows[0],
        )
        session = rows[0].session
        moved = session.window(event)[0] - source.session.window(event)[0]
        crew = copy_team(db, source, session, moved, shift_id=shift_id)
        setup = crew_setup(db, crew.session, crew.team_id, shift_id)
        if setup:
            start, _ = crew.session.window(event)
            crew.team_template_id = setup.template_id
            crew.notes = list(setup.notes)
            crew.roles = build_team_role_data(setup.roles, []).model_dump(mode="json")
            crew.call_time = call_time(start, setup)
    # A crew whose shift is gone goes too, unless that would drop somebody.
    left = [row for row in rows if row not in spare or _people(row)]
    left = left or rows[:1]
    for row in rows:
        if row not in left:
            delete_team(db, row)
    if len(wanted) < 2 and len(left) == 1:
        left[0].shift_id = None


def align_crews(db: Session, event: CampusEvent) -> None:
    db.flush()
    groups: dict[tuple[UUID, UUID], list[CampusEventTeam]] = {}
    for ministry in event.ministries:
        for row in ministry.teams:
            groups.setdefault((row.session_id, row.team_id), []).append(row)
    for rows in groups.values():
        _match_crews(db, event, rows)
    db.flush()


def arrange_shifts(db: Session, event: CampusEvent, now: datetime) -> None:
    """Bring crews and invitations in line after sessions or shifts change."""
    align_crews(db, event)
    split_removed(db, event)
    extend_shifts(db, event, now)


def extend_shifts(db: Session, event: CampusEvent, now: datetime) -> None:
    """Ask people already on a shift about a session that has just joined it.

    Their earlier answers stand, so each new request is answered on its own.
    """
    if event.status != "published":
        return
    db.flush()
    rows = [item for ministry in event.ministries for item in ministry.teams]
    # Rows nobody has ever been asked about. Decided before adding anything.
    untouched = [
        row
        for row in rows
        if not row.volunteers
        and not row.volunteer_requests
        and not row.session.is_pending
        and row.session.window(event)[0] > now
    ]
    for row in untouched:
        asked = set()
        for other in shift_rows(row):
            if other in untouched:
                continue
            held = [*other.volunteers] + [
                item for item in other.volunteer_requests if item.status == "pending"
            ]
            for item in held:
                if item.team_membership_id in asked or not has_room(
                    row, item.role_name
                ):
                    continue
                asked.add(item.team_membership_id)
                row.volunteer_requests.append(
                    VolunteerRequest(
                        campus_event_team_id=row.id,
                        team_membership_id=item.team_membership_id,
                        team_membership=item.team_membership,
                        role_name=item.role_name,
                        role_emoji=item.role_emoji,
                        secondary_role_names=[
                            name
                            for name in item.secondary_role_names
                            if name != item.role_name and has_room(row, name)
                        ],
                    )
                )
        if asked:
            db.flush()
            tell_volunteers(db, row)


def split_removed(db: Session, event: CampusEvent) -> None:
    """Sessions that left a shift are answered on their own from now on."""
    rows = {item.id: item for m in event.ministries for item in m.teams}
    groups: dict[object, list[VolunteerRequest]] = {}
    for row in rows.values():
        for request in row.volunteer_requests:
            if request.invitation_group_id:
                groups.setdefault(request.invitation_group_id, []).append(request)
    for requests in groups.values():
        ordered = sorted(
            requests,
            key=lambda item: rows[item.campus_event_team_id].session.window(event)[0],
        )
        kept = {row.id for row in shift_rows(rows[ordered[0].campus_event_team_id])}
        for request in ordered:
            if request.campus_event_team_id not in kept:
                request.invitation_group_id = None
                db.add(request)
                tell_volunteers(db, rows[request.campus_event_team_id])
    db.flush()
