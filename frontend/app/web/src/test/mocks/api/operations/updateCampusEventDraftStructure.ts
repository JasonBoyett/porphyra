/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { sessionsFor } from "../event-sessions"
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
	const primaryId = sessionsFor(event).find((item) => item.isPrimary)?.id
	const requested = input.ministries ?? []
	for (const { ministryId, teamIds } of requested) {
		if (mockDatabase.ministries[ministryId]?.churchId !== event.churchId)
			throw new Error("Mock ministry does not belong to the church.")
		if (teamIds?.some((id) => mockDatabase.teams[id]?.ministryId !== ministryId))
			throw new Error("Mock team does not belong to the ministry.")
	}

	const existingTeams = Object.values(mockDatabase.campusEventTeams)
	const removedTeams = new Set<string>()
	const removedMinistries = new Set<string>()
	for (const ministry of existingMinistries) {
		const selected = requested.find((item) => item.ministryId === ministry.ministryId)
		if (!selected) removedMinistries.add(ministry.id)
		for (const team of existingTeams) {
			if (team.campusEventMinistryId !== ministry.id) continue
			if (team.sessionId && team.sessionId !== primaryId) {
				if (!selected) throw new Error("Another session uses this ministry.")
				continue
			}
			if (!selected?.teamIds?.includes(team.teamId)) removedTeams.add(team.id)
		}
	}

	for (const [id, assignment] of Object.entries(mockDatabase.campusEventTeamVolunteers))
		if (removedTeams.has(assignment.campusEventTeamId))
			delete mockDatabase.campusEventTeamVolunteers[id]
	for (const [id, request] of Object.entries(mockDatabase.volunteerRequests))
		if (removedTeams.has(request.campusEventTeamId)) delete mockDatabase.volunteerRequests[id]
	for (const id of removedTeams) delete mockDatabase.campusEventTeams[id]
	for (const id of removedMinistries) delete mockDatabase.campusEventMinistries[id]

	for (const { ministryId, teamIds } of requested) {
		const existing = existingMinistries.find((item) => item.ministryId === ministryId)
		const eventMinistryId = existing?.id ?? `campus-event-ministry:${crypto.randomUUID()}`
		mockDatabase.campusEventMinistries[eventMinistryId] = {
			id: eventMinistryId,
			campusEventId: event.id,
			ministryId,
		}
		for (const teamId of new Set(teamIds)) {
			if (
				existingTeams.some(
					(team) =>
						team.campusEventMinistryId === eventMinistryId &&
						team.teamId === teamId &&
						(!team.sessionId || team.sessionId === primaryId),
				)
			)
				continue
			const eventTeamId = `campus-event-team:${crypto.randomUUID()}`
			mockDatabase.campusEventTeams[eventTeamId] = {
				id: eventTeamId,
				campusEventMinistryId: eventMinistryId,
				sessionId: primaryId,
				teamId,
				callTime: null,
				notes: [],
				roleRequirements: {},
			}
		}
	}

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
