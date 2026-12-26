/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { sessionIdOf, sessionsFor } from "../event-sessions"
import { addSessionTeams } from "../session-teams"
import { planningResponse, requireChurchAccess } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["addCampusEventTeam"] = async (input) => {
	const event = mockDatabase.campusEvents[input.event_id]
	if (!event || event.status === "cancelled") throw new Error("Event unavailable")
	requireChurchAccess(event.churchId)
	const template = input.templateId ? mockDatabase.teamTemplates?.[input.templateId] : undefined
	if (input.templateId && template?.teamId !== input.teamId) throw new Error("Template unavailable")

	const serves = (sessionId: string) =>
		Object.values(mockDatabase.campusEventTeams).some(
			(team) =>
				team.teamId === input.teamId &&
				mockDatabase.campusEventMinistries[team.campusEventMinistryId].campusEventId === event.id &&
				sessionIdOf(team, event.id) === sessionId,
		)
	const added = sessionsFor(event).filter(
		(session) => input.sessionIds.includes(session.id) && !serves(session.id),
	)
	if (!added.length) throw new Error("That team is already there")
	for (const session of added) {
		addSessionTeams(event.id, session, [
			{
				teamId: input.teamId,
				templateId: template?.id,
				roles: template?.roles ?? {},
				notes: template?.notes,
				callTimeOffsetMinutes: template?.callTimeOffsetMinutes,
			},
		])
	}
	return planningResponse(event.id)
}
