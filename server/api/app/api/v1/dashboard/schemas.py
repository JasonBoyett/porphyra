from uuid import UUID

from app.api.v1.campuses.schemas import CampusLocationResponse
from app.schemas.base import ApiModel
from app.schemas.domain import CampusType, SchedulingLevel


class DashboardViewerResponse(ApiModel):
	id: UUID
	avatar_url: str
	email: str
	name: str


class DashboardTeamResponse(ApiModel):
	id: UUID
	name: str
	member_count: int = 0


class DashboardMinistryResponse(ApiModel):
	id: UUID
	name: str
	scheduling_level: SchedulingLevel = "basic"
	teams: list[DashboardTeamResponse]


class DashboardCampusResponse(ApiModel):
	id: UUID
	name: str
	avatar_url: str
	campus_type: CampusType = "physical"
	is_primary: bool = False
	location: CampusLocationResponse


class DashboardChurchResponse(ApiModel):
	id: UUID
	avatar_url: str
	name: str
	description: str
	campuses: list[DashboardCampusResponse]
	ministries: list[DashboardMinistryResponse]


class DashboardResponse(ApiModel):
	viewer: DashboardViewerResponse
	churches: list[DashboardChurchResponse]
