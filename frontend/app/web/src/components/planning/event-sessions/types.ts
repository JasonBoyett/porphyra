import type {
	ApiOperationInput,
	ApiOperationResponse,
	EventSessionResponse,
} from "@porphyra/frontend/api/types"

type Event = ApiOperationResponse<"getCampusEventPlanning">
type SaveSession = Omit<ApiOperationInput<"saveCampusEventSession">, "event_id">

type SaveShifts = ApiOperationInput<"saveCampusEventShifts">["shifts"]

export type ShiftsDialogProps = {
	event: Event
	onClose: () => void
	onSave: NonNullable<EventSessionsProps["onSaveShifts"]>
}

export type TeamOption = {
	id: string
	name: string
	ministryId: string
	ministry: string
}

export type EventSessionsProps = {
	event: Event
	selected?: EventSessionResponse
	onSelect: (id: string) => void
	onSave?: (input: SaveSession) => Promise<void>
	/** Offered only for sessions that have not started. */
	onDelete?: (sessionId: string) => Promise<void>
	onConfirm?: (sessionId: string) => Promise<void>
	/** Stop this date from receiving changes to its template. */
	onDetach?: () => Promise<void>
	onAcknowledgeDoors?: () => Promise<void>
	/** `null` goes back to the template's shifts. */
	onSaveShifts?: (shifts: SaveShifts) => Promise<void>
	availableTeams?: TeamOption[]
	onAddTeam?: (team: TeamOption) => Promise<void>
}

export type SessionEditorProps = {
	event: Event
	session?: EventSessionResponse
	onClose: () => void
	onSave: NonNullable<EventSessionsProps["onSave"]>
}

export type DeleteSessionProps = {
	session: EventSessionResponse
	onDelete: NonNullable<EventSessionsProps["onDelete"]>
}
