/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["renameTeam"] = async (input) => {
	const team = mockDatabase.teams[input.team_id]
	const ministry = team && mockDatabase.ministries[team.ministryId]
	if (!team || ministry?.churchId !== input.church_id) throw new Error("Team not found.")

	const name = input.name.trim()
	const taken = Object.values(mockDatabase.teams).some(
		(other) =>
			other.id !== team.id &&
			other.ministryId === team.ministryId &&
			other.name.toLowerCase() === name.toLowerCase(),
	)
	if (taken) throw new Error("A team with that name already exists.")
	team.name = name

	return { id: team.id, name }
}
