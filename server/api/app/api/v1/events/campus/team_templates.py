"""Reusable setups for one team, shared by every session that points at them."""

from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import Field
from sqlmodel import col, select, update

from app.api.v1.dependencies.church_membership import get_church_membership_or_404
from app.api.v1.dependencies.database import DatabaseSession
from app.auth import CurrentUser
from app.clock import Now
from app.db.models import (
    CampusEventTeam,
    RecurringEventTeam,
    Team,
    TeamTemplate,
)
from app.db.schemas import RoleTemplateData
from app.permissions import action_is_permitted, require_action
from app.scheduling.session_teams import (
    freeze_template,
    from_template,
    link_roles,
)
from app.scheduling.team_template_sync import follow_team_template, followers
from app.schemas import ApiModel
from app.sync.audience import church_member_user_ids
from app.sync.openapi import sync_tags
from app.sync.publish import publish

router = APIRouter()


class TeamTemplateFields(ApiModel):
    team_id: UUID
    name: str = Field(min_length=1, max_length=200)
    roles: RoleTemplateData
    notes: list[str] = Field(default_factory=list, max_length=100)
    call_time_offset_minutes: int | None = Field(default=None, ge=-10080, le=10080)


class SaveTeamTemplate(TeamTemplateFields):
    id: UUID | None = None
    expected_revision: int | None = None


class TeamTemplateDetails(TeamTemplateFields):
    id: UUID
    revision: int
    team_name: str
    ministry_name: str
    # Upcoming saved sessions that a change would reach.
    upcoming_count: int


def _details(
    db: DatabaseSession, template: TeamTemplate, now: Now
) -> TeamTemplateDetails:
    team = Team.get_or_404(db, template.team_id)
    return TeamTemplateDetails(
        id=template.id,
        revision=template.revision,
        team_id=team.id,
        team_name=team.name,
        ministry_name=team.ministry.name,
        name=template.name,
        roles=RoleTemplateData.model_validate(template.roles),
        notes=template.notes,
        call_time_offset_minutes=template.call_time_offset_minutes,
        upcoming_count=len({(row.session_id) for row in followers(db, template, now)}),
    )


@router.get(
    "/{church_id}",
    operation_id="getTeamTemplates",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def get_team_templates(
    church_id: UUID, db: DatabaseSession, user: CurrentUser, now: Now
) -> list[TeamTemplateDetails]:
    """The templates of every team this person schedules."""
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    templates = db.exec(
        select(TeamTemplate)
        .where(TeamTemplate.church_id == church_id)
        .order_by(col(TeamTemplate.name))
    ).all()
    return [
        _details(db, item, now)
        for item in templates
        if action_is_permitted(
            membership,
            db,
            action="schedule.manage",
            church_id=church_id,
            team_id=item.team_id,
        )
    ]


@router.post(
    "/{church_id}",
    operation_id="saveTeamTemplate",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def save_team_template(
    church_id: UUID,
    payload: SaveTeamTemplate,
    db: DatabaseSession,
    user: CurrentUser,
    now: Now,
) -> TeamTemplateDetails:
    _authorize(church_id, payload.team_id, db, user)
    team = Team.get_or_404(db, payload.team_id)
    if team.ministry.church_id != church_id:
        raise HTTPException(404)
    if not payload.name.strip():
        raise HTTPException(422, "Name the template.")
    before = None
    if payload.id:
        template = TeamTemplate.get_or_404(db, payload.id)
        if template.church_id != church_id:
            raise HTTPException(404)
        if template.team_id != team.id:
            raise HTTPException(422, "A template stays with its team.")
        before = from_template(template)
        result = db.exec(
            update(TeamTemplate)
            .where(
                col(TeamTemplate.id) == template.id,
                col(TeamTemplate.revision) == payload.expected_revision,
            )
            .values(revision=template.revision + 1)
        )
        if result.rowcount != 1:
            raise HTTPException(409, "Refresh the template before editing.")
    else:
        template = TeamTemplate(
            church_id=church_id, team_id=team.id, name=payload.name.strip()
        )
        db.add(template)
        db.flush()
    after = from_template(template).model_copy(
        update={
            "roles": payload.roles,
            "notes": [note.strip() for note in payload.notes if note.strip()],
            "call_time_offset_minutes": payload.call_time_offset_minutes,
        }
    )
    link_roles([after], db)
    template.name = payload.name.strip()
    template.roles = after.roles.model_dump(mode="json")
    template.notes = after.notes
    template.call_time_offset_minutes = after.call_time_offset_minutes
    db.add(template)
    db.flush()
    if before:
        follow_team_template(db, template, before, after, now)
    response = publish(
        _details(db, template, now),
        tags=("campus-events", "campus-event-planning"),
        recipients=church_member_user_ids(db, church_id),
        session=db,
    )
    db.commit()
    return response


@router.post(
    "/{church_id}/{template_id}/delete",
    operation_id="deleteTeamTemplate",
    openapi_extra=sync_tags("campus-events", "campus-event-planning"),
)
def delete_team_template(
    church_id: UUID, template_id: UUID, db: DatabaseSession, user: CurrentUser
) -> None:
    """Sessions that followed it keep the setup they have."""
    template = TeamTemplate.get_or_404(db, template_id)
    if template.church_id != church_id:
        raise HTTPException(404)
    _authorize(church_id, template.team_id, db, user)
    setup = from_template(template)
    for row in db.exec(
        select(CampusEventTeam).where(CampusEventTeam.team_template_id == template.id)
    ).all():
        row.team_template_id = None
        db.add(row)
    for usual in db.exec(
        select(RecurringEventTeam).where(RecurringEventTeam.template_id == template.id)
    ).all():
        usual.template_id = None
        usual.roles = setup.roles.model_dump(mode="json")
        usual.notes = setup.notes
        usual.call_time_offset_minutes = setup.call_time_offset_minutes
        db.add(usual)
    freeze_template(db, church_id, setup)
    db.flush()
    db.delete(template)
    publish(
        None,
        tags=("campus-events", "campus-event-planning"),
        recipients=church_member_user_ids(db, church_id),
        session=db,
    )
    db.commit()


def _authorize(
    church_id: UUID, team_id: UUID, db: DatabaseSession, user: CurrentUser
) -> None:
    membership = get_church_membership_or_404(church_id, user=user, db=db)
    require_action(
        membership,
        db,
        action="schedule.manage",
        church_id=church_id,
        team_id=team_id,
    )
