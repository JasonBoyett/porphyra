/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { editableEvent } from "../editable-event"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["saveCampusEventShifts"] = async (input) => {
	const event = await editableEvent(input.event_id)
	event.shifts =
		input.shifts?.map((shift) => ({ ...shift, id: shift.id ?? crypto.randomUUID() })) ?? undefined

	return planningResponse(event.id)
}
