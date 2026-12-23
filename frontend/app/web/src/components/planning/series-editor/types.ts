import type {
	ApiOperationInput,
	ApiOperationResponse,
	RecurringSchedule,
	SeriesResponse,
	SeriesTeam,
} from "@porphyra/frontend/api/types"
import type { DashboardChurch } from "../church-events/types"

export type RepeatFieldsProps = {
	startDate: string
	startsAt: string
	timeZone: string
	rule: SeriesResponse["recurrence"]
	onChange: (rule: SeriesResponse["recurrence"]) => void
}

export type AffectedEvent = ApiOperationResponse<"editRecurringEvent">[number]

export type SeriesEditActions = {
	onEdit: (input: ApiOperationInput<"editRecurringEvent">) => Promise<AffectedEvent[]>
	onSync: (input: ApiOperationInput<"syncRecurringEvent">) => Promise<void>
}

export type SeriesImpactReviewProps = {
	events: AffectedEvent[]
	seriesId: string
	revision: number
	onSync: SeriesEditActions["onSync"]
	onClose: () => void
}

/** Every campus, one gathering for the whole church, or a single campus. */
export type SeriesAudience = "every" | "shared" | "campus"

/** Offered to people who manage events for the whole church. */
export type ChurchWideActions = {
	series: NonNullable<RecurringSchedule["churchSeries"]>
	onSave: (input: Omit<ApiOperationInput<"saveChurchSeries">, "church_id">) => Promise<void>
}

export type SeriesEditorProps = {
	churchWide?: ChurchWideActions
	edit?: SeriesEditActions
	church: DashboardChurch
	campuses: DashboardChurch["campuses"]
	series?: SeriesResponse
	onClose: () => void
	onSave: (input: ApiOperationInput<"saveRecurringEvent">) => Promise<void>
	occurrence?: {
		origin: string
		volunteers: RecurringSchedule["volunteers"]
		onSave: (input: ApiOperationInput<"saveEventOccurrence">) => Promise<void>
	}
}

export type TeamDraft = Omit<SeriesTeam, "roles"> & {
	roles: Array<{ name: string; count: number; emoji?: string | null }>
}

export type TeamFieldsProps = {
	church: DashboardChurch
	teams: TeamDraft[]
	onChange: (teams: TeamDraft[]) => void
	/** Keeps field ids apart when several of these share a form. */
	idPrefix?: string
}
