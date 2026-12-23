import type { SeriesTeam } from "@porphyra/frontend/api/types"
import { mockDatabase } from "./database"

/** Save described teams onto one session of a saved date. */
export function addSessionTeams(
	eventId: string,
	session: { id: string; startsAt: string; isPrimary: boolean },
	teams: SeriesTeam[],
) {
	for (const item of teams) {
		const ministryId = mockDatabase.teams[item.teamId].ministryId
		const group = `${eventId}:${ministryId}`
		mockDatabase.campusEventMinistries[group] = { id: group, campusEventId: eventId, ministryId }
		// Invitations made while saving a date address the main session by team alone.
		const key = session.isPrimary
			? `${eventId}:${item.teamId}`
			: `${eventId}:${session.id}:${item.teamId}`
		const offset = item.callTimeOffsetMinutes
		mockDatabase.campusEventTeams[key] = {
			id: key,
			teamId: item.teamId,
			sessionId: session.isPrimary ? undefined : session.id,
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

/** The series' teams, plus any its template puts on the main session. */
export function mainSessionTeams(teams: SeriesTeam[], described: SeriesTeam[] = []) {
	return [...teams, ...described.filter((item) => !teams.some((t) => t.teamId === item.teamId))]
}
