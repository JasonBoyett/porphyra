/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["getTeam"] = async (input) => {
	const team = mockDatabase.teams[input.team_id]
	const ministry = team && mockDatabase.ministries[team.ministryId]
	if (!team || !ministry || ministry.churchId !== input.church_id) {
		throw new Error("Team not found.")
	}

	return {
		id: team.id,
		name: team.name,
		ministryId: ministry.id,
		ministryName: ministry.name,
		schedulingLevel: ministry.schedulingLevel ?? "basic",
		schedulingUnit: team.schedulingUnit ?? "session",
		members: Object.values(mockDatabase.teamMemberships)
			.filter((member) => member.teamId === team.id)
			.map((member) => {
				const person =
					mockDatabase.users[mockDatabase.churchMemberships[member.churchMembershipId].userId]
				return {
					teamMembershipId: member.id,
					userId: person.id,
					name: person.name,
					avatarUrl: null,
					requirementsUnmet: 0,
				}
			})
			.sort((left, right) => left.name.localeCompare(right.name)),
		plannedEventCount: Object.values(mockDatabase.campusEventTeams).filter(
			(planned) => planned.teamId === team.id,
		).length,
		staffCount: 0,
		requirementCount: 0,
	}
}
