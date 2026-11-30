import type { DashboardChurchResponse } from "@porphyra/frontend/api/types"

export type ChurchPickerProps = {
	churches: DashboardChurchResponse[]
	eventCountByChurchId: Readonly<Record<string, number>>
	hasNoEvents: boolean
	isError: boolean
	isLoading: boolean
}
