import type { ApiOperationInput, ApiOperationResponse } from "@porphyra/frontend/api/types"

import type { EventSessionsProps } from "../event-sessions/types"

export type EventSetupStep = "details" | "ministries" | "teams"
export type EventSetupChurch = ApiOperationResponse<"getDashboard">["churches"][number]
export type EventSetupDraft = ApiOperationResponse<"getCampusEventPlanning">
export type EventDetailsInput = Omit<ApiOperationInput<"createCampusEventDraft">, "churchId"> &
	Pick<ApiOperationInput<"updateCampusEventDraft">, "timezoneChange">

type EventSetupBaseProps = {
	church: EventSetupChurch
	isPending: boolean
	step: EventSetupStep
}

type NewEventSetupProps = EventSetupBaseProps & {
	mode: "create"
	step: "details"
	onCreate: (input: EventDetailsInput) => Promise<void>
}

type DraftEventSetupProps = EventSetupBaseProps & {
	mode: "edit"
	draft: EventSetupDraft
	sessions?: Omit<EventSessionsProps, "event">
	onPublish: () => Promise<void>
	onSaveDetails: (input: EventDetailsInput) => Promise<void>
	onSaveMinistries: (ministryIds: string[]) => Promise<void>
	onSaveTeams: (teamIdsByMinistryId: Record<string, string[]>) => Promise<void>
	onStepChange: (step: EventSetupStep) => void
}

export type EventSetupProps = NewEventSetupProps | DraftEventSetupProps
