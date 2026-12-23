import type { ApiOperationResponse } from "@porphyra/frontend/api/types"

type PlanningEvent = ApiOperationResponse<"getCampusEventPlanning">

export type EventDoorsProps = {
	event: PlanningEvent
	onAcknowledge?: () => Promise<void>
}

export type DoorFieldsProps = {
	event?: PlanningEvent
}
