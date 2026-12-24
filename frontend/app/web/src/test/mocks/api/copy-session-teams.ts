import { mockDatabase } from "./database"
import { sessionIdOf, type sessionsFor } from "./event-sessions"

type MockEvent = Parameters<typeof sessionsFor>[0]
type MockSession = ReturnType<typeof sessionsFor>[number]

export const teamsAt = (event: MockEvent, sessionId: string) =>
	Object.values(mockDatabase.campusEventTeams).filter(
		(team) =>
			mockDatabase.campusEventMinistries[team.campusEventMinistryId].campusEventId === event.id &&
			sessionIdOf(team, event.id) === sessionId,
	)

type MockTeam = ReturnType<typeof teamsAt>[number]

/** Put a team on another session, with its people or with nobody on it yet. */
export function copyTeam(team: MockTeam, from: MockSession, to: MockSession, withPeople: boolean) {
	const moved = Date.parse(to.startsAt) - Date.parse(from.startsAt)
	const id = crypto.randomUUID()
	mockDatabase.campusEventTeams[id] = {
		...structuredClone(team),
		id,
		sessionId: to.id,
		callTime: team.callTime && new Date(Date.parse(team.callTime) + moved).toISOString(),
	}
	if (!withPeople) return
	for (const person of Object.values(mockDatabase.campusEventTeamVolunteers)) {
		if (person.campusEventTeamId !== team.id) continue
		const assignmentId = crypto.randomUUID()
		mockDatabase.campusEventTeamVolunteers[assignmentId] = {
			...person,
			id: assignmentId,
			campusEventTeamId: id,
		}
	}
}

/** Give a session the teams it lacks from another one, with their people unless told not to. */
export function copySessionTeams(
	event: MockEvent,
	from: MockSession,
	to: MockSession,
	withPeople = true,
) {
	const present = new Set(teamsAt(event, to.id).map((team) => team.teamId))
	for (const team of teamsAt(event, from.id)) {
		if (!present.has(team.teamId)) copyTeam(team, from, to, withPeople)
	}
}

export const hasTeams = (event: MockEvent, sessionId: string) =>
	teamsAt(event, sessionId).length > 0
