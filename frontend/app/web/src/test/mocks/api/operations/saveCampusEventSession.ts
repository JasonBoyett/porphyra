import type { ApiClientTransport } from "@/api/client-types"
import type { EventSessionResponse } from "@porphyra/frontend/api/types"
import { isOnlyOneThatDay } from "@/components/planning/event-sessions/layout"
import { mockDatabase } from "../database"
import { refreshStart, sessionsFor, sessionWindow, shiftCalls } from "../event-sessions"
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
		(previous && input.dayOffset && isOnlyOneThatDay({ sessions }, previous)) ||
		(input.durationMinutes != null && input.durationMinutes < 1)
	)
		throw new Error("Invalid session")

	const next: EventSessionResponse = {
		id: previous?.id ?? crypto.randomUUID(),
		name: input.name.trim(),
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
	event.sessions = previous
		? sessions.map((item) => (item.id === previous.id ? next : item))
		: [...sessions, next]
	refreshStart(event)
	return planningResponse(event.id)
}
