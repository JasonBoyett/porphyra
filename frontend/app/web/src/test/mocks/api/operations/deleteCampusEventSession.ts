import type { ApiClientTransport } from "@/api/client-types"
import { editableEvent } from "../editable-event"
import { isOnlyOneThatDay } from "@/components/planning/event-sessions/layout"
import { sessionsFor } from "../event-sessions"
import { deleteSession } from "../template-sync"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["deleteCampusEventSession"] = async (input) => {
	const event = await editableEvent(input.event_id)
	const session = sessionsFor(event).find((item) => item.id === input.session_id)
	if (!session) throw new Error("Session unavailable")
	if (isOnlyOneThatDay({ sessions: sessionsFor(event) }, session))
		throw new Error("This is the only session that day")
	if (Date.parse(session.startsAt) <= Date.now()) throw new Error("Past sessions cannot be deleted")
	deleteSession(event, session.id)
	return planningResponse(event.id)
}
