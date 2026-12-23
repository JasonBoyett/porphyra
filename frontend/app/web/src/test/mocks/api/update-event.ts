import type { ApiOperationInput, ApiOperationResponse } from "@porphyra/frontend/api/types"
import { resolveMockWallClock } from "./date-time"
import { moveSessions } from "./event-sessions"
import { mockDatabase } from "./database"
import { planningResponse } from "./operations/getCampusEventPlanning"

export function updateEvent(
	input: ApiOperationInput<"updateCampusEvent"> | ApiOperationInput<"updateCampusEventDraft">,
	status: "draft" | "published",
): ApiOperationResponse<"updateCampusEvent"> {
	const event = mockDatabase.campusEvents[input.event_id]
	if (!event) throw new Error("Mock campus event was not found.")
	if (event.status !== status) throw new Error(`Only ${status} events can be updated.`)
	const campus = mockDatabase.campuses[input.campusId]
	if (!campus || campus.churchId !== event.churchId)
		throw new Error("Mock campus does not belong to the church.")
	const campusChanged = campus.id !== event.campusId
	const timeZone = input.timeZone ?? (campusChanged ? campus.location.timeZone : event.timeZone)
	if ((campusChanged || timeZone !== event.timeZone) && input.timezoneChange === undefined)
		throw new Error("Mock campus and timezone changes require an explicit policy.")

	const updated = {
		...event,
		campusId: input.campusId,
		title: input.title,
		description: input.description,
		buildingOpensAt:
			input.buildingOpensAt === undefined
				? event.buildingOpensAt
				: input.buildingOpensAt
					? resolveMockWallClock(input.buildingOpensAt, timeZone)
					: null,
		publicDoorsAt:
			input.publicDoorsAt === undefined
				? event.publicDoorsAt
				: input.publicDoorsAt
					? resolveMockWallClock(input.publicDoorsAt, timeZone)
					: null,
		timeZone,
		startsAt: resolveMockWallClock(input.startsAt, timeZone),
		endsAt: input.endsAt ? resolveMockWallClock(input.endsAt, timeZone) : null,
	}
	moveSessions(updated)
	Object.assign(event, updated)
	const planning = planningResponse(event.id)
	return {
		id: event.id,
		churchId: event.churchId,
		campusId: event.campusId,
		campusLocation: planning.campusLocation,
		sessions: planning.sessions,
		buildingOpensAt: planning.buildingOpensAt,
		publicDoorsAt: planning.publicDoorsAt,
		title: event.title,
		description: event.description,
		timeZone: event.timeZone,
		startsAt: event.startsAt,
		endsAt: event.endsAt,
		status: event.status,
		isStaffed: planning.isStaffed,
		isFullyStaffed: planning.isFullyStaffed,
		hasOwnShifts: false,
		doorsMoved: false,
		teamsNeedingConfirmation: planning.teamsNeedingConfirmation,
	}
}
