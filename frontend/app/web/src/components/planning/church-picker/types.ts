import type { DashboardChurchResponse } from "@porphyra/frontend/api/types"

export type ChurchPickerProps = {
	churches: DashboardChurchResponse[]
	hasNoEvents: boolean
	isError: boolean
	isLoading: boolean
}
