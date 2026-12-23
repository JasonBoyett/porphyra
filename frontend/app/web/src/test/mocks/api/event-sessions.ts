import type { ApiOperationInput, EventSessionResponse } from "@porphyra/frontend/api/types"
import { datePartInTimeZone, timePartInTimeZone } from "@/lib/date-time"
import { mockDatabase } from "./database"
import type { MockCampusEvent } from "./database/types"
import { resolveMockWallClock } from "./date-time"

function primaryFor(event: MockCampusEvent): EventSessionResponse {
	return {
		id: `primary-${event.id}`,
		isPrimary: true,
		isPublic: false,
		isPending: false,
		name: event.title,
		dayOffset: 0,
		localStart: timePartInTimeZone(event.startsAt, event.timeZone),
		durationMinutes: event.endsAt
			? (Date.parse(event.endsAt) - Date.parse(event.startsAt)) / 60_000
			: null,
		startsAt: event.startsAt,
		endsAt: event.endsAt,
	}
}

export const sessionsFor = (event: MockCampusEvent) => event.sessions ?? [primaryFor(event)]

export function sessionWindow(
	event: Pick<MockCampusEvent, "startsAt" | "timeZone">,
	input: Pick<
		ApiOperationInput<"saveCampusEventSession">,
		"dayOffset" | "localStart" | "durationMinutes" | "disambiguation"
	>,
) {
	const anchor = datePartInTimeZone(new Date(event.startsAt), event.timeZone)
	const [year, month, day] = anchor.split("-").map(Number)
	const localDay = new Date(Date.UTC(year, month - 1, day + (input.dayOffset ?? 0)))
		.toISOString()
		.slice(0, 10)
	const startsAt = resolveMockWallClock(
		{
			local: `${localDay}T${input.localStart}`,
			disambiguation: input.disambiguation ?? undefined,
		},
		event.timeZone,
	)
	const endsAt = input.durationMinutes
		? new Date(Date.parse(startsAt) + input.durationMinutes * 60_000).toISOString()
		: null
	return { startsAt, endsAt }
}

/** Turn acceptances back into unanswered invitations. */
function reinvite(teamId: string) {
	for (const [key, assignment] of Object.entries(mockDatabase.campusEventTeamVolunteers)) {
		if (assignment.campusEventTeamId !== teamId) continue
		const id = `volunteer-request:${crypto.randomUUID()}`
		mockDatabase.volunteerRequests[id] = {
			id,
			campusEventTeamId: teamId,
			teamMembershipId: assignment.teamMembershipId,
			roleName: assignment.roleName!,
			roleEmoji: assignment.roleEmoji!,
			status: "pending",
			replacingId: null,
		}
		delete mockDatabase.campusEventTeamVolunteers[key]
	}
}

export function shiftCalls(
	eventId: string,
	before: EventSessionResponse,
	after: EventSessionResponse,
) {
	const delta = Date.parse(after.startsAt) - Date.parse(before.startsAt)
	if (!delta) return
	// Past sessions are history: nobody is asked to answer again.
	const upcoming = Date.parse(before.startsAt) > Date.now()
	for (const [teamId, team] of Object.entries(mockDatabase.campusEventTeams)) {
		if (mockDatabase.campusEventMinistries[team.campusEventMinistryId].campusEventId !== eventId)
			continue
		if (team.sessionId ? team.sessionId !== before.id : !before.isPrimary) continue
		if (team.callTime) team.callTime = new Date(Date.parse(team.callTime) + delta).toISOString()
		if (upcoming) reinvite(teamId)
	}
}

export function moveSessions(event: MockCampusEvent) {
	const previous = mockDatabase.campusEvents[event.id]
	const sessions = sessionsFor(previous)
	const moved = sessions.map((session) =>
		session.isPrimary
			? {
					...primaryFor(event),
					name: session.name === previous.title ? event.title : session.name,
					isPublic: session.isPublic,
					id: session.id,
					disambiguation: session.disambiguation,
				}
			: { ...session, ...sessionWindow(event, session) },
	)
	// Resolve every wall time before mutating the mock rosters.
	sessions.forEach((session, index) => shiftCalls(event.id, session, moved[index]))
	event.sessions = moved
}
