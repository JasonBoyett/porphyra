import type {
	ApiOperationResponse,
	ApiOperationInput,
	SeriesResponse,
} from "@porphyra/frontend/api/types"

import type { ChurchWideActions, SeriesEditActions, TeamTemplate } from "../series-editor/types"

export type CampusEventListItem = ApiOperationResponse<"getCampusEvents">[number]
export type DashboardChurch = ApiOperationResponse<"getDashboard">["churches"][number]
export type ChurchEventsProps = {
	recurring?: ApiOperationResponse<"getRecurringEvents">
	recurringError: boolean
	teamTemplates?: TeamTemplate[]
	onSaveSeries: (input: ApiOperationInput<"saveRecurringEvent">) => Promise<void>
	onEditSeries: SeriesEditActions["onEdit"]
	onSaveChurchSeries?: ChurchWideActions["onSave"]
	onSyncEvent: SeriesEditActions["onSync"]
	onSaveOccurrence: (input: ApiOperationInput<"saveEventOccurrence">) => Promise<void>
	church: DashboardChurch
	events: CampusEventListItem[]
	isLoading: boolean
	manageableCampusIds: Set<string>
}

export type SeriesSelection = { series?: SeriesResponse; origin?: string }
export type SeriesListProps = {
	church: DashboardChurch
	series: SeriesResponse[]
	onEdit: (selection: SeriesSelection) => void
}

export type ProjectedCardProps = {
	churchId: string
	series: SeriesResponse
	date: string
	campusName: string
	onSelect: () => void
}
