import type { ChurchWideActions } from "../series-editor/types"
import type { TemplateActions } from "../session-template/types"
import type { RecurringSchedule, SeriesResponse } from "@porphyra/frontend/api/types"
import type { ChurchEventsProps, DashboardChurch } from "../church-events/types"

export type SeriesDetailsProps = Pick<
	ChurchEventsProps,
	"events" | "isLoading" | "onSaveSeries" | "onEditSeries" | "onSyncEvent" | "onSaveOccurrence"
> & {
	templateActions?: TemplateActions
	churchWide?: ChurchWideActions
	churchId: string
	church?: DashboardChurch
	series?: SeriesResponse
	volunteers: RecurringSchedule["volunteers"]
	isError: boolean
	/** A date to plan as soon as the page opens, as an instant. */
	occurrence?: string
	/** Called when the editor opened for `occurrence` is closed. */
	onCloseOccurrence?: () => void
}

export type SeriesContentProps = SeriesDetailsProps & {
	church: DashboardChurch
	series: SeriesResponse
	campus: DashboardChurch["campuses"][number]
}
