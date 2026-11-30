import type { ApiOperationInput, ApiOperationResponse } from "@porphyra/frontend/api/types"

export type CampusEventListItem = ApiOperationResponse<"getCampusEvents">[number]
export type DashboardChurch = ApiOperationResponse<"getDashboard">["churches"][number]
export type CreateCampusEventInput = ApiOperationInput<"createCampusEvent">

export type ChurchEventsProps = {
	church: DashboardChurch
	events: CampusEventListItem[]
	isLoading: boolean
	manageableCampusIds: Set<string>
	onCreateEvent: (input: CreateCampusEventInput) => Promise<unknown>
	isCreatingEvent: boolean
}
