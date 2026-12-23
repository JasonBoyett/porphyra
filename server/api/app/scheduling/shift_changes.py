"""Keep whole-shift commitments in step when a shift's sessions change."""

from datetime import datetime

from sqlmodel import Session

from app.db.models import CampusEvent, CampusEventTeam, VolunteerRequest
from app.scheduling.roles import places_taken
from app.scheduling.session_changes import tell_volunteers
from app.scheduling.shifts import shift_rows


def has_room(row: CampusEventTeam, role_name: str | None) -> bool:
    if role_name is None:
        return True
    role = row.role_data.root.get(role_name)
    if role is None:
        return False
    return places_taken(row, role_name) < role.count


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
        if row.team.scheduling_unit == "shift"
        and not row.volunteers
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
