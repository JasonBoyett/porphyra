/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { editableEvent } from "../editable-event"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["acknowledgeCampusEventDoorTimes"] = async (
	input,
) => {
	const event = await editableEvent(input.event_id)

	return planningResponse(event.id)
}
