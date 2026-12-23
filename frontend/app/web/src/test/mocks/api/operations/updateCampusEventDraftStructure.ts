/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["updateCampusEventDraftStructure"] = async (
	input,
) => {
	const event = mockDatabase.campusEvents[input.event_id]
	if (!event) throw new Error("Mock campus event was not found.")
	if (event.status !== "draft") throw new Error("Only draft events can be updated.")

	const existingMinistries = Object.values(mockDatabase.campusEventMinistries).filter(
		(item) => item.campusEventId === event.id,
	)
	const existingMinistryIds = new Set(existingMinistries.map((item) => item.id))
	const existingTeams = Object.values(mockDatabase.campusEventTeams).filter((item) =>
		existingMinistryIds.has(item.campusEventMinistryId),
	)
	const existingTeamIds = new Set(existingTeams.map((item) => item.id))

	for (const [id, assignment] of Object.entries(mockDatabase.campusEventTeamVolunteers))
		if (existingTeamIds.has(assignment.campusEventTeamId))
			delete mockDatabase.campusEventTeamVolunteers[id]
	for (const [id, request] of Object.entries(mockDatabase.volunteerRequests))
		if (existingTeamIds.has(request.campusEventTeamId)) delete mockDatabase.volunteerRequests[id]
	for (const team of existingTeams) delete mockDatabase.campusEventTeams[team.id]
	for (const ministry of existingMinistries) delete mockDatabase.campusEventMinistries[ministry.id]

	for (const selectedMinistry of input.ministries ?? []) {
		const ministry = mockDatabase.ministries[selectedMinistry.ministryId]
		if (!ministry || ministry.churchId !== event.churchId)
			throw new Error("Mock ministry does not belong to the church.")
		const eventMinistryId = `campus-event-ministry:${crypto.randomUUID()}`
		mockDatabase.campusEventMinistries[eventMinistryId] = {
			id: eventMinistryId,
			campusEventId: event.id,
			ministryId: ministry.id,
		}
		for (const teamId of selectedMinistry.teamIds ?? []) {
			const team = mockDatabase.teams[teamId]
			if (!team || team.ministryId !== ministry.id)
				throw new Error("Mock team does not belong to the ministry.")
			const eventTeamId = `campus-event-team:${crypto.randomUUID()}`
			const snapshot = existingTeams.find((candidate) => candidate.teamId === team.id)
			mockDatabase.campusEventTeams[eventTeamId] = {
				id: eventTeamId,
				campusEventMinistryId: eventMinistryId,
				teamId: team.id,
				callTime: snapshot?.callTime ?? null,
				notes: snapshot?.notes ?? [],
				roleRequirements: snapshot?.roleRequirements ?? {},
			}
		}
	}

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
