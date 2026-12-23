import type { ApiClientTransport } from "@/api/client-types"
import type { EventSessionResponse } from "@porphyra/frontend/api/types"
import { mockDatabase } from "../database"
import { sessionsFor, sessionWindow, shiftCalls } from "../event-sessions"
import { planningResponse } from "./getCampusEventPlanning"
import { mockOperation as permissions } from "./getChurchPermissions"

export const mockOperation: ApiClientTransport["saveCampusEventSession"] = async (input) => {
	const event = mockDatabase.campusEvents[input.event_id]
	if (!event || event.status === "cancelled") throw new Error("Event unavailable")
	const access = await permissions({ church_id: event.churchId })
	if (
		!access.permissions.includes("events.manage") &&
		!access.campuses[event.campusId]?.permissions.includes("events.manage")
	)
		throw new Error("Cannot manage sessions")
	const sessions = sessionsFor(event)
	const previous = sessions.find((session) => session.id === input.id)
	if (input.id && !previous) throw new Error("Session unavailable")
	if (
		!input.name.trim() ||
		(previous?.isPrimary && input.dayOffset) ||
		(input.durationMinutes != null && input.durationMinutes < 1)
	)
		throw new Error("Invalid session")

	const next: EventSessionResponse = {
		id: previous?.id ?? crypto.randomUUID(),
		name: input.name.trim(),
		isPrimary: previous?.isPrimary ?? false,
		isPublic: input.isPublic ?? false,
		isPending: previous?.isPending ?? false,
		confirmBefore: previous?.confirmBefore,
		templateSessionId: null,
		dayOffset: input.dayOffset ?? 0,
		localStart: input.localStart,
		disambiguation: input.disambiguation,
		durationMinutes: input.durationMinutes ?? null,
		...sessionWindow(event, input),
	}
	if (previous) shiftCalls(event.id, previous, next)
	if (next.isPrimary) {
		event.startsAt = next.startsAt
		event.endsAt = next.endsAt
	}
	event.sessions = previous
		? sessions.map((item) => (item.id === previous.id ? next : item))
		: [...sessions, next]
	return planningResponse(event.id)
}
