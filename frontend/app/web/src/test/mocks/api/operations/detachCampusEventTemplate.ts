import type { ApiClientTransport } from "@/api/client-types"
import { editableEvent } from "../editable-event"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["detachCampusEventTemplate"] = async (input) => {
	const event = await editableEvent(input.event_id)
	event.sessionTemplateId = null
	for (const session of event.sessions ?? []) session.templateSessionId = null
	return planningResponse(event.id)
}
