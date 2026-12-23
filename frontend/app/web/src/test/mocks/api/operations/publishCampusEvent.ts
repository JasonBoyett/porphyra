/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["publishCampusEvent"] = async (input) => {
	const event = mockDatabase.campusEvents[input.event_id]
	if (!event) throw new Error("Mock campus event was not found.")
	if (event.status !== "draft") throw new Error("Only draft events can be published.")
	event.status = "published"
	const planning = planningResponse(event.id)
	return {
		id: event.id,
		sessions: planning.sessions,
		churchId: event.churchId,
		campusId: event.campusId,
		campusLocation: planning.campusLocation,
		title: event.title,
		description: event.description,
		timeZone: event.timeZone,
		startsAt: event.startsAt,
		endsAt: event.endsAt,
		buildingOpensAt: planning.buildingOpensAt,
		publicDoorsAt: planning.publicDoorsAt,
		status: event.status,
		isStaffed: planning.isStaffed,
		isFullyStaffed: planning.isFullyStaffed,
		hasOwnShifts: false,
		doorsMoved: false,
		teamsNeedingConfirmation: planning.teamsNeedingConfirmation,
	}
}
