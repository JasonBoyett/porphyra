import type { ApiOperationResponse, EventSessionResponse } from "@porphyra/frontend/api/types"
import { datePartInTimeZone } from "@/lib/date-time"
import { mockDatabase } from "./database"
import type { MockCampusEvent } from "./database/types"
import { resolveMockWallClock } from "./date-time"
import { sessionWindow, sessionsFor, shiftCalls } from "./event-sessions"
import { addSessionTeams } from "./session-teams"

type Slot = ApiOperationResponse<"saveSessionTemplate">["sessions"][number]

/** Midnight starting the session's day, when an unconfirmed session lapses. */
const confirmBefore = (startsAt: string, timeZone: string) => {
	const day = datePartInTimeZone(new Date(startsAt), timeZone)
	return resolveMockWallClock({ local: `${day}T00:00:00`, disambiguation: "earlier" }, timeZone)
}

const slotWindow = (event: MockCampusEvent, slot: Slot) =>
	sessionWindow(event, { ...slot, disambiguation: "earlier" })

const hasPeople = (eventId: string, sessionId: string) => {
	const teamIds = Object.values(mockDatabase.campusEventTeams)
		.filter(
			(team) =>
				team.sessionId === sessionId &&
				mockDatabase.campusEventMinistries[team.campusEventMinistryId].campusEventId === eventId,
		)
		.map((team) => team.id)
	return [
		...Object.values(mockDatabase.campusEventTeamVolunteers),
		...Object.values(mockDatabase.volunteerRequests).filter((item) => item.status === "pending"),
	].some((item) => teamIds.includes(item.campusEventTeamId))
}

export function upcomingLinked(templateSessionId: string) {
	return Object.values(mockDatabase.campusEvents)
		.filter((event) => event.status !== "cancelled")
		.flatMap((event) =>
			(event.sessions ?? [])
				.filter(
					(session) =>
						session.templateSessionId === templateSessionId &&
						Date.parse(session.startsAt) > Date.now(),
				)
				.map((session) => ({ event, session })),
		)
}

export function templateUsage(
	template: ApiOperationResponse<"saveSessionTemplate">,
): ApiOperationResponse<"getSessionTemplateUsage"> {
	return template.sessions.flatMap((slot) =>
		upcomingLinked(slot.id!).map(({ event, session }) => ({
			sessionId: session.id,
			templateSessionId: slot.id!,
			eventId: event.id,
			eventTitle: event.title,
			campusName: mockDatabase.campuses[event.campusId].name,
			timeZone: event.timeZone,
			startsAt: session.startsAt,
			hasPeople: hasPeople(event.id, session.id),
		})),
	)
}

/** Remove a session along with its teams and invitations. */
export function deleteSession(event: MockCampusEvent, sessionId: string) {
	event.sessions = event.sessions!.filter((item) => item.id !== sessionId)
	for (const [id, team] of Object.entries(mockDatabase.campusEventTeams)) {
		if (team.sessionId !== sessionId) continue
		for (const [key, item] of Object.entries(mockDatabase.campusEventTeamVolunteers))
			if (item.campusEventTeamId === id) delete mockDatabase.campusEventTeamVolunteers[key]
		for (const [key, item] of Object.entries(mockDatabase.volunteerRequests))
			if (item.campusEventTeamId === id) delete mockDatabase.volunteerRequests[key]
		delete mockDatabase.campusEventTeams[id]
	}
}

export function removeSlot(slotId: string, remove: string[], cancelScheduled: string[]) {
	for (const { event, session } of upcomingLinked(slotId)) {
		const scheduled = hasPeople(event.id, session.id)
		if (scheduled && remove.includes(session.id) && !cancelScheduled.includes(session.id))
			throw new Error("People are now scheduled")
		if (!cancelScheduled.includes(session.id) && !(remove.includes(session.id) && !scheduled))
			continue
		deleteSession(event, session.id)
	}
	for (const event of Object.values(mockDatabase.campusEvents))
		for (const session of event.sessions ?? [])
			if (session.templateSessionId === slotId) session.templateSessionId = null
}

/** Apply only the teams the template added, changed or removed. */
function updateTeams(eventId: string, session: EventSessionResponse, before: Slot, after: Slot) {
	const rows = () =>
		Object.entries(mockDatabase.campusEventTeams).filter(
			([, team]) =>
				mockDatabase.campusEventMinistries[team.campusEventMinistryId].campusEventId === eventId &&
				(team.sessionId ? team.sessionId === session.id : session.isPrimary),
		)
	for (const item of after.teams ?? []) {
		const previous = before.teams?.find((team) => team.teamId === item.teamId)
		const saved = rows().find(([, team]) => team.teamId === item.teamId)
		if (!previous && !saved) addSessionTeams(eventId, session, [item])
		else if (saved && previous && JSON.stringify(previous) !== JSON.stringify(item))
			addSessionTeams(eventId, session, [item])
	}
	for (const [key, team] of rows()) {
		const described = (slot: Slot) => slot.teams?.some((item) => item.teamId === team.teamId)
		const people = [
			...Object.values(mockDatabase.campusEventTeamVolunteers),
			...Object.values(mockDatabase.volunteerRequests).filter((item) => item.status === "pending"),
		].some((item) => item.campusEventTeamId === key)
		if (described(before) && !described(after) && !people) delete mockDatabase.campusEventTeams[key]
	}
}

export function updateLinked(slot: Slot, retimed: boolean, before: Slot) {
	for (const { event, session } of upcomingLinked(slot.id!)) {
		const next: EventSessionResponse = {
			...session,
			name: slot.name,
			isPublic: slot.isPublic ?? false,
		}
		if (retimed) {
			Object.assign(next, slotWindow(event, slot), {
				dayOffset: slot.dayOffset ?? 0,
				localStart: slot.localStart,
				durationMinutes: slot.durationMinutes ?? null,
			})
			if (next.isPending) next.confirmBefore = confirmBefore(next.startsAt, event.timeZone)
			shiftCalls(event.id, session, next)
			if (next.isPrimary) {
				event.startsAt = next.startsAt
				event.endsAt = next.endsAt
			}
		}
		event.sessions = event.sessions!.map((item) => (item.id === next.id ? next : item))
		updateTeams(event.id, next, before, slot)
	}
}

export function addPending(templateId: string, slot: Slot) {
	for (const event of Object.values(mockDatabase.campusEvents)) {
		if (
			event.sessionTemplateId !== templateId ||
			event.status === "cancelled" ||
			Date.parse(event.startsAt) <= Date.now()
		)
			continue
		const window = slotWindow(event, slot)
		if (Date.parse(window.startsAt) <= Date.now()) continue
		const id = crypto.randomUUID()
		event.sessions = [
			...sessionsFor(event),
			{
				id,
				templateSessionId: slot.id,
				name: slot.name,
				isPublic: slot.isPublic ?? false,
				isPrimary: false,
				isPending: true,
				confirmBefore: confirmBefore(window.startsAt, event.timeZone),
				dayOffset: slot.dayOffset ?? 0,
				localStart: slot.localStart,
				durationMinutes: slot.durationMinutes ?? null,
				...window,
			},
		]
		addSessionTeams(event.id, { id, isPrimary: false, ...window }, slot.teams ?? [])
	}
}

/** Inviting someone, or confirming outright, settles a pending session. */
export function confirmSession(event: MockCampusEvent, sessionId: string | undefined) {
	const session = event.sessions?.find((item) => item.id === sessionId)
	if (!session?.isPending) return
	if (session.confirmBefore && Date.parse(session.confirmBefore) <= Date.now())
		throw new Error("This session was not confirmed in time")
	session.isPending = false
	session.confirmBefore = null
}
