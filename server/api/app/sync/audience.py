from uuid import UUID

from sqlmodel import Session, select

from app.db.models import ChurchMembership
from app.permissions import Permission, action_is_permitted


def church_member_user_ids(db: Session, church_id: UUID) -> list[UUID]:
    """Resolve the authorized church-wide audience for a domain mutation."""
    return list(
        db.exec(
            select(ChurchMembership.user_id).where(
                ChurchMembership.church_id == church_id
            )
        ).all()
    )


def permitted_church_member_user_ids(
    db: Session,
    church_id: UUID,
    *,
    action: Permission,
    campus_id: UUID | None = None,
) -> list[UUID]:
    """Resolve members allowed to act at a church or campus scope."""
    memberships = db.exec(
        select(ChurchMembership).where(ChurchMembership.church_id == church_id)
    ).all()
    return [
        membership.user_id
        for membership in memberships
        if action_is_permitted(
            membership,
            db,
            action=action,
            church_id=church_id,
            campus_id=campus_id,
        )
    ]
