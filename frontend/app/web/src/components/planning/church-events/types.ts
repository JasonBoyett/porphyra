import type { ApiOperationResponse } from "@porphyra/frontend/api/types"

export type CampusEventListItem = ApiOperationResponse<"getCampusEvents">[number]
export type DashboardChurch = ApiOperationResponse<"getDashboard">["churches"][number]
export type ChurchEventsProps = {
	church: DashboardChurch
	events: CampusEventListItem[]
	isLoading: boolean
	manageableCampusIds: Set<string>
}
