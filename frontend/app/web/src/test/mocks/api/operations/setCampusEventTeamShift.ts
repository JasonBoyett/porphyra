/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { crewsOf } from "@/components/planning/team-shift/crews"
import { mockDatabase } from "../database"
import { editableEvent } from "../editable-event"
import { sessionIdOf, sessionsFor } from "../event-sessions"
import { copyTeam, teamsAt } from "../copy-session-teams"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["setCampusEventTeamShift"] = async (input) => {
	const event = await editableEvent(input.event_id)
	const sessions = sessionsFor(event)
	const team = mockDatabase.campusEventTeams[input.event_team_id]
	const open = sessions.find((session) => session.id === sessionIdOf(team, event.id))
	if (!open || !input.sessionIds.includes(open.id)) throw new Error("Session unavailable")

	const plan = { sessions, shifts: event.shifts, timeZone: event.timeZone }
	const current = crewsOf(plan, team.teamId).find((crew) => crew.sessionIds.includes(open.id))
	const others = (event.shifts ?? []).filter((shift) => shift.id !== current?.id)
	event.shifts =
		input.sessionIds.length < 2
			? others
			: [
					...others,
					{
						id: current?.id ?? crypto.randomUUID(),
						name: input.name,
						sessionIds: input.sessionIds,
						teamIds: [team.teamId],
					},
				]
	for (const session of sessions) {
		const isMissing = !teamsAt(event, session.id).some((item) => item.teamId === team.teamId)
		if (input.sessionIds.includes(session.id) && isMissing) copyTeam(team, open, session, true)
	}
	return planningResponse(event.id)
}
