/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { copySessionTeams } from "../copy-session-teams"
import { editableEvent } from "../editable-event"
import { sessionsFor } from "../event-sessions"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["copyCampusEventTeams"] = async (input) => {
	const event = await editableEvent(input.event_id)
	const sessions = sessionsFor(event)
	const source = sessions.find((session) => session.id === input.fromSessionId)
	if (!source) throw new Error("Session unavailable")
	for (const session of sessions) {
		if (input.sessionIds.includes(session.id)) copySessionTeams(event, source, session, false)
	}
	return planningResponse(event.id)
}
