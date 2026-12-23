import type { ApiOperationResponse } from "@porphyra/frontend/api/types"

type PlanningEvent = ApiOperationResponse<"getCampusEventPlanning">

export type EventDoorsProps = {
	event: PlanningEvent
}

export type DoorFieldsProps = {
	event?: PlanningEvent
}
