import type {
	ApiOperationInput,
	ApiOperationResponse,
	EventSessionResponse,
} from "@porphyra/frontend/api/types"

type Event = ApiOperationResponse<"getCampusEventPlanning">
type SaveSession = Omit<ApiOperationInput<"saveCampusEventSession">, "event_id">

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
	availableTeams?: TeamOption[]
	onAddTeam?: (team: TeamOption) => Promise<void>
}

export type SessionEditorProps = {
	event: Event
	session?: EventSessionResponse
	onClose: () => void
	onSave: NonNullable<EventSessionsProps["onSave"]>
}
