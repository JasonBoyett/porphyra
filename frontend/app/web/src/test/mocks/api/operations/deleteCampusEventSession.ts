import type { ApiClientTransport } from "@/api/client-types"
import { editableEvent } from "../editable-event"
import { deleteSession } from "../template-sync"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["deleteCampusEventSession"] = async (input) => {
	const event = await editableEvent(input.event_id)
	const session = event.sessions?.find((item) => item.id === input.session_id)
	if (!session) throw new Error("Session unavailable")
	if (session.isPrimary) throw new Error("Cancel the event to remove its main session")
	if (Date.parse(session.startsAt) <= Date.now()) throw new Error("Past sessions cannot be deleted")
	deleteSession(event, session.id)
	return planningResponse(event.id)
}
