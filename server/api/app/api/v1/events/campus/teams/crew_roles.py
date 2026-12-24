"""Change what a crew needs, wherever it serves."""

from collections.abc import Mapping
from datetime import datetime
from uuid import UUID

from fastapi import HTTPException, status
from sqlmodel import Session

from app.api.v1.events.schemas import AffectedVolunteerAction
from app.db.models import CampusEventTeam, CampusEventTeamVolunteer, VolunteerRequest
from app.db.schemas import RoleTemplateData
from app.scheduling.roles import (
    RoleAssignment,
    build_team_role_data,
    same_requirements,
)

type PeopleActions = Mapping[UUID, AffectedVolunteerAction]


def requirements_of(row: CampusEventTeam) -> RoleTemplateData:
    return RoleTemplateData.model_validate(
        {
            name: {key: role.get(key) for key in ("emoji", "count", "role_id")}
            for name, role in row.roles.items()
        }
    )


def carry_change(
    row: CampusEventTeam,
    before: RoleTemplateData,
    after: RoleTemplateData,
    needed: set[str],
) -> RoleTemplateData:
    """Make the same edit at another session the crew serves.

    Only what changed is carried over, so a session set up differently on
    purpose keeps its differences. `needed` roles must exist for people to move to.
    """
    current = requirements_of(row)
    if same_requirements(current, before):
        return after
    removed = before.root.keys() - after.root.keys()
    kept = {name: role for name, role in current.root.items() if name not in removed}
    for name, role in after.root.items():
        old = before.root.get(name)
        is_changed = old is None or (old.emoji, old.count) != (role.emoji, role.count)
        if is_changed or (name in needed and name not in kept):
            kept[name] = role
    return RoleTemplateData(root=kept)


def change_team(
    db: Session,
    row: CampusEventTeam,
    requirements: RoleTemplateData,
    call_time: datetime | None,
    actions: PeopleActions,
    groups: Mapping[UUID, UUID],
) -> None:
    """Set one session's roles and call time, moving or dropping affected people.

    `actions` and `groups` are by team membership. People asked again at several
    sessions share an invitation group, so they answer once.
    """
    call_time_changed = row.call_time != call_time
    affected = affected_by(row, requirements, call_time)
    if any(item.team_membership_id not in actions for item in affected):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Choose whether to drop or reassign every affected volunteer.",
        )
    for item in affected:
        action = actions[item.team_membership_id]
        if action.action not in {"drop", "reassign"}:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)
        if action.action == "reassign" and action.role_name not in requirements.root:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Reassigned volunteers must use a configured role.",
            )

    retained = [item for item in row.volunteers if item not in affected]
    pending = [item for item in row.volunteer_requests if item.status == "pending"]
    for item in retained:
        item.role_emoji = requirements.root[item.role_name or ""].emoji
    for item in [*retained, *pending]:
        item.secondary_role_names = [
            name for name in item.secondary_role_names if name in requirements.root
        ]

    role_data = build_team_role_data(
        requirements,
        [
            RoleAssignment(
                role_name=item.role_name,
                user_id=item.team_membership.church_membership.user_id,
                extra=item.secondary_role_names,
            )
            for item in retained
        ],
    )
    if any(len(role.scheduled_users) > role.count for role in role_data.root.values()):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "A role cannot require fewer volunteers than are currently assigned."
            ),
        )
    reserved = {
        name: len(role.scheduled_users)
        + sum(
            item.role_name == name or name in item.secondary_role_names
            for item in pending
        )
        for name, role in role_data.root.items()
    }
    moving = [
        (item, actions[item.team_membership_id].role_name or "")
        for item in affected
        if actions[item.team_membership_id].action == "reassign"
    ]
    for _, role_name in moving:
        if reserved[role_name] >= role_data.root[role_name].count:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The selected role has no remaining openings.",
            )
        reserved[role_name] += 1
    # Reassigned people keep the extra roles that still fit.
    carried: dict[UUID, list[str]] = {}
    for item, role_name in moving:
        for name in item.secondary_role_names:
            if (
                name != role_name
                and name in role_data.root
                and reserved[name] < role_data.root[name].count
            ):
                reserved[name] += 1
                carried.setdefault(item.id, []).append(name)

    row.roles = role_data.model_dump(mode="json")
    row.call_time = call_time
    if call_time_changed:
        row.confirmed_at = None
        row.confirmed_by_team_membership_id = None
    for item, role_name in moving:
        db.add(
            VolunteerRequest(
                campus_event_team_id=row.id,
                team_membership_id=item.team_membership_id,
                role_name=role_name,
                role_emoji=requirements.root[role_name].emoji,
                secondary_role_names=carried.get(item.id, []),
                invitation_group_id=groups.get(item.team_membership_id),
            )
        )
    for item in affected:
        db.delete(item)
    for item in pending:
        if item.role_name not in requirements.root:
            item.status = "resolved"
            db.add(item)
    db.add(row)


def affected_by(
    row: CampusEventTeam, requirements: RoleTemplateData, call_time: datetime | None
) -> list[CampusEventTeamVolunteer]:
    """People who must agree again: their arrival moved or their role is gone."""
    return [
        item
        for item in row.volunteers
        if row.call_time != call_time or item.role_name not in requirements.root
    ]
