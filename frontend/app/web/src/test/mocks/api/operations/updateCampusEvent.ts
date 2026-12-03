/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { resolveMockWallClock } from "../date-time"
import { mockDatabase } from "../database"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["updateCampusEvent"] = async (input) => {
	const event = mockDatabase.campusEvents[input.event_id]
	if (!event) throw new Error("Mock campus event was not found.")
	if (event.status !== "published") throw new Error("Only published events can be updated.")
	const campus = mockDatabase.campuses[input.campusId]
	if (!campus || campus.churchId !== event.churchId)
		throw new Error("Mock campus does not belong to the church.")
	const campusChanged = campus.id !== event.campusId
	const timeZone = input.timeZone ?? (campusChanged ? campus.location.timeZone : event.timeZone)
	if ((campusChanged || timeZone !== event.timeZone) && input.timezoneChange === undefined)
		throw new Error("Mock campus and timezone changes require an explicit policy.")

	Object.assign(event, {
		campusId: input.campusId,
		title: input.title,
		description: input.description,
		timeZone,
		startsAt: resolveMockWallClock(input.startsAt, timeZone),
		endsAt: input.endsAt ? resolveMockWallClock(input.endsAt, timeZone) : null,
	})
	const planning = planningResponse(event.id)
	return {
		id: event.id,
		churchId: event.churchId,
		campusId: event.campusId,
		campusLocation: planning.campusLocation,
		title: event.title,
		description: event.description,
		timeZone: event.timeZone,
		startsAt: event.startsAt,
		endsAt: event.endsAt,
		status: event.status,
		isStaffed: planning.isStaffed,
		isFullyStaffed: planning.isFullyStaffed,
		teamsNeedingConfirmation: planning.teamsNeedingConfirmation,
	}
}
