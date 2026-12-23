from datetime import datetime, timedelta
from uuid import UUID

from pydantic import Field

from app.schemas import RequirementKind
from app.schemas.base import ApiModel


class InvitationRequirementInput(ApiModel):
    """An optional extra for one invitation, such as a background check."""

    kind: RequirementKind
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)
    team_id: UUID | None = None
    blocking: bool = True
    valid_for_days: int | None = Field(default=None, ge=1, le=3650)


class CreateInvitationRequest(ApiModel):
    church_id: UUID
    campus_id: UUID | None = None
    team_ids: list[UUID] = Field(default_factory=list)
    role_ids: list[UUID] = Field(default_factory=list)
    expires_in: timedelta = Field(default=timedelta(days=7), gt=timedelta(0))
    requirements: list[InvitationRequirementInput] = Field(
        default_factory=list, max_length=20
    )


class RedeemInvitationRequest(ApiModel):
    token: str = Field(min_length=32, max_length=512)


class InvitationResponse(ApiModel):
    id: UUID
    church_id: UUID
    campus_id: UUID | None
    creator_user_id: UUID
    team_ids: list[UUID]
    role_ids: list[UUID]
    requirements: list[InvitationRequirementInput] = Field(default_factory=list)
    created_at: datetime
    expires_at: datetime
    revoked_at: datetime | None
    redeemed_at: datetime | None
    claimed_by_user_id: UUID | None


class CreatedInvitationResponse(InvitationResponse):
    token: str


class RedeemedInvitationResponse(ApiModel):
    invitation_id: UUID
    church_id: UUID
    membership_id: UUID
    # Requirements the new member still owes, so they can see what is next.
    pending_requirements: int = 0
