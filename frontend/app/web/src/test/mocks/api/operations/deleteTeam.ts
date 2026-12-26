/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["deleteTeam"] = async (input) => {
	const team = mockDatabase.teams[input.team_id]
	const ministry = team && mockDatabase.ministries[team.ministryId]
	if (!team || ministry?.churchId !== input.church_id) throw new Error("Team not found.")

	const hasPeople = Object.values(mockDatabase.teamMemberships).some(
		(member) => member.teamId === team.id,
	)
	const isPlanned = Object.values(mockDatabase.campusEventTeams).some(
		(planned) => planned.teamId === team.id,
	)
	if (hasPeople || isPlanned) throw new Error("This team is still in use.")
	delete mockDatabase.teams[team.id]
}
