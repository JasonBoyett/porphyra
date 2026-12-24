import type { ApiOperationResponse, SeriesTeam } from "@porphyra/frontend/api/types"
import { mockDatabase } from "./database"
import { sessionIdOf } from "./event-sessions"

/** Save described teams onto one session of a saved date. */
export function addSessionTeams(
	eventId: string,
	session: { id: string; startsAt: string },
	teams: SeriesTeam[],
) {
	for (const item of teams) {
		const ministryId = mockDatabase.teams[item.teamId].ministryId
		const group = `${eventId}:${ministryId}`
		mockDatabase.campusEventMinistries[group] = { id: group, campusEventId: eventId, ministryId }
		// Invitations made while saving a date address its first session by team alone.
		const isFirst = session.id === sessionIdOf({}, eventId)
		const key = isFirst ? `${eventId}:${item.teamId}` : `${eventId}:${session.id}:${item.teamId}`
		const offset = item.callTimeOffsetMinutes
		mockDatabase.campusEventTeams[key] = {
			id: key,
			teamId: item.teamId,
			teamTemplateId: item.templateId,
			sessionId: isFirst ? undefined : session.id,
			campusEventMinistryId: group,
			callTime:
				offset == null
					? null
					: new Date(Date.parse(session.startsAt) + offset * 60_000).toISOString(),
			notes: [...(item.notes ?? [])],
			roleRequirements: Object.fromEntries(
				Object.entries(item.roles).map(([name, role]) => [
					name,
					{ count: role.count, emoji: role.emoji ?? "" },
				]),
			),
		}
	}
}

/** The series' teams, plus any its template puts on the first session that day. */
export function openingTeams(teams: SeriesTeam[], described: SeriesTeam[] = []) {
	return [...teams, ...described.filter((item) => !teams.some((t) => t.teamId === item.teamId))]
}

/** The slot a templated event opens with: the earliest one on its day. */
export const openingSlot = (template: ApiOperationResponse<"saveSessionTemplate">) =>
	template.sessions
		.filter((slot) => !slot.dayOffset)
		.sort((a, b) => a.localStart.localeCompare(b.localStart))[0]
