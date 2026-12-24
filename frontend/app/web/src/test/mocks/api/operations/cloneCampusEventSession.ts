/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { copySessionTeams, teamsAt } from "../copy-session-teams"
import { editableEvent } from "../editable-event"
import { refreshStart, sessionWindow, sessionsFor } from "../event-sessions"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["cloneCampusEventSession"] = async (input) => {
	const event = await editableEvent(input.event_id)
	const sessions = sessionsFor(event)
	const original = sessions.find((session) => session.id === input.session_id)
	if (!original) throw new Error("Session unavailable")

	const clone = {
		...original,
		id: crypto.randomUUID(),
		name: input.name ?? original.name,
		localStart: input.localStart,
		templateSessionId: null,
		...sessionWindow(event, { ...original, localStart: input.localStart }),
	}
	event.sessions = [...sessions, clone]
	const shifts = event.shifts ?? []
	const isServing = (teamId: string) =>
		shifts.some(
			(shift) => shift.teamIds?.includes(teamId) && shift.sessionIds.includes(original.id),
		)
	event.shifts = [
		...shifts.map((shift) =>
			shift.sessionIds.includes(original.id)
				? { ...shift, sessionIds: [...shift.sessionIds, clone.id] }
				: shift,
		),
		...teamsAt(event, original.id)
			.filter((team) => !isServing(team.teamId))
			.map((team) => ({
				id: crypto.randomUUID(),
				name: input.blockName,
				sessionIds: [original.id, clone.id],
				teamIds: [team.teamId],
			})),
	]
	copySessionTeams(event, original, clone)
	refreshStart(event)
	return planningResponse(event.id)
}
