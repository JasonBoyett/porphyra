/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { resolveMockWallClock } from "../date-time"
import { mockDatabase } from "../database"
import { planningResponse, requireChurchAccess } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["createCampusEvent"] = async (input) => {
	requireChurchAccess(input.churchId)
	const campus = mockDatabase.campuses[input.campusId]
	if (!campus || campus.churchId !== input.churchId)
		throw new Error("Mock campus does not belong to the church.")
	const timeZone = input.timeZone ?? campus.location.timeZone
	const startsAt = resolveMockWallClock(input.startsAt, timeZone)
	const endsAt = input.endsAt ? resolveMockWallClock(input.endsAt, timeZone) : null
	const id = `campus-event:${crypto.randomUUID()}`
	mockDatabase.campusEvents[id] = {
		id,
		churchId: input.churchId,
		campusId: input.campusId,
		title: input.title,
		description: input.description,
		buildingOpensAt: input.buildingOpensAt
			? resolveMockWallClock(input.buildingOpensAt, timeZone)
			: null,
		publicDoorsAt: input.publicDoorsAt ? resolveMockWallClock(input.publicDoorsAt, timeZone) : null,
		timeZone,
		startsAt,
		endsAt,
		status: "published",
	}
	const planning = planningResponse(id)
	return {
		id,
		churchId: input.churchId,
		campusId: input.campusId,
		campusLocation: planning.campusLocation,
		sessions: planning.sessions,
		buildingOpensAt: planning.buildingOpensAt,
		publicDoorsAt: planning.publicDoorsAt,
		title: input.title,
		description: input.description,
		timeZone,
		startsAt,
		endsAt,
		status: "published",
		isStaffed: false,
		isFullyStaffed: true,
		hasOwnShifts: false,
		doorsMoved: false,
		teamsNeedingConfirmation: [],
	}
}
