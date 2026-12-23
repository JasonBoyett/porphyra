import type { SeriesResponse } from "@porphyra/frontend/api/types"
import type { DashboardChurch } from "../church-events/types"

export type UrgencyBadgeProps = {
	series: Pick<SeriesResponse, "urgency" | "reminderDays" | "severeDays">
}

export type SeriesRemindersProps = {
	church: DashboardChurch
	series: SeriesResponse[]
	onPlan?: (series: SeriesResponse, origin: string) => void
}
