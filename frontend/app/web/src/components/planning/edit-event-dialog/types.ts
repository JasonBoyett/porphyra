import type { ApiOperationInput, ApiOperationResponse } from "@porphyra/frontend/api/types"

export type EditEventInput = Omit<ApiOperationInput<"updateCampusEvent">, "event_id">
export type EditEventCampus =
	ApiOperationResponse<"getDashboard">["churches"][number]["campuses"][number]
export type EditableEvent = ApiOperationResponse<"getCampusEventPlanning">

export type EditEventDialogProps = {
	campuses: EditEventCampus[]
	event: EditableEvent
	isPending: boolean
	onClose: () => void
	onSave: (input: EditEventInput) => Promise<void>
}
