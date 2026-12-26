/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { copySessionTeams, hasTeams } from "../copy-session-teams"
import { editableEvent } from "../editable-event"
import { sessionsFor } from "../event-sessions"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["saveCampusEventShifts"] = async (input) => {
	const event = await editableEvent(input.event_id)
	const before = event.shifts ?? []
	event.shifts =
		input.shifts?.map((shift) => ({ ...shift, id: shift.id ?? crypto.randomUUID() })) ?? undefined

	// An empty session that joins a block gets the block's teams, as on the server.
	const sessions = sessionsFor(event)
	for (const shift of event.shifts ?? []) {
		const members = sessions.filter((session) => shift.sessionIds.includes(session.id))
		const source = members.find((session) => hasTeams(event, session.id))
		const earlier = before.find((item) => item.id === shift.id)?.sessionIds ?? []
		for (const session of members) {
			if (!source || earlier.includes(session.id) || hasTeams(event, session.id)) continue
			copySessionTeams(event, source, session)
		}
	}

	return planningResponse(event.id)
}
