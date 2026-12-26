from datetime import datetime, time
from typing import ClassVar, Literal, Self
from uuid import UUID

from pydantic import AwareDatetime, Field, RootModel

from app.api.v1.campuses.schemas import CampusLocationResponse
from app.db.schemas import RoleTemplateData, TeamRoleData
from app.schemas import (
    ApiModel,
    EventStatus,
    TimeZoneName,
    VolunteerRequestStatus,
    WallClockDateTime,
)
from app.sync.model import SyncableApiModel, SyncModel


class SaveCampusEventSessionRequest(ApiModel):
    id: UUID | None = None
    name: str = Field(min_length=1, max_length=200)
    is_public: bool = False
    day_offset: int = 0
    local_start: time
    duration_minutes: int | None = Field(default=None, gt=0)
    disambiguation: Literal["earlier", "later"] | None = None


class EventSessionResponse(ApiModel):
    template_session_id: UUID | None = None
    id: UUID
    name: str
    is_public: bool
    is_pending: bool = False
    confirm_before: AwareDatetime | None = None
    disambiguation: Literal["earlier", "later"] | None = None
    day_offset: int
    local_start: time
    duration_minutes: int | None
    starts_at: AwareDatetime
    ends_at: AwareDatetime | None


class CreateCampusEventRequest(ApiModel):
    church_id: UUID
    campus_id: UUID
    title: str
    description: str = ""
    time_zone: TimeZoneName | None = None
    starts_at: WallClockDateTime
    ends_at: WallClockDateTime | None = None
    building_opens_at: WallClockDateTime | None = None
    public_doors_at: WallClockDateTime | None = None


class UpdateCampusEventRequest(ApiModel):
    campus_id: UUID
    title: str
    description: str = ""
    time_zone: TimeZoneName | None = None
    timezone_change: Literal["preserve_wall_time"] | None = None
    starts_at: WallClockDateTime
    ends_at: WallClockDateTime | None = None
    building_opens_at: WallClockDateTime | None = None
    public_doors_at: WallClockDateTime | None = None


class UpdateCampusEventDraftRequest(UpdateCampusEventRequest):
    pass


class CampusEventDraftMinistryRequest(ApiModel):
    ministry_id: UUID
    team_ids: list[UUID] = Field(default_factory=list)


class UpdateCampusEventDraftStructureRequest(ApiModel):
    ministries: list[CampusEventDraftMinistryRequest] = Field(default_factory=list)


class CreateChurchEventRequest(ApiModel):
    church_id: UUID
    title: str
    description: str = ""
    time_zone: TimeZoneName
    starts_at: WallClockDateTime
    ends_at: WallClockDateTime | None = None
    building_opens_at: WallClockDateTime | None = None
    public_doors_at: WallClockDateTime | None = None


class ScheduleMinistryRequest(ApiModel):
    ministry_id: UUID


class ScheduleTeamRequest(ApiModel):
    session_id: UUID | None = None
    team_id: UUID
    call_time: WallClockDateTime | None = None
    notes: list[str] = Field(default_factory=list)


class AffectedVolunteerAction(ApiModel):
    assignment_id: UUID
    action: str
    role_name: str | None = Field(default=None, max_length=100)


class UpdateTeamRoleRequirementsRequest(ApiModel):
    roles: RoleTemplateData
    call_time: WallClockDateTime | None = None
    affected_volunteers: list[AffectedVolunteerAction] = Field(default_factory=list)


class AssignVolunteerRequest(ApiModel):
    team_membership_id: UUID
    confirm_conflict: bool = False
    # Proceed past level, role-conflict and requirement warnings (recorded).
    confirm_warnings: bool = False
    override_reason: str | None = Field(default=None, max_length=500)
    role_name: str | None = Field(default=None, max_length=100)
    role_emoji: str | None = Field(default=None, max_length=16)


class UpdateVolunteerRoleRequest(ApiModel):
    role_name: str | None = Field(default=None, max_length=100)
    role_emoji: str | None = Field(default=None, max_length=16)


class ConfirmScheduleRequest(ApiModel):
    team_membership_id: UUID


class EventShift(ApiModel):
    id: UUID
    name: str
    session_ids: list[UUID]
    team_ids: list[UUID] = Field(default_factory=list)


class EventResponse(ApiModel):
    shifts: list[EventShift] = Field(default_factory=list)
    doors_moved: bool = False
    # False while the date follows its template's shifts.
    has_own_shifts: bool = False
    sessions: list[EventSessionResponse] = Field(default_factory=list)
    id: UUID
    church_id: UUID
    title: str
    description: str
    time_zone: TimeZoneName
    starts_at: AwareDatetime
    building_opens_at: AwareDatetime | None = None
    public_doors_at: AwareDatetime | None = None
    ends_at: AwareDatetime | None
    status: EventStatus
    is_staffed: bool
    is_fully_staffed: bool
    teams_needing_confirmation: list[UUID]


class CampusEventResponse(EventResponse, SyncableApiModel):
    session_template_id: UUID | None = None
    series_revision: int | None = None
    recurring_event_id: UUID | None = None
    original_occurrence_at: AwareDatetime | None = None
    campus_id: UUID
    campus_location: CampusLocationResponse


class ScheduledMinistryResponse(SyncableApiModel):
    id: UUID
    ministry_id: UUID


class TeamRoleResponse(ApiModel):
    emoji: str | None
    count: int
    scheduled_users: list[UUID]
    accepted_count: int = 0
    pending_count: int = 0


class TeamRoleResponseData(RootModel[dict[str, TeamRoleResponse]]):
    """Expose database role snapshots through the API's camel-case response model."""

    @classmethod
    def from_role_data(
        cls,
        roles: TeamRoleData,
        *,
        accepted_counts: dict[str, int] | None = None,
        pending_counts: dict[str, int] | None = None,
    ) -> Self:
        return cls.model_validate(
            {
                name: {
                    **role.model_dump(),
                    "accepted_count": (accepted_counts or {}).get(name, 0),
                    "pending_count": (pending_counts or {}).get(name, 0),
                }
                for name, role in roles.root.items()
            }
        )


class ScheduledTeamResponse(SyncableApiModel):
    id: UUID
    team_id: UUID
    call_time: datetime | None
    notes: list[str]
    confirmed_at: datetime | None
    is_fully_staffed: bool
    roles: TeamRoleResponseData


class VolunteerAssignmentResponse(SyncableApiModel):
    id: UUID
    team_membership_id: UUID
    role_name: str | None
    role_emoji: str | None
    conflict_confirmed_at: datetime | None
    secondary_role_names: list[str] = Field(default_factory=list)


class VolunteerAssignmentIdentity(ApiModel):
    id: UUID
    campus_event_team_id: UUID


class MyVolunteerAssignmentResponse(ApiModel, SyncModel[VolunteerAssignmentIdentity]):
    sync_tag: ClassVar[str] = "volunteer-assignments"
    id: UUID
    campus_event_team_id: UUID
    session_name: str | None = None
    invitation_group_id: UUID | None = None
    campus_id: UUID
    campus_name: str
    campus_location: CampusLocationResponse
    event_id: UUID
    event_title: str
    time_zone: TimeZoneName
    event_starts_at: AwareDatetime
    ministry_id: UUID
    ministry_name: str
    team_id: UUID
    team_name: str
    role_name: str | None
    role_emoji: str | None
    call_time: AwareDatetime | None
    notes: list[str]

    @classmethod
    def sync_identity_type(cls) -> type[VolunteerAssignmentIdentity]:
        return VolunteerAssignmentIdentity

    def sync_identity(self) -> VolunteerAssignmentIdentity:
        return VolunteerAssignmentIdentity(
            id=self.id,
            campus_event_team_id=self.campus_event_team_id,
        )
    secondary_role_names: list[str] = Field(default_factory=list)


class MyVolunteerAssignmentsResponse(ApiModel):
    user_id: UUID
    assignments: list[MyVolunteerAssignmentResponse]


class VolunteerRequestIdentity(ApiModel):
    id: UUID
    campus_event_team_id: UUID


class VolunteerRequestResponse(ApiModel, SyncModel[VolunteerRequestIdentity]):
    sync_tag: ClassVar[str] = "volunteer-requests"
    id: UUID
    campus_event_team_id: UUID
    team_membership_id: UUID
    role_name: str | None
    role_emoji: str | None
    status: VolunteerRequestStatus
    replacing_id: UUID | None
    secondary_role_names: list[str] = Field(default_factory=list)

    @classmethod
    def sync_identity_type(cls) -> type[VolunteerRequestIdentity]:
        return VolunteerRequestIdentity

    def sync_identity(self) -> VolunteerRequestIdentity:
        return VolunteerRequestIdentity(
            id=self.id,
            campus_event_team_id=self.campus_event_team_id,
        )


class VolunteerRequestRosterResponse(VolunteerRequestResponse):
    session_name: str | None = None
    invitation_group_id: UUID | None = None
    # Sessions already accepted from the same invitation; declining drops them.
    also_on_session_names: list[str] = Field(default_factory=list)
    user_id: UUID
    name: str
    email: str
    avatar_url: str
    church_name: str
    campus_name: str | None
    event_title: str
    event_starts_at: AwareDatetime
    call_time: AwareDatetime | None
    time_zone: TimeZoneName


class ScheduledVolunteerResponse(ApiModel):
    assignment_id: UUID
    team_membership_id: UUID
    user_id: UUID
    name: str
    email: str
    avatar_url: str
    role_name: str | None
    role_emoji: str | None
    conflict_confirmed_at: datetime | None
    secondary_role_names: list[str] = Field(default_factory=list)
    dropped_role_names: list[str] = Field(default_factory=list)


class CampusEventTeamIdentity(ApiModel):
    id: UUID


class CampusEventTeamScheduleResponse(ApiModel, SyncModel[CampusEventTeamIdentity]):
    # Sessions one invitation covers, this one included.
    shift_session_ids: list[UUID] = Field(default_factory=list)
    # Set when several crews of this team share the session.
    shift_id: UUID | None = None
    # When this crew arrives that day: its call for the first session it serves.
    arrives_at: AwareDatetime | None = None
    team_template_id: UUID | None = None
    session_id: UUID | None = None
    sync_tag: ClassVar[str] = "campus-event-teams"
    id: UUID
    team_id: UUID
    name: str
    call_time: AwareDatetime | None
    notes: list[str]
    confirmed_at: datetime | None
    is_fully_staffed: bool
    roles: TeamRoleResponseData
    volunteers: list[ScheduledVolunteerResponse]
    volunteer_requests: list[VolunteerRequestRosterResponse] = Field(
        default_factory=list
    )
    eligible_volunteers: list[ScheduledVolunteerResponse]

    @classmethod
    def sync_identity_type(cls) -> type[CampusEventTeamIdentity]:
        return CampusEventTeamIdentity

    def sync_identity(self) -> CampusEventTeamIdentity:
        return CampusEventTeamIdentity(id=self.id)


class CampusEventMinistryScheduleResponse(ApiModel):
    id: UUID
    ministry_id: UUID
    name: str
    teams: list[CampusEventTeamScheduleResponse]


class CampusEventPlanningResponse(CampusEventResponse):
    church_name: str
    campus_name: str
    ministries: list[CampusEventMinistryScheduleResponse]


class CampusEventListItem(ApiModel):
    is_church_wide: bool = False
    sessions: list[EventSessionResponse] = Field(default_factory=list)
    series_revision: int | None = None
    recurring_event_id: UUID | None = None
    original_occurrence_at: AwareDatetime | None = None
    id: UUID
    church_id: UUID
    church_name: str
    campus_id: UUID
    campus_name: str
    campus_location: CampusLocationResponse
    title: str
    time_zone: TimeZoneName
    starts_at: AwareDatetime
    ends_at: AwareDatetime | None
    status: EventStatus
    is_staffed: bool
    is_fully_staffed: bool
