import type { ApiClientTransport } from "@/api/client-types"
import { editableEvent } from "../editable-event"
import { refreshStart } from "../event-sessions"
import { confirmSession } from "../template-sync"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["confirmCampusEventSession"] = async (input) => {
	const event = await editableEvent(input.event_id)
	if (!event.sessions?.some((item) => item.id === input.session_id))
		throw new Error("Session unavailable")
	confirmSession(event, input.session_id)
	refreshStart(event)
	return planningResponse(event.id)
}
