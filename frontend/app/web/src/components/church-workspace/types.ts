import type { ApiOperationInput, DashboardChurchResponse } from "@porphyra/frontend/api/types"

import type { ChurchCalendarProps } from "@/components/church-calendar/types"
import type { EventDetailsInput } from "@/components/planning/event-setup/types"

export type ChurchWorkspaceChurch = DashboardChurchResponse
export type ChurchWorkspaceCampus = ChurchWorkspaceChurch["campuses"][number]
export type ChurchWorkspaceMinistry = ChurchWorkspaceChurch["ministries"][number]

export type UpdateCampusInput = Omit<ApiOperationInput<"updateCampus">, "church_id" | "campus_id">
export type CreateEventInput = EventDetailsInput

/**
 * Setup actions offered from the workspace. An action is undefined when the
 * viewer lacks permission for it, which leaves the matching step non-interactive.
 */
export type ChurchWorkspaceActions = {
	eventCampuses: ChurchWorkspaceCampus[]
	onCreateEvent?: (input: CreateEventInput) => Promise<void>
	onCreateSeries?: (input: ApiOperationInput<"saveRecurringEvent">) => Promise<void>
	onCreateMinistry?: (name: string) => Promise<void>
	onCreateTeam?: (ministryId: string, name: string) => Promise<void>
	onUpdateCampus?: (campusId: string, input: UpdateCampusInput) => Promise<void>
}

export type ChurchWorkspaceProps = {
	calendar: Omit<ChurchCalendarProps, "churchId">
	actions: ChurchWorkspaceActions
	church?: ChurchWorkspaceChurch
	isError: boolean
	isLoading: boolean
	showSetup: boolean
}

export type ChurchWorkspaceViewProps = {
	actions: ChurchWorkspaceActions
	church: ChurchWorkspaceChurch
	showSetup: boolean
}
